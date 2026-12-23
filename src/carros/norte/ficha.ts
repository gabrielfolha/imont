import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';

/** Utilitário médio de cinco lugares: frente em pé, para-lamas quadrados, teto preto e friso cromado sobre as portas. */
export const ficha: FichaCarro = {
  ...conjuntos.norte,
  id: 'norte', nome: 'Trilha Norte', comprimento: 4.404, largura: 1.819, altura: 1.625, entreEixos: 2.636, balancoDianteiro: 0.917,
  bitolaDianteira: 1.55, bitolaTraseira: 1.545, raioRoda: 0.347, larguraPneu: 0.235, vaoLivre: 0.205, massa: 1585, alturaCG: 0.62, pesoDianteiro: 0.59,
  tracao: 'dianteira', diametroGiro: 11.3, voltasVolante: 2.7,
};
