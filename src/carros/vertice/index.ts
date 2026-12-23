/** Sedã médio de 2015: cunha, teto de cupê, tampa curta com aba, e o quadro de ponteiros azuis. */
import type { BufferGeometry, Mesh } from 'three';
import { Malha, misturar, limitar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { base, criarPecas } from '../comum/pecas';
import { conjuntos } from '../conjuntos';
import { rodas } from '../rodas';
import type { FabricaCarro, FichaCarro, ModeloCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo, volanteParado } from './interior';
import { atlasVertice } from './mostradores';
import { rodaDeFabrica, rodaParada, rodasNovas } from './rodas';

export { rodasNovas };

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

const FABRICA = rodasNovas[0]!.id;
const RODA = rodas.some((r) => r.id === FABRICA) ? FABRICA : 'diamante';

const OLHO: P3 = [0.375, 1.285, -0.16];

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
  construirInterior(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);
  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    volanteParado(pecas.paleta);
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of [espelhos.esquerdo, espelhos.direito]) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#b9bdc1', acabamento: 'metalico', roda: RODA, corSeta: '#cfc6b8', painel: painelVivo, atlas: atlasVertice,
  };
}

/** Troca as rodas do catálogo pelas de fábrica, enquanto o desenho não entra nele. */
const prontas = new Map<string, BufferGeometry>();
function calcar(c: ModeloCarro, f: FichaCarro, chave: string, fazer: (raio: number, largura: number) => BufferGeometry) {
  let g = prontas.get(chave);
  if (!g) prontas.set(chave, (g = fazer(f.raioRoda, f.larguraPneu)));
  for (const r of Object.values(c.rodas)) (r.children[0] as Mesh).geometry = g;
  return c;
}

export const criar: FabricaCarro = (f) => {
  const c = montar(f, 'vertice', () => projetar(true));
  return RODA === FABRICA ? c : calcar(c, f, 'dirigida', rodaDeFabrica);
};
export const criarEstacionado: FabricaCarro = (f) => calcar(montar(f, 'vertice-parado', () => projetar(false), true), f, 'parada', rodaParada);
