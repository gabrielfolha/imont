/**
 * Curvas por pontos medidos. Servem para passar as três vistas do carro
 * (lado, frente e cima) para a forma: a curvatura é contínua, então o reflexo
 * corre pela lataria sem quebrar.
 */
import { limitar } from './malha';
import type { P2 } from './malha';

/** Spline cúbica y(x). Sem inclinação dada na ponta, a ponta é livre. Fora do trecho segue reta. */
export class Curva {
  private readonly m: number[];

  constructor(
    private readonly pts: readonly P2[],
    ponta: { de?: number; ate?: number } = {},
  ) {
    const n = pts.length;
    const h = (i: number) => pts[i + 1]![0] - pts[i]![0];
    const d = (i: number) => (pts[i + 1]![1] - pts[i]![1]) / h(i);
    const a: number[] = [];
    const b: number[] = [];
    const c: number[] = [];
    const r: number[] = [];
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) {
        const incl = i === 0 ? ponta.de : ponta.ate;
        const k = i === 0 ? 0 : n - 2;
        if (incl === undefined) [a[i], b[i], c[i], r[i]] = [0, 1, 0, 0];
        else [a[i], b[i], c[i], r[i]] = [i ? h(k) : 0, 2 * h(k), i ? 0 : h(k), 6 * (i ? incl - d(k) : d(k) - incl)];
      } else [a[i], b[i], c[i], r[i]] = [h(i - 1), 2 * (h(i - 1) + h(i)), h(i), 6 * (d(i) - d(i - 1))];
    }
    for (let i = 1; i < n; i++) {
      const k = a[i]! / b[i - 1]!;
      b[i]! -= k * c[i - 1]!;
      r[i]! -= k * r[i - 1]!;
    }
    this.m = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i--) this.m[i] = (r[i]! - c[i]! * (this.m[i + 1] ?? 0)) / b[i]!;
  }

  em(x: number): number {
    const p = this.pts;
    const n = p.length;
    let a = 0;
    let b = n - 1;
    while (b - a > 1) {
      const k = (a + b) >> 1;
      if (p[k]![0] <= x) a = k;
      else b = k;
    }
    const [x0, y0] = p[a]!;
    const [x1, y1] = p[b]!;
    const [m0, m1] = [this.m[a]!, this.m[b]!];
    const h = x1 - x0;
    const d = (y1 - y0) / h;
    if (x < x0) return y0 + (x - x0) * (d - (h * (2 * m0 + m1)) / 6);
    if (x > x1) return y1 + (x - x1) * (d + (h * (m0 + 2 * m1)) / 6);
    const u = x1 - x;
    const v = x - x0;
    return (m0 * u ** 3 + m1 * v ** 3) / (6 * h) + (y0 / h - (m0 * h) / 6) * u + (y1 / h - (m1 * h) / 6) * v;
  }
}

/** Raiz de uma função crescente (ou decrescente) entre a e b. */
export function raiz(f: (x: number) => number, a: number, b: number, voltas = 40): number {
  let fa = f(a);
  let fb = f(b);
  if (fa * fb > 0) return Math.abs(fa) < Math.abs(fb) ? a : b;
  for (let i = 0; i < voltas && Math.abs(b - a) > 1e-9; i++) {
    // falsa posição com a correção de Illinois, que converge em poucas voltas
    const m = i % 4 === 3 ? (a + b) / 2 : (a * fb - b * fa) / (fb - fa);
    const fm = f(m);
    if (Math.abs(fm) < 1e-10) return m;
    if (fm * fb < 0) {
      a = b;
      fa = fb;
    } else fa /= 2;
    b = m;
    fb = fm;
  }
  return b;
}

/** Linha no plano por pontos. O parâmetro é a corda somada, quase igual ao comprimento. */
export class Linha2 {
  readonly fim: number;
  private readonly x: Curva;
  private readonly y: Curva;

  /** `espelho`: a linha começa no plano de simetria (x = 0) e cruza ele a 90 graus. */
  constructor(pts: readonly P2[], espelho = false) {
    const l = espelho ? [...pts.slice(1, 4).reverse().map(([x, y]): P2 => [-x, y]), ...pts] : [...pts];
    const q = [0];
    for (let i = 1; i < l.length; i++) q.push(q[i - 1]! + Math.hypot(l[i]![0] - l[i - 1]![0], l[i]![1] - l[i - 1]![1]));
    const zero = q[espelho ? 3 : 0]!;
    this.x = new Curva(l.map((p, i): P2 => [q[i]! - zero, p[0]]));
    this.y = new Curva(l.map((p, i): P2 => [q[i]! - zero, p[1]]));
    this.fim = q[q.length - 1]! - zero;
  }

  p(s: number): P2 {
    return [this.x.em(s), this.y.em(s)];
  }

  /** Parâmetro em que a coordenada vale `valor`, num trecho em que ela só sobe ou só desce. */
  sDe(eixo: 0 | 1, valor: number, de = 0, ate = this.fim): number {
    return raiz((s) => this.p(s)[eixo] - valor, de, ate);
  }
}

/** Função lisa tabelada em passos iguais (Catmull-Rom), para não resolver a mesma conta mil vezes. */
export function tabelar(f: (x: number) => number, a: number, b: number, n: number): (x: number) => number {
  const v = Array.from({ length: n + 1 }, (_, i) => f(a + ((b - a) * i) / n));
  return (x) => {
    const u = limitar((x - a) / (b - a)) * n;
    const i = Math.min(n - 1, Math.floor(u));
    const t = u - i;
    const p1 = v[i]!;
    const p2 = v[i + 1]!;
    const p0 = v[i - 1] ?? 2 * p1 - p2;
    const p3 = v[i + 2] ?? 2 * p2 - p1;
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  };
}
