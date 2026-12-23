/** Cupê médio de luxo de duas portas: capô comprido, teto em arco até a tampa curta e vidro lateral sem moldura. */
import { Euler, Matrix4 } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { rodas } from '../rodas';
import type { FabricaCarro, FichaCarro, ModeloCarro } from '../tipos';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { base, criarPecas } from '../comum/pecas';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo, X_MOTORISTA } from './interior';
import { atlasSterna } from './mostradores';
import { rodaDeFabrica, rodaParada, rodasNovas } from './rodas';

export { ficha } from './ficha';
export { rodasNovas };

/** A roda de fábrica vale assim que entrar no catálogo; até lá, a mais parecida segura o lugar. */
const FABRICA = rodasNovas[0]!.id;
const RODA = rodas.some((r) => r.id === FABRICA) ? FABRICA : 'liga-nove';

const OLHO: P3 = [X_MOTORISTA, 1.18, -0.2];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.12) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.905 * l, 1.03, 0.36];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.115, raio: 0.045 };
  };
  const ci: P3 = [0, 1.245, 0.265];
  const espelhos = {
    esquerdo: externo(1),
    direito: externo(-1),
    interno: { centro: ci, normal: apontarEspelho(ci, OLHO, 0, 0.05), largura: 0.23, altura: 0.06, raio: 0.022 },
  };
  construirCarroceria(pecas);
  construirDetalhes(pecas);
  construirInterior(pecas);
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);

  const volante = new Malha('paleta', TOTAL_TINTAS);
  if (completo) {
    conchaInterna(pecas.paleta, espelhos.interno);
    construirVolante(volante);
  } else {
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#e9eae8', acabamento: 'solido', roda: RODA, corSeta: '#b9b4ab',
    painel: painelVivo, atlas: atlasSterna,
  };
}

/** Põe as rodas de fábrica no lugar das do catálogo. `definirRoda` continua valendo depois. */
const prontas = new Map<string, BufferGeometry>();
function calcar(c: ModeloCarro, f: FichaCarro, chave: string, fazer: (raio: number, largura: number) => BufferGeometry) {
  let g = prontas.get(chave);
  if (!g) prontas.set(chave, (g = fazer(f.raioRoda, f.larguraPneu)));
  for (const r of Object.values(c.rodas)) (r.children[0] as Mesh).geometry = g;
  return c;
}

export const criar: FabricaCarro = (f) => {
  const c = montar(f, 'sterna', () => projetar(true));
  return RODA === FABRICA ? c : calcar(c, f, 'dirigida', rodaDeFabrica);
};

/** Versão para carro parado no cenário. */
export const criarEstacionado: FabricaCarro = (f) => calcar(montar(f, 'sterna-parado', () => projetar(false), true), f, 'parada', rodaParada);
