import { type BufferGeometry, type Color, Matrix4, Mesh, Vector3 } from 'three';
import type { ModeloCarro } from '../carros';

/** Peças a menos desta distância (m) do plano dos ponteiros são do quadro de instrumentos. */
const FOLGA = 0.012;
/** Metade do maior quadro que existe, em metros: o que está fora disso é rádio, ar ou placa. */
const [MEIA_LARGURA, MEIA_ALTURA] = [0.24, 0.1];
/** Ponteiro parado não pede desenho novo, e trinta por segundo já parecem contínuos. */
const INTERVALO = 32;

type Tela = HTMLCanvasElement;
type Quina = readonly [x: number, y: number, u: number, v: number];

/** Um pedaço de imagem no plano do quadro: x = ax·u + bx, y = ay·v + by, com u e v em pontos da imagem. */
interface Recorte {
  imagem: Tela;
  ax: number;
  bx: number;
  ay: number;
  by: number;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/** Triângulos da malha no plano do quadro, com a textura em pontos da imagem. */
function* triangulos(malha: Mesh, paraPlano: Matrix4, imagem: Tela | null): Generator<[Quina, Quina, Quina]> {
  const g = malha.geometry as BufferGeometry;
  const { position, uv } = g.attributes;
  const m = paraPlano.clone().multiply(malha.matrix);
  const p = new Vector3();
  const quina = (i: number): Quina | null => {
    p.fromBufferAttribute(position!, i).applyMatrix4(m);
    if (Math.abs(p.z) > FOLGA || Math.abs(p.x) > MEIA_LARGURA || Math.abs(p.y) > MEIA_ALTURA) return null;
    return [p.x, p.y, uv && imagem ? uv.getX(i) * imagem.width : 0, uv && imagem ? (1 - uv.getY(i)) * imagem.height : 0];
  };
  for (let i = 0; i < g.index!.count; i += 3) {
    const t = [0, 1, 2].map((k) => quina(g.index!.getX(i + k)));
    if (t.every((q) => q !== null)) yield t as [Quina, Quina, Quina];
  }
}

/** Junta os triângulos que são pedaços do mesmo retângulo de imagem. */
function recortar(malha: Mesh, paraPlano: Matrix4, imagem: Tela): Recorte[] {
  const achados = new Map<string, Recorte>();
  for (const t of triangulos(malha, paraPlano, imagem)) {
    const [us, vs] = [t.map((q) => q[2]), t.map((q) => q[3])];
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    if (u1 - u0 < 1 || v1 - v0 < 1) continue;
    const em = (eixo: 0 | 1, uv: 2 | 3, valor: number) => t.find((q) => q[uv] === valor)![eixo];
    const ax = (em(0, 2, u1) - em(0, 2, u0)) / (u1 - u0);
    const ay = (em(1, 3, v1) - em(1, 3, v0)) / (v1 - v0);
    const [bx, by] = [em(0, 2, u0) - ax * u0, em(1, 3, v0) - ay * v0];
    const chave = [ax * 1e5, bx * 1e3, ay * 1e5, by * 1e3].map(Math.round).join();
    const r = achados.get(chave);
    if (!r) achados.set(chave, { imagem, ax, bx, ay, by, u0, v0, u1, v1 });
    else Object.assign(r, { u0: Math.min(r.u0, u0), v0: Math.min(r.v0, v0), u1: Math.max(r.u1, u1), v1: Math.max(r.v1, v1) });
  }
  return [...achados.values()];
}

const imagemDe = (m: Mesh): Tela | null => {
  const mapa = (m.material as { map?: { image?: unknown } | null }).map;
  return mapa?.image instanceof HTMLCanvasElement ? mapa.image : null;
};
const versaoDe = (m: Mesh): number => (m.material as { map?: { version: number } | null }).map?.version ?? 0;

/**
 * O quadro de instrumentos do próprio carro, copiado do modelo para a tela do jogo: a mesma arte, os
 * mesmos ponteiros e o mesmo visor que se vê de dentro. Serve a qualquer carro com painel vivo, seja
 * ele uma tela inteira ou mostradores com ponteiros.
 */
export class QuadroDoCarro {
  readonly tela = document.createElement('canvas');
  /** Largura dividida pela altura; nula se o carro não tem quadro para copiar. */
  readonly proporcao: number | null = null;
  private readonly c = this.tela.getContext('2d')!;
  private fundo: Tela | null = null;
  private visores: Recorte[] = [];
  private ponteiros: Mesh[] = [];
  private paraPlano = new Matrix4();
  /** Canto de cima à esquerda, em metros, e pontos por metro. */
  private canto = { x: 0, y: 0 };
  private escala = 1;
  private readonly painel: Mesh | null;
  private visto = '';
  private quando = 0;

