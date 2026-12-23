import { limitar } from './matematica';

/** Valor com o piso seco e com ele encharcado. */
type SecoMolhado = readonly [seco: number, molhado: number];

export interface Chao {
  /** Quanto o pneu agarra: a força máxima é isto vezes o peso na roda. */
  atrito: SecoMolhado;
  /** Resistência ao rolamento, em fração do peso na roda. */
  rolagem: number;
  /** Aspereza que se sente como tremida: altura e distância entre os altos, em metros. */
  tremida: number;
  passo: number;
  /** Ondulação do mesmo piso, em metros: altos a cada 2,6 m e, com metade da altura, a cada 80 cm. */
  onda: number;
  /** Até onde a roda pode afundar cavando, em metros. Zero é piso duro. */
  fundura: SecoMolhado;
}

/**
 * Os pisos do jogo. O mapa só diz o nome do piso em cada ponto (`PisoEm`) e, se quiser, quanto ele
 * está molhado (`MolhadoEm`); a física lê uma vez por roda. A tremida não precisa estar na malha.
 * Buraco, lombada, valeta e guia precisam: veja `relevo.ts`.
 */
export const PISOS = {
  /** Asfalto novo ou bem conservado. */
  asfalto: { atrito: [0.95, 0.62], rolagem: 0.013, tremida: 0.0003, passo: 0.12, onda: 0.004, fundura: [0, 0] },
  /** Asfalto velho, remendado e trincado. */
  asfaltoGasto: { atrito: [0.88, 0.55], rolagem: 0.015, tremida: 0.0015, passo: 0.2, onda: 0.024, fundura: [0, 0] },
  /** Piso de garagem, pátio e corredor de ônibus. */
  concreto: { atrito: [0.92, 0.65], rolagem: 0.012, tremida: 0.0004, passo: 0.3, onda: 0.005, fundura: [0, 0] },
  /** Blocos ou pedras cortadas, assentados por igual. */
  paralelepipedo: { atrito: [0.75, 0.42], rolagem: 0.02, tremida: 0.008, passo: 0.17, onda: 0.05, fundura: [0, 0] },
  /** Pedra irregular (pé de moleque): cada uma numa altura. */
  pedra: { atrito: [0.68, 0.38], rolagem: 0.028, tremida: 0.014, passo: 0.24, onda: 0.075, fundura: [0, 0] },
  /** Passeio de pedestre: cimentado, ladrilho ou petit-pavê. */
  calcada: { atrito: [0.8, 0.5], rolagem: 0.015, tremida: 0.0015, passo: 0.4, onda: 0.01, fundura: [0, 0] },
  grama: { atrito: [0.5, 0.28], rolagem: 0.05, tremida: 0.004, passo: 0.35, onda: 0.036, fundura: [0.012, 0.06] },
  /** Terra batida. Molhada, vira quase lama. */
  terra: { atrito: [0.55, 0.33], rolagem: 0.03, tremida: 0.004, passo: 0.3, onda: 0.055, fundura: [0.008, 0.08] },
  cascalho: { atrito: [0.55, 0.5], rolagem: 0.04, tremida: 0.006, passo: 0.13, onda: 0.036, fundura: [0.025, 0.03] },
  /** Lamaçal: já é molhado, então a chuva piora pouco. */
  lama: { atrito: [0.28, 0.24], rolagem: 0.04, tremida: 0.004, passo: 0.3, onda: 0.036, fundura: [0.16, 0.2] },
} as const satisfies Record<string, Chao>;

export type Piso = keyof typeof PISOS;

/** Que piso há em (x, z) do mundo. */
export type PisoEm = (x: number, z: number) => Piso;
/** Quanto o chão está molhado em (x, z), de 0 (seco) a 1 (encharcado). Chuva no mapa todo: `() => 1`. */
export type MolhadoEm = (x: number, z: number) => number;

export const semChuva: MolhadoEm = () => 0;

export const misturar = ([seco, encharcado]: SecoMolhado, molhado: number): number => seco + (encharcado - seco) * limitar(molhado, 0, 1);

/** Número fixo de 0 a 1 para cada ponto inteiro da grade: o mesmo lugar treme sempre igual. */
function sorteio(i: number, k: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(k, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Relevo suave de 0 a 1, com altos a cada `passo` metros. */
function relevo(x: number, z: number, passo: number): number {
  const [u, v] = [x / passo, z / passo];
  const [i, k] = [Math.floor(u), Math.floor(v)];
  const suave = (t: number) => t * t * (3 - 2 * t);
  const [a, b] = [suave(u - i), suave(v - k)];
  const perto = sorteio(i, k) * (1 - a) + sorteio(i + 1, k) * a;
  const longe = sorteio(i, k + 1) * (1 - a) + sorteio(i + 1, k + 1) * a;
  return perto * (1 - b) + longe * b;
}

/**
 * Altura do piso em relação à malha, em metros. Nunca passa de zero: a aspereza só tira altura,
 * assim a roda sempre encontra a malha antes.
 */
export function aspereza(piso: Piso, x: number, z: number): number {
  const p: Chao = PISOS[piso];
  // ao quadrado, quase tudo fica perto da malha e só as covas descem
  const ondas = (2 * relevo(x + 71.3, z - 19.7, 2.6) ** 2 + relevo(x - 33.1, z + 52.9, 0.8) ** 2) / 3;
  return -p.tremida * relevo(x, z, p.passo) - p.onda * ondas;
}
