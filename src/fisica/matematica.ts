/** Vetores e quatérnios mínimos, para a física não depender do Three.js. */
export type V3 = readonly [number, number, number];
/** x, y, z, w */
export type Quat = readonly [number, number, number, number];

export const soma = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vezes = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const somaVezes = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const ponto = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const tamanho = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const unitario = (a: V3): V3 => {
  const t = tamanho(a);
  return t > 1e-9 ? vezes(a, 1 / t) : [0, 1, 0];
};

export const limitar = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Aproxima `v` de `alvo` andando no máximo `passo`. */
export const rumoA = (v: number, alvo: number, passo: number): number =>
  v < alvo ? Math.min(alvo, v + passo) : Math.max(alvo, v - passo);

export const girar = (q: Quat, v: V3): V3 => {
  const u: V3 = [q[0], q[1], q[2]];
  const t = vezes(cruz(u, v), 2);
  return soma(somaVezes(v, t, q[3]), cruz(u, t));
};

export const juntar = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

export const emVolta = (eixo: V3, angulo: number): Quat => {
  const s = Math.sin(angulo / 2);
  return [eixo[0] * s, eixo[1] * s, eixo[2] * s, Math.cos(angulo / 2)];
};

/** Quatérnio a partir dos três eixos locais (esquerda, cima, frente) já ortonormais. */
export const deEixos = (x: V3, y: V3, z: V3): Quat => {
  const tr = x[0] + y[1] + z[2];
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  }
  if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};

/** Mistura normalizada, suficiente para interpolar entre dois passos vizinhos. */
export const misturarQuat = (a: Quat, b: Quat, t: number): Quat => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const r = [0, 1, 2, 3].map((i) => a[i]! * (1 - t) + b[i]! * s * t) as [number, number, number, number];
  const n = Math.hypot(...r);
  return [r[0] / n, r[1] / n, r[2] / n, r[3] / n];
};

/** Ângulo no plano (0 = olhando para +Z, positivo virando para +X, que é a esquerda). */
export const rumoDe = (q: Quat): number => {
  const f = girar(q, [0, 0, 1]);
  return Math.atan2(f[0], f[2]);
};

/** Se de uma pose à outra não andou nem girou mais que isto, em metros e em rad. */
export const noLugar = (a: { pos: V3; rot: Quat }, b: { pos: V3; rot: Quat }, { anda, gira }: { anda: number; gira: number }): boolean =>
  tamanho(sub(a.pos, b.pos)) < anda && 2 * Math.acos(Math.min(1, Math.abs(a.rot.reduce((s, v, i) => s + v * b.rot[i]!, 0)))) < gira;
