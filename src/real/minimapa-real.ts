import type { FichaCarro } from '../carros';
import type { Piso } from '../fisica/pisos';
import { contorno } from '../fisica/forma';
import { emPisoDeMarco } from '../marcos/bloco';
import type { Parada } from '../marcos/tipos';
import { noMapa } from '../jogo/arredores';
import { el } from '../tela/dom';
import { COR, Quadrinho, tracar } from '../tela/fundo';
import { vidro } from '../tela/minimapa';
import type { PlantaBloco, ViaNaPlanta } from './planta';

const [LARGURA, ALTURA] = [236, 190];
const [CX, CY] = [LARGURA / 2, ALTURA * 0.62];
/** Pontos de tela por metro: devagar vê-se de perto, depressa vê-se longe. */
const [PERTO, LONGE] = [3.2, 1.25];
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

/** Mapa que gira com o carro, desenhado das mesmas ruas e prédios que estão na cena. */
export class MinimapaReal {
  private readonly q = new Quadrinho(LARGURA, ALTURA);
  readonly raiz = el('div', { class: 'minimapa', 'aria-hidden': 'true' }, this.q.tela);
  private readonly carro: [number, number][];
  private readonly vidro: [number, number][];
  private escala = PERTO;
  private vez = 0;

  constructor(ficha: FichaCarro) {
    this.carro = contorno(ficha);
    this.vidro = vidro(ficha);
  }

  /** `reserva`: o tanque está no fim, e o posto fora do mapa aparece na beira, para o lado dele. */
  atualizar(plantas: Iterable<PlantaBloco>, x: number, z: number, rumo: number, velocidade: number, dt: number, paradas: Iterable<Parada> = [], reserva = false): void {
    const querida = PERTO + (LONGE - PERTO) * Math.min(1, Math.abs(velocidade) / 14);
    this.escala += (querida - this.escala) * (1 - Math.exp(-dt / 0.8));
    // um quadro sim, um não: o mapa não precisa de mais
    if (this.vez++ % 2) return;
    const { g } = this.q;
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
    this.marcarPostos(paradas, reserva);
    this.q.noCarro(CX, CY, this.escala, x, z, rumo);
    for (const [pontos, cor] of [[this.carro, COR.claro], [this.vidro, COR.fundo]] as const) {
      g.lineWidth = 1 / this.escala;
      g.strokeStyle = COR.contorno;
      g.fillStyle = cor;
      tracar(g, noMapa(pontos, x, z, rumo));
      g.fill();
      g.stroke();
    }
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
