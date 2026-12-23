/** Pícolo: hatch compacto e alto de cinco portas, de 2010, com cabine e quadro de luz azul. */
import { Euler, Matrix4 } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { limitar, Malha, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { base, criarPecas } from '../comum/pecas';
import { rodas } from '../rodas';
import type { FabricaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo } from './interior';
import { atlasPicolo } from './mostradores';
import { geometriaRodaParada, rodasNovas } from './rodas';

export { ficha } from './ficha';
export { rodasNovas };

/** A roda de fábrica vale assim que entrar no catálogo; até lá, a mais parecida. */
const RODA = rodas.some((r) => r.id === rodasNovas[0]!.id) ? rodasNovas[0]!.id : 'liga-nove';

const OLHO: P3 = [0.36, 1.298, -0.06];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.14) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.872 * l, 1.072, 0.5];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.114, raio: 0.045 };
  };
  const ci: P3 = [0, 1.3, 0.42];
  const espelhos = { esquerdo: externo(1), direito: externo(-1), interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 } };
  construirCarroceria(pecas, completo);
  construirDetalhes(pecas, completo);
  construirInterior(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo, completo);
  espelhoExterno(pecas, -1, espelhos.direito, completo);
  conchaInterna(pecas.paleta, espelhos.interno);

  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#86080c', acabamento: 'solido', roda: RODA,
    painel: painelVivo, atlas: atlasPicolo,
  };
}

export const criar: FabricaCarro = (f) => montar(f, 'picolo', () => projetar(true));
/** Versão para carro parado no cenário. */
export const criarEstacionado: FabricaCarro = (f) => {
  const c = montar(f, 'picolo-parado', () => projetar(false), true);
  // a roda leve do catálogo gastaria sozinha metade do orçamento do carro parado
  rodaParada ??= geometriaRodaParada(f.raioRoda, f.larguraPneu);
  for (const g of Object.values(c.rodas)) (g.children[0] as Mesh).geometry = rodaParada;
  return c;
};
let rodaParada: BufferGeometry | undefined;
