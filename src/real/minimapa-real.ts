import type { FichaCarro } from '../carros';
import { contorno } from '../fisica/forma';
import { noMapa } from '../jogo/arredores';
import { el } from '../tela/dom';
import { COR, Quadrinho, tracar } from '../tela/fundo';
import { vidro } from '../tela/minimapa';
import type { PlantaBloco, ViaNaPlanta } from './planta';

const [LARGURA, ALTURA] = [236, 190];
const [CX, CY] = [LARGURA / 2, ALTURA * 0.62];
/** Pontos de tela por metro: devagar vê-se de perto, depressa vê-se longe. */
const [PERTO, LONGE] = [3.2, 1.25];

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

  atualizar(plantas: Iterable<PlantaBloco>, x: number, z: number, rumo: number, velocidade: number, dt: number): void {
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
    for (const [pontos, cor] of [[this.carro, COR.claro], [this.vidro, COR.fundo]] as const) {
      g.lineWidth = 1 / this.escala;
      g.strokeStyle = COR.contorno;
      g.fillStyle = cor;
      tracar(g, noMapa(pontos, x, z, rumo));
      g.fill();
      g.stroke();
    }
  }
}
