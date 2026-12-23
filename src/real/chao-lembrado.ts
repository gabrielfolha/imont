/** Lado do quadrado em que o chão é lembrado, em metros. */
const LADO = 0.4;
const MAXIMO = 24_000;
/** Onde ainda não há chão, tudo cai. */
const FUNDO = -1e3;

/**
 * Altura do chão para folha, poeira e fio, que perguntam centenas de vezes por quadro: cada canto da grade é medido
 * uma vez só, e no meio deles a conta é reta. Quem precisa do ponto exato, como a física, mede na hora.
 */
export class ChaoLembrado {
  private readonly cantos = new Map<number, number>();

  constructor(private readonly medir: (x: number, z: number) => number | null) {}

  readonly altura = (x: number, z: number): number => {
    const [i, k] = [Math.floor(x / LADO), Math.floor(z / LADO)];
    const [u, v] = [x / LADO - i, z / LADO - k];
    return (this.canto(i, k) * (1 - u) + this.canto(i + 1, k) * u) * (1 - v) + (this.canto(i, k + 1) * (1 - u) + this.canto(i + 1, k + 1) * u) * v;
  };

  private canto(i: number, k: number): number {
    const chave = (i + 2 ** 20) * 2 ** 21 + k + 2 ** 20;
    const ja = this.cantos.get(chave);
    if (ja !== undefined) return ja;
    const y = this.medir(i * LADO, k * LADO);
    // o bloco ainda não chegou: pergunta de novo da próxima vez
    if (y === null) return FUNDO;
    if (this.cantos.size >= MAXIMO) this.cantos.clear();
    this.cantos.set(chave, y);
    return y;
  }
}
