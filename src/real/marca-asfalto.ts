/*
 * O que o vértice do asfalto conta ao material (material-asfalto.ts), num número só: a idade, a largura e as faixas da rua,
 * para a trinca, o remendo e o trilho de pneu caírem no lugar certo.
 */

export type Idade = 'nova' | 'comum' | 'velha';
const IDADES: readonly Idade[] = ['nova', 'comum', 'velha'];
export interface JeitoDoAsfalto {
  idade: Idade;
  /** Do eixo à guia, em metros; 0 onde não há rua a seguir (miolo de cruzamento). */
  g: number;
  /** Faixas de rolamento, dos dois sentidos juntos. */
  faixas: number;
  /** Se há fila de carro parado junto à guia da esquerda e da direita. */
  vagas: readonly [boolean, boolean];
  /** Rodovia e estrada: o asfalto acaba direto na terra, e a beira dele se esfarela. */
  semGuia?: boolean;
  semente: number;
}

/** Tudo num número só, de até 24 bits: é o que cabe inteiro num vértice. */
export const marcar = (j: JeitoDoAsfalto): number =>
  IDADES.indexOf(j.idade) + 4 * Math.min(255, Math.round(j.g * 10)) + 1024 * Math.min(7, j.faixas) + 8192 * Number(j.vagas[0]) + 16384 * Number(j.vagas[1]) + 32768 * Math.floor(j.semente * 255.99) + 8388608 * Number(j.semGuia ?? false);
