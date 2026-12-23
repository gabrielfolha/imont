import { conjuntos } from '../conjuntos';
import type { FichaCarro } from '../tipos';

/** SUV grande de sete lugares: teto preto, grade larga e baixa, faróis finos e caixas de roda em trapézio. */
export const ficha: FichaCarro = {
  ...conjuntos.major,
  id: 'major', nome: 'Trilha Major',
  comprimento: 4.769, largura: 1.859, altura: 1.7, entreEixos: 2.794, balancoDianteiro: 0.93,
  bitolaDianteira: 1.577, bitolaTraseira: 1.589, raioRoda: 0.359, larguraPneu: 0.235, vaoLivre: 0.212,
  massa: 1943, alturaCG: 0.66, pesoDianteiro: 0.57, tracao: 'integral', diametroGiro: 11.5, voltasVolante: 2.8,
};
