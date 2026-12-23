import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';

/** Sedã médio de 2015: cunha, teto de cupê, tampa curta com aba, e o quadro de ponteiros azuis. */
export const ficha: FichaCarro = {
  ...conjuntos.vertice,
  id: 'vertice',
  nome: 'Vértice Sedã',
  comprimento: 4.534,
  largura: 1.823,
  altura: 1.469,
  entreEixos: 2.648,
  balancoDianteiro: 0.89,
  bitolaDianteira: 1.54,
  bitolaTraseira: 1.536,
  raioRoda: 0.323,
  larguraPneu: 0.215,
  vaoLivre: 0.15,
  massa: 1414,
  alturaCG: 0.54,
  pesoDianteiro: 0.61,
  tracao: 'dianteira',
  diametroGiro: 11,
  voltasVolante: 2.6,
};
