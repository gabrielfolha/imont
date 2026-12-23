/** Ônibus urbano de piso baixo com motor atrás: três portas à direita, letreiro aceso e rodado duplo. */
import { Euler, Matrix4 } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho } from '../comum/montagem';
import type { PoseEspelho } from '../comum/montagem';
import { base } from '../comum/pecas';
import type { FabricaCarro, FichaCarro, ModeloCarro } from '../tipos';
import type { Servico } from '../../vida/servicos';
import { ficha } from './ficha';
import { construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno, soleiras } from './detalhes';
import { EIXO_VOLANTE, INCLINACAO_VOLANTE, OLHO, construirInterior, construirVolante, painelVivo } from './interior';
import { B, TOTAL } from './materiais';
import { aprontar, criarPecasOnibus, montarOnibus } from './montagem';
import type { ProjetoOnibus } from './montagem';
import { portasFechadas } from './portas';

export { ficha } from './ficha';

export { rodasNovas } from './rodas';

function* projetar(completo: boolean): Servico<ProjetoOnibus> {
  const pecas = criarPecasOnibus(!completo);
  // a chapa escurece perto do chão e por baixo
  pecas.pintura.aoDe = (p, n) => misturar(0.5, 1, suave((p[1] - 0.3) / 0.7)) * misturar(1, 0.4, limitar(-n[1]));
  const espelho = (centro: P3, largura: number, altura: number, raio: number, abertura: number, queda: number): PoseEspelho => ({ centro, normal: apontarEspelho(centro, OLHO, abertura, queda), largura, altura, raio });
  const espelhos = {
    esquerdo: espelho([1.47, 2.06, 5.74], 0.21, 0.42, 0.045, 0.05, 0.06),
    direito: espelho([-1.47, 2.06, 5.92], 0.21, 0.42, 0.045, -0.05, 0.06),
    interno: espelho([0.02, 2.36, 5.36], 0.34, 0.13, 0.03, 0, 0.09),
  };
  yield* construirCarroceria(pecas);
  yield;
  yield* construirDetalhes(pecas);
  yield;
  soleiras(pecas);
  yield* construirInterior(pecas, completo);
  yield;
  espelhoExterno(pecas, 1, espelhos.esquerdo);
  espelhoExterno(pecas, -1, espelhos.direito);
  conchaInterna(pecas.paleta, espelhos.interno);

  let volante: Malha | null = null;
  if (completo) construirVolante((volante = new Malha('paleta', TOTAL)));
  else {
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(B.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0.001], e.largura, e.altura, [0, 0, 0]));
    portasFechadas(pecas);
  }
  return { pecas, volante, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO, cor: '#0b8a7d', painel: completo ? painelVivo : null };
}

/** O ônibus com as portas na mão de quem dirige o trânsito: 0 fechadas, 1 abertas. */
export function criarComPortas(f: FichaCarro = ficha): ModeloCarro & { portas: { abrir(fracao: number): void } } {
  const m = montarOnibus(f, 'onibus', () => projetar(true), false);
  return { ...m, portas: m.portas! };
}

/** O mesmo, um pouco por passo: inteiro ele toma uns quarenta milissegundos, que na rua seriam um tranco. */
export function* criarComPortasAosPoucos(f: FichaCarro = ficha): Servico<ReturnType<typeof criarComPortas>> {
  yield* aprontar(f, 'onibus', () => projetar(true), false);
  return criarComPortas(f);
}

export const criar: FabricaCarro = criarComPortas;

/** Versão leve, para o ônibus parado no cenário. As portas vêm fechadas e assadas na malha. */
export const criarEstacionado: FabricaCarro = (f) => montarOnibus(f, 'onibus-parado', () => projetar(false), true);
