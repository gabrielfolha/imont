import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

/** Picape leve de cabine dupla e duas portas, versão alta com molduras pretas. */
export const carreto: FichaCarro = {
  ...conjuntos.carreto,
  id: 'carreto',
  nome: 'Carreto',
  comprimento: 4.493,
  largura: 1.728,
  altura: 1.51,
  entreEixos: 2.752,
  balancoDianteiro: 0.79,
  bitolaDianteira: 1.431,
  bitolaTraseira: 1.494,
  raioRoda: 0.314,
  larguraPneu: 0.205,
  espelho: [0.9, 1.05, 0.7],
  lataria,
  vaoLivre: 0.196,
  massa: 1135, tanque: 55,
  alturaCG: 0.58,
  pesoDianteiro: 0.59,
  diametroGiro: 12.3,
  voltasVolante: 3,
};
