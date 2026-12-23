import type { Indice } from './formato';

/** O morro inteiro numa grade de 25 m, já sem prédio nem copa de árvore. Altura em metros acima da base. */
export class Relevo {
  private readonly cm: Int16Array;
  private readonly x0: number;
  private readonly z0: number;
  private readonly passo: number;
  private readonly nx: number;
  private readonly nz: number;
  /** Altitude do zero, em metros acima do mar. */
  readonly base: number;

  constructor(cabecalho: Indice['relevo'], dados: ArrayBuffer) {
    ({ x0: this.x0, z0: this.z0, passo: this.passo, nx: this.nx, nz: this.nz, base: this.base } = cabecalho);
    this.cm = new Int16Array(dados);
  }

  private em(i: number, j: number): number {
    const a = Math.min(this.nx - 1, Math.max(0, i));
    const b = Math.min(this.nz - 1, Math.max(0, j));
    return this.cm[b * this.nx + a]! / 100;
  }

  /** Interpolação cúbica: o morro não fica em facetas. Fora da grade vale a beira dela. A mesma conta do preparo. */
  altura = (x: number, z: number): number => {
    const fx = (x - this.x0) / this.passo;
    const fz = (z - this.z0) / this.passo;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const a = fx - i;
    const b = fz - j;
    const linha = (jj: number) => cubica(this.em(i - 1, jj), this.em(i, jj), this.em(i + 1, jj), this.em(i + 2, jj), a);
    return cubica(linha(j - 1), linha(j), linha(j + 1), linha(j + 2), b);
  };
}

const cubica = (p0: number, p1: number, p2: number, p3: number, t: number): number =>
  p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
