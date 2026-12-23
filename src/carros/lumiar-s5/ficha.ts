import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

/** Crossover de luxo de 2013: cinco portas, teto em gota de vidro preto e friso do farol até a coluna. */
export const ficha: FichaCarro = {
  ...conjuntos['lumiar-s5'],
  id: 'lumiar-s5',
  nome: 'Lumiar S5',
  comprimento: 4.53,
  largura: 1.871,
  altura: 1.539,
  entreEixos: 2.727,
  balancoDianteiro: 0.996,
  bitolaDianteira: 1.582,
  bitolaTraseira: 1.61,
  raioRoda: 0.334,
  larguraPneu: 0.235,
  espelho: [0.975, 1.112, 0.555],
  lataria,
  vaoLivre: 0.14,
  massa: 1480, tanque: 50,
  alturaCG: 0.58,
  pesoDianteiro: 0.61,
  diametroGiro: 11.2,
  voltasVolante: 2.8,
};
