import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

export const ficha: FichaCarro = {
  ...conjuntos.quadradinho,
  id: 'quadradinho',
  nome: 'Quadradinho 1.0',
  comprimento: 3.644,
  largura: 1.548,
  altura: 1.445,
  entreEixos: 2.361,
  balancoDianteiro: 0.715,
  bitolaDianteira: 1.337,
  bitolaTraseira: 1.357,
  raioRoda: 0.281,
  larguraPneu: 0.145,
  espelho: [0.838, 1.035, 0.452],
  lataria,
  vaoLivre: 0.146,
  massa: 825, tanque: 41,
  alturaCG: 0.54,
  pesoDianteiro: 0.62,
  diametroGiro: 10,
  voltasVolante: 4,
  semAbs: true,
};
