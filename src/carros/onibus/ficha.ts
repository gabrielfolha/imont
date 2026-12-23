import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';
import { lataria } from './lataria';
import { ALTURA_TOTAL } from './carroceria';

export const ficha: FichaCarro = {
  ...conjuntos.onibus,
  id: 'onibus',
  nome: 'Ônibus urbano',
  comprimento: 12.8,
  largura: 2.55,
  altura: ALTURA_TOTAL,
  entreEixos: 6.5,
  balancoDianteiro: 2.78,
  bitolaDianteira: 2.1,
  bitolaTraseira: 1.8,
  raioRoda: 0.515,
  larguraPneu: 0.29,
  espelho: [1.5, 1.9, 5.8],
  lataria,
  vaoLivre: 0.26,
  massa: 11500, tanque: 275,
  alturaCG: 1.05,
  pesoDianteiro: 0.37,
  diametroGiro: 24.8,
  voltasVolante: 5,
};
