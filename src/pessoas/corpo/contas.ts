import type { V3 } from '../../fisica/matematica';

export const norma = (v: V3): V3 => {
  const t = Math.hypot(...v) || 1;
  return [v[0] / t, v[1] / t, v[2] / t];
};
export const degrau = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mistura = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Curva macia por pares [x, valor]. */
export const curva = (l: readonly (readonly [number, number])[]) => (x: number): number => {
  let i = 0;
  while (i < l.length - 2 && l[i + 1]![0] < x) i++;
  return mistura(l[i]![1], l[i + 1]![1], degrau(l[i]![0], l[i + 1]![0], x));
};
