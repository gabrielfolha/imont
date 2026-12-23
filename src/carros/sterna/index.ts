import type { FabricaCarro } from '../tipos';
import { limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';

export { ficha } from './ficha';

const OLHO: P3 = [0.37, 1.17, -0.2];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.12) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.905 * l, 1.03, 0.36];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.115, raio: 0.045 };
  };
  const ci: P3 = [0, 1.24, 0.3];
  const espelhos = {
    esquerdo: externo(1),
    direito: externo(-1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 },
  };
  construirCarroceria(pecas);
  construirDetalhes(pecas);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  if (completo) conchaInterna(pecas.paleta, espelhos.interno);
  return { pecas, volante: null, eixoVolante: [0.37, 0.86, 0.3], inclinacaoVolante: 0.42, espelhos, olho: OLHO, cor: '#e9eae8', acabamento: 'solido', roda: 'liga-nove', corSeta: '#b9b4ab' };
}

export const criar: FabricaCarro = (f) => montar(f, 'sterna', () => projetar(true));
export const criarEstacionado: FabricaCarro = (f) => montar(f, 'sterna-parado', () => projetar(false), true);
