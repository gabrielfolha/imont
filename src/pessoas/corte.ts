/** Corta uma malha em duas pela emenda da porta: a parte que abre e a que fica no carro. */
import { BufferAttribute, BufferGeometry } from 'three';
import type { LadoCarro } from './portas';

type Tri = [number, number, number];
type Dentro = (p: number[]) => boolean;

/** Pedaços cortados entre uma pausa e outra. */
const CORTES = 120;

/** Triângulos de uma malha divididos entre a porta e o carro. Os que cruzam a emenda são picados até caber de um lado. */
export class Divisao {
  /** Índices dos pedaços novos, de três em três. */
  readonly pedacos: Record<LadoCarro | 'corpo', number[]> = { E: [], D: [], corpo: [] };
  readonly picados = new Set<number>();
  private readonly novos: Record<string, number[]> = {};
  private total: number;

  constructor(private readonly g: BufferGeometry) {
    this.total = g.attributes.position!.count;
    for (const n of Object.keys(g.attributes)) this.novos[n] = [];
  }

  private ler(n: string, i: number): number[] {
    const a = this.g.attributes[n]!;
    const de = i < a.count ? a.array : this.novos[n]!;
    const k = (i < a.count ? i : i - a.count) * a.itemSize;
    return Array.from({ length: a.itemSize }, (_, q) => de[k + q]!);
  }

  /** Um ponto novo, `t` do caminho de `i` até `j`. */
  private entre(i: number, j: number, t: number): number {
    for (const n of Object.keys(this.novos)) {
      const b = this.ler(n, j);
      this.novos[n]!.push(...this.ler(n, i).map((v, q) => v + (b[q]! - v) * t));
    }
    return this.total++;
  }

  /** Onde a emenda cruza a aresta que vai de `i`, de um lado dela, até `j`, do outro. */
  private naEmenda(i: number, j: number, dentro: Dentro): number {
    const [a, b] = [this.ler('position', i), this.ler('position', j)];
    const de = dentro(a);
    let [t0, t1] = [0, 1];
    for (let n = 0; n < 7; n++) {
      const t = (t0 + t1) / 2;
      if (dentro(a.map((v, q) => v + (b[q]! - v) * t)) === de) t0 = t;
      else t1 = t;
    }
    return this.entre(i, j, (t0 + t1) / 2);
  }

  /** Corta o triângulo em pedaços e manda cada um para o seu lado. */
  *picar(inteiro: Tri, dentro: Dentro, lado: LadoCarro): Generator<void> {
    const pilha: { t: Tri; fundo: number }[] = [{ t: inteiro, fundo: 0 }];
    const por = (sim: boolean, ...t: Tri) => void this.pedacos[sim ? lado : 'corpo'].push(...t);
    for (let n = 1; pilha.length; n++) {
      if (n % CORTES === 0) yield;
      const { t, fundo } = pilha.pop()!;
      const p = t.map((i) => this.ler('position', i));
      const d = p.map(dentro);
      const lados = [0, 1, 2].map((i) => Math.hypot(...p[i]!.map((v, q) => v - p[(i + 1) % 3]![q]!)));
      const maior = Math.max(...lados);
      const igual = d[0] === d[1] && d[1] === d[2];
      if (igual && (maior < 0.12 || fundo > 14)) {
        por(d[0]!, ...t);
        continue;
      }
      if (!igual && (maior < 0.04 || fundo > 14)) {
        // um canto de um lado da emenda e dois do outro
        const k = d[0] === d[1] ? 2 : d[1] === d[2] ? 0 : 1;
        const [a, b, c] = [t[k]!, t[(k + 1) % 3]!, t[(k + 2) % 3]!];
        const [ab, ac] = [this.naEmenda(a, b, dentro), this.naEmenda(a, c, dentro)];
        por(d[k]!, a, ab, ac);
        por(!d[k], ab, b, c);
        por(!d[k], ab, c, ac);
        continue;
      }
      const i = lados.indexOf(maior);
      const [a, b, c] = [t[i]!, t[(i + 1) % 3]!, t[(i + 2) % 3]!];
      const m = this.entre(a, b, 0.5);
      pilha.push({ t: [m, b, c], fundo: fundo + 1 }, { t: [a, m, c], fundo: fundo + 1 });
    }
  }

  /** Os pontos de antes com os que nasceram do corte. */
  atributos(): BufferGeometry {
    const g = new BufferGeometry();
    for (const [n, a] of Object.entries(this.g.attributes)) {
      const extra = this.novos[n]!;
      if (!extra.length) g.setAttribute(n, a);
      else {
        const tudo = new Float32Array(a.array.length + extra.length);
        tudo.set(a.array);
        tudo.set(extra, a.array.length);
        g.setAttribute(n, new BufferAttribute(tudo, a.itemSize));
      }
    }
    return g;
  }
}
