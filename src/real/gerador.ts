import type { Montagem } from '../interiores/montar';
import type { Entrada } from '../interiores/portaria';
import type { PecaCrua } from '../marcos/bloco';
import { type Indice, chaveBloco } from './formato';
import type { MalhaCrua } from './fachadas';
import type { BlocoGerado } from './gerar';
import type { PlantaBloco } from './planta';
import type { PecasCruas } from './soltas';

export type Pedido = { tipo: 'abrir'; indice: Indice; base: string } | { tipo: 'gerar' | 'detalhar'; i: number; j: number; senha: number }
  | { tipo: 'entradas'; x: number; z: number; raio: number; senha: number } | { tipo: 'entrar'; id: string; nivel: number; senha: number };
export interface Resposta extends BlocoGerado {
  planta: PlantaBloco | null;
  /** Tempo de ler e gerar, em milissegundos. */
  ms: number;
}

/** Os prédios de um bloco com todos os detalhes. */
export interface Detalhe {
  malhas: MalhaCrua[];
  pecas: PecasCruas;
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
  private readonly adiantados = new Map<string, Promise<Resposta>>();

  /** O obreiro já vai baixando enquanto o índice não chega. */
  constructor(base: string, indice: Promise<Indice>) {
    this.obreiro = new Worker(new URL('./gerador.worker.ts', import.meta.url), { type: 'module' });
    this.obreiro.onmessage = (e: MessageEvent<{ senha: number }>) => {
      this.espera.get(e.data.senha)?.(e.data);
      this.espera.delete(e.data.senha);
    };
    void indice.then((i) => this.obreiro.postMessage({ tipo: 'abrir', indice: i, base } satisfies Pedido));
  }

  /** Começa já os blocos em volta de um ponto, do mais perto para o mais longe, antes de haver tela ou física para eles. */
  adiantar(x: number, z: number, lado: number): void {
    const [ci, cj] = [Math.floor(x / lado), Math.floor(z / lado)];
    const volta = [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => [a, b] as const)).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
    for (const [a, b] of volta) this.adiantados.set(chaveBloco(ci + a, cj + b), this.pedir(ci + a, cj + b));
  }

  gerar(i: number, j: number): Promise<Resposta> {
    const k = chaveBloco(i, j);
    const pronto = this.adiantados.get(k);
    // cada bloco adiantado serve uma vez: os vetores dele passam a ser de quem pediu
    this.adiantados.delete(k);
    return pronto ?? this.pedir(i, j);
  }

  private pedir(i: number, j: number): Promise<Resposta> {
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

  /** As portas de prédio a menos de `raio` metros deste ponto. */
  entradas(x: number, z: number, raio: number): Promise<Entrada[]> {
    return new Promise((ok) => {
      this.espera.set(++this.senha, (r) => ok((r as { entradas: Entrada[] }).entradas));
      this.obreiro.postMessage({ tipo: 'entradas', x, z, raio, senha: this.senha } satisfies Pedido);
    });
  }

  /** O que há atrás de uma porta, no andar pedido; nulo se ela não abre. */
  entrar(id: string, nivel: number): Promise<{ montagem: Montagem | null; ms: number }> {
    return new Promise((ok) => {
      this.espera.set(++this.senha, ok as (r: unknown) => void);
      this.obreiro.postMessage({ tipo: 'entrar', id, nivel, senha: this.senha } satisfies Pedido);
    });
  }

  fechar(): void {
    this.obreiro.terminate();
  }
}
