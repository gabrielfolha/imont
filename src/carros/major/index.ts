/** SUV grande de sete lugares: teto preto, grade larga e baixa, faróis finos e caixas de roda em trapézio. */
import { limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import { Malha } from '../comum/malha';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { atlasMajor, COLUNAS } from './mostradores';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro } from '../tipos';

export const ficha: FichaCarro = {
  ...conjuntos.major,
  id: 'major', nome: 'Trilha Major',
  comprimento: 4.769, largura: 1.859, altura: 1.7, entreEixos: 2.794, balancoDianteiro: 0.93,
  bitolaDianteira: 1.577, bitolaTraseira: 1.589, raioRoda: 0.359, larguraPneu: 0.235, vaoLivre: 0.212,
  massa: 1943, alturaCG: 0.66, pesoDianteiro: 0.57, tracao: 'integral', diametroGiro: 11.5, voltasVolante: 2.8,
};

const OLHO: P3 = [0.375, 1.44, 0.02];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.placas = new Malha('uv', COLUNAS, false, !completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.18) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.93 * l, 1.225, 0.6];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.19, altura: 0.135, raio: 0.05 };
  };
  const ci: P3 = [0, 1.5, 0.5];
  const espelhos = {
    esquerdo: externo(1),
    direito: externo(-1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 },
  };
  construirCarroceria(pecas);
  construirDetalhes(pecas);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);
  return {
    pecas, volante: null, eixoVolante: [0.375, 1.1, 0.4], inclinacaoVolante: 0.4, espelhos, olho: OLHO,
    cor: '#3b3e42', acabamento: 'metalico', roda: 'diamante', corSeta: '#c9c4b8', atlas: atlasMajor,
  };
}

export const criar: FabricaCarro = (f) => montar(f, 'major', () => projetar(true));
/** Versão para carro parado no cenário. */
export const criarEstacionado: FabricaCarro = (f) => montar(f, 'major-parado', () => projetar(false), true);
