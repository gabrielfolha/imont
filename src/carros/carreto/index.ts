/** Picape leve de cabine dupla e duas portas, com molduras pretas, barra atrás da cabine e caçamba aberta. */
import { limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import type { FabricaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { carreto } from './ficha';

export const ficha = carreto;
const OLHO: P3 = [0.36, 1.27, -0.1];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.16) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.9 * l, 1.045, 0.7];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.114, raio: 0.052 };
  };
  const ci: P3 = [0, 1.33, 0.45];
  const espelhos = { esquerdo: externo(1), direito: externo(-1), interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 } };
  construirCarroceria(pecas);
  return { pecas, volante: null, eixoVolante: [0.36, 0.9, 0.4], inclinacaoVolante: 0.42, espelhos, olho: OLHO, cor: '#e9ebea', acabamento: 'solido', roda: 'liga-nove' };
}

export const criar: FabricaCarro = (f) => montar(f, 'carreto', () => projetar(true));
/** Versão para carro parado no cenário. */
export const criarEstacionado: FabricaCarro = (f) => montar(f, 'carreto-parado', () => projetar(false), true);
