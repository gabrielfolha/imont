import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';

/** Quadradinho 1.0: hatch popular de quatro portas, alto e estreito, branco de firma e com a escada no teto. */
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
  vaoLivre: 0.146,
  massa: 825,
  alturaCG: 0.54,
  pesoDianteiro: 0.62,
  tracao: 'dianteira',
  diametroGiro: 10,
  voltasVolante: 4,
};
