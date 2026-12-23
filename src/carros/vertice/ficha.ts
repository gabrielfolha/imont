import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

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
  espelho: [0.93, 1.02, 0.62],
  lataria,
  vaoLivre: 0.15,
  massa: 1414, tanque: 44,
  alturaCG: 0.54,
  pesoDianteiro: 0.61,
  diametroGiro: 11,
  voltasVolante: 2.6,
};
