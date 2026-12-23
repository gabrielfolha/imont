import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

export const ficha: FichaCarro = {
  ...conjuntos.tufao,
  id: 'tufao',
  nome: 'Tufão 4x4',
  comprimento: 5.36,
  largura: 1.93,
  altura: 1.815,
  entreEixos: 3.13,
  balancoDianteiro: 0.93,
  bitolaDianteira: 1.57,
  bitolaTraseira: 1.565,
  raioRoda: 0.388,
  larguraPneu: 0.265,
  espelho: [0.965, 1.34, 0.655],
  lataria,
  vaoLivre: 0.222,
  massa: 2130, tanque: 80,
  alturaCG: 0.7,
  pesoDianteiro: 0.57,
  diametroGiro: 12.4,
  voltasVolante: 3.2,
};
