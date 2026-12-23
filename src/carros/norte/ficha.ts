import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

export const ficha: FichaCarro = {
  ...conjuntos.norte,
  id: 'norte', nome: 'Trilha Norte', comprimento: 4.404, largura: 1.819, altura: 1.625, entreEixos: 2.636, balancoDianteiro: 0.917,
  bitolaDianteira: 1.55, bitolaTraseira: 1.545, raioRoda: 0.347, larguraPneu: 0.235, espelho: [0.918, 1.212, 0.535], lataria, vaoLivre: 0.205, massa: 1585, tanque: 54, alturaCG: 0.62, pesoDianteiro: 0.59,
  diametroGiro: 11.3, voltasVolante: 2.7,
};
