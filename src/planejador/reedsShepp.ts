import type { Pose } from '../mapa/vaga';
import { type Trecho, andar } from './plano';

/** Letra do caminho: L e R são os arcos de raio mínimo para a esquerda e a direita; S é reto. O número é o comprimento em raios. */
type Letra = [curva: 1 | 0 | -1, metros: number];

const PI = Math.PI;
const volta = (a: number): number => {
  const r = a % (2 * PI);
  return r < -PI ? r + 2 * PI : r >= PI ? r - 2 * PI : r;
};
const [L, S, R] = [1, 0, -1] as const;

/**
 * As doze famílias de Reeds e Shepp (1990) para ir da origem a (x, y, f) andando para a frente e de ré
 * com raio mínimo 1. As outras saem por simetria. Fórmula que não vale para o ponto devolve nulo.
 */
const FAMILIAS: ((x: number, y: number, f: number) => Letra[] | null)[] = [
  (x, y, f) => {
    const [a, b] = [x - Math.sin(f), y - 1 + Math.cos(f)];
    const t = Math.atan2(b, a);
    return [[L, t], [S, Math.hypot(a, b)], [L, volta(f - t)]];
  },
  (x, y, f) => {
    const [a, b] = [x + Math.sin(f), y - 1 - Math.cos(f)];
    const q = a * a + b * b - 4;
    if (q < 0) return null;
    const u = Math.sqrt(q);
    const t = volta(Math.atan2(b, a) + Math.atan2(2, u));
    return [[L, t], [S, u], [R, volta(t - f)]];
  },
  (x, y, f) => tres(x, y, f, (t, u) => [[L, t], [R, -u], [L, volta(f - t - u)]]),
  (x, y, f) => tres(x, y, f, (t, u) => [[L, t], [R, -u], [L, -volta(t + u - f)]]),
  (x, y, f) => {
    const [a, b] = [x - Math.sin(f), y - 1 + Math.cos(f)];
    const r = Math.hypot(a, b);
    if (r > 4 || r < 1e-9) return null;
    const u = Math.acos(1 - (r * r) / 8);
    const t = volta(Math.atan2(b, a) + PI / 2 - Math.asin(Math.min(1, (2 * Math.sin(u)) / r)));
    return [[L, t], [R, u], [L, -volta(t - u - f)]];
  },
  (x, y, f) => {
    const [a, b] = [x + Math.sin(f), y - 1 - Math.cos(f)];
    const r = Math.hypot(a, b);
    if (r > 4) return null;
    const g = Math.atan2(b, a) + PI / 2;
    const A = Math.acos(r <= 2 ? (r + 2) / 4 : (r - 2) / 4);
    const t = volta(r <= 2 ? g + A : g - A);
    const u = volta(r <= 2 ? A : PI - A);
    return [[L, t], [R, u], [L, -u], [R, -volta(f - t + 2 * u)]];
  },
  (x, y, f) => {
    const [a, b] = [x + Math.sin(f), y - 1 - Math.cos(f)];
    const r = Math.hypot(a, b);
    const c = (20 - r * r) / 16;
    if (r > 6 || r < 1e-9 || c < 0 || c > 1) return null;
    const u = Math.acos(c);
    const t = volta(Math.atan2(b, a) + PI / 2 + Math.asin(Math.min(1, (2 * Math.sin(u)) / r)));
    return [[L, t], [R, -u], [L, -u], [R, volta(t - f)]];
  },
  (x, y, f) => {
    const [a, b] = [x - Math.sin(f), y - 1 + Math.cos(f)];
    const q = a * a + b * b - 4;
    if (q < 0) return null;
    const u = Math.sqrt(q) - 2;
    const t = volta(Math.atan2(b, a) + PI / 2 + Math.atan2(2, u + 2));
    return [[L, t], [R, -PI / 2], [S, -u], [L, -volta(t - f + PI / 2)]];
  },
  (x, y, f) => {
    const [a, b] = [x - Math.sin(f), y - 1 + Math.cos(f)];
    const q = a * a + b * b - 4;
    if (q < 0) return null;
    const u = Math.sqrt(q) - 2;
    const t = volta(Math.atan2(b, a) + PI / 2 - Math.atan2(u + 2, 2));
    return [[L, t], [S, u], [R, PI / 2], [L, -volta(t - f - PI / 2)]];
  },
  (x, y, f) => {
    const [a, b] = [x + Math.sin(f), y - 1 - Math.cos(f)];
    const r = Math.hypot(a, b);
    if (r < 2) return null;
    const t = volta(Math.atan2(b, a) + PI / 2);
    return [[L, t], [R, -PI / 2], [S, 2 - r], [R, -volta(f - t - PI / 2)]];
  },
  (x, y, f) => {
    const [a, b] = [x + Math.sin(f), y - 1 - Math.cos(f)];
    const r = Math.hypot(a, b);
    if (r < 2) return null;
    const t = volta(Math.atan2(b, a));
    return [[L, t], [S, r - 2], [L, PI / 2], [R, -volta(f - t - PI / 2)]];
  },
  (x, y, f) => {
    const [a, b] = [x + Math.sin(f), y - 1 - Math.cos(f)];
    const r = Math.hypot(a, b);
    if (r < 4) return null;
    const u = Math.sqrt(r * r - 4) - 4;
    const t = volta(Math.atan2(b, a) + PI / 2 + Math.atan2(2, u + 4));
    return [[L, t], [R, -PI / 2], [S, -u], [L, -PI / 2], [R, volta(t - f)]];
  },
];

function tres(x: number, y: number, f: number, montar: (t: number, u: number) => Letra[]): Letra[] | null {
  const [a, b] = [x - Math.sin(f), y - 1 + Math.cos(f)];
  const r = Math.hypot(a, b);
  if (r > 4) return null;
  const A = Math.acos(r / 4);
  return montar(volta(Math.atan2(b, a) + PI / 2 + A), volta(PI - 2 * A));
}

/** Todos os caminhos de Reeds-Shepp entre duas poses do eixo traseiro, sem olhar obstáculos. Cada um é conferido andando até o fim. */
export function reedsShepp(de: Pose, ate: Pose, raio: number): Trecho[][] {
  const [dx, dz] = [ate.x - de.x, ate.z - de.z];
  const [s, c] = [Math.sin(de.rumo), Math.cos(de.rumo)];
  const x = (dx * s + dz * c) / raio;
  const y = (dx * c - dz * s) / raio;
  const f = volta(ate.rumo - de.rumo);
  const saida: Trecho[][] = [];
  const por = (letras: Letra[] | null, tempo: 1 | -1, espelho: 1 | -1) => {
    if (!letras) return;
    const trechos = letras.map(([k, m]): Trecho => ({ curva: (k * espelho) / raio, metros: m * tempo * raio }));
    let p = de;
    for (const t of trechos) p = andar(p, t.curva, t.metros);
    if (Math.hypot(p.x - ate.x, p.z - ate.z) < 1e-3 && Math.abs(volta(p.rumo - ate.rumo)) < 1e-3) saida.push(trechos.filter((t) => Math.abs(t.metros) > 1e-4));
  };
  for (const familia of FAMILIAS) {
    por(familia(x, y, f), 1, 1);
    por(familia(-x, y, -f), -1, 1);
    por(familia(x, -y, -f), 1, -1);
    por(familia(-x, -y, f), -1, -1);
  }
  return saida;
}
