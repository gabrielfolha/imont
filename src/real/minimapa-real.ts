import type { FichaCarro } from '../carros';
import type { Piso } from '../fisica/pisos';
import { contorno } from '../fisica/forma';
import { emPisoDeMarco } from '../marcos/bloco';
import type { Parada } from '../marcos/tipos';
import { noMapa } from '../jogo/arredores';
import { el } from '../tela/dom';
import type { CarroDaRua } from '../fisica/frota';
import { COR, Quadrinho, tracar } from '../tela/fundo';
import { Pena } from '../tela/pena';
import { vidro } from '../tela/minimapa';
import { type SetaDeMao, setasDaRua, tracarSeta } from '../tela/seta-de-mao';
import type { LoteNoMapa } from './lote-no-mapa';
import type { PlantaBloco, ViaNaPlanta } from './planta';

const [LARGURA, ALTURA] = [236, 190];
const [CX, CY] = [LARGURA / 2, ALTURA * 0.62];
/** Pontos de tela por metro: devagar vê-se de perto, depressa vê-se longe. */
const [PERTO, LONGE] = [3.2, 1.25];
/** Entre os carros do estacionamento, cada palmo conta. */
const NO_LOTE = 7.6;
/** Meio lado da placa do posto, em pontos, e a distância (m) em que duas bombas são do mesmo posto. */
const PLACA = 9;
const MESMO_POSTO = 30;

/** A rua mais perto de um ponto, entre as plantas carregadas. */
export function ruaEm(plantas: Iterable<PlantaBloco>, x: number, z: number): ViaNaPlanta | null {
  let melhor: ViaNaPlanta | null = null;
  let menor = 30;
  for (const p of plantas) {
    for (const v of p.vias) {
      const q = v.pontos;
      for (let k = 2; k < q.length; k += 2) {
        const [ax, az, bx, bz] = [q[k - 2]!, q[k - 1]!, q[k]!, q[k + 1]!];
        const [dx, dz] = [bx - ax, bz - az];
        const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - ax - dx * f, z - az - dz * f) - v.g;
        if (d < menor) [melhor, menor] = [v, d];
      }
    }
  }
  return melhor;
}

const PISO_DA_VIA = { asfalto: 'asfaltoGasto', paralelepipedo: 'paralelepipedo', bloquete: 'paralelepipedo', terra: 'terra' } as const satisfies Record<string, Piso>;

/**
 * Que piso há num ponto: o da rua em cima do asfalto, calçada na faixa dela e grama no resto.
 * A física pergunta por roda a cada passo, então a resposta fica guardada por quadradinho de meio metro; `limpar` quando os blocos mudam.
 */
export function criarPisoEm(plantas: () => Iterable<PlantaBloco>): { pisoEm: (x: number, z: number) => Piso; limpar(): void } {
  const guardado = new Map<number, Piso>();
  return {
    limpar: () => guardado.clear(),
    pisoEm(x, z) {
      const k = Math.round(x * 2) * 100003 + Math.round(z * 2);
      let piso = guardado.get(k);
      if (!piso) {
        piso = emPisoDeMarco(x, z) ? 'calcada' : 'grama';
        let menor = Infinity;
        for (const p of plantas()) {
          for (const v of p.vias) {
            const q = v.pontos;
            for (let i = 2; i < q.length; i += 2) {
              const [ax, az, dx, dz] = [q[i - 2]!, q[i - 1]!, q[i]! - q[i - 2]!, q[i + 1]! - q[i - 1]!];
              const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
              const d = Math.hypot(x - ax - dx * f, z - az - dz * f);
              if (d < v.g && d - v.g < menor) [piso, menor] = [PISO_DA_VIA[v.piso], d - v.g];
              else if (d < v.fora && menor === Infinity) piso = 'calcada';
            }
          }
        }
        guardado.set(k, piso);
      }
      return piso;
    },
  };
}

