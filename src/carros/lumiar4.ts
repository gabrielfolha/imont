/** Hatch médio de cinco portas de 2011: teto em arco, lanternas altas, painel no centro e volante de miolo fixo. */
import { Euler, Matrix4 } from 'three';
import { Malha, limitar, misturar, suave } from './comum/malha';
import type { P3 } from './comum/malha';
import { T, TOTAL_TINTAS } from './comum/materiais';
import { apontarEspelho, montar } from './comum/montagem';
import type { PoseEspelho, Projeto } from './comum/montagem';
import { base, criarPecas } from './comum/pecas';
import { construirCarroceria } from './lumiar4/carroceria';
import { conchaInterna, construirDetalhes, espelhoExterno } from './lumiar4/detalhes';
import { construirInterior, construirVolante, EIXO_VOLANTE, INCLINACAO_VOLANTE, painelVivo } from './lumiar4/interior';
import { atlasLumiar } from './lumiar4/mostradores';
import type { FabricaCarro } from './tipos';

const OLHO: P3 = [0.365, 1.27, -0.14];

function projetar(completo: boolean): Projeto {
  const pecas = criarPecas(!completo);
  pecas.pintura.aoDe = (p, n) => misturar(0.45, 1, suave((p[1] - 0.12) / 0.5)) * misturar(1, 0.4, limitar(-n[1]));
  const externo = (l: number): PoseEspelho => {
    const centro: P3 = [0.888 * l, 1.045, 0.5];
    return { centro, normal: apontarEspelho(centro, OLHO, 0.05 * l, 0.03), largura: 0.17, altura: 0.114, raio: 0.052 };
  };
  const ci: P3 = [0, 1.316, 0.4];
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
    const m = new Matrix4().makeRotationFromEuler(new Euler(INCLINACAO_VOLANTE, 0, 0)).setPosition(...(EIXO_VOLANTE as [number, number, number]));
    pecas.paleta.com(m, () => construirVolante(pecas.paleta));
    pecas.paleta.tinta(T.cromado, 0.9);
    for (const e of Object.values(espelhos)) pecas.paleta.com(base(e.centro, e.normal), () => pecas.paleta.retangulo([0, 0, 0], e.largura * 0.97, e.altura * 0.94, [0, 0, 0]));
  }
  return {
    pecas, volante: completo ? volante : null, eixoVolante: EIXO_VOLANTE, inclinacaoVolante: INCLINACAO_VOLANTE, espelhos, olho: OLHO,
    cor: '#0b0c0e', acabamento: 'metalico', roda: 'liga-nove', corSeta: '#b3a08a', alvo: 43300, alvoParado: 9300,
    painel: painelVivo, atlas: atlasLumiar,
  };
}

export const criarLumiar4: FabricaCarro = (ficha) => montar(ficha, 'lumiar4', () => projetar(true));

/** Versão para carro parado no cenário. */
export const criarLumiar4Estacionado: FabricaCarro = (ficha) => montar(ficha, 'lumiar4-parado', () => projetar(false), true);
