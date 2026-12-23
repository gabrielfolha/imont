import type { Retangulo } from './pedaco';

/** Guarda coisas pelo lugar que ocupam no chão, para achar as que estão perto de um ponto sem percorrer todas. */
export class Grade<T> {
  private readonly celulas = new Map<string, { item: T; caixa: Retangulo; ordem: number }[]>();
  private quantos = 0;

  constructor(private readonly lado = 24) {}

  por(item: T, caixa: Retangulo): this {
    const e = { item, caixa, ordem: this.quantos++ };
    this.cada(caixa, (k) => {
      const l = this.celulas.get(k);
      if (l) l.push(e);
      else this.celulas.set(k, [e]);
    });
    return this;
  }

  /** O que tem alguma parte dentro do quadrado de meio lado `raio` em volta do ponto, na ordem em que entrou. */
  perto(x: number, z: number, raio: number): T[] {
    const saida = new Map<T, number>();
    const q = { x0: x - raio, x1: x + raio, z0: z - raio, z1: z + raio };
    this.cada(q, (k) => {
      for (const { item, caixa: c, ordem } of this.celulas.get(k) ?? []) if (c.x1 >= q.x0 && c.x0 <= q.x1 && c.z1 >= q.z0 && c.z0 <= q.z1) saida.set(item, ordem);
    });
    return [...saida].sort((a, b) => a[1] - b[1]).map(([item]) => item);
  }

  private cada({ x0, x1, z0, z1 }: Retangulo, f: (chave: string) => void): void {
    const n = (v: number) => Math.floor(v / this.lado);
    for (let j = n(z0); j <= n(z1); j++) for (let i = n(x0); i <= n(x1); i++) f(`${i},${j}`);
  }
}

/** A caixa que envolve estes pontos. */
export function caixaDe(pontos: readonly (readonly [x: number, z: number])[]): Retangulo {
  const [xs, zs] = [pontos.map((p) => p[0]), pontos.map((p) => p[1])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
