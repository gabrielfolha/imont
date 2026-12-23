import type { PecaCrua } from '../marcos/bloco';
import type { Indice } from './formato';
import type { MalhaCrua } from './fachadas';
import type { BlocoGerado } from './gerar';
import type { PlantaBloco } from './planta';

export type Pedido = { tipo: 'abrir'; indice: Indice; base: string } | { tipo: 'gerar' | 'detalhar'; i: number; j: number; senha: number };
export interface Resposta extends BlocoGerado {
  planta: PlantaBloco | null;
  /** Tempo de ler e gerar, em milissegundos. */
  ms: number;
}

/** Os prédios de um bloco com todos os detalhes. */
export interface Detalhe {
  malhas: MalhaCrua[];
  comercio: PecaCrua[];
  falhas: number;
  ms: number;
}

/** Gera blocos fora da linha principal: a conta pesada não segura o quadro. Um pedido por vez, na ordem em que chegam. */
export class Gerador {
  private readonly obreiro: Worker;
  /** Cada pedido leva uma senha e a resposta volta com ela: o obreiro pode terminar fora de ordem. */
  private readonly espera = new Map<number, (r: unknown) => void>();
  private senha = 0;

  constructor(indice: Indice, base: string) {
    this.obreiro = new Worker(new URL('./gerador.worker.ts', import.meta.url), { type: 'module' });
    this.obreiro.onmessage = (e: MessageEvent<{ senha: number }>) => {
      this.espera.get(e.data.senha)?.(e.data);
      this.espera.delete(e.data.senha);
    };
    this.obreiro.postMessage({ tipo: 'abrir', indice, base } satisfies Pedido);
  }

  gerar(i: number, j: number): Promise<Resposta> {
    return new Promise((ok) => {
      this.espera.set(++this.senha, ok as (r: unknown) => void);
      this.obreiro.postMessage({ tipo: 'gerar', i, j, senha: this.senha } satisfies Pedido);
    });
  }

  detalhar(i: number, j: number): Promise<Detalhe> {
    return new Promise((ok) => {
      this.espera.set(++this.senha, ok as (r: unknown) => void);
      this.obreiro.postMessage({ tipo: 'detalhar', i, j, senha: this.senha } satisfies Pedido);
    });
  }

  fechar(): void {
    this.obreiro.terminate();
  }
}
