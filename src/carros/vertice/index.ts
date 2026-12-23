/** Sedã médio de 2015: cunha, teto de cupê, tampa curta com aba, e o quadro de ponteiros azuis. */
import { misturar, limitar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';

export const ficha: FichaCarro = {
  ...conjuntos.vertice,
  id: 'vertice',
  nome: 'Vértice Sedã',
  comprimento: 4.534,
  largura: 1.823,
  altura: 1.469,
  entreEixos: 2.648,
  balancoDianteiro: 0.89,
  bitolaDianteira: 1.54,
  bitolaTraseira: 1.536,
  raioRoda: 0.323,
  larguraPneu: 0.215,
  vaoLivre: 0.15,
  massa: 1414,
  alturaCG: 0.54,
  pesoDianteiro: 0.61,
  tracao: 'dianteira',
  diametroGiro: 11,
  voltasVolante: 2.6,
};

const OLHO: P3 = [0.375, 1.235, -0.16];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.12) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.93 * l, 1.02, 0.62];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.114, raio: 0.052 };
  };
  const ci: P3 = [0, 1.3, 0.4];
  const espelhos = {
    esquerdo: externo(1),
    direito: externo(-1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 },
  };
  construirCarroceria(pecas);
  construirDetalhes(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);
  return { pecas, volante: null, eixoVolante: [0.375, 0.9, 0.4], inclinacaoVolante: 0.42, espelhos, olho: OLHO, cor: '#b9bdc1', acabamento: 'metalico', roda: 'diamante', corSeta: '#cfc6b8' };
}

export const criar: FabricaCarro = (f) => montar(f, 'vertice', () => projetar(true));
export const criarEstacionado: FabricaCarro = (f) => montar(f, 'vertice-parado', () => projetar(false), true);
