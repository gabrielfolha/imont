import { sorteio } from '../mapa/sorteio';
import type { MedidasVia, PecaVia } from './formato';
import type { P3 } from './malha';
import { type Idade, marcar } from './marca-asfalto';
import { VAGA, ladosCheios, paraNaRua } from './parados';
import { semente } from './trechos';

/*
 * A idade de cada quarteirão de asfalto, e a marca (marca-asfalto.ts) que cada rua leva. Tudo sai do número do trecho: a mesma rua é sempre a mesma.
 */

/** Que parte dos quarteirões foi recapeada há pouco. */
const NOVAS: Record<PecaVia['tipo'], number> = { rodovia: 0.3, avenida: 0.3, coletora: 0.16, rua: 0.07, servico: 0 };

export function idadeDe({ trecho, tipo }: Pick<MedidasVia, 'tipo'> & { trecho: number }): Idade {
  const q = sorteio(semente(trecho, 5))();
  return q < NOVAS[tipo] ? 'nova' : q > 0.68 ? 'velha' : 'comum';
}

/** A marca de uma peça de rua. As faixas são as do trânsito: o trilho do pneu fica onde os carros andam. */
export function marcaDaRua(via: PecaVia): number {
  const lados = paraNaRua(via) ? ladosCheios(via) : [];
  const livre = 2 * via.g - VAGA.largura * lados.length;
  const faixas = Math.max(1, Math.min(via.faixas, Math.floor(livre / 2.6)));
  return marcar({ idade: idadeDe(via), g: via.g, faixas, vagas: [lados.includes(1), lados.includes(-1)], semGuia: !via.calcada[0] && !via.calcada[1], semente: sorteio(semente(via.trecho, 6))() });
}

/** O miolo de um cruzamento foi asfaltado com a rua mais larga que chega nele. */
export const marcaDoMiolo = (braco: Pick<MedidasVia, 'tipo'> & { trecho: number }): P3 =>
  [marcar({ idade: idadeDe(braco), g: 0, faixas: 0, vagas: [false, false], semente: sorteio(semente(braco.trecho, 6))() }), 0, 0];
