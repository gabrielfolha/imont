/** Picape média de cabine dupla, geração atual: capô alto e reto, lanternas em pé, caçamba aberta. */
import { Euler, Matrix4 } from 'three';
import type { Mesh } from 'three';
import { limitar, Malha, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { base, criarPecas } from '../comum/pecas';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo } from './interior';
import { atlasTufao } from './mostradores';
import { rodaParada } from './rodas';
import { construirTraseira, placaDeTras } from './traseira';

export const ficha: FichaCarro = {
  ...conjuntos.tufao,
  id: 'tufao',
  nome: 'Tufão 4x4',
  comprimento: 5.36,
  largura: 1.93,
  altura: 1.815,
  entreEixos: 3.13,
  balancoDianteiro: 0.93,
  bitolaDianteira: 1.57,
  bitolaTraseira: 1.565,
  raioRoda: 0.388,
  larguraPneu: 0.265,
  vaoLivre: 0.222,
  massa: 2130,
  alturaCG: 0.7,
  pesoDianteiro: 0.57,
  tracao: 'integral',
  diametroGiro: 12.4,
  voltasVolante: 3.2,
};

const OLHO: P3 = [0.38, 1.525, -0.03];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.3) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.965 * l, 1.34, 0.655];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.145, raio: 0.03 };
  };
  const ci: P3 = [0, 1.585, 0.48];
  const espelhos = {
    esquerdo: externo(1),
    direito: externo(-1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.24, altura: 0.064, raio: 0.022 },
  };
  construirCarroceria(pecas);
  construirDetalhes(pecas);
  construirTraseira(pecas);
  placaDeTras(pecas);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);
  construirInterior(pecas, completo);
  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta, false));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#c4640c', acabamento: 'metalico', roda: 'trilha-seis', corSeta: '#c2b6a4',
    painel: painelVivo, atlas: atlasTufao,
  };
}

export const criar: FabricaCarro = (f) => montar(f, 'tufao', () => projetar(true));

/** Versão para carro parado no cenário. Nasce com a roda leve daqui; `definirRoda` continua valendo com o catálogo. */
export const criarEstacionado: FabricaCarro = (f) => {
  const carro = montar(f, 'tufao-parado', () => projetar(false), true);
  const roda = rodaParada(f.raioRoda, f.larguraPneu);
  for (const g of Object.values(carro.rodas)) for (const o of g.children) (o as Mesh).geometry = roda;
  return carro;
};
