/** Quadradinho 1.0: hatch popular de quatro portas, alto e estreito, branco de firma e com a escada no teto. */
import { Euler, Matrix4 } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { base, criarPecas } from '../comum/pecas';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro, ModeloCarro } from '../tipos';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { criarEscada } from './escada';
import { EIXO_VOLANTE, INCLINACAO_VOLANTE, X_MOTORISTA, construirInterior, construirVolante, painelVivo } from './interior';
import { atlasQuadradinho } from './mostradores';
import { geometriaRodaParada } from './rodas';

export const ficha: FichaCarro = {
  ...conjuntos.quadradinho,
  id: 'quadradinho',
  nome: 'Quadradinho 1.0',
  comprimento: 3.644,
  largura: 1.548,
  altura: 1.445,
  entreEixos: 2.361,
  balancoDianteiro: 0.715,
  bitolaDianteira: 1.337,
  bitolaTraseira: 1.357,
  raioRoda: 0.281,
  larguraPneu: 0.145,
  vaoLivre: 0.146,
  massa: 825,
  alturaCG: 0.54,
  pesoDianteiro: 0.62,
  tracao: 'dianteira',
  diametroGiro: 10,
  voltasVolante: 4,
};

const OLHO: P3 = [X_MOTORISTA, 1.255, -0.15];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  // oclusão: o que está perto do chão ou virado para baixo recebe menos céu
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.12) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));

  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.838 * l, 1.035, 0.452];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.02), largura: 0.152, altura: 0.098, raio: 0.022 };
  };
  const ci: P3 = [0, 1.312, 0.285];
  const espelhos = {
    esquerdo: externo(1),
    direito: externo(-1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.225, altura: 0.058, raio: 0.018 },
  };

  construirCarroceria(pecas);
  construirDetalhes(pecas, completo);
  construirInterior(pecas, completo);
  espelhoExterno(pecas, 1, espelhos.esquerdo, completo);
  espelhoExterno(pecas, -1, espelhos.direito, completo);
  conchaInterna(pecas.paleta, espelhos.interno);

  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) construirVolante(volante);
  else {
    // carro de cenário: volante e vidros dos espelhos entram na malha geral
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas,
    volante: completo ? volante : null,
    eixoVolante: EIXO_VOLANTE,
    inclinacaoVolante: INCLINACAO_VOLANTE,
    espelhos,
    olho: OLHO,
    cor: '#e9e9e6',
    acabamento: 'solido',
    roda: 'calota-raiada',
    atlas: atlasQuadradinho,
    painel: painelVivo,
  };
}

/** A ficha mede o carro sem a escada; ela vem num grupo à parte, chamado `escada`, que dá para esconder. */
const comEscada = (c: ModeloCarro, leve: boolean) => {
  c.grupo.add(criarEscada(leve));
  return c;
};

export const criar: FabricaCarro = (f) => comEscada(montar(f, 'quadradinho', () => projetar(true)), false);

/** Versão para carro parado no cenário: sem miudezas, com volante e espelhos assados. */
export const criarEstacionado: FabricaCarro = (f) => {
  const c = comEscada(montar(f, 'quadradinho-parado', () => projetar(false), true), true);
  rodaParada ??= geometriaRodaParada(f.raioRoda, f.larguraPneu);
  for (const g of Object.values(c.rodas)) for (const o of g.children) (o as Mesh).geometry = rodaParada;
  return c;
};
let rodaParada: BufferGeometry | null = null;

export { rodasNovas } from './rodas';
