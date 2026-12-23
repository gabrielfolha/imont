import type { Objeto } from '../mapa/objetos';
import type { V3 } from './matematica';

/** Uma pancada, no mundo. Quem só quer saber de lataria ou de som não precisa de mais nada. */
export interface Pancada {
  onde: V3;
  /** Para onde o que foi atingido é empurrado, com tamanho 1. */
  direcao: V3;
  /** Velocidade de aproximação, m/s. */
  velocidade: number;
  /** Empurrão que um deu no outro, em N·s: dividido pela massa, é quanto a velocidade de cada um mudou. */
  impulso: number;
  /** Energia que a batida gastou, em joules. É ela que amassa e quebra. */
  energia: number;
}

/**
 * Uma batida entre duas coisas do mundo, no passo em que elas se tocam. É a mesma para todos: a lataria
 * que amassa, o cenário que quebra, o som e quem reclama. Encostar parado ou ir empurrando não gera batida.
 * `direcao` é a de `em`: `quem` é empurrado para o lado contrário.
 */
export interface Impacto extends Pancada {
  /** Quem bateu: sempre um carro. Entre dois carros, o que vinha com mais velocidade. */
  quem: Objeto;
  /** Em quê: outro carro (`forma.tipo === 'carro'`) ou uma coisa do mapa. */
  em: Objeto;
}

/** Mais devagar que isto (m/s) é encosto, não batida. */
export const VELOCIDADE_DE_BATIDA = 0.12;
