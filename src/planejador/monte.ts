/** Fila de prioridade em vetor: sai sempre o de menor peso. */
export class Monte {
  private readonly nos: number[] = [];
  private readonly pesos: number[] = [];

  get vazio(): boolean {
    return this.nos.length === 0;
  }

  por(no: number, peso: number): void {
    let i = this.nos.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.pesos[p]! <= peso) break;
      this.nos[i] = this.nos[p]!;
      this.pesos[i] = this.pesos[p]!;
      i = p;
    }
    this.nos[i] = no;
    this.pesos[i] = peso;
  }

  tirar(): [no: number, peso: number] {
    const saida: [number, number] = [this.nos[0]!, this.pesos[0]!];
    const no = this.nos.pop()!;
    const peso = this.pesos.pop()!;
    const n = this.nos.length;
    if (n === 0) return saida;
    let i = 0;
    for (;;) {
      let f = 2 * i + 1;
      if (f >= n) break;
      if (f + 1 < n && this.pesos[f + 1]! < this.pesos[f]!) f++;
      if (this.pesos[f]! >= peso) break;
      this.nos[i] = this.nos[f]!;
      this.pesos[i] = this.pesos[f]!;
      i = f;
    }
    this.nos[i] = no;
    this.pesos[i] = peso;
    return saida;
  }
}
