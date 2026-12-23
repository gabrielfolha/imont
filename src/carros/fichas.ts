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

/** Hatch médio de cinco portas de 2011, teto em arco. É o carro principal do jogo. */
export const lumiar4: FichaCarro = {
  id: 'lumiar4',
  nome: 'Lumiar 4',
  comprimento: 4.26,
  largura: 1.773,
  altura: 1.458,
  entreEixos: 2.608,
  balancoDianteiro: 0.935,
  bitolaDianteira: 1.505,
  bitolaTraseira: 1.51,
  raioRoda: 0.316,
  larguraPneu: 0.205,
  vaoLivre: 0.13,
  massa: 1292,
  alturaCG: 0.54,
  pesoDianteiro: 0.62,
  tracao: 'dianteira',
  diametroGiro: 11.3,
  voltasVolante: 2.88,
};
