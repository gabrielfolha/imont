/** SUV grande de sete lugares: teto preto, grade larga e baixa, faróis finos e caixas de roda em trapézio. */
import { Euler, Matrix4 } from 'three';
import type { Mesh } from 'three';
import { limitar, Malha, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { base, criarPecas } from '../comum/pecas';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo } from './interior';
import { atlasMajor, COLUNAS } from './mostradores';
import { rodaParada } from './rodas';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro } from '../tipos';

export const ficha: FichaCarro = {
  ...conjuntos.major,
  id: 'major', nome: 'Trilha Major',
  comprimento: 4.769, largura: 1.859, altura: 1.7, entreEixos: 2.794, balancoDianteiro: 0.93,
  bitolaDianteira: 1.577, bitolaTraseira: 1.589, raioRoda: 0.359, larguraPneu: 0.235, vaoLivre: 0.212,
  massa: 1943, alturaCG: 0.66, pesoDianteiro: 0.57, tracao: 'integral', diametroGiro: 11.5, voltasVolante: 2.8,
};

const OLHO: P3 = [0.375, 1.47, 0];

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
  construirInterior(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);
  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    // parado: volante e espelhos entram na paleta, sem desenho a mais
    const m = pecas.paleta;
    m.com(new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number])), () => construirVolante(m));
    m.tinta(T.ligaSombra, 0.7);
    for (const e of Object.values(espelhos)) m.com(base(e.centro, e.normal), () => m.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#3b3e42', acabamento: 'metalico', roda: 'estrela-19', corSeta: '#c9c4b8', painel: painelVivo, atlas: atlasMajor,
  };
}

export const criar: FabricaCarro = (f) => montar(f, 'major', () => projetar(true));
/** Versão para carro parado no cenário, com a roda de fábrica já simplificada. */
export const criarEstacionado: FabricaCarro = (f) => {
  const carro = montar(f, 'major-parado', () => projetar(false), true);
  const roda = rodaParada(f.raioRoda, f.larguraPneu);
  for (const g of Object.values(carro.rodas)) for (const o of g.children) (o as Mesh).geometry = roda;
  return carro;
};
export { rodasNovas } from './rodas';
