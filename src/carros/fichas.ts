import type { FichaCarro } from './tipos';

/** Hatch popular quadrado do começo dos anos 90. Medidas típicas da categoria. */
export const hatch91: FichaCarro = {
  id: 'hatch91',
  nome: 'Hatch 91',
  comprimento: 3.81,
  largura: 1.6,
  altura: 1.35,
  entreEixos: 2.36,
  balancoDianteiro: 0.78,
  bitolaDianteira: 1.35,
  bitolaTraseira: 1.37,
  raioRoda: 0.288,
  larguraPneu: 0.175,
  vaoLivre: 0.14,
  massa: 880,
  alturaCG: 0.52,
  pesoDianteiro: 0.61,
  tracao: 'dianteira',
  diametroGiro: 10.3,
  voltasVolante: 3.8,
};
