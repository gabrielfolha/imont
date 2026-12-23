/** Crossover cupê de 2013: ombro alto, friso cromado do farol à coluna, teto de vidro preto em gota e cabine de cockpit. */
import { Euler, Matrix4 } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { apontarEspelho, montar } from '../comum/montagem';
import type { PoseEspelho, Projeto } from '../comum/montagem';
import { base, criarPecas } from '../comum/pecas';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo } from './interior';
import { atlasParado, atlasS5 } from './mostradores';
import { linguaDoEspelho } from './teto';
import type { FabricaCarro } from '../tipos';

export { ficha } from './ficha';

const OLHO: P3 = [0.385, 1.285, -0.1];

/** O que fica na frente do motorista guarda a forma; assoalho, porta-malas e vão das rodas cedem primeiro. */
function pesoDirigido([x, y, z]: P3): number {
  const a = Math.abs(x);
  if (y < 0.24 && a < 0.8) return 0.1;
  if (a < 0.8 && y < 0.95 && z < -1.25 && z > -1.9) return 0.2;
  if (a > 0.16 && a < 0.7 && y < 0.42 && z < 0.4 && z > -1.2) return 0.4;
  if (a < 0.86 && y > 0.5 && z > -0.1 && z < 0.75) return a < 0.23 ? 14 : 4;
  return a < 0.86 && y > 0.27 && y < 1.1 && z > -1.2 && z < 1.15 ? 2 : 1;
}

/** Console, coluna do meio e console do teto têm recortes com teclas: ali a beirada de chapa não se mexe. */
const firme = ([x, y, z]: P3) => (Math.abs(x) < 0.19 && z > -0.1 && z < 0.72 && y > 0.5 && y < 1.06) || (Math.abs(x) < 0.16 && y > 1.3 && z > -0.4 && z < 0.5);

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.12) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.975 * l, 1.112, 0.555];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.168, altura: 0.12, raio: 0.045 };
  };
  // no dirigido o espelho pende da ponta do console do teto; o parado não tem o console
  const ci: P3 = completo ? [0, 1.345, 0.455] : [0, 1.375, 0.4];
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
  if (completo) linguaDoEspelho(pecas.paleta, ci);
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
    cor: '#4a4038', acabamento: 'metalico', roda: 'cata-vento', corSeta: '#b3a08a', alvo: 48700, pesoDirigido, firme, alvoParado: 9300,
    painel: painelVivo, atlas: completo ? atlasS5 : atlasParado,
  };
}

export const criar: FabricaCarro = (ficha) => montar(ficha, 'lumiar-s5', () => projetar(true));

/** Versão para carro parado no cenário. */
export const criarEstacionado: FabricaCarro = (ficha) => montar(ficha, 'lumiar-s5-parado', () => projetar(false), true);
