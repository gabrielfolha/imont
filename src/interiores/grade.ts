import type { R } from './regiao';

/*
 * Por onde o corpo de quem joga cabe num andar: um quadriculado fino, com cada obstáculo engordado do raio dele. É o que
 * impede um guarda-roupa de tapar a porta do banheiro.
 */

const LADO = 0.1;
/** O raio de quem anda, com uma folga. */
const CORPO = 0.27;

export class Grade {
  private readonly n: number;
  private readonly m: number;
  private readonly cheio: Uint8Array;
  private readonly visto: Int32Array;
  private vez = 0;

  constructor(private readonly r: R) {
    this.n = Math.ceil((r[2] - r[0]) / LADO) + 1;
    this.m = Math.ceil((r[3] - r[1]) / LADO) + 1;
    this.cheio = new Uint8Array(this.n * this.m);
    this.visto = new Int32Array(this.n * this.m);
  }

  private casa(u: number, v: number): number {
    const [i, j] = [Math.round((u - this.r[0]) / LADO), Math.round((v - this.r[1]) / LADO)];
    return i < 0 || j < 0 || i >= this.n || j >= this.m ? -1 : j * this.n + i;
  }

  /** Põe (ou tira, com -1) um obstáculo. */
  tapar([u0, v0, u1, v1]: R, quanto: 1 | -1 = 1): void {
    const { r, n, m, cheio } = this;
    for (let j = Math.max(0, Math.ceil((v0 - CORPO - r[1]) / LADO)); j < m && r[1] + j * LADO < v1 + CORPO; j++) {
      const dv = Math.max(v0 - (r[1] + j * LADO), 0, r[1] + j * LADO - v1);
      for (let i = Math.max(0, Math.ceil((u0 - CORPO - r[0]) / LADO)); i < n && r[0] + i * LADO < u1 + CORPO; i++) {
        const du = Math.max(u0 - (r[0] + i * LADO), 0, r[0] + i * LADO - u1);
        if (du * du + dv * dv < CORPO * CORPO) cheio[j * n + i]! += quanto;
      }
    }
  }

  /** A casa livre mais perto deste ponto, a não mais que meio metro. */
  livre(u: number, v: number, ate = 0.5): readonly [u: number, v: number] | null {
    let melhor: readonly [number, number] | null = null;
    let perto = ate + 1e-6;
    const k = Math.ceil(ate / LADO);
    for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
      const [x, y] = [u + a * LADO, v + b * LADO];
      const c = this.casa(x, y);
      const d = Math.hypot(a, b) * LADO;
      if (c >= 0 && !this.cheio[c] && d < perto) [melhor, perto] = [[x, y], d];
    }
    return melhor;
  }

  /** Quantos dos pontos se alcançam a pé a partir do primeiro. */
  alcanca(pontos: readonly (readonly [number, number])[]): boolean[] {
    const { n, cheio, visto } = this;
    const vez = ++this.vez;
    const casas = pontos.map(([u, v]) => { const p = this.livre(u, v, 0.35); return p ? this.casa(p[0], p[1]) : -1; });
    const pilha = casas[0]! >= 0 ? [casas[0]!] : [];
    if (pilha.length) visto[pilha[0]!] = vez;
    while (pilha.length) {
      const c = pilha.pop()!;
      const i = c % n;
      for (const d of [i > 0 ? c - 1 : -1, i + 1 < n ? c + 1 : -1, c - n, c + n]) if (d >= 0 && d < cheio.length && !cheio[d] && visto[d] !== vez) {
        visto[d] = vez;
        pilha.push(d);
      }
    }
    return casas.map((c) => c >= 0 && visto[c] === vez);
  }

  /** Depois de `alcanca`: este ponto foi alcançado? */
  chegou(u: number, v: number): boolean {
    const c = this.casa(u, v);
    return c >= 0 && this.visto[c] === this.vez;
  }
}
