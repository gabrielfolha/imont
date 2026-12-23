/** Utilitário médio de caixote: teto branco em degrau, molduras pretas e quadro claro na grade. */
import { Euler, Matrix4, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS, aplicarAcabamento, materialPintura } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { base, criarPecas } from '../comum/pecas';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import type { PecasCerrado } from './carroceria';
import { EIXO_VOLANTE, INCLINACAO_VOLANTE, construirInterior, construirVolante, painelVivo } from './interior';
import { atlasCerrado } from './mostradores';
import { geometriaRodaParada, rodasNovas } from './rodas';
import { rodas } from '../rodas';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';

export const ficha: FichaCarro = {
  ...conjuntos.cerrado,
  id: 'cerrado',
  nome: 'Cerrado',
  comprimento: 4.387,
  largura: 1.887,
  altura: 1.776,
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

/** A roda de fábrica vale assim que entrar no catálogo; até lá, a mais parecida. */
const RODA = rodas.some((r) => r.id === rodasNovas[0]!.id) ? rodasNovas[0]!.id : 'aco-calota';

const OLHO: P3 = [0.38, 1.44, -0.16];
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
  construirInterior(pecas, completo);
  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  const { branco: _b, ...comuns } = pecas;
  brancos.set(completo, branco.geometria());
  return { pecas: comuns, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO, cor: '#86c2e0', acabamento: 'solido', roda: RODA, corSeta: '#d8d3c8', painel: painelVivo, atlas: atlasCerrado };
}

export const criar: FabricaCarro = (f) => comBranco(montar(f, 'cerrado', () => projetar(true)), true);
export const criarEstacionado: FabricaCarro = (f) => {
  const c = comBranco(montar(f, 'cerrado-parado', () => projetar(false), true), false);
  // a roda leve do catálogo gastaria sozinha metade do orçamento do carro parado
  rodaParada ??= geometriaRodaParada(f.raioRoda, f.larguraPneu);
  for (const g of Object.values(c.rodas)) (g.children[0] as Mesh).geometry = rodaParada;
  return c;
};
let rodaParada: BufferGeometry | undefined;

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
