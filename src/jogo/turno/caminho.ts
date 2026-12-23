import type { Pose } from '../../mapa/vaga';

export type Ponto = readonly [x: number, z: number];
/** Por onde passa o meio do eixo de trás de um carro, em pontos com poucos centímetros entre um e outro. */
export type Caminho = readonly Ponto[];

const PASSO = 0.35;
const entre = (a: Ponto, b: Ponto): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** De `a` a `b`, sem repetir `a`. */
export function reta(a: Ponto, b: Ponto): Ponto[] {
  const n = Math.max(1, Math.round(entre(a, b) / PASSO));
  return Array.from({ length: n }, (_, i): Ponto => [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n]);
}

/** Uma curva macia de uma pose a outra, sem repetir a primeira. */
export function curva(a: Pose, b: Pose): Ponto[] {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(2, Math.round(d / PASSO));
  const k = d * 0.42;
  const [c1, c2]: [Ponto, Ponto] = [[a.x + Math.sin(a.rumo) * k, a.z + Math.cos(a.rumo) * k], [b.x - Math.sin(b.rumo) * k, b.z - Math.cos(b.rumo) * k]];
  return Array.from({ length: n }, (_, i): Ponto => {
    const t = (i + 1) / n;
    const u = 1 - t;
    const em = (p: number, q: number, r: number, s: number) => u ** 3 * p + 3 * u * u * t * q + 3 * u * t * t * r + t ** 3 * s;
    return [em(a.x, c1[0], c2[0], b.x), em(a.z, c1[1], c2[1], b.z)];
  });
}

/** Curva à direita em volta deste centro, do rumo `de` ao rumo `ate`. */
export function direita([x, z]: Ponto, raio: number, de: number, ate: number): Ponto[] {
  const n = Math.ceil(((de - ate) * raio) / PASSO);
  return Array.from({ length: n }, (_, i): Ponto => {
    const r = de - ((de - ate) * (i + 1)) / n;
    return [x + raio * Math.cos(r), z - raio * Math.sin(r)];
  });
}

/** Quantos metros há do começo até cada ponto. */
export function metros(c: Caminho): number[] {
  const s = [0];
  for (let i = 1; i < c.length; i++) s.push(s[i - 1]! + entre(c[i - 1]!, c[i]!));
  return s;
}

/** Lugar e rumo a `d` metros do começo. Antes e depois das pontas, segue reto. */
export function em(c: Caminho, s: readonly number[], d: number): Pose {
  let i = 0;
  while (i < c.length - 2 && s[i + 1]! < d) i++;
  const [a, b] = [c[i]!, c[i + 1]!];
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const u = (d - s[i]!) / (Math.hypot(dx, dz) || 1);
  return { x: a[0] + dx * u, z: a[1] + dz * u, rumo: Math.atan2(dx, dz) };
}

/** O mesmo caminho, só até `d` metros do começo. */
export function ate(c: Caminho, s: readonly number[], d: number): Ponto[] {
  const fim = em(c, s, d);
  return [...c.filter((_, i) => s[i]! < d - 0.05), [fim.x, fim.z]];
}

/** O ponto do caminho mais perto deste: a quantos metros do começo, e a que distância dele. */
export function maisPerto(c: Caminho, s: readonly number[], [x, z]: Ponto): { em: number; longe: number } {
  let melhor = { em: 0, longe: Infinity };
  c.forEach((p, i) => {
    const longe = Math.hypot(p[0] - x, p[1] - z);
    if (longe < melhor.longe) melhor = { em: s[i]!, longe };
  });
  return melhor;
}
