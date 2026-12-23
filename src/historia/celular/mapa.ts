import type { Predio } from '../../real/formato';
import { type Marca, porMarca } from '../../real/minimapa-real';
import { el } from '../../tela/dom';
import { COR, Quadrinho } from '../../tela/fundo';
import type { CidadeDaHistoria } from '../lugares';
import type { Pose } from '../../mapa/vaga';
import type { TipoMarco } from '../tipos';

const [LARGURA, ALTURA] = [292, 214];
/** Pontos de tela por metro: passeando, e até onde o mapa se afasta para o destino caber. */
const [PASSEANDO, LONGE, PERTO] = [0.62, 0.24, 1.1];
/** Destino, carro e nomes não encostam na borda. */
const MARGEM = 34;

const ROTULOS: Record<TipoMarco, string> = {
  mercado: 'Mercado', posto: 'Posto', padaria: 'Padaria', farmacia: 'Farmácia', lavagem: 'Lava-carro', borracharia: 'Borracharia', confeitaria: 'Confeitaria',
  restaurante: 'Restaurante', banco: 'Banco', escola: 'Escola', hospital: 'Pronto-socorro', salao: 'Salão',
};

export interface NoMapa {
  jogador: Pose;
  aPe: boolean;
  /** O carro dele, quando não está dentro. */
  carro: Pose | null;
  outros: readonly Pose[];
  gente: readonly { x: number; z: number; cor: string; letra: string }[];
  destinos: readonly { x: number; z: number }[];
  rota: readonly { x: number; z: number }[];
  /** Casa e trabalho. */
  marcas: readonly Marca[];
}

interface Nome {
  texto: string;
  x: number;
  z: number;
  giro: number;
}

/** O mapa do celular: norte para cima, as ruas de verdade, o carro e onde a história está esperando. Mostra o caminho, não manda. */
export class MapaDoCelular {
  private readonly q = new Quadrinho(LARGURA, ALTURA);
  readonly raiz = el('div', { class: 'mapaCelular' }, this.q.tela, el('small', {}, '© colaboradores do OpenStreetMap'));
  private readonly ruas: { meia: number; caminho: Path2D }[];
  private readonly predios = new Path2D();
  private readonly nomes: Nome[] = [];
  private escala = PASSEANDO;
  private centro: { x: number; z: number } | null = null;

