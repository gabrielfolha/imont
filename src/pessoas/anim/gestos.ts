import type { Osso } from '../esqueleto';
import { O } from '../esqueleto';
import { degrau, mistura } from '../corpo/tecelao';
import { type Pose, giro } from './pose';

type Lado = 'E' | 'D';

/** Braço por ângulos de gente: para a frente, para o lado, torcido para fora; cotovelo; palma para cima. Em radianos. */
export interface Braco {
  frente?: number;
  abre?: number;
  torce?: number;
  cotovelo?: number;
  supina?: number;
  /** Mão dobrada para a palma (positivo) ou para trás. */
  punho?: number;
  /** 0 mão solta, 1 fechada; negativo estica os dedos. */
  fecha?: number;
}

export function porBraco(p: Pose, l: Lado, b: Braco): void {
  const s = l === 'E' ? 1 : -1;
  p.por(`braco${l}` as Osso, giro(-(b.frente ?? 0), s * (b.torce ?? 0), s * (b.abre ?? 0.1)));
  p.por(`antebraco${l}` as Osso, giro(-(b.cotovelo ?? 0.2), s * (b.supina ?? 0)));
  p.por(`mao${l}` as Osso, giro(0, 0, -s * (b.punho ?? 0)));
  // a mão em repouso já é meio dobrada
  const fecha = (b.fecha ?? 0.15) - 0.15;
  p.por(`dedos${l}` as Osso, giro(0, 0, -s * fecha * 1.15));
  p.por(`falanges${l}` as Osso, giro(0, 0, -s * fecha * 1.5));
  p.por(`polegar${l}` as Osso, giro(0, -s * Math.max(0, fecha) * 0.75));
}

export type NomeGesto =
  | 'conversar' | 'ouvir' | 'celular' | 'telefone' | 'acenar' | 'chamar' | 'reclamar' | 'xingar' | 'limpar' | 'susto' | 'relogio' | 'bracos' | 'cintura'
  | 'apontar' | 'parar' | 'entregar' | 'receber' | 'guardar' | 'agradecer' | 'porta' | 'volante' | 'cocar' | 'olharCarro' | 'foto';

/** O que o gesto pode mexer além dos braços. */
export interface Extras {
  /** Cabeça: baixa (positivo), vira para a esquerda, deita para o lado. */
  baixa: number;
  vira: number;
  deita: number;
  /** Tronco inclinado para a frente. */
  curva: number;
  /** Boca aberta, sobrancelha (1 erguida, -1 franzida). */
  boca: number;
  testa: number;
}

export type Objeto = 'celular' | 'chave' | 'nota';
/** Instante, de 0 a 1, em que a coisa passa da mão de quem entrega para a de quem recebe. */
export const PASSA = 0.52;

export interface Gesto {
  /** Segundos; infinito fica até outro gesto. */
  dura: number;
  /** Quais braços o gesto usa; os outros seguem no balanço do corpo. */
  bracos: readonly Lado[];
  /** `t` em segundos desde o começo, `u` de 0 a 1 se o gesto acaba. */
  fazer(p: Pose, t: number, u: number, x: Extras): void;
  /** Objeto na mão direita. */
  objeto?: Objeto;
  /** Em que parte do gesto o objeto está nesta mão; sem isto, sempre. */
  segura?(u: number): boolean;
}

const AMBOS: readonly Lado[] = ['E', 'D'];
const seno = (t: number, f: number, d = 0) => Math.sin((t * f + d) * Math.PI * 2);
/** Sobe, segura e desce. */
const monte = (u: number, sobe = 0.25, desce = 0.75) => degrau(0, sobe, u) * degrau(1, desce, u);

/** Fala com ritmo de fala: abre e fecha a boca em sílabas e para para respirar. */
const falar = (t: number) => Math.max(0, seno(t, 3.1) * 0.5 + seno(t, 5.3, 0.3) * 0.5) * degrau(-0.5, 0.1, seno(t, 0.33, 0.1));

