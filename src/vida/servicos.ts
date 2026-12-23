/** Uma conta grande que para de tempos em tempos e continua de onde estava. */
export type Servico = Generator<void, void>;

/** Faz as contas grandes aos pedaços, um pouco por quadro, na ordem em que foram pedidas. */
export class Servicos {
  private readonly fila: Servico[] = [];

  get ocupado(): boolean {
    return this.fila.length > 0;
  }

  pedir(s: Servico): void {
    this.fila.push(s);
  }

  /** Trabalha até gastar `ms` milissegundos. */
  passo(ms: number): void {
    const ate = performance.now() + ms;
    while (this.fila.length && performance.now() < ate) if (this.fila[0]!.next().done) this.fila.shift();
  }
}
