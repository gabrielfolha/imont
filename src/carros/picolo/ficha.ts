import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';

/** Hatch compacto e alto de cinco portas, de 2010: capô curto, teto em arco e grade em dois andares. */
export const ficha: FichaCarro = {
  ...conjuntos.picolo,
  id: 'picolo',
  nome: 'Pícolo',
  comprimento: 3.996,
  largura: 1.683,
  altura: 1.474,
  entreEixos: 2.543,
  balancoDianteiro: 0.83,
  bitolaDianteira: 1.435,
  bitolaTraseira: 1.435,
  raioRoda: 0.302,
  larguraPneu: 0.185,
  espelho: [0.872, 1.072, 0.5],
  lataria,
  vaoLivre: 0.16,
  massa: 1075, tanque: 46,
  alturaCG: 0.55,
  pesoDianteiro: 0.61,
  diametroGiro: 10.65,
  voltasVolante: 2.77,
};
