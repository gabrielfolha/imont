/** Pícolo: hatch compacto e alto de cinco portas, de 2010, com cabine e quadro de luz azul. */
import { limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import type { FabricaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';

export { ficha } from './ficha';
export { rodasNovas } from './rodas';

const OLHO: P3 = [0.36, 1.255, -0.1];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.14) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.875 * l, 1.07, 0.5];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.114, raio: 0.045 };
  };
  const ci: P3 = [0, 1.3, 0.42];
  const espelhos = { esquerdo: externo(1), direito: externo(-1), interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 } };
  construirCarroceria(pecas, completo);
  construirDetalhes(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo, completo);
  espelhoExterno(pecas, -1, espelhos.direito, completo);
  conchaInterna(pecas.paleta, espelhos.interno);
  return { pecas, volante: null, eixoVolante: [0.36, 0.9, 0.33], inclinacaoVolante: 0.42, espelhos, olho: OLHO, cor: '#86080c', acabamento: 'solido', roda: 'liga-cinco-duplos' };
}

export const criar: FabricaCarro = (f) => montar(f, 'picolo', () => projetar(true));
export const criarEstacionado: FabricaCarro = (f) => montar(f, 'picolo-parado', () => projetar(false), true);
