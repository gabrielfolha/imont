/** Uma conta grande que para de tempos em tempos e continua de onde estava. */
export type Servico<T = void> = Generator<void, T>;

/** Faz a conta inteira de uma vez. */
export function ateOFim<T>(s: Servico<T>): T {
  for (;;) {
    const r = s.next();
    if (r.done) return r.value;
  }
}

/** Faz as contas grandes aos pedaços, um pouco por quadro, na ordem em que foram pedidas. */
export class Servicos {
  private readonly fila: Servico[] = [];

  get ocupado(): boolean {
    return this.fila.length > 0;
  }

  /** `antes` passa na frente das que já esperavam. */
  pedir(s: Servico, antes = false): void {
    if (antes) this.fila.unshift(s);
    else this.fila.push(s);
  }

  /** Trabalha até gastar `ms` milissegundos. */
  passo(ms: number): void {
    const ate = performance.now() + ms;
    while (this.fila.length && performance.now() < ate) {
      const s = this.fila[0]!;
      if (s.next().done) this.fila.splice(this.fila.indexOf(s), 1);
    }
  }
}
