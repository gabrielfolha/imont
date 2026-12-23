import type { FichaCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import { contorno, pontas } from '../fisica/forma';
import { rumoDe } from '../fisica/matematica';
import { type Arredores, LADOS, type Lado, Sonda, noMapa } from '../jogo/arredores';
import type { Partida } from '../jogo/partida';
import { type Ponto, cantosDaVaga } from '../jogo/via';
import { el } from './dom';
import { COR, type Fundo, Quadrinho, tracar } from './fundo';
import { vidro } from './minimapa';

const [LARGURA, ALTURA] = [188, 236];
const [CX, CY] = [LARGURA / 2, ALTURA / 2];
const ESCALA = 25;
/** Vão que ainda não merece número. */
const FOLGADO = 2;

/** Onde fica o número de cada lado, em pontos de tela. */
const ONDE: Record<Lado, [number, number]> = { frente: [CX, 16], tras: [CX, ALTURA - 15], esquerda: [27, CY - 9], direita: [LARGURA - 27, CY - 9] };

export const corDoVao = (m: number): string => (m < 0.3 ? COR.vermelho : m < 0.8 ? COR.amarelo : COR.verde);
const medida = (m: number): string => (m < 0.995 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1).replace('.', ',')} m`);

/** O carro visto de cima: para onde as rodas apontam, por onde ele vai passar e quanto sobra de cada lado. */
export class VisaoPneus {
  private readonly q = new Quadrinho(LARGURA, ALTURA);
  readonly raiz = el('div', { class: 'pneus', 'aria-hidden': 'true' }, this.q.tela);
  readonly sonda: Sonda;
  arredores: Arredores | null = null;
  private readonly corpo: Ponto[];
  private readonly vidro: Ponto[];
  private readonly rodas: { x: number; z: number }[];
  private antes = '';
  private vez = 0;

  constructor(private readonly fundo: Fundo, p: Partida, private readonly ficha: FichaCarro, chao: (x: number, z: number) => number) {
    this.sonda = new Sonda(p.obstaculos, ficha, chao);
    this.corpo = contorno(ficha);
    this.vidro = vidro(ficha);
    const [d, t, e] = [ficha.bitolaDianteira / 2, ficha.bitolaTraseira / 2, ficha.entreEixos / 2];
    this.rodas = [{ x: d, z: e }, { x: -d, z: e }, { x: t, z: -e }, { x: -t, z: -e }];
  }

  /** `volante` de -1 (direita) a 1 (esquerda). */
  atualizar(p: Partida, foto: FotoCarro, volante: number): void {
    // meia taxa de quadros basta para os números e poupa conta
    if (this.vez++ % 2 && this.arredores) return;
    const [x, , z] = foto.pos;
    const rumo = rumoDe(foto.rot);
    const re = p.cambio.marcha === 'R';
    const agora = [p.indice, p.certo, re, devicePixelRatio, x.toFixed(3), z.toFixed(3), rumo.toFixed(3), volante.toFixed(3)].join();
    if (agora === this.antes) return;
    this.antes = agora;
    const a = (this.arredores = this.sonda.medir(foto));
    const { q } = this;
    const { g } = q;
    q.limpar();
    q.noCarro(CX, CY, ESCALA, x, z, rumo);
    g.globalAlpha = 0.75;
    this.fundo.pintar(g);
    g.globalAlpha = 1;
    g.strokeStyle = p.certo ? COR.verde : COR.claro;
    g.lineWidth = 2 / ESCALA;
    tracar(g, cantosDaVaga(p.missao.vaga));
    g.stroke();
    for (const { pontos, objeto } of a.objetos) {
      if (objeto.forma.tipo !== 'carro') continue;
      g.fillStyle = objeto.forma.cor;
      tracar(g, noMapa(pontos, x, z, rumo));
      g.fill();
    }
    q.noCarro(CX, CY, ESCALA);
    this.rastro(a, re ? 1 : -1, volante, false);
    this.rastro(a, re ? -1 : 1, volante, true);
    this.carro(foto);
    this.numeros(a);
  }

  /** Por onde passam as rodas de trás (ré) ou da frente, e o canto de fora da frente, que é o que raspa. */
  private rastro(a: Arredores, sentido: 1 | -1, volante: number, vale: boolean): void {
    const { sonda, ficha } = this;
    const { g } = this.q;
    const { frente } = pontas(ficha);
    const bate = vale ? sonda.ateBater(a, sentido, volante) : null;
    const ate = vale ? 2.4 : 1.1;
    const linha = (p: Ponto, de: number, fim: number, cor: string) => {
      const pontos: Ponto[] = [];
      for (let i = 0; i <= 12; i++) pontos.push(sonda.levar(sonda.pose((de + ((fim - de) * i) / 12) * sentido, volante), p));
      g.strokeStyle = cor;
      tracar(g, pontos, false);
      g.stroke();
    };
    const pneu = (sentido < 0 ? ficha.bitolaTraseira : ficha.bitolaDianteira) / 2;
    const eixo = ((sentido < 0 ? -1 : 1) * ficha.entreEixos) / 2;
    const livre = Math.min(ate, bate ?? ate);
    g.lineCap = 'round';
    g.lineWidth = (vale ? 3 : 1.5) / ESCALA;
    g.globalAlpha = vale ? 1 : 0.35;
    for (const s of [1, -1]) {
      linha([s * pneu, eixo], 0, livre, COR.amarelo);
      if (livre < ate) linha([s * pneu, eixo], livre, ate, COR.vermelho);
    }
    if (vale && Math.abs(volante) > 0.05) {
      g.lineWidth = 1.5 / ESCALA;
      g.setLineDash([3 / ESCALA, 4 / ESCALA]);
      linha([(-Math.sign(volante) * ficha.largura) / 2, frente - 0.1], 0, livre, COR.claro);
      g.setLineDash([]);
    }
    if (bate !== null && bate < ate) {
      const pose = sonda.pose(bate * sentido, volante);
      g.strokeStyle = COR.vermelho;
      g.lineWidth = 1.5 / ESCALA;
      tracar(g, this.corpo.map((p) => sonda.levar(pose, p)));
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  private carro(foto: FotoCarro): void {
    const { g } = this.q;
    const { raioRoda, larguraPneu } = this.ficha;
    g.fillStyle = 'rgba(243, 240, 234, 0.9)';
    g.strokeStyle = COR.contorno;
    g.lineWidth = 1 / ESCALA;
    tracar(g, this.corpo);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(34, 40, 43, 0.9)';
    tracar(g, this.vidro);
    g.fill();
    this.rodas.forEach(({ x, z }, i) => {
      const [m, r] = [larguraPneu / 2 + 0.03, raioRoda + 0.03];
      tracar(g, noMapa([[-m, -r], [m, -r], [m, r], [-m, r]], x, z, i < 2 ? foto.rodas[i]!.esterco : 0));
      g.fillStyle = i < 2 ? COR.amarelo : '#14171a';
      g.fill();
      g.stroke();
    });
  }

  private numeros(a: Arredores): void {
    const { g } = this.q;
    for (const l of LADOS) {
      const v = a.vaos[l];
      if (!v || v.distancia > FOLGADO) continue;
      g.strokeStyle = corDoVao(v.distancia);
      g.lineWidth = 2 / ESCALA;
      tracar(g, [v.carro, v.objeto], false);
      g.stroke();
    }
    this.q.naTela();
    for (const l of LADOS) {
      const v = a.vaos[l];
      if (v && v.distancia <= FOLGADO) this.etiqueta(ONDE[l], medida(v.distancia), corDoVao(v.distancia));
    }
    for (const l of ['esquerda', 'direita'] as const) {
      const d = a.guia[l];
      if (d === null) continue;
      const [x, y] = ONDE[l];
      this.etiqueta([x, y + 21], `guia ${Math.round(d * 100)}`, d < 0.08 ? COR.vermelho : COR.claro);
    }
  }

  private etiqueta([x, y]: [number, number], texto: string, cor: string): void {
    const { g } = this.q;
    g.font = '650 12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const l = g.measureText(texto).width + 9;
    const cx = Math.min(LARGURA - l / 2 - 3, Math.max(l / 2 + 3, x));
    g.fillStyle = 'rgba(17, 20, 22, 0.86)';
    g.beginPath();
    g.roundRect(cx - l / 2, y - 9, l, 18, 5);
    g.fill();
    g.fillStyle = cor;
    g.fillText(texto, cx, y + 0.5);
  }
}
