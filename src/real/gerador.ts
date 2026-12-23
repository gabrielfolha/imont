import type { Indice } from './formato';
import type { BlocoGerado } from './gerar';
import type { PlantaBloco } from './planta';

export type Pedido = { tipo: 'abrir'; indice: Indice; base: string } | { tipo: 'gerar'; i: number; j: number };
export interface Resposta extends BlocoGerado {
  planta: PlantaBloco | null;
  /** Tempo de ler e gerar, em milissegundos. */
  ms: number;
}

/** Gera blocos fora da linha principal: a conta pesada não segura o quadro. Um pedido por vez, na ordem em que chegam. */
export class Gerador {
  private readonly obreiro: Worker;
  private readonly fila: ((r: Resposta) => void)[] = [];

  constructor(indice: Indice, base: string) {
    this.obreiro = new Worker(new URL('./gerador.worker.ts', import.meta.url), { type: 'module' });
    this.obreiro.onmessage = (e: MessageEvent<Resposta>) => this.fila.shift()?.(e.data);
    this.obreiro.postMessage({ tipo: 'abrir', indice, base } satisfies Pedido);
  }

  gerar(i: number, j: number): Promise<Resposta> {
    return new Promise((ok) => {
      this.fila.push(ok);
      this.obreiro.postMessage({ tipo: 'gerar', i, j } satisfies Pedido);
    });
  }

  fechar(): void {
    this.obreiro.terminate();
  }
}
