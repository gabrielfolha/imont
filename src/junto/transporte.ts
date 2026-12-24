/** Como uma mensagem vai de um jogador a outro. O jogo só conhece esta interface: a ligação de verdade e a de teste são iguais para ele. */
export interface Transporte {
  /** Manda onde estou agora: pode se perder no caminho, e ninguém espera por ela. Nulo manda a todos. */
  estado(dados: Uint8Array, para: string | null): void;
  /** Manda uma coisa que aconteceu: chega, e na ordem. */
  evento(texto: string, para: string | null): void;
  sair(): void;
}

/** Por que não se consegue falar com alguém. */
export type Falha = 'cheia' | 'sem-caminho' | 'sem-ajuda';

export interface Ouvinte {
  entrou(id: string): void;
  saiu(id: string): void;
  estado(id: string, dados: ArrayBuffer): void;
  evento(id: string, texto: string): void;
  falhou(porque: Falha): void;
}

/** Quantas pessoas cabem numa sala, com quem a abriu. */
export const CABEM = 6;
/** O maior evento e o maior estado que se aceita, em letras e em bytes. */
export const MAIOR = { evento: 1200, estado: 1200 } as const;
