import { BufferGeometry, CanvasTexture, Float32BufferAttribute, type Matrix4, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import { JANELA, desenharPlaca } from '../carros/comum/materiais';

/** A folha em que todas são escritas: 4 colunas de 32 linhas, cada placa em 256 x 64. */
const [COLUNAS, LINHAS, L, A] = [4, 32, 256, 64];

/** Placas dos carros parados, todas num desenho só. A folha é uma para o jogo inteiro e só escreve o que ainda não tem. */
class Folha {
  private readonly celulas = new Map<string, number>();
  private readonly g: CanvasRenderingContext2D;
  private readonly textura: CanvasTexture;
  readonly material: MeshStandardMaterial;

  constructor() {
    const tela = document.createElement('canvas');
    tela.width = COLUNAS * L;
    tela.height = LINHAS * A;
    this.g = tela.getContext('2d')!;
    this.textura = new CanvasTexture(tela);
    this.textura.colorSpace = SRGBColorSpace;
    this.textura.anisotropy = 8;
    this.material = new MeshStandardMaterial({ name: 'placas dos parados', map: this.textura, roughness: 0.55 });
  }

  /** Reserva lugar para estes textos. Cheia, a folha começa de novo. */
  escrever(textos: readonly string[]): void {
    const novos = [...new Set(textos)].filter((t) => !this.celulas.has(t));
    if (novos.length === 0) return;
    if (this.celulas.size + novos.length > COLUNAS * LINHAS) {
      this.celulas.clear();
      return this.escrever(textos);
    }
    for (const t of novos) {
      const n = this.celulas.size;
      this.celulas.set(t, n);
      this.g.setTransform(0.5, 0, 0, 0.5, (n % COLUNAS) * L, Math.floor(n / COLUNAS) * A);
      desenharPlaca(this.g, t);
    }
    this.textura.needsUpdate = true;
  }

  /** Leva um ponto da janela do atlas dos carros para o lugar deste texto na folha. */
  uv(texto: string, u: number, v: number): [number, number] {
    const n = this.celulas.get(texto)!;
    const [u0, v0, u1, v1] = JANELA.placa;
    const [a, b] = [(u - u0) / (u1 - u0), (v - v0) / (v1 - v0)];
    return [((n % COLUNAS) + a) / COLUNAS, 1 - (Math.floor(n / COLUNAS) + 1 - b) / LINHAS];
  }
}

let folha: Folha | null = null;

export interface PlacaParada {
  /** As duas placas do modelo, com o UV da janela do atlas dos carros. */
  geometria: BufferGeometry;
  lugar: Matrix4;
  texto: string;
}

/** Refaz os pontos da placa que começa no vértice `de`, para onde o carro está agora. */
export function moverPlaca(malha: Mesh, de: number, { geometria, lugar }: PlacaParada): void {
  const { position, normal } = geometria.attributes;
  const { position: pontos, normal: normais } = malha.geometry.attributes;
  const q = new Vector3();
  geometria.index!.array.forEach((i, k) => {
    q.fromBufferAttribute(position!, i).applyMatrix4(lugar);
    pontos!.setXYZ(de + k, q.x, q.y, q.z);
    q.fromBufferAttribute(normal!, i).transformDirection(lugar);
    normais!.setXYZ(de + k, q.x, q.y, q.z);
  });
  pontos!.needsUpdate = normais!.needsUpdate = true;
}

/** Uma malha com as placas de todos estes carros. Sem navegador não há onde escrever, e não há malha. */
export function criarPlacas(lista: readonly PlacaParada[]): Mesh | null {
  if (lista.length === 0 || typeof document === 'undefined') return null;
  folha ??= new Folha();
  folha.escrever(lista.map((p) => p.texto));
  const [pontos, normais, uvs]: [number[], number[], number[]] = [[], [], []];
  const q = new Vector3();
  for (const { geometria, lugar, texto } of lista) {
    const { position, normal, uv } = geometria.attributes;
    for (const i of geometria.index!.array) {
      pontos.push(...q.fromBufferAttribute(position!, i).applyMatrix4(lugar).toArray());
      normais.push(...q.fromBufferAttribute(normal!, i).transformDirection(lugar).toArray());
      uvs.push(...folha.uv(texto, uv!.getX(i), uv!.getY(i)));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pontos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normais, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  const m = new Mesh(g, folha.material);
  m.receiveShadow = true;
  // os carros andam: a caixa em volta de todos não vale por muito tempo
  m.frustumCulled = false;
  return m;
}
