import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import type { Esqueleto } from '../esqueleto';
import { type DadosDoCorpo, dadosDoCorpo } from './dados';
import { receita } from './forma';
import { CAMPOS, JUNTAS, type Junta } from './juntas';

/** Pedaço do corpo a que o ponto pertence. A divisa do braço com o tronco é onde a manga é costurada. */
export const P = { cabeca: 0, tronco: 1, bracoE: 2, bracoD: 3, pernaE: 4, pernaD: 5, maoE: 6, maoD: 7, peE: 8, peD: 9 } as const;

/**
 * O corpo médio, igual para todo mundo: serve de mapa. Um corte de roupa, a raiz do cabelo ou a barba são
 * descritos nas medidas dele e valem para qualquer pessoa, porque os pontos são os mesmos.
 */
export interface Mapa {
  /** Posição no corpo médio, em metros. */
  p: Float32Array;
  parte: Uint8Array;
  /** Ao longo do membro: 0 no ombro ou no quadril, 1 no cotovelo ou no joelho, 2 no punho ou no tornozelo. */
  s: Float32Array;
  /** Em volta: 0 na frente e positivo para fora do corpo (nos membros) ou para a esquerda (no tronco e na cabeça). */
  volta: Float32Array;
  /** O mesmo par `s` e `volta`, medido na perna, para quem está nela ou no quadril: é o molde da calça. */
  perna: Float32Array;
}

const media = (j: Junta): V3 => {
  const i = JUNTAS.indexOf(j) * 3;
  return [CAMPOS.hBase[i]!, CAMPOS.hBase[i + 1]!, CAMPOS.hBase[i + 2]!];
};
/** Juntas do corpo médio. */
export const M = Object.fromEntries(JUNTAS.map((j) => [j, media(j)])) as Record<Junta, V3>;

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const esc = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruzar = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unir = (a: V3): V3 => {
  const t = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / t, a[1] / t, a[2] / t];
};

/** Onde a manga é costurada, da ponta do ombro até a axila: metros para fora dessa linha. */
export const cava = ([x, y]: V3): number => {
  const l = Math.abs(x);
  return Math.min((l - 0.178) * 0.993 - (y - 0.55) * 0.12, (l - 0.176) * 0.86 + (y - 0.486) * 0.51);
};

/** Lugar de um ponto ao longo de um membro de dois ossos, e em volta dele. */
function noMembro(p: V3, a: V3, b: V3, c: V3, frente: V3): { s: number; volta: number } {
  const [d1, d2] = [sub(b, a), sub(c, b)];
  const [t1, t2] = [esc(sub(p, a), d1) / esc(d1, d1), esc(sub(p, b), d2) / esc(d2, d2)];
  // na dobra vale o osso de que o ponto está mais perto
  const meio = unir([d1[0] / Math.sqrt(esc(d1, d1)) + d2[0] / Math.sqrt(esc(d2, d2)), d1[1] / Math.sqrt(esc(d1, d1)) + d2[1] / Math.sqrt(esc(d2, d2)), d1[2] / Math.sqrt(esc(d1, d1)) + d2[2] / Math.sqrt(esc(d2, d2))]);
  const embaixo = esc(sub(p, b), meio) > 0;
  const s = embaixo ? 1 + Math.max(0, t2) : Math.min(1, t1);
  const [o, d, t] = embaixo ? [b, d2, t2] : [a, d1, t1];
  const r = sub(p, [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]);
  const f = sub(frente, d.map((x) => (x * esc(frente, d)) / esc(d, d)) as unknown as V3);
  const fora = cruzar(unir(d), unir(f));
  return { s, volta: Math.atan2(-esc(r, fora), esc(r, unir(f))) };
}

const daEsquerda = (p: V3): V3 => [Math.abs(p[0]), p[1], p[2]];
/** Lugar de um ponto do corpo médio na manga e na perna da calça, de qualquer lado. */
export const naManga = (p: V3) => noMembro(daEsquerda(p), M.braco, M.antebraco, M.mao, [0, 0, 1]);
export const naPerna = (p: V3) => noMembro(daEsquerda(p), M.coxa, M.canela, M.pe, [0, 0, 1]);

let mapa: Mapa | null = null;
let dono: DadosDoCorpo | null = null;

