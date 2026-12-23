import { type Quat, type V3, juntar } from '../../fisica/matematica';
import { type Esqueleto, O, type Osso, PAI, TOTAL_OSSOS } from '../esqueleto';

/** Giro em X, depois em Z, depois em Y (o de Y é o primeiro a agir no osso). */
export function giro(x: number, y = 0, z = 0): Quat {
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(x / 2), Math.cos(x / 2), Math.sin(y / 2), Math.cos(y / 2), Math.sin(z / 2), Math.cos(z / 2)];
  return juntar(juntar([sx, 0, 0, cx], [0, 0, sz, cz]), [0, sy, 0, cy]);
}

/** Giro em volta da vertical. */
export const deRumo = (r: number): Quat => [0, Math.sin(r / 2), 0, Math.cos(r / 2)];

/** Giros de cada osso em relação ao pai, mais o deslocamento e o tamanho de quem precisa. */
export class Pose {
  readonly q = new Float64Array(TOTAL_OSSOS * 4);
  readonly p = new Float64Array(TOTAL_OSSOS * 3);
  readonly s = new Float64Array(TOTAL_OSSOS * 3);

  constructor() {
    this.zerar();
  }

  zerar(): void {
    this.q.fill(0);
    this.p.fill(0);
    this.s.fill(1);
    for (let i = 0; i < TOTAL_OSSOS; i++) this.q[i * 4 + 3] = 1;
  }

  copiar(o: Pose): void {
    this.q.set(o.q);
    this.p.set(o.p);
    this.s.set(o.s);
  }

  por(osso: Osso, q: Quat): void {
    this.q.set(q, O[osso] * 4);
  }

  ler(i: number): Quat {
    const { q } = this;
    return [q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!, q[i * 4 + 3]!];
  }

  /** Soma um giro por cima do que o osso já tem. */
  somar(osso: Osso, q: Quat): void {
    const i = O[osso];
    this.q.set(juntar(this.ler(i), q), i * 4);
  }

  mover(osso: Osso, x: number, y: number, z: number): void {
    const i = O[osso] * 3;
    this.p[i] = x;
    this.p[i + 1] = y;
    this.p[i + 2] = z;
  }

  esticar(osso: Osso, x: number, y = x, z = x): void {
    const i = O[osso] * 3;
    this.s[i] = x;
    this.s[i + 1] = y;
    this.s[i + 2] = z;
  }

  /** Anda `t` (0 a 1) desta pose para a outra, só nos ossos pedidos. */
  rumo(o: Pose, t: number, ossos: readonly number[] = TODOS): void {
    if (t <= 0) return;
    for (const i of ossos) {
      misturarEm(this.q, i * 4, o.q, i * 4, t);
      for (let k = i * 3; k < i * 3 + 3; k++) {
        this.p[k]! += (o.p[k]! - this.p[k]!) * t;
        this.s[k]! += (o.s[k]! - this.s[k]!) * t;
      }
    }
  }
}

const TODOS = Array.from({ length: TOTAL_OSSOS }, (_, i) => i);

function misturarEm(a: Float64Array, i: number, b: Float64Array, j: number, t: number): void {
  const d = a[i]! * b[j]! + a[i + 1]! * b[j + 1]! + a[i + 2]! * b[j + 2]! + a[i + 3]! * b[j + 3]!;
  const u = d < 0 ? -t : t;
  let n = 0;
  for (let k = 0; k < 4; k++) {
    const v = a[i + k]! * (1 - t) + b[j + k]! * u;
    a[i + k] = v;
    n += v * v;
  }
  n = 1 / Math.sqrt(n || 1);
  for (let k = 0; k < 4; k++) a[i + k]! *= n;
}

/** Onde cada osso está no mundo: 12 números por osso (três eixos já com tamanho, e a posição). */
export class Armacao {
  readonly q = new Float64Array(TOTAL_OSSOS * 4);
  readonly p = new Float64Array(TOTAL_OSSOS * 3);
  readonly s = new Float64Array(TOTAL_OSSOS * 3);

  constructor(readonly e: Esqueleto) {}

  /** Resolve do quadril às pontas. `base` e `vira` põem a pessoa no mundo. */
  resolver(pose: Pose, base: V3, vira: Quat): void {
    const { q, p, s } = this;
    const { desvio } = this.e;
    for (let i = 0; i < TOTAL_OSSOS; i++) {
      const pai = PAI[i]!;
      const d = desvio[i]!;
      const x = d[0] + pose.p[i * 3]!;
      const y = d[1] + pose.p[i * 3 + 1]!;
      const z = d[2] + pose.p[i * 3 + 2]!;
      if (pai < 0) {
        girarEm(p, i * 3, vira[0], vira[1], vira[2], vira[3], x, y, z);
        p[i * 3]! += base[0];
        p[i * 3 + 1]! += base[1];
        p[i * 3 + 2]! += base[2];
        multiplicar(q, i * 4, vira[0], vira[1], vira[2], vira[3], pose.q, i * 4);
      } else {
        const j = pai * 4;
        const [a, b, c, w] = [q[j]!, q[j + 1]!, q[j + 2]!, q[j + 3]!];
        girarEm(p, i * 3, a, b, c, w, x, y, z);
        p[i * 3]! += p[pai * 3]!;
        p[i * 3 + 1]! += p[pai * 3 + 1]!;
        p[i * 3 + 2]! += p[pai * 3 + 2]!;
        multiplicar(q, i * 4, a, b, c, w, pose.q, i * 4);
      }
      s[i * 3] = pose.s[i * 3]!;
      s[i * 3 + 1] = pose.s[i * 3 + 1]!;
      s[i * 3 + 2] = pose.s[i * 3 + 2]!;
    }
  }