/** Um lugar que o mapa pequeno mostra; de longe, fica na beirada, do lado para onde ele está. */
export interface Marca {
  tipo: 'casa' | 'trabalho' | 'destino' | 'marcado';
  x: number;
  z: number;
}

const BEIRADA = 15;
/** Uma casinha, uma panela com o cabo torto, um ponto de exclamação e uma bandeirinha, em volta de (0, 0). */
const DESENHOS: Record<Marca['tipo'], { cor: string; tracos: string }> = {
  casa: { cor: '#9fc6e8', tracos: 'M-4.6 0.2 L0 -4.4 L4.6 0.2 M-3.1 -0.8 V4 H3.1 V-0.8' },
  trabalho: { cor: '#f0a07a', tracos: 'M-4.6 -0.6 H2.2 M-3.9 -0.6 V2.4 Q-3.9 3.8 -2.5 3.8 H0.2 Q1.6 3.8 1.6 2.4 V-0.6 M1.8 0.4 L5 -2.6' },
  destino: { cor: COR.verde, tracos: 'M0 -3.6 V1 M0 3.6 V3.7' },
  marcado: { cor: COR.amarelo, tracos: 'M-3 5 V-4.6 H4 L2.2 -2 L4 0.6 H-3' },
};

/** Desenha a marca num ponto da tela. */
export function porMarca(g: CanvasRenderingContext2D, tipo: Marca['tipo'], x: number, y: number, forca = 1): void {
  const { cor, tracos } = DESENHOS[tipo];
  g.save();
  g.translate(x, y);
  g.globalAlpha = forca;
  g.beginPath();
  g.arc(0, 0, 9.5, 0, Math.PI * 2);
  g.fillStyle = cor;
  g.fill();
  g.lineWidth = 1.7;
  g.strokeStyle = '#15181a';
  g.stroke(new Path2D(tracos));
  g.restore();
}

/** Mapa que gira com o carro, desenhado das mesmas ruas e prédios que estão na cena. */
export class MinimapaReal {
  private readonly q = new Quadrinho(LARGURA, ALTURA);
  private readonly pena = new Pena(this.q, CX, CY);
  readonly raiz = el('div', { class: 'minimapa', 'aria-hidden': 'true' }, this.q.tela);
  private readonly carro: [number, number][];
  private readonly vidro: [number, number][];
  private escala = PERTO;
  private vez = 0;
  /** As setas de cada rua de mão única, feitas quando ela aparece pela primeira vez. */
  private readonly mao = new WeakMap<ViaNaPlanta, readonly SetaDeMao[]>();
  /** Casa, trabalho, quem chamou e o destino marcado. */
  marcas: readonly Marca[] = [];
  /** Quem joga junto, cada um com a sua cor. */
  amigos: readonly { x: number; z: number; cor: string }[] = [];
  /** O caminho até o destino e quanto falta dele, por escrito. */
  rota: readonly { x: number; z: number }[] = [];
  falta = '';
  /** O estacionamento do restaurante, visto de cima. */
  lote: LoteNoMapa | null = null;

  constructor(ficha: FichaCarro) {
    this.carro = contorno(ficha);
    this.vidro = vidro(ficha);
  }

