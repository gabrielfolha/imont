/** Picape leve de cabine dupla e duas portas, com molduras pretas, barra atrás da cabine e caçamba aberta. */
import type { Mesh } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { TOTAL_TINTAS } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { criarPecas } from '../comum/pecas';
import type { FabricaCarro } from '../tipos';
import { construirCacamba } from './cacamba';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { carreto } from './ficha';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo, X_MOTORISTA } from './interior';
import { atlasCarreto } from './mostradores';
import { rodaParada, rodasNovas } from './rodas';

export const ficha = carreto;
const OLHO: P3 = [X_MOTORISTA, 1.29, -0.12];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.16) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.9 * l, 1.05, 0.7];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.114, raio: 0.045 };
  };
  const ci: P3 = [0, 1.345, 0.42];
  const espelhos = { esquerdo: externo(1), direito: externo(-1), interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.02 } };
  construirCarroceria(pecas);
  construirCacamba(pecas);
  construirDetalhes(pecas);
  construirInterior(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  if (completo) conchaInterna(pecas.paleta, espelhos.interno);
  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#e9ebea', acabamento: 'solido', roda: rodasNovas[0]!.id, corSeta: '#d3d6d4', painel: painelVivo, atlas: atlasCarreto,
  };
}

export const criar: FabricaCarro = (f) => montar(f, 'carreto', () => projetar(true));
/** Versão para carro parado no cenário. Nasce com uma roda leve de desenho próprio; `definirRoda` segue com o catálogo. */
export const criarEstacionado: FabricaCarro = (f) => {
  const c = montar(f, 'carreto-parado', () => projetar(false), true);
  const g = rodaParada(f.raioRoda, f.larguraPneu);
  for (const r of Object.values(c.rodas)) (r.children[0] as Mesh).geometry = g;
  return c;
};
