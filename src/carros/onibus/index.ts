/** Ônibus urbano de piso baixo com motor atrás: três portas à direita, letreiro aceso e rodado duplo. */
import { Euler, Matrix4 } from 'three';
import { Malha, limitar, misturar, suave } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { apontarEspelho } from '../comum/montagem';
import type { PoseEspelho } from '../comum/montagem';
import { base } from '../comum/pecas';
import { conjuntos } from '../conjuntos';
import type { FabricaCarro, FichaCarro, ModeloCarro } from '../tipos';
import { ALTURA_TOTAL, construirCarroceria } from './carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno, soleiras } from './detalhes';
import { EIXO_VOLANTE, INCLINACAO_VOLANTE, OLHO, construirInterior, construirVolante, painelVivo } from './interior';
import { B, TOTAL } from './materiais';
import { criarPecasOnibus, montarOnibus } from './montagem';
import type { ProjetoOnibus } from './montagem';
import { portasFechadas } from './portas';

export { rodasNovas } from './rodas';

export const ficha: FichaCarro = {
  ...conjuntos.onibus,
  id: 'onibus',
  nome: 'Ônibus urbano',
  comprimento: 12.8,
  largura: 2.55,
  altura: ALTURA_TOTAL,
  entreEixos: 6.5,
  balancoDianteiro: 2.78,
  bitolaDianteira: 2.1,
  bitolaTraseira: 1.8,
  raioRoda: 0.515,
  larguraPneu: 0.29,
  vaoLivre: 0.26,
  massa: 11500,
  alturaCG: 1.05,
  pesoDianteiro: 0.37,
  tracao: 'traseira',
  diametroGiro: 24.8,
  voltasVolante: 5,
};

function projetar(completo: boolean): ProjetoOnibus {
  const pecas = criarPecasOnibus(!completo);
  // a chapa escurece perto do chão e por baixo
  pecas.pintura.aoDe = (p, n) => misturar(0.5, 1, suave((p[1] - 0.3) / 0.7)) * misturar(1, 0.4, limitar(-n[1]));
  const espelho = (centro: P3, largura: number, altura: number, raio: number, abertura: number, queda: number): PoseEspelho => ({ centro, normal: apontarEspelho(centro, OLHO, abertura, queda), largura, altura, raio });
  const espelhos = {
    esquerdo: espelho([1.47, 2.06, 5.74], 0.21, 0.42, 0.045, 0.05, 0.06),
    direito: espelho([-1.47, 2.06, 5.92], 0.21, 0.42, 0.045, -0.05, 0.06),
    interno: espelho([0.02, 2.36, 5.36], 0.34, 0.13, 0.03, 0, 0.09),
  };
  construirCarroceria(pecas);
  construirDetalhes(pecas);
  soleiras(pecas);
  construirInterior(pecas, completo);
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

export const criar: FabricaCarro = criarComPortas;

/** Versão leve, para o ônibus parado no cenário. As portas vêm fechadas e assadas na malha. */
export const criarEstacionado: FabricaCarro = (f) => montarOnibus(f, 'onibus-parado', () => projetar(false), true);