export function mapaDoCorpo(d: DadosDoCorpo): Mapa {
  if (mapa && dono === d) return mapa;
  dono = d;
  const n = d.pontos;
  const m: Mapa = { p: new Float32Array(n * 3), parte: new Uint8Array(n), s: new Float32Array(n), volta: new Float32Array(n), perna: new Float32Array(n * 2) };
  const base = d.campos.hBase;
  for (let i = 0; i < n; i++) {
    const j = d.de[i]! * 3;
    const l = d.lado[i]!;
    // `p` é o ponto como se fosse do lado esquerdo
    const p: V3 = [base[j]!, base[j + 1]!, base[j + 2]!];
    m.p.set([p[0] * l, p[1], p[2]], i * 3);
    const direito = l < 0 ? 1 : 0;
    const noBraco = (p[0] > 0.1 && p[1] > 0.1 && cava(p) > 0) || (p[0] > 0.25 && p[1] > -0.2);
    if (p[1] < 0.3 && !noBraco) {
      const { s, volta } = naPerna(p);
      m.perna[i * 2] = s;
      m.perna[i * 2 + 1] = volta;
    }
    if (noBraco) {
      const { s, volta } = naManga(p);
      m.parte[i] = (s > 2.02 ? P.maoE : P.bracoE) + direito;
      m.s[i] = s;
      m.volta[i] = volta;
    } else if (p[1] < 0.028) {
      const { s, volta } = naPerna(p);
      m.parte[i] = (s > 1.93 ? P.peE : P.pernaE) + direito;
      m.s[i] = s;
      m.volta[i] = volta;
    } else {
      const cabeca = p[1] > 0.6 && esc(sub(p, [0, 0.655, -0.02]), [0, 0.9, -0.43]) > 0;
      m.parte[i] = cabeca ? P.cabeca : P.tronco;
      m.s[i] = p[1];
      const z0 = cabeca ? 0.045 : p[1] < 0.2 ? 0 : 0.012;
      m.volta[i] = Math.atan2(p[0], p[2] - z0) * l;
    }
  }
  return (mapa = m);
}

/** O corpo de uma pessoa, com a pele aberta (ver Esqueleto.aberto), em metros. */
export interface Molde {
  d: DadosDoCorpo;
  mapa: Mapa;
  pos: Float32Array;
  nor: Float32Array;
  nivel: number;
}

/** Normais de uma malha, somando as faces em volta de cada ponto. */
export function normaisDe(pos: ArrayLike<number>, faces: ArrayLike<number>, n = pos.length / 3): Float32Array {
  const r = new Float32Array(n * 3);
  for (let t = 0; t < faces.length; t += 3) {
    const [a, b, c] = [faces[t]! * 3, faces[t + 1]! * 3, faces[t + 2]! * 3];
    const [ux, uy, uz] = [pos[b]! - pos[a]!, pos[b + 1]! - pos[a + 1]!, pos[b + 2]! - pos[a + 2]!];
    const [vx, vy, vz] = [pos[c]! - pos[a]!, pos[c + 1]! - pos[a + 1]!, pos[c + 2]! - pos[a + 2]!];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of [a, b, c]) {
      r[i]! += x;
      r[i + 1]! += y;
      r[i + 2]! += z;
    }
  }
  for (let i = 0; i < n * 3; i += 3) {
    const t = Math.hypot(r[i]!, r[i + 1]!, r[i + 2]!) || 1;
    r[i]! /= t;
    r[i + 1]! /= t;
    r[i + 2]! /= t;
  }
  return r;
}

/** O canto da boca um pouco para cima e para trás: em repouso a cara é simpática, não emburrada. */
function sorrir(meio: Float32Array, base: ArrayLike<number>, quanto: number): void {
  for (let i = 0; i < meio.length; i += 3) {
    const [x, y, z] = [base[i]!, base[i + 1]!, base[i + 2]!];
    if (z < 0.07 || Math.abs(y - 0.732) > 0.03 || Math.abs(x - 0.026) > 0.03) continue;
    const g = quanto * Math.exp(-(((x - 0.026) / 0.0115) ** 2) - ((y - 0.7325) / 0.0095) ** 2);
    meio[i]! += 0.0014 * g;
    meio[i + 1]! += 0.0032 * g;
    meio[i + 2]! -= 0.0008 * g;
  }
}

/** Soma as variações desta pessoa. Nulo enquanto o corpo não chegou. */
export function moldar(a: Aparencia, e: Esqueleto, nivel: number): Molde | null {
  const d = dadosDoCorpo();
  if (!d) return null;
  const meio = new Float32Array(d.metade * 3);
  for (const [campo, w] of receita(a)) {
    const c = d.campos[campo];
    for (let i = 0; i < meio.length; i++) meio[i]! += c[i]! * w;
  }
  // a malha de meia distância tem poucos pontos na boca, e pede mais
  sorrir(meio, d.campos.hBase, (a.silhueta === 'f' ? 1 : 0.7) * (nivel > 0 ? 2.6 : 1));
  const pos = new Float32Array(d.pontos * 3);
  const { escala: k, coxa, yCoxa } = e;
  for (let i = 0; i < d.pontos; i++) {
    const j = d.de[i]! * 3;
    pos[i * 3] = meio[j]! * k * d.lado[i]!;
    pos[i * 3 + 1] = (meio[j + 1]! - coxa[1]) * k + yCoxa;
    pos[i * 3 + 2] = (meio[j + 2]! - coxa[2]) * k;
  }
  return { d, mapa: mapaDoCorpo(d), pos, nor: normaisDe(pos, d.niveis[nivel]!.faces, d.pontos), nivel };
}