  onde(o: Osso): V3 {
    const i = O[o] * 3;
    return [this.p[i]!, this.p[i + 1]!, this.p[i + 2]!];
  }

  virado(o: Osso): Quat {
    const i = O[o] * 4;
    return [this.q[i]!, this.q[i + 1]!, this.q[i + 2]!, this.q[i + 3]!];
  }

  /** Matrizes de pele (4x4 por coluna) para o desenho: do corpo em repouso para o lugar de agora, em relação a `origem`. */
  escrever(m: Float32Array, origem: V3): void {
    const { q, p, s } = this;
    const { junta, giro: giros } = this.e.aberto;
    for (let i = 0; i < TOTAL_OSSOS; i++) {
      const [x, y, z, w] = [q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!, q[i * 4 + 3]!];
      const [sx, sy, sz] = [s[i * 3]!, s[i * 3 + 1]!, s[i * 3 + 2]!];
      const k = i * 16;
      let m0 = (1 - 2 * (y * y + z * z)) * sx;
      let m1 = 2 * (x * y + w * z) * sx;
      let m2 = 2 * (x * z - w * y) * sx;
      let m4 = 2 * (x * y - w * z) * sy;
      let m5 = (1 - 2 * (x * x + z * z)) * sy;
      let m6 = 2 * (y * z + w * x) * sy;
      let m8 = 2 * (x * z + w * y) * sz;
      let m9 = 2 * (y * z - w * x) * sz;
      let m10 = (1 - 2 * (x * x + y * y)) * sz;
      const g = giros[i];
      if (g) {
        // da pele aberta para o repouso, e daí para a pose
        const [a0, a1, a2, b0, b1, b2, c0, c1, c2] = [m0, m1, m2, m4, m5, m6, m8, m9, m10];
        m0 = a0 * g[0] + b0 * g[3] + c0 * g[6];
        m1 = a1 * g[0] + b1 * g[3] + c1 * g[6];
        m2 = a2 * g[0] + b2 * g[3] + c2 * g[6];
        m4 = a0 * g[1] + b0 * g[4] + c0 * g[7];
        m5 = a1 * g[1] + b1 * g[4] + c1 * g[7];
        m6 = a2 * g[1] + b2 * g[4] + c2 * g[7];
        m8 = a0 * g[2] + b0 * g[5] + c0 * g[8];
        m9 = a1 * g[2] + b1 * g[5] + c1 * g[8];
        m10 = a2 * g[2] + b2 * g[5] + c2 * g[8];
      }
      const [lx, ly, lz] = junta[i]!;
      m[k] = m0;
      m[k + 1] = m1;
      m[k + 2] = m2;
      m[k + 3] = 0;
      m[k + 4] = m4;
      m[k + 5] = m5;
      m[k + 6] = m6;
      m[k + 7] = 0;
      m[k + 8] = m8;
      m[k + 9] = m9;
      m[k + 10] = m10;
      m[k + 11] = 0;
      m[k + 12] = p[i * 3]! - origem[0] - m0 * lx - m4 * ly - m8 * lz;
      m[k + 13] = p[i * 3 + 1]! - origem[1] - m1 * lx - m5 * ly - m9 * lz;
      m[k + 14] = p[i * 3 + 2]! - origem[2] - m2 * lx - m6 * ly - m10 * lz;
      m[k + 15] = 1;
    }
  }
}

function girarEm(r: Float64Array, i: number, a: number, b: number, c: number, w: number, x: number, y: number, z: number): void {
  const tx = 2 * (b * z - c * y);
  const ty = 2 * (c * x - a * z);
  const tz = 2 * (a * y - b * x);
  r[i] = x + w * tx + b * tz - c * ty;
  r[i + 1] = y + w * ty + c * tx - a * tz;
  r[i + 2] = z + w * tz + a * ty - b * tx;
}

function multiplicar(r: Float64Array, i: number, a: number, b: number, c: number, w: number, o: Float64Array, j: number): void {
  const [x, y, z, v] = [o[j]!, o[j + 1]!, o[j + 2]!, o[j + 3]!];
  r[i] = w * x + a * v + b * z - c * y;
  r[i + 1] = w * y - a * z + b * v + c * x;
  r[i + 2] = w * z + a * y - b * x + c * v;
  r[i + 3] = w * v - a * x - b * y - c * z;
}
