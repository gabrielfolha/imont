import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

export const ficha: FichaCarro = {
  ...conjuntos.cerrado,
  id: 'cerrado',
  nome: 'Cerrado',
  comprimento: 4.387,
  largura: 1.887,
  altura: 1.776,
  entreEixos: 2.67,
  balancoDianteiro: 0.856,
  bitolaDianteira: 1.61,
  bitolaTraseira: 1.595,
  raioRoda: 0.362,
  larguraPneu: 0.225,
  espelho: [0.962, 1.222, 0.44],
  lataria,
  vaoLivre: 0.22,
  massa: 1728, tanque: 76,
  alturaCG: 0.66,
  pesoDianteiro: 0.57,
  diametroGiro: 11.4,
  voltasVolante: 2.7,
};
