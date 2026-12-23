import type { V3 } from '../../fisica/matematica';
import { OSSOS, type Osso } from '../esqueleto';
import type { Casca } from './casca';
import { norma } from './contas';
import { M, type Molde, P } from './molde';
import type { Obra } from './obra';
import type { Pesos } from './tecelao';

export interface Achado {
  p: V3;
  n: V3;
  pesos: Pesos;
}

/** Ponto da roupa no peito ou nas costas, pela altura e pela distância do meio no mapa do corpo. */
export function achar(o: Obra, c: Casca, x: number, y: number, frente = true): Achado | null {
  const { d, mapa } = o.m;
  const { faces } = d.niveis[o.nivel]!;
  const q = mapa.p;
  for (let t = 0; t < faces.length; t += 3) {
    const tri = [faces[t]!, faces[t + 1]!, faces[t + 2]!] as const;
    if (tri.some((i) => mapa.parte[i] !== P.tronco)) continue;
    const [a, b, e] = tri.map((i) => i * 3) as [number, number, number];
    const den = (q[b]! - q[a]!) * (q[e + 1]! - q[a + 1]!) - (q[e]! - q[a]!) * (q[b + 1]! - q[a + 1]!);
    if (frente ? den < 1e-9 : den > -1e-9) continue;
    const wb = ((x - q[a]!) * (q[e + 1]! - q[a + 1]!) - (q[e]! - q[a]!) * (y - q[a + 1]!)) / den;
    const we = ((q[b]! - q[a]!) * (y - q[a + 1]!) - (x - q[a]!) * (q[b + 1]! - q[a + 1]!)) / den;
    const w = [1 - wb - we, wb, we] as const;
    if (w.some((k) => k < -1e-6)) continue;
    const mistura = (l: Float32Array) => [0, 1, 2].map((k) => l[a + k]! * w[0] + l[b + k]! * w[1] + l[e + k]! * w[2]) as unknown as V3;
    const soma = new Map<Osso, number>();
    tri.forEach((i, k) => {
      for (let j = i * 4; j < i * 4 + 4; j++) if (d.pesos[j]) soma.set(OSSOS[d.ossos[j]!]!, (soma.get(OSSOS[d.ossos[j]!]!) ?? 0) + d.pesos[j]! * w[k]!);
    });
    return { p: mistura(c.pos), n: norma(mistura(c.nor)), pesos: [...soma] };
  }
  return null;
}

/** Leva um lugar do corpo médio para esta pessoa, pelo ponto da pele mais perto dele. */
export function naPessoa(o: Obra, p: V3): V3 {
  const { m, e } = o;
  const q = m.mapa.p;
  let [perto, onde] = [Infinity, 0];
  for (let i = 0; i < m.d.pontos; i++) {
    const d = (q[i * 3]! - p[0]) ** 2 + (q[i * 3 + 1]! - p[1]) ** 2 + (q[i * 3 + 2]! - p[2]) ** 2;
    if (d < perto) [perto, onde] = [d, i * 3];
  }
  return [0, 1, 2].map((k) => m.pos[onde + k]! + (p[k]! - q[onde + k]!) * e.escala) as unknown as V3;
}

const [CHAO, PASSO, CASAS] = [-0.8, 0.02, 90];
const alturas = new WeakMap<Molde, Float32Array>();
/** Altura do corpo médio nesta pessoa: a cintura da mulher, por exemplo, fica noutro lugar. */
export function altura(o: Obra, y: number): number {
  const { m, e } = o;
  let l = alturas.get(m);
  if (!l) {
    l = new Float32Array(CASAS);
    const conta = new Float32Array(CASAS);
    for (let i = 0; i < m.d.pontos; i++) {
      const parte = m.mapa.parte[i]!;
      if (parte !== P.tronco && parte !== P.cabeca && parte !== P.pernaE && parte !== P.pernaD) continue;
      const u = Math.round((m.mapa.p[i * 3 + 1]! - CHAO) / PASSO);
      if (u < 0 || u >= CASAS) continue;
      l[u]! += m.pos[i * 3 + 1]! - (m.mapa.p[i * 3 + 1]! - M.coxa[1]) * e.escala - e.yCoxa;
      conta[u]!++;
    }
    for (let u = 0; u < CASAS; u++) l[u] = conta[u]! > 0 ? l[u]! / conta[u]! : (l[u - 1] ?? 0);
    const antes = l.slice();
    for (let u = 1; u + 1 < CASAS; u++) l[u] = (antes[u - 1]! + antes[u]! * 2 + antes[u + 1]!) / 4;
    alturas.set(m, l);
  }
  const u = Math.min(CASAS - 1.001, Math.max(0, (y - CHAO) / PASSO));
  const f = Math.floor(u);
  return (y - M.coxa[1]) * e.escala + e.yCoxa + l[f]! + (l[f + 1]! - l[f]!) * (u - f);
}

/** Contorno que uma fita esticada faria em volta destes pontos numa altura: raio por ângulo (0 na frente), a partir de `z0`. */
export function fita(pontos: readonly V3[], y: number, meia: number, z0 = 0): (ang: number) => number {
  const N = 40;
  const h = new Float64Array(N).fill(-1);
  for (const p of pontos) {
    if (Math.abs(p[1] - y) > meia) continue;
    for (let i = 0; i < N; i++) h[i] = Math.max(h[i]!, p[0] * Math.sin((i / N) * Math.PI * 2) + (p[2] - z0) * Math.cos((i / N) * Math.PI * 2));
  }
  return (ang) => {
    let r = Infinity;
    for (let i = 0; i < N; i++) {
      const c = Math.cos(ang - (i / N) * Math.PI * 2);
      if (c > 0.2) r = Math.min(r, h[i]! / c);
    }
    return r;
  };
}

/** Pontos de uma casca que estão nestas partes do corpo. */
export function pontosDe(o: Obra, c: Casca, cabe: (parte: number, y: number) => boolean): V3[] {
  const { d, mapa } = o.m;
  const l: V3[] = [];
  for (let i = 0; i < d.pontos; i++) if (cabe(mapa.parte[i]!, mapa.p[i * 3 + 1]!)) l.push([c.pos[i * 3]!, c.pos[i * 3 + 1]!, c.pos[i * 3 + 2]!]);
  return l;
}
