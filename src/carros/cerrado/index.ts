/** Utilitário esportivo médio de caixote: teto branco em degrau, molduras pretas e quadro claro na grade. */
import { Euler, Matrix4, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { TOTAL_TINTAS, aplicarAcabamento, materialPintura } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import type { FabricaCarro, FichaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import type { PecasCerrado } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';

export const ficha: FichaCarro = {
  id: 'cerrado',
  nome: 'Cerrado',
  comprimento: 4.387,
  largura: 1.887,
  altura: 1.778,
  entreEixos: 2.67,
  balancoDianteiro: 0.856,
  bitolaDianteira: 1.61,
  bitolaTraseira: 1.595,
  raioRoda: 0.362,
  larguraPneu: 0.225,
  vaoLivre: 0.22,
  massa: 1728,
  alturaCG: 0.66,
  pesoDianteiro: 0.57,
  tracao: 'integral',
  diametroGiro: 11.4,
  voltasVolante: 2.7,
};

const OLHO: P3 = [0.38, 1.44, -0.16];
const EIXO_VOLANTE: P3 = [0.38, 1.0, 0.3];
/** A segunda pintura (sempre branca) fica fora do Projeto e entra no grupo depois de montado. */
const brancos = new Map<boolean, BufferGeometry>();

function projetar(completo: boolean): Projeto {
  const branco = new Malha('pintura', 1, false, !completo);
  const pecas: PecasCerrado = { ...criarPecas(!completo), branco };
  pecas.pintura.aoDe = (p, n) => misturar(0.5, 1, suave((p[1] - 0.4) / 0.4)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.962 * l, 1.222, 0.44];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.13, raio: 0.032 };
  };
  const ci: P3 = [0, 1.47, 0.42];
  const espelhos = { esquerdo: externo(1), direito: externo(-1), interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 } };
  construirCarroceria(pecas);
  construirDetalhes(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);
  const { branco: _b, ...comuns } = pecas;
  brancos.set(completo, branco.geometria());
  const volante = new Malha('paleta', TOTAL_TINTAS);
  volante.caixa([0, 0, 0], [0.1, 0.1, 0.05], 0.01);
  return { pecas: comuns, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: 0.42, espelhos, olho: OLHO, cor: '#8fc4dd', acabamento: 'solido', roda: 'aco-calota', corSeta: '#c9b8a2' };
}

export const criar: FabricaCarro = (f) => comBranco(montar(f, 'cerrado', () => projetar(true)), true);
export const criarEstacionado: FabricaCarro = (f) => comBranco(montar(f, 'cerrado-parado', () => projetar(false), true), false);

function comBranco(c: ReturnType<typeof montar>, completo: boolean) {
  const material = materialPintura();
  material.color.set('#ece9e0');
  aplicarAcabamento(material, 'solido');
  const m = new Mesh(brancos.get(completo)!, material);
  m.name = 'branco';
  m.castShadow = m.receiveShadow = true;
  c.grupo.add(m);
  return c;
}
void Euler; void Matrix4;
