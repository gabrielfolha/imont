/** Utilitário médio de cinco lugares: frente em pé, para-lamas quadrados, teto preto e friso cromado sobre as portas. */
import type { MeshPhysicalMaterial, Mesh } from 'three';
import { Malha } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import type { FabricaCarro, FichaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';

export const ficha: FichaCarro = {
  id: 'norte', nome: 'Trilha Norte', comprimento: 4.404, largura: 1.819, altura: 1.625, entreEixos: 2.636, balancoDianteiro: 0.917,
  bitolaDianteira: 1.55, bitolaTraseira: 1.545, raioRoda: 0.347, larguraPneu: 0.235, vaoLivre: 0.205, massa: 1585, alturaCG: 0.63, pesoDianteiro: 0.59,
  tracao: 'dianteira', diametroGiro: 11.3, voltasVolante: 2.7,
};
const OLHO: P3 = [0.37, 1.37, -0.17];
function projetar(completo: boolean): Projeto {
  const pecas = { ...criarPecas(!completo), pintura: new Malha('pintura', 1, true, !completo) };
  construirCarroceria(pecas);
  pecas.paleta.tinta(T.vazio);
  const e = (x: number): PoseEspelho => ({ centro: [x, 1.2, 0.53], normal: [0, 0, -1], largura: 0.18, altura: 0.12, raio: 0.04 });
  return { pecas, volante: completo ? new Malha('paleta', TOTAL_TINTAS) : null, eixoVolante: [0.37, 0.95, 0.35], inclinacaoVolante: 0.42, espelhos: { esquerdo: e(0.91), direito: e(-0.91), interno: e(0) }, olho: OLHO, cor: '#eceeec', acabamento: 'solido', roda: 'diamante' };
}
const bicolor = (m: ReturnType<FabricaCarro>) => {
  ((m.grupo.getObjectByName('pintura') as Mesh).material as MeshPhysicalMaterial).vertexColors = true;
  return m;
};
export const criar: FabricaCarro = (f) => bicolor(montar(f, 'norte', () => projetar(true)));
export const criarEstacionado: FabricaCarro = (f) => bicolor(montar(f, 'norte-parado', () => projetar(false), true));
