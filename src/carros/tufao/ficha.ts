import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';

/** Picape média de cabine dupla, geração atual: capô alto e reto, lanternas em pé, caçamba aberta. */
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
  vaoLivre: 0.222,
  massa: 2130,
  alturaCG: 0.7,
  pesoDianteiro: 0.57,
  tracao: 'integral',
  diametroGiro: 12.4,
  voltasVolante: 3.2,
};