  /** `altura` em pontos de tela, já com a densidade dela. */
  constructor(modelo: ModeloCarro, altura: number) {
    const painel = (this.painel = (modelo.grupo.getObjectByName('painel') as Mesh | undefined) ?? null);
    if (!painel) return;
    const filhos = painel.children.filter((o): o is Mesh => o instanceof Mesh);
    const solto = [painel, ...filhos].find((m) => !m.matrix.equals(new Matrix4()));
    const imagem = imagemDe(painel);
    if (!solto) {
      // tela inteira: a imagem já é o quadro
      if (!imagem) return;
      this.visores = [{ imagem, ax: 1, bx: 0, ay: -1, by: 0, u0: 0, v0: 0, u1: imagem.width, v1: imagem.height }];
      this.proporcao = this.medir(this.visores, altura);
      return;
    }
    this.paraPlano = solto.matrix.clone().invert();
    const placas = modelo.grupo.getObjectByName('placas') as Mesh | undefined;
    const arte = placas && imagemDe(placas);
    const faces = arte ? recortar(placas, this.paraPlano, arte) : [];
    this.visores = imagem ? recortar(painel, this.paraPlano, imagem) : [];
    this.ponteiros = [painel, ...filhos];
    if (!faces.length) return;
    this.proporcao = this.medir([...faces, ...this.visores], altura);
    this.fundo = document.createElement('canvas');
    Object.assign(this.fundo, { width: this.tela.width, height: this.tela.height });
    for (const f of faces) this.colar(this.fundo.getContext('2d')!, f);
  }

  private medir(rs: readonly Recorte[], altura: number): number {
    const xs = rs.flatMap((r) => [r.ax * r.u0 + r.bx, r.ax * r.u1 + r.bx]);
    const ys = rs.flatMap((r) => [r.ay * r.v0 + r.by, r.ay * r.v1 + r.by]);
    const [l, a] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    this.canto = { x: Math.min(...xs), y: Math.max(...ys) };
    this.escala = altura / a;
    this.tela.width = Math.round(l * this.escala);
    this.tela.height = Math.round(altura);
    return l / a;
  }

  private colar(c: CanvasRenderingContext2D, { imagem, ax, bx, ay, by, u0, v0, u1, v1 }: Recorte): void {
    const { escala: k, canto } = this;
    c.save();
    c.imageSmoothingQuality = 'high';
    c.setTransform(ax * k, 0, 0, -ay * k, (bx - canto.x) * k, (canto.y - by) * k);
    c.drawImage(imagem, u0, v0, u1 - u0, v1 - v0, u0, v0, u1 - u0, v1 - v0);
    c.restore();
  }

  /** Chamado a cada quadro, depois de o modelo receber a leitura do momento. */
  atualizar(agora: number): void {
    if (!this.painel || !this.proporcao || agora - this.quando < INTERVALO) return;
    const agulhas = this.ponteiros.flatMap((m) => this.agulhas(m));
    const visto = `${versaoDe(this.painel)}|${agulhas.map((a) => a.pontos.map((p) => p.map(Math.round).join()).join()).join('|')}`;
    if (visto === this.visto) return;
    this.visto = visto;
    this.quando = agora;
    const { c } = this;
    c.clearRect(0, 0, this.tela.width, this.tela.height);
    if (this.fundo) c.drawImage(this.fundo, 0, 0);
    for (const v of this.visores) this.colar(c, v);
    for (const { cor, pontos } of agulhas) {
      c.fillStyle = cor;
      c.beginPath();
      for (const [x, y] of pontos) c.lineTo(x!, y!);
      c.fill();
    }
  }

  /** Ponteiros: triângulos sem imagem, ou com um ponto só dela, que vale pela cor. Quatro vértices cada um. */
  private agulhas(m: Mesh): { cor: string; pontos: number[][] }[] {
    const imagem = imagemDe(m);
    const { position, uv } = (m.geometry as BufferGeometry).attributes;
    const matriz = this.paraPlano.clone().multiply(m.matrix);
    const saida: { cor: string; pontos: number[][] }[] = [];
    const p = new Vector3();
    for (let i = 0; i + 3 < position!.count; i += 4) {
      if (imagem && uv && uv.getX(i) !== uv.getX(i + 1)) continue;
      const pontos = [0, 1, 2, 3].map((k) => {
        p.fromBufferAttribute(position!, i + k).applyMatrix4(matriz);
        return [(p.x - this.canto.x) * this.escala, (this.canto.y - p.y) * this.escala];
      });
      saida.push({ cor: imagem && uv ? corEm(imagem, uv.getX(i), uv.getY(i)) : `#${(m.material as unknown as { color: Color }).color.getHexString()}`, pontos });
    }
    return saida;
  }
}

const cores = new WeakMap<Tela, string>();
function corEm(imagem: Tela, u: number, v: number): string {
  let cor = cores.get(imagem);
  if (!cor) {
    const [r, g, b] = imagem.getContext('2d')!.getImageData(Math.floor(u * imagem.width), Math.floor((1 - v) * imagem.height), 1, 1).data;
    cores.set(imagem, (cor = `rgb(${r}, ${g}, ${b})`));
  }
  return cor;
}
