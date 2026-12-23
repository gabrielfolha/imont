import type { FichaCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import { contorno, pontas } from '../fisica/forma';
import { limitar, rumoDe } from '../fisica/matematica';
import type { Partida } from '../jogo/partida';
import type { Vaga } from '../mapa/missoes';
import type { Objeto } from '../mapa/objetos';
import { el } from './dom';
import { type Planta, type Ponto, type TipoArea, retangulo } from './planta';

const [LARGURA, ALTURA] = [236, 190];
/** Onde fica o carro: abaixo do meio, sobra mapa para a frente. */
const [CX, CY] = [LARGURA / 2, ALTURA * 0.6];
/** Pontos de tela por metro, perto e longe da vaga. */
const [PERTO, LONGE] = [11.5, 6];

const CORES: Record<TipoArea, string> = { calcada: '#6d6a64', rua: '#33393d', piso: '#454b4f', guia: '#a5a199', amarela: '#b98f2a', branca: '#b9b9b2' };
const FUNDO = '#22282b';
const [AMARELO, VERDE] = ['#f4b223', '#4fd37a'];

function poligono(c: CanvasRenderingContext2D, pontos: readonly Ponto[], fechar = true): void {
  c.beginPath();
  pontos.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
  if (fechar) c.closePath();
}

const cantosDe = (v: Vaga): Ponto[] => retangulo(v.x0, v.x1, v.z0, v.z1);
const meioDe = (p: readonly Ponto[]): Ponto => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

/** Leva um contorno do espaço do carro para o mapa. */
const noMapa = (pontos: readonly Ponto[], x: number, z: number, rumo: number): Ponto[] => {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  return pontos.map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
};

/** O que não se mexe, desenhado uma vez só numa imagem que depois só gira. */
function desenharFundo(planta: Planta, objetos: readonly Objeto[]): { tela: HTMLCanvasElement; x0: number; z0: number; l: number; c: number } {
  const xs = planta.flatMap((a) => a.pontos.map((p) => p[0]));
  const zs = planta.flatMap((a) => a.pontos.map((p) => p[1]));
  const [x0, z0] = [Math.min(...xs) - 1, Math.min(...zs) - 1];
  const [l, c] = [Math.max(...xs) + 1 - x0, Math.max(...zs) + 1 - z0];
  // nítido de perto, sem passar de uns 3 milhões de pontos num mapa grande
  const escala = Math.min(16, Math.sqrt(3e6 / (l * c)));
  const tela = el('canvas');
  tela.width = Math.ceil(l * escala);
  tela.height = Math.ceil(c * escala);
  const g = tela.getContext('2d')!;
  g.setTransform(escala, 0, 0, escala, -x0 * escala, -z0 * escala);
  for (const a of planta) {
    g.fillStyle = CORES[a.tipo];
    poligono(g, a.pontos);
    g.fill();
  }
  for (const o of objetos) {
    const [x, , z] = o.pos;
    if (o.forma.tipo === 'caixa') {
      const [mx, , mz] = o.forma.meia;
      g.fillStyle = o.nome === 'pilar' ? AMARELO : '#c9c4b8';
      poligono(g, noMapa(retangulo(-mx, mx, -mz, mz), x, z, rumoDe(o.rot)));
      g.fill();
    } else if (o.forma.tipo === 'cilindro') {
      const arvore = o.nome === 'arvore';
      if (arvore) {
        g.fillStyle = 'rgba(96, 148, 82, 0.55)';
        g.beginPath();
        g.arc(x, z, 1.25, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = arvore ? '#3f5f38' : '#e2ded4';
      g.beginPath();
      g.arc(x, z, Math.max(0.2, o.forma.raio), 0, Math.PI * 2);
      g.fill();
    }
  }
  return { tela, x0, z0, l, c };
}

/** Mapa que gira com o carro: o alto do quadro é sempre a frente dele. */
export class Minimapa {
  private readonly tela = el('canvas');
  readonly raiz = el('div', { class: 'minimapa', 'aria-hidden': 'true' }, this.tela);
  private readonly g = this.tela.getContext('2d')!;
  private readonly fundo;
  private readonly parados: { pontos: Ponto[]; cor: string }[] = [];
  private readonly carro: Ponto[];
  private readonly vidro: Ponto[];
  private densidade = 0;
  private escala = PERTO;
  private antes = '';

  constructor(planta: Planta, objetos: readonly Objeto[], ficha: FichaCarro) {
    this.fundo = desenharFundo(planta, objetos);
    for (const o of objetos) {
      if (o.forma.tipo === 'carro') this.parados.push({ pontos: noMapa(contorno(o.forma.ficha), o.pos[0], o.pos[2], rumoDe(o.rot)), cor: o.forma.cor });
    }
    this.carro = contorno(ficha);
    const { frente } = pontas(ficha);
    const m = ficha.largura / 2;
    this.vidro = [[m * 0.82, frente - 1.05], [-m * 0.82, frente - 1.05], [-m * 0.68, frente - 1.75], [m * 0.68, frente - 1.75]];
  }

  atualizar(p: Partida, foto: FotoCarro, dt: number): void {
    const [x, , z] = foto.pos;
    const rumo = rumoDe(foto.rot);
    const vaga = cantosDe(p.missao.vaga);
    const naFaixa = p.missao.parada && p.parada !== null && p.parada < 1;
    const alvo = meioDe(naFaixa ? cantosDe(p.missao.parada!.vaga) : vaga);
    const longe = limitar((Math.hypot(alvo[0] - x, alvo[1] - z) - 7) / 16, 0, 1);
    const querida = PERTO + (LONGE - PERTO) * longe;
    this.escala = dt > 0 ? this.escala + (querida - this.escala) * (1 - Math.exp(-dt / 0.5)) : querida;
    const etapa = p.instrucao.total - p.instrucao.etapa;
    const agora = [p.indice, etapa, p.certo, naFaixa, devicePixelRatio, x.toFixed(2), z.toFixed(2), rumo.toFixed(3), this.escala.toFixed(2)].join();
    if (agora === this.antes) return;
    this.antes = agora;
    this.limpar();
    const g = this.g;
    const e = this.escala * this.densidade;
    const [s, c] = [Math.sin(rumo) * e, Math.cos(rumo) * e];
    const [ox, oy] = [CX * this.densidade, CY * this.densidade];
    // na tela, o lado esquerdo do carro (+X) fica à esquerda e a frente fica para cima
    g.setTransform(-c, -s, s, -c, ox + x * c - z * s, oy + x * s + z * c);
    const f = this.fundo;
    g.drawImage(f.tela, f.x0, f.z0, f.l, f.c);

    if (naFaixa) this.alvo(cantosDe(p.missao.parada!.vaga), AMARELO, 0.35);
    this.alvo(vaga, p.certo ? VERDE : AMARELO, naFaixa ? 0.12 : 0.35);
    this.caminho(p, x, z, etapa, alvo);
    g.lineWidth = 1 / this.escala;
    g.strokeStyle = 'rgba(10, 12, 13, 0.75)';
    for (const o of this.parados) {
      g.fillStyle = o.cor;
      poligono(g, o.pontos);
      g.fill();
      g.stroke();
    }
    g.fillStyle = '#f3f0ea';
    poligono(g, noMapa(this.carro, x, z, rumo));
    g.fill();
    g.stroke();
    g.fillStyle = '#22282b';
    poligono(g, noMapa(this.vidro, x, z, rumo));
    g.fill();
    if (!p.encaixe.perto) this.placa(alvo, x, z, rumo);
  }

  private limpar(): void {
    const d = Math.min(2, devicePixelRatio);
    if (d !== this.densidade) {
      this.densidade = d;
      this.tela.width = LARGURA * d;
      this.tela.height = ALTURA * d;
    }
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.fillStyle = FUNDO;
    this.g.fillRect(0, 0, this.tela.width, this.tela.height);
  }

  private alvo(cantos: Ponto[], cor: string, cheio: number): void {
    const { g } = this;
    poligono(g, cantos);
    g.globalAlpha = cheio;
    g.fillStyle = g.strokeStyle = cor;
    g.fill();
    g.globalAlpha = Math.min(1, cheio * 3);
    g.lineWidth = 2 / this.escala;
    g.stroke();
    g.globalAlpha = 1;
  }

  /** Linha cheia até onde parar, tracejada na ré. */
  private caminho(p: Partida, x: number, z: number, etapa: number, alvo: Ponto): void {
    if (p.certo || p.resultado) return;
    const { g } = this;
    const { pare, caminho } = p.manobra;
    g.strokeStyle = AMARELO;
    g.lineWidth = 2.4 / this.escala;
    g.lineJoin = g.lineCap = 'round';
    if (etapa >= 3) {
      const pontos: Ponto[] = [[x, z]];
      if (etapa > 3) pontos.push(alvo);
      pontos.push([pare.x, pare.z]);
      poligono(g, pontos, false);
      g.stroke();
    }
    if (etapa > 3) return;
    g.setLineDash([4 / this.escala, 5 / this.escala]);
    poligono(g, caminho, false);
    g.stroke();
    g.setLineDash([]);
  }

  /** O "P" em cima da vaga; se ela não cabe no quadro, encosta na borda do lado certo. */
  private placa([ax, az]: Ponto, x: number, z: number, rumo: number): void {
    const { g, densidade: d } = this;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const [dx, dz] = [ax - x, az - z];
    const margem = 15;
    let px = -(dx * c - dz * s) * this.escala;
    let py = -(dx * s + dz * c) * this.escala;
    const k = Math.min(1, (LARGURA / 2 - margem) / Math.max(1e-6, Math.abs(px)), (py < 0 ? CY - margem : ALTURA - CY - margem) / Math.max(1e-6, Math.abs(py)));
    px = px * k + CX;
    py = py * k + CY;
    g.setTransform(d, 0, 0, d, px * d, py * d);
    g.fillStyle = AMARELO;
    g.strokeStyle = 'rgba(17, 20, 22, 0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(-9, -9, 18, 18, 4);
    g.stroke();
    g.fill();
    g.fillStyle = '#17140c';
    g.font = '800 13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('P', 0, 0.5);
  }
}