const GESTOS: Record<NomeGesto, Gesto> = {
  conversar: {
    dura: Infinity, bracos: AMBOS,
    fazer(p, t, _u, x) {
      const a = degrau(-0.4, 0.5, seno(t, 0.21));
      const b = degrau(0, 0.8, seno(t, 0.17, 0.35));
      porBraco(p, 'D', { frente: mistura(0.15, 0.5, a), abre: 0.18, torce: mistura(-0.2, 0.1, a), cotovelo: mistura(0.5, 1.45, a) + seno(t, 1.3) * 0.13 * a, supina: mistura(0, 0.95, a), punho: seno(t, 1.3, 0.2) * 0.25 * a, fecha: 0.05 });
      porBraco(p, 'E', { frente: mistura(0.1, 0.42, b), abre: 0.16, torce: mistura(-0.2, 0.1, b), cotovelo: mistura(0.35, 1.3, b) + seno(t, 1.1, 0.4) * 0.12 * b, supina: mistura(0, 0.9, b), punho: seno(t, 1.1) * 0.2 * b, fecha: 0.1 });
      x.boca = falar(t) * 0.75;
      x.baixa = seno(t, 0.7) * 0.05;
      x.vira = seno(t, 0.13) * 0.12;
      x.deita = seno(t, 0.29) * 0.06;
      x.testa = seno(t, 0.23) * 0.5;
    },
  },
  ouvir: {
    dura: Infinity, bracos: [],
    fazer(_p, t, _u, x) {
      const sim = degrau(0.55, 0.95, seno(t, 0.16, 0.2));
      x.baixa = 0.03 + Math.abs(seno(t, 1.15)) * 0.13 * sim;
      x.deita = 0.07 + seno(t, 0.11) * 0.05;
      x.testa = 0.3;
    },
  },
  celular: {
    dura: Infinity, bracos: ['D'], objeto: 'celular',
    fazer(p, t, _u, x) {
      porBraco(p, 'D', { frente: 0.52 + seno(t, 0.21) * 0.02, abre: 0.1, torce: -0.42, cotovelo: 1.62 + seno(t, 0.17) * 0.03, supina: 0.75, punho: -0.05, fecha: 0.5 });
      p.somar('dedosD', giro(0, 0, seno(t, 1.7) * 0.05));
      x.baixa = 0.42;
      x.vira = -0.1;
      x.testa = seno(t, 0.09) * 0.35;
      x.curva = 0.05;
    },
  },
  telefone: {
    dura: Infinity, bracos: ['D'], objeto: 'celular',
    fazer(p, t, _u, x) {
      // fala um pouco, ouve outro tanto
      const fala = degrau(-0.3, 0.2, seno(t, 0.11));
      porBraco(p, 'D', { frente: 0.95 + seno(t, 0.19) * 0.03, abre: 0.78, torce: 0.12, cotovelo: 2.55, supina: 0.7, punho: 0.1, fecha: 0.6 });
      x.boca = falar(t) * 0.7 * fala;
      x.deita = -0.12;
      x.vira = seno(t, 0.09) * 0.18;
      x.baixa = 0.06 + Math.abs(seno(t, 0.8)) * 0.07 * (1 - fala);
      x.testa = seno(t, 0.21) * 0.5;
    },
  },
  foto: {
    dura: 5, bracos: AMBOS, objeto: 'celular',
    fazer(p, t, u, x) {
      // ergue o celular com as duas mãos, enquadra de um lado e do outro, e confere como ficou
      const s = monte(u, 0.12, 0.92);
      const ve = degrau(0.68, 0.78, u) * degrau(0.98, 0.9, u);
      const mira = seno(t, 0.27) * 0.05 * (1 - ve);
      porBraco(p, 'D', { frente: mistura(0.1, 1.24 - 0.55 * ve + mira, s), abre: 0.14, torce: -0.38 * s, cotovelo: mistura(0.2, 1.32 + 0.16 * ve, s), supina: 1.05 * s, punho: 0.22 * s, fecha: 0.45 });
      porBraco(p, 'E', { frente: mistura(0.1, 1.24 - 0.55 * ve + mira, s), abre: 0.1, torce: -0.58 * s, cotovelo: mistura(0.2, 1.28 + 0.16 * ve, s), supina: 0.75 * s, punho: 0.18 * s, fecha: 0.35 });
      x.curva = (0.1 - 0.06 * ve + seno(t, 0.19) * 0.04) * s;
      x.baixa = (0.02 + 0.3 * ve) * s;
      x.deita = mira * 1.6;
      x.testa = (0.2 + 0.5 * ve) * s;
      x.boca = 0.5 * ve;
    },
  },
  acenar: {
    dura: 2.2, bracos: ['D'],
    fazer(p, t, u, x) {
      const s = monte(u, 0.2, 0.8);
      porBraco(p, 'D', { frente: 0.35 * s, abre: mistura(0.1, 1.75, s), torce: mistura(0, 1.35, s), cotovelo: mistura(0.2, 1.25, s) + seno(t, 2.1) * 0.32 * s, supina: 0.2 * s, punho: seno(t, 2.1, 0.12) * 0.25, fecha: -0.05 });
      x.testa = 0.7 * s;
      x.boca = 0.35 * s;
      x.deita = -0.06 * s;
    },
  },
  chamar: {
    dura: 1.8, bracos: ['D'],
    fazer(p, t, u, x) {
      const s = monte(u, 0.2, 0.8);
      const vai = 0.5 + 0.5 * seno(t, 2.0);
      porBraco(p, 'D', { frente: 1.25 * s, abre: 0.28, torce: 0.2 * s, cotovelo: mistura(0.25, 0.6 + vai * 1.0, s), supina: 1.3 * s, punho: vai * 0.5 * s, fecha: 0.1 + vai * 0.4 });
      x.testa = 0.5 * s;
      x.boca = falar(t) * s;
    },
  },
  apontar: {
    dura: 2, bracos: ['D'],
    fazer(p, t, u, x) {
      // braço esticado para a vaga, com dois empurrõezinhos: "ali, ó"
      const s = monte(u, 0.16, 0.82);
      const vai = 0.5 + 0.5 * seno(t, 1.5);
      porBraco(p, 'D', { frente: (1.35 + vai * 0.12) * s, abre: 0.16, torce: 0.1 * s, cotovelo: mistura(0.2, 0.08 + vai * 0.22, s), supina: 0.1 * s, punho: 0, fecha: mistura(0.05, 0.55, s) });
      x.testa = 0.5 * s;
      x.boca = falar(t) * s;
    },
  },
  parar: {
    dura: 1.6, bracos: ['D'],
    fazer(p, t, u, x) {
      // palma aberta para a frente: "aí, tá bom"
      const s = monte(u, 0.14, 0.8);
      porBraco(p, 'D', { frente: (1.15 + seno(t, 2.4) * 0.05) * s, abre: 0.2, torce: 0.15 * s, cotovelo: mistura(0.2, 0.75, s), supina: 0.1 * s, punho: -1.1 * s, fecha: -0.05 });
      x.testa = 0.6 * s;
      x.boca = falar(t) * s;
    },
  },
  reclamar: {
    dura: 2.4, bracos: AMBOS,
    fazer(p, t, u, x) {
      // "qual é, meu amigo?!": dois braços abertos, palmas para cima
      const s = monte(u, 0.14, 0.78);
      const bate = seno(t, 1.6) * 0.14 * s;
      for (const l of AMBOS) porBraco(p, l, { frente: (0.62 + bate) * s, abre: mistura(0.1, 0.62, s), torce: 0.5 * s, cotovelo: mistura(0.2, 1.15, s) + bate, supina: 1.25 * s, punho: -0.35 * s, fecha: -0.08 });
      p.por('ombroE', giro(0, 0, 0.16 * s));
      p.por('ombroD', giro(0, 0, -0.16 * s));
      x.boca = mistura(0.2, 1, falar(t * 1.2)) * s;
      x.testa = -0.9 * s;
      x.baixa = -0.06 * s + seno(t, 1.6) * 0.04;
      x.deita = 0.12 * s;
      x.curva = 0.06 * s;
    },
  },
  xingar: {
    dura: 2.8, bracos: AMBOS,
    fazer(p, t, u, x) {
      const s = monte(u, 0.12, 0.82);
      const soco = seno(t, 2.6) * 0.3 * s;
      porBraco(p, 'D', { frente: mistura(0.1, 1.55, s) + soco * 0.4, abre: 0.35, torce: 0.35 * s, cotovelo: mistura(0.2, 1.55, s) - soco, supina: 0.4 * s, fecha: 1 });
      porBraco(p, 'E', { frente: 0.1, abre: mistura(0.1, 0.72, s), torce: -0.95 * s, cotovelo: mistura(0.2, 1.75, s), supina: -0.4 * s, punho: 0.4 * s, fecha: 0.5 });
      x.boca = mistura(0.45, 1, falar(t * 1.4)) * s;
      x.testa = -1 * s;
      x.curva = 0.13 * s;
      x.baixa = seno(t, 2.6) * 0.06 * s - 0.05;
    },
  },
  limpar: {
    dura: 2.6, bracos: AMBOS,
    fazer(p, t, u, x) {
      // tapas no peito e depois nas coxas
      const s = monte(u, 0.12, 0.88);
      const baixo = degrau(0.4, 0.55, u);
      const [a, b] = [seno(t, 1.9), seno(t, 1.9, 0.5)];
      const mao = (l: Lado, v: number) => porBraco(p, l, { frente: mistura(0.1, mistura(0.55, 0.62, baixo) + v * 0.12, s), abre: mistura(0.1, 0.24 - v * 0.05, s), torce: mistura(0, mistura(-0.85, -0.1, baixo), s), cotovelo: mistura(0.2, mistura(1.75, 0.55, baixo) + v * 0.3, s), punho: 0.2 * s, fecha: 0.05 });
      mao('E', a);
      mao('D', b);
      x.baixa = mistura(0.35, 0.5, baixo) * s;
      x.curva = mistura(0.06, 0.32, baixo) * s;
      x.testa = -0.6 * s;
    },
  },
  susto: {
    dura: 1.1, bracos: AMBOS,
    fazer(p, t, u, x) {
      const s = monte(u, 0.09, 0.55);
      const treme = seno(t, 9) * 0.03 * s;
      for (const l of AMBOS) porBraco(p, l, { frente: 1.0 * s + treme, abre: mistura(0.1, 0.55, s), torce: 0.55 * s, cotovelo: mistura(0.2, 1.7, s), supina: -0.3 * s, punho: -0.75 * s, fecha: -0.12 });
      x.boca = s;
      x.testa = 1.4 * s;
      x.curva = -0.14 * s;
      x.baixa = -0.1 * s;
    },
  },
  relogio: {
    dura: 2.6, bracos: ['E'],
    fazer(p, t, u, x) {
      const s = monte(u, 0.18, 0.8);
      porBraco(p, 'E', { frente: mistura(0.05, 0.72, s), abre: mistura(0.1, 0.32, s), torce: -0.95 * s, cotovelo: mistura(0.2, 1.62, s), supina: -1.05 * s, punho: -0.1 * s, fecha: 0.6 * s });
      x.baixa = 0.38 * s;
      x.vira = 0.18 * s;
      x.testa = mistura(0, -0.5, s) + seno(t, 0.5) * 0.1;
    },
  },
  bracos: {
    dura: Infinity, bracos: AMBOS,
    fazer(p, t, _u, x) {
      // braços cruzados, com os dedos batucando
      const r = seno(t, 0.23) * 0.02;
      porBraco(p, 'E', { frente: 0.62 + r, abre: 0.08, torce: -0.98, cotovelo: 1.72, supina: -0.35, punho: 0.25, fecha: 0.3 });
      porBraco(p, 'D', { frente: 0.5 + r, abre: 0.08, torce: -1.02, cotovelo: 1.66, supina: 0.35, punho: 0.1, fecha: 0.2 + Math.max(0, seno(t, 2.2)) * 0.15 });
      x.testa = -0.35;
      x.vira = seno(t, 0.08) * 0.35;
    },
  },
  cintura: {
    dura: Infinity, bracos: AMBOS,
    fazer(p, t, _u, x) {
      for (const l of AMBOS) porBraco(p, l, { frente: -0.32, abre: 0.72, torce: -0.72, cotovelo: 1.72, supina: -0.5, punho: 0.45, fecha: 0.4 });
      x.vira = seno(t, 0.07) * 0.3;
    },
  },
  entregar: {
    dura: 1.7, bracos: ['D'], objeto: 'chave',
    segura: (u) => u < PASSA,
    fazer(p, _t, u, x) {
      const s = monte(u, 0.35, 0.7);
      porBraco(p, 'D', { frente: mistura(0.1, 1.02, s), abre: 0.12, torce: -0.15 * s, cotovelo: mistura(0.2, 0.62, s), supina: 0.15 * s, punho: 0.1, fecha: 0.7 });
      x.curva = 0.08 * s;
      x.baixa = 0.08 * s;
      x.testa = 0.4 * s;
      x.boca = 0.25 * s;
    },
  },
  receber: {
    dura: 1.7, bracos: ['D'],
    segura: (u) => u >= PASSA,
    fazer(p, _t, u, x) {
      const s = monte(u, 0.3, 0.72);
      const pega = degrau(0.45, 0.6, u);
      porBraco(p, 'D', { frente: mistura(0.1, 0.98, s), abre: 0.12, torce: -0.1 * s, cotovelo: mistura(0.2, 0.75, s), supina: 1.35 * s, punho: 0.05, fecha: mistura(0, 0.75, pega) });
      x.curva = 0.1 * s;
      x.baixa = 0.18 * s;
      x.testa = 0.5 * s;
      x.boca = 0.3 * s;
    },
  },
  guardar: {
    dura: 1.6, bracos: ['D'], objeto: 'nota',
    fazer(p, _t, u, x) {
      // olha a nota e põe no bolso
      const ve = degrau(0, 0.2, u) * degrau(0.6, 0.42, u);
      const bolso = degrau(0.42, 0.62, u) * degrau(1, 0.86, u);
      porBraco(p, 'D', { frente: 0.1 + 0.55 * ve - 0.12 * bolso, abre: 0.1 + 0.22 * bolso, torce: -0.35 * ve - 0.15 * bolso, cotovelo: 0.2 + 1.35 * ve + 0.62 * bolso, supina: 0.6 * ve, fecha: 0.7 });
      x.baixa = 0.32 * ve + 0.1 * bolso;
      x.testa = 0.9 * ve;
      x.boca = 0.4 * ve;
    },
  },
  agradecer: {
    dura: 1.5, bracos: ['D'],
    fazer(p, _t, u, x) {
      const s = monte(u, 0.3, 0.65);
      porBraco(p, 'D', { frente: 0.55 * s, abre: 0.14, torce: mistura(0, -1.0, s), cotovelo: mistura(0.2, 1.85, s), punho: 0.15, fecha: 0.05 });
      x.curva = 0.3 * s;
      x.baixa = 0.2 * s;
      x.testa = 0.6 * s;
      x.boca = 0.3 * s;
    },
  },
  porta: {
    dura: 1.0, bracos: ['D'],
    fazer(p, _t, u, x) {
      const s = monte(u, 0.35, 0.7);
      porBraco(p, 'D', { frente: mistura(0.1, 0.85, s) - 0.5 * degrau(0.45, 0.8, u), abre: 0.2, torce: 0, cotovelo: mistura(0.2, 0.6, s) + 0.6 * degrau(0.45, 0.8, u) * s, punho: 0.1, fecha: 0.8 * s });
      x.baixa = 0.22 * s;
    },
  },
  volante: {
    dura: Infinity, bracos: AMBOS,
    fazer(p) {
      for (const l of AMBOS) porBraco(p, l, { frente: 0.72, abre: 0.12, torce: 0.02, cotovelo: 1.12, supina: -0.35, punho: 0.1, fecha: 0.75 });
    },
  },
  cocar: {
    dura: 2, bracos: ['D'],
    fazer(p, t, u, x) {
      const s = monte(u, 0.25, 0.75);
      porBraco(p, 'D', { frente: mistura(0.1, 1.5, s), abre: mistura(0.1, 0.75, s), torce: 0.5 * s, cotovelo: mistura(0.2, 2.3, s) + seno(t, 3) * 0.05 * s, punho: 0.4 * s, fecha: 0.3 + seno(t, 3) * 0.15 });
      x.deita = 0.12 * s;
      x.testa = 0.6 * s;
      x.vira = seno(t, 0.4) * 0.2 * s;
    },
  },
  olharCarro: {
    dura: 1.6, bracos: [],
    fazer(_p, _t, u, x) {
      const s = monte(u, 0.2, 0.75);
      x.curva = 0.05 * s;
      x.testa = 0.4 * s;
    },
  },
};

export const gesto = (n: NomeGesto): Gesto => GESTOS[n];

const OSSOS_DO_BRACO = (l: Lado) => (['ombro', 'braco', 'antebraco', 'mao', 'dedos', 'falanges', 'polegar'] as const).map((n) => O[`${n}${l}` as Osso]);
export const DO_BRACO = { E: OSSOS_DO_BRACO('E'), D: OSSOS_DO_BRACO('D') } as const;
