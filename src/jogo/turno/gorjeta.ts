import { CUIDADOS, type Cuidado } from './cuidado';

/** Contas do caixa: nada é proibido, mas tudo aparece aqui, quando o dono recebe o carro de volta. */

export const POR_TOQUE = 3;
export const POR_CORREDOR = 2;
export const LONGE_DA_GUIA = 1;
/** Quem estacionou o próprio carro paga menos ao manobrista. */
export const FEZ_SOZINHO = 2;
/** O que vale fazer o que o dono pediu, e o que custa não fazer. */
export const CUIDOU = 4;
export const NAO_CUIDOU = 3;
/** Quem avisou que era rapidinho: até quantos segundos na porta ainda foi, o que paga a mais e o que desconta se não foi. */
export const RAPIDINHO = { ate: 45, foi: 4, demorou: 1 } as const;
/** Litros que o cliente não estranha, reais por litro a menos e até onde ele desconta. */
export const GASOLINA = { folga: 3, porLitro: 1, maximo: 6 } as const;

export interface Servico {
  base: number;
  /** De 1 (contente) a 0 (já reclamou com o gerente). */
  paciencia: number;
  toques: number;
  /** Guardou o carro onde os outros não passam. */
  corredor: boolean;
  /** Entregou longe da calçada. */
  longe: boolean;
  /** Litros a menos do que o carro tinha quando ele o deixou. */
  sumiu?: number;
  /** Segundos parado na rua, antes de entrar, porque a faixa estava cheia. */
  naRua?: number;
  /** Ele mesmo estacionou, na vaga que lhe indicaram. */
  sozinho?: boolean;
  /** O que ele pediu ao largar o carro, e se não foi feito. */
  cuidado?: Cuidado;
  descuido?: boolean;
  /** Disse que era rapidinho: esperou tantos segundos na porta. */
  comPressa?: number;
}

/** De quantos segundos esperando na rua o cliente se lembra na hora de pagar, e quanto desconta. */
const NA_RUA: readonly (readonly [segundos: number, reais: number])[] = [[150, 2], [75, 1]];

/** O que o cliente desconta da gasolina que sumiu, em reais inteiros. */
export const daGasolina = (litros: number): number => (litros <= GASOLINA.folga ? 0 : Math.min(GASOLINA.maximo, Math.max(1, Math.round((litros - GASOLINA.folga) * GASOLINA.porLitro))));

export interface Conta {
  valor: number;
  linhas: [texto: string, reais: number][];
}

/** A paciência fica inteira por um tempo e depois cai até acabar. Nunca reprova: só esvazia o bolso. */
export const paciencia = (segundos: number, calma: number, limite: number): number => Math.min(1, Math.max(0, 1 - (segundos - calma) / (limite - calma)));

export function gorjeta(s: Servico): Conta {
  const cheia = Math.round(s.base * (0.3 + 0.7 * s.paciencia));
  const linhas: Conta['linhas'] = [['Gorjeta', cheia]];
  if (s.cuidado) linhas.push(s.descuido ? [CUIDADOS[s.cuidado].ruim, -NAO_CUIDOU] : [CUIDADOS[s.cuidado].bom, CUIDOU]);
  if (s.comPressa !== undefined) linhas.push(s.comPressa <= RAPIDINHO.ate ? ['Foi rapidinho mesmo', RAPIDINHO.foi] : ['Rapidinho que demorou', -RAPIDINHO.demorou]);
  if (s.sozinho) linhas.push(['Estacionou sozinho', -FEZ_SOZINHO]);
  if (s.toques) linhas.push([s.toques === 1 ? 'Um raspão' : `${s.toques} raspões`, -POR_TOQUE * s.toques]);
  if (s.corredor) linhas.push(['Corredor fechado', -POR_CORREDOR]);
  if (s.longe) linhas.push(['Longe da calçada', -LONGE_DA_GUIA]);
  const naRua = NA_RUA.find(([segundos]) => (s.naRua ?? 0) > segundos)?.[1];
  if (naRua) linhas.push(['Esperou na rua', -naRua]);
  const gasolina = daGasolina(s.sumiu ?? 0);
  if (gasolina) linhas.push(['Gasolina a menos', -gasolina]);
  return { linhas, valor: Math.max(0, linhas.reduce((t, l) => t + l[1], 0)) };
}

/** Estrelas do turno pela parte da gorjeta possível que entrou no bolso. */
export const estrelasDoTurno = (ganho: number, possivel: number): 1 | 2 | 3 => (ganho >= possivel * 0.8 ? 3 : ganho >= possivel * 0.45 ? 2 : 1);
