/** Utilitário médio de cinco lugares: frente em pé, para-lamas quadrados, teto preto e friso cromado sobre as portas. */
import type { MeshPhysicalMaterial, Mesh } from 'three';
import { Euler, Matrix4 } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { base, criarPecas } from '../comum/pecas';
import { rodas } from '../rodas';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { EIXO_VOLANTE, INCLINACAO_VOLANTE, construirInterior, construirVolante, painelVivo } from './interior';
import { atlasNorte } from './mostradores';
import { geometriaRodaParada, rodasNovas } from './rodas';

export { rodasNovas };

export const ficha: FichaCarro = {
  ...conjuntos.norte,
  id: 'norte', nome: 'Trilha Norte', comprimento: 4.404, largura: 1.819, altura: 1.625, entreEixos: 2.636, balancoDianteiro: 0.917,
  bitolaDianteira: 1.55, bitolaTraseira: 1.545, raioRoda: 0.347, larguraPneu: 0.235, vaoLivre: 0.205, massa: 1585, alturaCG: 0.62, pesoDianteiro: 0.59,
  tracao: 'dianteira', diametroGiro: 11.3, voltasVolante: 2.7,
};

const OLHO: P3 = [0.37, 1.35, -0.17];
/** A roda de fábrica entra sozinha quando estiver no catálogo. */
const RODA = rodas.some((r) => r.id === rodasNovas[0]!.id) ? rodasNovas[0]!.id : 'diamante';

function projetar(completo: boolean): Projeto {
  // pintura com cor por vértice: o teto é preto em qualquer cor de carro
  const pecas = { ...criarPecas(!completo), pintura: new Malha('pintura', 1, true, !completo) };
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.16) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.918 * l, 1.212, 0.535];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.18, altura: 0.124, raio: 0.042 };
  };
  const ci: P3 = [0, 1.43, 0.4];
  const espelhos = {
    esquerdo: externo(1),
    direito: externo(-1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.245, altura: 0.066, raio: 0.02 },
  };
  construirCarroceria(pecas);
  construirDetalhes(pecas);
  construirInterior(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);
  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of [espelhos.esquerdo, espelhos.direito]) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#eceeec', acabamento: 'metalico', roda: RODA, corSeta: '#b0622a', painel: painelVivo, atlas: atlasNorte,
  };
}

const bicolor = (m: ReturnType<FabricaCarro>) => {
  ((m.grupo.getObjectByName('pintura') as Mesh).material as MeshPhysicalMaterial).vertexColors = true;
  return m;
};
export const criar: FabricaCarro = (f) => bicolor(montar(f, 'norte', () => projetar(true)));
/** Versão para carro parado no cenário. */
export const criarEstacionado: FabricaCarro = (f) => {
  const c = bicolor(montar(f, 'norte-parado', () => projetar(false), true));
  // a roda leve do catálogo gastaria sozinha metade do orçamento do carro parado
  for (const g of Object.values(c.rodas)) (g.children[0] as Mesh).geometry = geometriaRodaParada(f.raioRoda, f.larguraPneu);
  return c;
};