  constructor(private readonly cidade: CidadeDaHistoria, predios: readonly Predio[]) {
    const { ruas } = cidade;
    const porLargura = new Map<number, Path2D>();
    const melhores = new Map<string, Nome & { tamanho: number }>();
    ruas.pecas.forEach((_, i) => {
      const via = ruas.via(i);
      const meia = Math.round(via.g * 2) / 2;
      let c = porLargura.get(meia);
      if (!c) porLargura.set(meia, (c = new Path2D()));
      via.estacoes.forEach((e, k) => (k ? c.lineTo(e.x, e.z) : c.moveTo(e.x, e.z)));
      const [a, b] = [via.estacoes[0]!, via.estacoes.at(-1)!];
      const tamanho = Math.hypot(b.x - a.x, b.z - a.z);
      if (!via.nome || tamanho < 50 || (melhores.get(via.nome)?.tamanho ?? 0) >= tamanho) return;
      let giro = Math.atan2(b.z - a.z, b.x - a.x);
      if (Math.abs(giro) > Math.PI / 2) giro -= Math.sign(giro) * Math.PI;
      melhores.set(via.nome, { texto: via.nome.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. '), x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, giro, tamanho });
    });
    this.ruas = [...porLargura].map(([meia, caminho]) => ({ meia, caminho }));
    this.nomes = [...melhores.values()];
    for (const p of predios) {
      p.contorno.forEach(([x, z], k) => (k ? this.predios.lineTo(x, z) : this.predios.moveTo(x, z)));
      this.predios.closePath();
    }
  }

  private enquadrar({ jogador, destinos }: NoMapa, dt: number): void {
    const xs = [jogador.x, ...destinos.map((d) => d.x)];
    const zs = [jogador.z, ...destinos.map((d) => d.z)];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const cabe = Math.min((LARGURA - MARGEM * 2) / Math.max(1, x1 - x0), (ALTURA - MARGEM * 2) / Math.max(1, z1 - z0));
    const escala = destinos.length ? Math.min(PERTO, Math.max(LONGE, cabe)) : PASSEANDO;
    // se nem de longe cabem os dois, quem manda é o carro
    const [cx, cz] = cabe < LONGE ? [jogador.x, jogador.z] : [(x0 + x1) / 2, (z0 + z1) / 2];
    const u = this.centro ? 1 - Math.exp(-dt / 0.35) : 1;
    this.centro ??= { x: cx, z: cz };
    this.centro.x += (cx - this.centro.x) * u;
    this.centro.z += (cz - this.centro.z) * u;
    this.escala += (escala - this.escala) * u;
  }

  desenhar(m: NoMapa, dt: number): void {
    this.enquadrar(m, dt);
    const { q, escala, centro } = this;
    const { g } = q;
    q.limpar();
    // virado meia volta, o mapa fica com o leste à direita e o norte em cima
    q.noCarro(LARGURA / 2, ALTURA / 2, escala, centro!.x, centro!.z, Math.PI);
    g.fillStyle = '#2d3438';
    g.fill(this.predios);
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#59646b';
    for (const { meia, caminho } of this.ruas) {
      g.lineWidth = Math.max(meia * 2, 3 / escala);
      g.stroke(caminho);
    }
    if (m.rota.length > 1) {
      g.beginPath();
      m.rota.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
      g.strokeStyle = COR.amarelo;
      g.lineWidth = 4 / escala;
      g.stroke();
    }
    q.naTela();
    this.escreverRuas();
    this.porMarcos(m.marcas);
    for (const { tipo, x, z } of m.marcas) porMarca(g, tipo, ...this.naTela({ x, z }));
    for (const c of m.outros) this.carrinho(c, '#c9c4b8', 0.85);
    if (m.carro) this.carrinho(m.carro, COR.claro, 1);
    for (const p of m.gente) this.bolinha(p, p.cor, p.letra);
    for (const d of m.destinos) this.alfinete(d);
    if (m.aPe) this.bolinha(m.jogador, COR.claro, '');
    else this.seta(m.jogador);
  }

  private naTela(p: { x: number; z: number }): [number, number] {
    return [LARGURA / 2 + (p.x - this.centro!.x) * this.escala, ALTURA / 2 + (p.z - this.centro!.z) * this.escala];
  }

  private texto(t: string, x: number, y: number, cor: string): void {
    const { g } = this.q;
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(20, 24, 26, 0.85)';
    g.strokeText(t, x, y);
    g.fillStyle = cor;
    g.fillText(t, x, y);
  }

  private escreverRuas(): void {
    const { g } = this.q;
    g.font = '500 9.5px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const usados: [number, number][] = [];
    for (const n of this.nomes) {
      const [x, y] = this.naTela(n);
      // dois nomes em cima um do outro não se leem
      if (x < 20 || x > LARGURA - 20 || y < 14 || y > ALTURA - 14 || usados.some(([a, b]) => Math.abs(a - x) < 60 && Math.abs(b - y) < 26)) continue;
      usados.push([x, y]);
      g.save();
      g.translate(x, y);
      g.rotate(n.giro);
      this.texto(n.texto, 0, 0, '#c2c7c9');
      g.restore();
    }
  }

  private porMarcos(marcas: readonly Marca[]): void {
    const { g } = this.q;
    g.font = '600 10px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const escritos: { x: number; ate: number; y: number }[] = [];
    for (const m of this.cidade.marcos) {
      // o trabalho já tem o desenho dele
      if (marcas.some((o) => Math.hypot(o.x - m.x, o.z - m.z) < 25)) continue;
      const [x, y] = this.naTela(m);
      if (x < -10 || x > LARGURA + 10 || y < 0 || y > ALTURA) continue;
      g.fillStyle = '#8fd0c4';
      g.beginPath();
      g.arc(x, y, 3.2, 0, Math.PI * 2);
      g.fill();
      if (this.escala <= 0.34) continue;
      // perto da borda direita o nome vai para o outro lado do ponto
      const nome = ROTULOS[m.tipo];
      const longo = g.measureText(nome).width;
      const em = x + 8 + longo > LARGURA ? x - 6 - longo : x + 6;
      if (escritos.some((e) => Math.abs(e.y - y) < 12 && em < e.ate && em + longo > e.x)) continue;
      escritos.push({ x: em, ate: em + longo + 4, y });
      this.texto(nome, em, y, '#a9dcd2');
    }
  }

  private bolinha(p: { x: number; z: number }, cor: string, letra: string): void {
    const { g } = this.q;
    const [x, y] = this.naTela(p);
    g.beginPath();
    g.arc(x, y, letra ? 7.5 : 5, 0, Math.PI * 2);
    g.fillStyle = cor;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = COR.contorno;
    g.stroke();
    if (!letra) return;
    g.font = '700 9.5px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#15181a';
    g.fillText(letra, x, y + 0.5);
  }

  private alfinete(p: { x: number; z: number }): void {
    const { g } = this.q;
    const [x, y] = this.naTela(p);
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x - 4, y - 7, x - 7.5, y - 9.5, x - 7.5, y - 14);
    g.arc(x, y - 14, 7.5, Math.PI, 0);
    g.bezierCurveTo(x + 7.5, y - 9.5, x + 4, y - 7, x, y);
    g.fillStyle = COR.amarelo;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = COR.contorno;
    g.stroke();
    g.beginPath();
    g.arc(x, y - 14, 2.8, 0, Math.PI * 2);
    g.fillStyle = '#17140c';
    g.fill();
  }

  private carrinho(p: Pose, cor: string, tamanho: number): void {
    const { g } = this.q;
    const [x, y] = this.naTela(p);
    g.save();
    g.translate(x, y);
    g.rotate(-p.rumo);
    g.fillStyle = cor;
    g.strokeStyle = COR.contorno;
    g.lineWidth = 1;
    const [l, c] = [5 * tamanho, 10 * tamanho];
    g.beginPath();
    g.roundRect(-l / 2, -c / 2, l, c, 1.6);
    g.fill();
    g.stroke();
    g.restore();
  }

  /** Para onde o carro aponta: rumo 0 é o sul, embaixo. */
  private seta(p: Pose): void {
    const { g } = this.q;
    const [x, y] = this.naTela(p);
    g.save();
    g.translate(x, y);
    g.rotate(-p.rumo);
    g.beginPath();
    g.moveTo(0, 9);
    g.lineTo(6.5, -7);
    g.lineTo(0, -3.5);
    g.lineTo(-6.5, -7);
    g.closePath();
    g.fillStyle = COR.claro;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = COR.contorno;
    g.stroke();
    g.restore();
  }
}