  /** (x, z) é quem joga, no carro ou a pé; a pé, `parado` é onde ficou o carro. `y` é a altura de quem joga e `dele`, o carro da vez. `reserva`: o tanque está no fim, e o posto fora do mapa aparece na beira, para o lado dele. */
  atualizar(plantas: Iterable<PlantaBloco>, x: number, z: number, rumo: number, velocidade: number, dt: number, parado?: { x: number; z: number; rumo: number }, paradas: Iterable<Parada> = [], reserva = false, y = 0, dele: CarroDaRua | null = null): void {
    const { lote, pena } = this;
    const noLote = !!lote && !!dele && lote.dentro(x, z);
    const querida = noLote ? NO_LOTE : PERTO + (LONGE - PERTO) * Math.min(1, Math.abs(velocidade) / 14);
    this.escala += (querida - this.escala) * (1 - Math.exp(-dt / 0.8));
    // um quadro sim, um não: o mapa não precisa de mais
    if (this.vez++ % 2) return;
    const { g } = this.q;
    pena.escala = this.escala;
    this.q.limpar();
    this.q.noCarro(CX, CY, this.escala, x, z, rumo);
    const alcance = Math.hypot(LARGURA, ALTURA) / this.escala;
    const lista = [...plantas];
    const perto = (px: number, pz: number) => Math.abs(px - x) < alcance && Math.abs(pz - z) < alcance;
    g.fillStyle = '#4b5147';
    for (const p of lista) {
      for (const c of p.predios) {
        if (!perto(c[0]!, c[1]!)) continue;
        g.beginPath();
        for (let k = 0; k < c.length; k += 2) (k ? g.lineTo(c[k]!, c[k + 1]!) : g.moveTo(c[k]!, c[k + 1]!));
        g.fill();
      }
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [cor, largura] of [['#6d6a64', (v: ViaNaPlanta) => v.fora * 2], ['#33393d', (v: ViaNaPlanta) => v.g * 2]] as const) {
      g.strokeStyle = cor;
      for (const p of lista) {
        for (const v of p.vias) {
          const c = v.pontos;
          if (!perto(c[0]!, c[1]!) && !perto(c.at(-2)!, c.at(-1)!)) continue;
          g.lineWidth = largura(v);
          g.beginPath();
          for (let k = 0; k < c.length; k += 2) (k ? g.lineTo(c[k]!, c[k + 1]!) : g.moveTo(c[k]!, c[k + 1]!));
          g.stroke();
        }
      }
    }
    this.setas(lista, perto);
    if (noLote) lote.porBaixo(g, pena, x, y, z, dele);
    this.riscarRota(alcance, x, z);
    this.marcarPostos(paradas, reserva);
    this.q.noCarro(CX, CY, this.escala, x, z, rumo);
    const c = parado ?? { x, z, rumo };
    for (const [pontos, cor] of [[this.carro, COR.claro], [this.vidro, COR.fundo]] as const) {
      g.lineWidth = 1 / this.escala;
      g.strokeStyle = COR.contorno;
      g.fillStyle = cor;
      tracar(g, noMapa(pontos, c.x, c.z, c.rumo));
      g.fill();
      g.stroke();
    }
    lote?.porCima(g, pena, x, y, z, rumo, parado ? null : dele);
    this.q.naTela();
    if (parado) {
      g.beginPath();
      g.arc(CX, CY, 4.5, 0, Math.PI * 2);
      g.fillStyle = COR.claro;
      g.fill();
    }
    for (const m of this.marcas) this.marcar(m, x, z, rumo);
    for (const a of this.amigos) this.apontar(a, x, z, rumo);
    if (this.falta) this.escreverFalta();
  }

  /** Para que lado se anda nas ruas de mão única. */
  private setas(plantas: readonly PlantaBloco[], perto: (x: number, z: number) => boolean): void {
    const { g } = this.q;
    const t = Math.max(1.5, 5.5 / this.escala);
    g.strokeStyle = 'rgba(236, 240, 241, 0.72)';
    g.lineWidth = t * 0.34;
    g.beginPath();
    for (const { vias } of plantas) {
      for (const v of vias) {
        if (!v.maoUnica) continue;
        let l = this.mao.get(v);
        if (!l) this.mao.set(v, (l = setasDaRua(v.pontos)));
        for (const s of l) if (perto(s.x, s.z)) tracarSeta(g, s, t);
      }
    }
    g.stroke();
  }

  /** Só o pedaço do caminho que cabe no quadro. O mapa ainda está em metros da cidade. */
  private riscarRota(alcance: number, x: number, z: number): void {
    const { q: { g }, rota } = this;
    if (rota.length < 2) return;
    g.beginPath();
    let dentro = false;
    rota.forEach((p, i) => {
      const cabe = Math.abs(p.x - x) < alcance && Math.abs(p.z - z) < alcance;
      if (cabe && i) {
        if (!dentro) g.moveTo(rota[i - 1]!.x, rota[i - 1]!.z);
        g.lineTo(p.x, p.z);
      }
      dentro = cabe && i > 0;
    });
    g.strokeStyle = COR.amarelo;
    g.lineWidth = 5 / this.escala;
    g.stroke();
  }

