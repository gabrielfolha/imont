import type { FichaCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import { contorno, pontas } from '../fisica/forma';
import { type V3, limitar, rumoDe } from '../fisica/matematica';
import { contornoDe, noMapa } from '../jogo/arredores';
import type { Partida } from '../jogo/partida';
import { type Ponto, cantosDaVaga, meioDaVaga } from '../jogo/via';
import type { Objeto } from '../mapa/objetos';
import { el } from './dom';
import { COR, type Fundo, Quadrinho, tracar } from './fundo';

const [LARGURA, ALTURA] = [236, 190];
/** Onde fica o carro: abaixo do meio, sobra mapa para a frente. */
const [CX, CY] = [LARGURA / 2, ALTURA * 0.6];
/** Pontos de tela por metro, perto e longe da vaga. */
const [PERTO, LONGE] = [11.5, 6];

/** Vidro da frente, para se ver para onde o carro aponta. */
export function vidro(f: FichaCarro): Ponto[] {
  const { frente } = pontas(f);
  const m = f.largura / 2;
  return [[m * 0.82, frente - 1.05], [-m * 0.82, frente - 1.05], [-m * 0.68, frente - 1.75], [m * 0.68, frente - 1.75]];
}

/** Mapa que gira com o carro: o alto do quadro é sempre a frente dele. */
export class Minimapa {
  private readonly q = new Quadrinho(LARGURA, ALTURA);
  readonly raiz = el('div', { class: 'minimapa', 'aria-hidden': 'true' }, this.q.tela);
  /** O contorno de cada carro parado, refeito só quando ele sai do lugar. */
  private readonly parados = new Map<Objeto, { pos: V3; pontos: Ponto[] }>();
  private readonly carro: Ponto[];
  private readonly vidro: Ponto[];
  /** Desenha o trajeto da manobra. */
  trajeto = false;
  private escala = PERTO;
  private antes = '';

  constructor(private readonly fundo: Fundo, ficha: FichaCarro) {
    this.carro = contorno(ficha);
    this.vidro = vidro(ficha);
  }

  atualizar(p: Partida, foto: FotoCarro, dt: number): void {
    const [x, , z] = foto.pos;
    const rumo = rumoDe(foto.rot);
    const naFaixa = p.missao.parada && p.parada !== null && p.parada < 1;
    const alvo = meioDaVaga(naFaixa ? p.missao.parada!.vaga : p.missao.vaga);
    const longe = limitar((Math.hypot(alvo[0] - x, alvo[1] - z) - 7) / 16, 0, 1);
    const querida = PERTO + (LONGE - PERTO) * longe;
    this.escala = dt > 0 ? this.escala + (querida - this.escala) * (1 - Math.exp(-dt / 0.5)) : querida;
    const etapa = this.trajeto ? p.instrucao.total - p.instrucao.etapa : 0;
    const agora = [p.frota.versao, this.trajeto, p.indice, etapa, p.certo, naFaixa, devicePixelRatio, x.toFixed(2), z.toFixed(2), rumo.toFixed(3), this.escala.toFixed(2)].join();
    if (agora === this.antes) return;
    this.antes = agora;
    this.q.limpar();
    this.q.noCarro(CX, CY, this.escala, x, z, rumo);
    this.fundo.pintar(this.q.g);
    if (naFaixa) this.alvo(cantosDaVaga(p.missao.parada!.vaga), COR.amarelo, 0.35);
    this.alvo(cantosDaVaga(p.missao.vaga), p.certo ? COR.verde : COR.amarelo, naFaixa ? 0.12 : 0.35);
    if (this.trajeto) this.caminho(p, x, z, etapa, alvo);
    for (const o of p.obstaculos) if (o.forma.tipo === 'carro') this.forma(this.contorno(o), o.forma.cor);
    this.forma(noMapa(this.carro, x, z, rumo), COR.claro);
    this.forma(noMapa(this.vidro, x, z, rumo), COR.fundo);
    if (!p.encaixe.perto) this.placa(alvo, x, z, rumo);
  }

  private contorno(o: Objeto): Ponto[] {
    const antes = this.parados.get(o);
    if (antes?.pos === o.pos) return antes.pontos;
    const pontos = contornoDe(o);
    this.parados.set(o, { pos: o.pos, pontos });
    return pontos;
  }

  private forma(pontos: Ponto[], cor: string): void {
    const { g } = this.q;
    g.lineWidth = 1 / this.escala;
    g.strokeStyle = COR.contorno;
    g.fillStyle = cor;
    tracar(g, pontos);
    g.fill();
    g.stroke();
  }

  private alvo(cantos: Ponto[], cor: string, cheio: number): void {
    const { g } = this.q;
    tracar(g, cantos);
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
    const { g } = this.q;
    const { via, pare, caminho } = p.manobra;
    g.strokeStyle = COR.amarelo;
    g.lineWidth = 2.4 / this.escala;
    g.lineJoin = g.lineCap = 'round';
    if (etapa >= 3) {
      const pontos: Ponto[] = [[x, z]];
      if (etapa > 3) pontos.push(alvo);
      pontos.push(via.noMapa(pare.x, pare.z));
      tracar(g, pontos, false);
      g.stroke();
    }
    if (etapa > 3) return;
    g.setLineDash([4 / this.escala, 5 / this.escala]);
    tracar(g, caminho, false);
    g.stroke();
    g.setLineDash([]);
  }

  /** O "P" em cima da vaga; se ela não cabe no quadro, encosta na borda do lado certo. */
  private placa([ax, az]: Ponto, x: number, z: number, rumo: number): void {
    const { g } = this.q;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const [dx, dz] = [ax - x, az - z];
    const margem = 15;
    const px = -(dx * c - dz * s) * this.escala;
    const py = -(dx * s + dz * c) * this.escala;
    const k = Math.min(1, (LARGURA / 2 - margem) / Math.max(1e-6, Math.abs(px)), (py < 0 ? CY - margem : ALTURA - CY - margem) / Math.max(1e-6, Math.abs(py)));
    this.q.naTela(px * k + CX, py * k + CY);
    g.fillStyle = COR.amarelo;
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
