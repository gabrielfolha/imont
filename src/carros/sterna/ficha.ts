import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

/** Cupê médio de luxo de 2018: duas portas sem moldura de vidro, capô comprido e tração traseira. */
export const ficha: FichaCarro = {
  ...conjuntos.sterna,
  id: 'sterna',
  nome: 'Sterna Coupé',
  comprimento: 4.686,
  largura: 1.81,
  altura: 1.405,
  entreEixos: 2.84,
  balancoDianteiro: 0.79,
  bitolaDianteira: 1.563,
  bitolaTraseira: 1.546,
  raioRoda: 0.331,
  larguraPneu: 0.225,
  espelho: [0.905, 1.03, 0.36],
  lataria,
  vaoLivre: 0.13,
  massa: 1505, tanque: 52,
  alturaCG: 0.52,
  pesoDianteiro: 0.52,
  diametroGiro: 11.2,
  voltasVolante: 2.2,
};
