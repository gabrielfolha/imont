import type { Aparencia } from '../aparencia';
import { degrau } from '../corpo/tecelao';
import { type Braco, porBraco } from './gestos';
import type { Pose } from './pose';

/** O que as mãos fazem enquanto a pessoa anda ou espera. */
type Maos = 'soltas' | 'bolsos' | 'bolso' | 'costas' | 'alca';

/** Um jeito de andar: a velocidade de quem não tem pressa, o passo, a postura e as mãos. */
export interface Jeito {
  /** Metros por segundo. */
  passo: number;
  /** Vezes o comprimento comum do passo, e vezes a distância comum entre os pés. */
  passada: number;
  base: number;
  /** Pontas dos pés mais para fora, tronco para a frente e cabeça baixa, em radianos. */
  aberto: number;
  curvado: number;
  cabeca: number;
  /** Vezes o balanço comum do quadril, dos braços e do corpo todo. */
  ginga: number;
  braco: number;
  molejo: number;
  /** Quanto o tronco cai para cima do pé de apoio a cada passo, em radianos. */
  ombros: number;
  /** Cotovelo mais dobrado e braço mais longe do corpo, em radianos. */
  cotovelo: number;
  largo: number;
  maos: Maos;
}

const COMUM: Jeito = { passo: 1.28, passada: 1, base: 1, aberto: 0, curvado: 0, cabeca: 0, ginga: 1, braco: 1, molejo: 1, ombros: 0, cotovelo: 0, largo: 0, maos: 'soltas' };
const jeito = (o: Partial<Jeito>): Jeito => ({ ...COMUM, ...o });

export const JEITOS = {
  comum: COMUM,
  /** Atrasado para alguma coisa: passo largo, corpo na frente, braço dobrado. */
  apressado: jeito({ passo: 1.66, passada: 1.06, curvado: 0.09, braco: 1.35, cotovelo: 0.45, molejo: 1.1 }),
  /** Passeia sem hora para chegar. */
  calmo: jeito({ passo: 1, passada: 0.96, curvado: -0.05, braco: 0.75, ginga: 1.15, molejo: 0.85, aberto: 0.06 }),
  /** Malandro: balança os ombros, abre os pés e joga os braços. */
  gingado: jeito({ passo: 1.12, passada: 1.04, base: 1.35, aberto: 0.14, curvado: -0.03, ginga: 1.5, braco: 1.15, molejo: 1.35, ombros: 0.075, largo: 0.09, cotovelo: 0.1 }),
  /** Peito aberto, queixo no lugar, passo longo. */
  firme: jeito({ passo: 1.45, passada: 1.12, curvado: -0.08, cabeca: -0.05, braco: 1.1, molejo: 0.95, ginga: 0.85 }),
  /** Olha para o chão, com a cabeça noutro lugar. */
  cabisbaixo: jeito({ passo: 1.06, passada: 0.92, curvado: 0.1, cabeca: 0.24, braco: 0.5, molejo: 0.8, ginga: 0.8 }),
  /** Passinhos curtos e ligeiros, pés juntos. */
  miudo: jeito({ passo: 1.18, passada: 0.76, base: 0.7, braco: 0.8, cotovelo: 0.3, molejo: 0.7 }),
  /** Um pé na frente do outro, quadril solto. */
  desfile: jeito({ passo: 1.22, passada: 1.03, base: 0.45, ginga: 1.6, curvado: -0.06, cabeca: -0.04, braco: 1.05, largo: 0.05 }),
  /** Corpo pesado: pés abertos, balança de um lado para o outro. */
  pesado: jeito({ passo: 1.02, passada: 0.88, base: 1.5, aberto: 0.16, curvado: -0.05, ginga: 1.2, ombros: 0.05, largo: 0.12, braco: 0.85, molejo: 0.9 }),
  /** De idade, com as mãos para trás, vendo o movimento. */
  passeio: jeito({ passo: 0.92, passada: 0.9, curvado: -0.09, cabeca: 0.06, molejo: 0.85, maos: 'costas' }),
  /** De idade: passo curto, pés rente ao chão. */
  idoso: jeito({ passo: 0.86, passada: 0.84, base: 1.15, aberto: 0.07, curvado: 0.02, cabeca: 0.05, braco: 0.7, molejo: 0.7 }),
} as const satisfies Record<string, Jeito>;
export type NomeDoJeito = keyof typeof JEITOS;