  private escreverFalta(): void {
    const { g } = this.q;
    g.font = '640 13px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    const largo = g.measureText(this.falta).width + 16;
    g.fillStyle = 'rgba(17, 20, 22, 0.88)';
    g.beginPath();
    g.roundRect(8, 8, largo, 24, 7);
    g.fill();
    g.fillStyle = COR.claro;
    g.fillText(this.falta, 16, 20.5);
  }

  private apontar(a: { x: number; z: number; cor: string }, daqui: number, dali: number, rumo: number): void {
    const { g } = this.q;
    const [px, py, dentro] = this.naBeirada(a, daqui, dali, rumo);
    g.beginPath();
    g.arc(px, py, dentro ? 6 : 5, 0, Math.PI * 2);
    g.fillStyle = a.cor;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#fff';
    g.stroke();
  }

  private marcar(m: Marca, daqui: number, dali: number, rumo: number): void {
    const [px, py, dentro] = this.naBeirada(m, daqui, dali, rumo);
    porMarca(this.q.g, m.tipo, px, py, dentro ? 1 : 0.82);
  }

  /** Onde um lugar fica no quadro; fora dele, na beirada, do lado para onde está. */
  private naBeirada({ x, z }: { x: number; z: number }, daqui: number, dali: number, rumo: number): [number, number, boolean] {
    const [dx, dz, s, c] = [(x - daqui) * this.escala, (z - dali) * this.escala, Math.sin(rumo), Math.cos(rumo)];
    const [px, py] = [dz * s - dx * c, -dx * s - dz * c];
    // encolhe na direção do lugar até caber: a beirada aponta para ele
    const cabe = (v: number, menos: number, mais: number) => (v < 0 ? (BEIRADA - menos) / v : v > 0 ? (mais - BEIRADA) / v : 1);
    const f = Math.min(1, cabe(px, CX, LARGURA - CX), cabe(py, CY, ALTURA - CY));
    return [CX + px * f, CY + py * f, f === 1];
  }

  /** Uma placa com uma bomba em cada posto, sempre em pé. */
  private marcarPostos(paradas: Iterable<Parada>, reserva: boolean): void {
    const { g, densidade } = this.q;
    const mapa = g.getTransform();
    const feitos: Parada[] = [];
    for (const p of paradas) {
      if (p.tipo !== 'abastecer' || feitos.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < MESMO_POSTO)) continue;
      feitos.push(p);
      const o = mapa.transformPoint(new DOMPoint(p.x, p.z));
      const [px, py] = [o.x / densidade, o.y / densidade];
      const [bx, by] = [Math.min(LARGURA - PLACA - 4, Math.max(PLACA + 4, px)), Math.min(ALTURA - PLACA - 4, Math.max(PLACA + 4, py))];
      if ((bx !== px || by !== py) && !reserva) continue;
      this.q.naTela(bx, by);
      g.fillStyle = COR.amarelo;
      g.beginPath();
      g.roundRect(-PLACA, -PLACA, PLACA * 2, PLACA * 2, 4);
      g.fill();
      g.strokeStyle = g.fillStyle = COR.fundo;
      g.lineWidth = 1.5;
      g.strokeRect(-4.5, -5, 6, 10);
      g.fillRect(-3, -3.5, 3, 2.5);
      g.beginPath();
      g.moveTo(1.5, 0);
      g.lineTo(3.4, 0);
      g.lineTo(3.4, 3.6);
      g.lineTo(5.4, 3.6);
      g.lineTo(5.4, -2.4);
      g.lineTo(3.4, -4.4);
      g.stroke();
    }
  }
}
