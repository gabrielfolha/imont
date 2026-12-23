/** Provisório: só a carroceria. */
import { montar, apontarEspelho } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import type { P3 } from '../comum/malha';
import type { FabricaCarro, FichaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { construirDetalhes, espelhoExterno, conchaInterna } from './detalhes';
import { atlasQuadradinho } from './mostradores';

export const ficha: FichaCarro = {
  id: 'quadradinho', nome: 'Quadradinho 1.0', comprimento: 3.644, largura: 1.548, altura: 1.445, entreEixos: 2.361, balancoDianteiro: 0.715,
  bitolaDianteira: 1.337, bitolaTraseira: 1.357, raioRoda: 0.281, larguraPneu: 0.145, vaoLivre: 0.146, massa: 825, alturaCG: 0.54, pesoDianteiro: 0.62,
  tracao: 'dianteira', diametroGiro: 10, voltasVolante: 4,
};
const OLHO: P3 = [0.335, 1.21, -0.15];
function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  construirCarroceria(pecas);
  construirDetalhes(pecas, completo);
  const ext = (l: number): PoseEspelho => { const c: P3 = [0.838 * l, 1.035, 0.452]; return { centro: c, normal: apontarEspelho(c, OLHO, 0.05 * l, 0.03), largura: 0.152, altura: 0.098, raio: 0.022 }; };
  const ci: P3 = [0, 1.298, 0.285];
  const esp = { esquerdo: ext(1), direito: ext(-1), interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.225, altura: 0.058, raio: 0.018 } };
  espelhoExterno(pecas, 1, esp.esquerdo, completo);
  espelhoExterno(pecas, -1, esp.direito, completo);
  conchaInterna(pecas.paleta, esp.interno);
  return { pecas, volante: null, eixoVolante: [0.33, 0.9, 0.3], inclinacaoVolante: 0.4, espelhos: esp, olho: OLHO, cor: '#e9e9e6', acabamento: 'solido', roda: 'aco-calota', atlas: atlasQuadradinho };
}
export const criar: FabricaCarro = (f) => montar(f, 'quadradinho', () => projetar(true));
export const criarEstacionado: FabricaCarro = (f) => montar(f, 'quadradinho-parado', () => projetar(false), true);
