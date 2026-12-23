/** Contas com contornos em (s, t): enxugar pontos, dividir trechos, aparar numa faixa e dobrar a chapa. */
import { deslocar, faixa, misturar } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';

export interface Contorno {
  c: P2[];
  fixo: AoLongo;
}

const distancia = (p: P3, a: P3, b: P3) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]] as const;
  const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const k = l < 1e-12 ? 0 : Math.min(1, Math.max(0, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l));
  return Math.hypot(q[0] - d[0] * k, q[1] - d[1] * k, q[2] - d[2] * k);
};

/** Tira os pontos que não fazem falta: o contorno novo passa a menos de `tol` metros do antigo, medido na chapa. */
export function enxugar(k: Contorno, mapa: Mapa, tol: number): Contorno {
  // trecho comprido ganha pontos no meio, senão a dobra corta caminho por dentro da curva
  const c: P2[] = [];
  const solta: boolean[] = [];
  k.c.forEach((a, i) => {
    const b = k.c[(i + 1) % k.c.length]!;
    const livre = !k.fixo(a, b, i);
    const partes = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
    for (let j = 0; j < partes; j++) {
      c.push([misturar(a[0], b[0], j / partes), misturar(a[1], b[1], j / partes)]);
      solta.push(livre);
    }
  });
  const n = c.length;
  const p3 = c.map(([s, t]) => mapa.p(s, t));
  const fica = c.map((_, i) => solta[i] !== solta[(i + n - 1) % n]);
  // sem troca de tipo de beirada, ancora nos dois pontos mais distantes
  if (fica.filter(Boolean).length < 2) {
    let longe = 0;
    p3.forEach((q, i) => {
      if (distancia(q, p3[0]!, p3[0]!) > distancia(p3[longe]!, p3[0]!, p3[0]!)) longe = i;
    });
    fica[0] = fica[longe] = true;
  }
  const divide = (a: number, b: number) => {
    let pior = -1;
    let d = tol;
    for (let i = a + 1; i < b; i++) {
      const q = distancia(p3[i % n]!, p3[a % n]!, p3[b % n]!);
      if (q > d) [pior, d] = [i, q];
    }
    if (pior < 0) return;
    fica[pior % n] = true;
    divide(a, pior);
    divide(pior, b);
  };
  const ancoras = c.map((_, i) => i).filter((i) => fica[i]);
  ancoras.forEach((a, i) => divide(a, i + 1 < ancoras.length ? ancoras[i + 1]! : ancoras[0]! + n));
  const novos = c.map((_, i) => i).filter((i) => fica[i]);
  const f = novos.map((i) => !solta[i]);
  return { c: novos.map((i) => c[i]!), fixo: (_a, _b, i) => f[i] ?? false };
}

/** Divide os trechos compridos, para o contorno acompanhar a curva da chapa. */
export const densa = (l: readonly P2[], passo = 0.055): P2[] =>
  l.flatMap((a, i) => {
    const b = l[i + 1];
    if (!b) return [a];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo));
    return faixa(0, 1, n).slice(0, n).map((k): P2 => [misturar(a[0], b[0], k), misturar(a[1], b[1], k)]);
  });

/** Recorta um contorno entre duas alturas nominais. */
export function aparar(p: readonly P2[], t0: number, t1: number): P2[] {
  const corta = (l: readonly P2[], v: number, acima: boolean) => {
    const r: P2[] = [];
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length]!;
      const da = acima ? a[1] >= v : a[1] <= v;
      const db = acima ? b[1] >= v : b[1] <= v;
      if (da) r.push(a);
      if (da !== db) r.push([misturar(a[0], b[0], (v - a[1]) / (b[1] - a[1])), v]);
    });
    return r;
  };
  return corta(corta(p, t0, true), t1, false).filter((a, i, l) => {
    const b = l[(i + l.length - 1) % l.length]!;
    return Math.hypot(a[0] - b[0], a[1] - b[1]) > 5e-4;
  });
}

/** Meia fresta entre chapas e a dobra da beirada. */
const FRESTA = 0.0019;
const DOBRA: P2[] = [[0, 0], [0.0016, 0.0009], [0.0024, 0.013]];
const DOBRA_LEVE: P2[] = [[0, 0], [0.0022, 0.011]];

/** Chapa com fresta em volta: igual à comum, com a dobra mais barata. */
export function chapaDe(m: Malha, mapa: Mapa, k: Contorno, us: number[], vs: number[]) {
  const e = enxugar(k, mapa, m.leve ? 0.002 : 0.0011);
  m.painel(mapa, deslocar(e.c, -(FRESTA + 0.0024), e.fixo), { us, vs, parado: e.fixo, borda: m.leve ? DOBRA_LEVE : DOBRA });
}