/** Os jeitos que caem bem em cada corpo; o que aparece mais vezes é mais comum. */
function quais({ idade, silhueta, peso }: Aparencia): readonly NomeDoJeito[] {
  if (idade === 'idoso') return silhueta === 'm' ? ['passeio', 'idoso', 'calmo', 'passeio', 'comum'] : ['idoso', 'miudo', 'calmo', 'idoso', 'comum'];
  if (peso > 0.55) return ['pesado', 'comum', 'pesado', 'calmo', 'apressado'];
  if (silhueta === 'f') return ['comum', 'desfile', 'apressado', 'calmo', 'miudo', 'firme', 'cabisbaixo'];
  return idade === 'jovem' ? ['gingado', 'cabisbaixo', 'comum', 'apressado', 'gingado', 'calmo'] : ['comum', 'firme', 'gingado', 'apressado', 'calmo', 'cabisbaixo'];
}

/** O jeito desta pessoa, sempre o mesmo. Quem está perto na lista não anda igual. */
export function jeitoDe(a: Aparencia, n: number): Jeito {
  const lista = quais(a);
  const nome = lista[Math.floor(((n * 0.618034) % 1) * lista.length)]!;
  const j: Jeito = JEITOS[nome];
  if (j.maos !== 'soltas') return j;
  const sorte = (n * 0.754878 + 0.31) % 1;
  if (a.mochila) return sorte < 0.6 ? { ...j, maos: 'alca' } : j;
  if (a.bolsa) return sorte < 0.45 ? { ...j, maos: 'alca' } : j;
  const temBolso = a.baixo !== 'saia' && a.baixo !== 'vestido' && !a.avental;
  if (temBolso && (nome === 'cabisbaixo' || nome === 'calmo' || nome === 'comum') && sorte < 0.6) return { ...j, maos: sorte < 0.35 ? 'bolsos' : 'bolso' };
  return j;
}

const NO_BOLSO: Braco = { frente: -0.55, abre: 0.43, torce: -0.48, cotovelo: 1.3, supina: -0.2, punho: 0.2, fecha: 0.35 };
const ATRAS: Record<'E' | 'D', Braco> = {
  E: { frente: -0.65, abre: 0.27, torce: -1.39, cotovelo: 1.26, supina: -0.9, punho: 0.1, fecha: 0.5 },
  D: { frente: -0.69, abre: 0.25, torce: -1.39, cotovelo: 1.36, supina: -0.9, punho: 0.2, fecha: 0.7 },
};
const NA_ALCA: Braco = { frente: -0.14, abre: 0.36, torce: -0.57, cotovelo: 2.32, supina: 0.3, punho: 0.1, fecha: 0.95 };

/** Que mãos este jeito ocupa, com sacola ou não. */
export const ocupa = ({ maos }: Jeito, l: 'E' | 'D', carga: number): boolean => carga < 0.05 && maos !== 'soltas' && !(l === 'D' && (maos === 'bolso' || maos === 'alca'));

/** Põe a mão deste lado onde o jeito manda; `balanca`, de -1 a 1, é o que sobra do balanço do passo. */
export function porMao(p: Pose, { maos }: Jeito, l: 'E' | 'D', balanca: number): void {
  const b = maos === 'costas' ? ATRAS[l] : maos === 'alca' ? NA_ALCA : NO_BOLSO;
  porBraco(p, l, { ...b, frente: b.frente! + balanca * (maos === 'costas' ? 0.03 : 0.07) });
}

/** Correndo, ninguém fica com a mão no bolso. */
export const solta = (corrida: number): number => degrau(0.35, 0.05, corrida);
