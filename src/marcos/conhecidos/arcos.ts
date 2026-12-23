import { type Acabamento, acabamento } from '../../cenario/camadas';
import type { Malha, P3 } from '../../cenario/malha';

export type Volta = readonly (readonly [number, number])[];

/** Contorno de janela em arco pleno, anti-horário a partir de baixo à esquerda. */
export function arco(x: number, y: number, l: number, reta: number, n = 8): Volta {
  const R = l / 2;
  return [[x - R, y], [x + R, y], ...Array.from({ length: n + 1 }, (_, i): [number, number] => [x + R * Math.cos((i / n) * Math.PI), y + reta + R * Math.sin((i / n) * Math.PI)])];
}

/** Vidro de igreja é martelado e escuro por dentro: não espelha o céu. */
const VITRAL = acabamento('liso', '#3a4753', { aspereza: 0.6, sujeira: 0.25 });

export interface OpcoesArco {
  /** Moldura saliente e a cor dela. */
  moldura?: number;
  cor?: Acabamento;
  sai?: number;
  /** Divisões em pé e deitadas do caixilho. */
  grade?: readonly [number, number];
  lados?: number;
  /** Miolo cheio em vez de vidro: veneziana de torre. */
  miolo?: Acabamento;
  peitoril?: boolean;
}

/** Janela em arco: vidro no plano da parede, moldura em volta e caixilho. */
export function janelaArco(m: Malha, x: number, y: number, l: number, reta: number, z: number, o: OpcoesArco = {}): void {
  const n = m.simples ? 5 : (o.lados ?? 8);
  const volta = arco(x, y, l, reta, n);
  const pts = volta.map(([a, b]): P3 => [a, b, z + 0.012]);
  const alto = reta + l / 2;
  m.face(pts, o.miolo ?? VITRAL);
  const w = o.moldura ?? 0.16;
  const s = z + (o.sai ?? 0.09);
  const cor = o.cor!;
  if (w > 0) {
    const fora = arco(x, y, l + w * 2, reta, n);
    for (let i = 1; i < volta.length; i++) {
      const j = (i + 1) % volta.length;
      if (j === 0) { trecho(m, volta[i]!, volta[0]!, fora[i]!, fora[0]!, z, s, cor); break; }
      trecho(m, volta[i]!, volta[j]!, fora[i]!, fora[j]!, z, s, cor);
    }
    if (o.peitoril !== false && !m.simples) m.caixa(x - l / 2 - w * 1.2, x + l / 2 + w * 1.2, y - 0.12, y, z, s + 0.06, cor, 'fedcb');
  }
  if (!o.grade || m.simples) return;
  m.com({ classe: 'miudo' }, () => {
    const [gx, gy] = o.grade!;
    const e = 0.03;
    for (let i = 1; i < gx; i++) {
      const dx = -l / 2 + (l * i) / gx;
      m.caixa(x + dx - e, x + dx + e, y, y + reta + Math.sqrt(Math.max(0, (l / 2) ** 2 - dx ** 2)), z + 0.012, z + 0.05, cor, 'fed');
    }
    for (let i = 1; i < gy; i++) {
      const h = (alto * i) / gy;
      const meia = h <= reta ? l / 2 : Math.sqrt(Math.max(0, (l / 2) ** 2 - (h - reta) ** 2));
      m.caixa(x - meia, x + meia, y + h - e, y + h + e, z + 0.012, z + 0.045, cor, 'fcb');
    }
  });
}

/** Pedaço da moldura: face da frente e a lateral de fora. */
function trecho(m: Malha, a: readonly [number, number], b: readonly [number, number], fa: readonly [number, number], fb: readonly [number, number], z: number, s: number, c: Acabamento): void {
  m.face([[a[0], a[1], s], [fa[0], fa[1], s], [fb[0], fb[1], s], [b[0], b[1], s]], c);
  if (m.simples) return;
  m.face([[fa[0], fa[1], s], [fa[0], fa[1], z], [fb[0], fb[1], z], [fb[0], fb[1], s]], c);
  m.com({ luz: 0.6 }, () => m.face([[a[0], a[1], z], [a[0], a[1], s], [b[0], b[1], s], [b[0], b[1], z]], c));
}

/** Aro chato (rosácea, relógio) no plano z. */
export function aro(m: Malha, x: number, y: number, z: number, r0: number, r1: number, s: number, c: Acabamento, n = 20): void {
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const p = (r: number, t: number): readonly [number, number] => [x + Math.cos(t) * r, y + Math.sin(t) * r];
    trecho(m, p(r0, t0), p(r0, t1), p(r1, t0), p(r1, t1), z, s, c);
  }
}

export function disco(m: Malha, x: number, y: number, z: number, r: number, c: Acabamento | null, n = 20): void {
  const v = Array.from({ length: n }, (_, i): readonly [number, number] => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)]);
  m.face(v.map(([a, b]): P3 => [x + a * r, y + b * r, z]), c ?? VITRAL);
}

/**
 * Parede de `x0` a `x1` com passagens em arco de verdade, com a grossura e o intradorso.
 * A frente fica em z; atrás, em z - `esp`.
 */
export function arcada(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, esp: number, vaos: readonly { x: number; l: number; reta: number }[], a: Acabamento, n = 10): void {
  const f = z - esp;
  const pilar = (p: number, q: number) => { if (q - p > 0.01) m.caixa(p, q, y0, y1, f, z, a, 'ft', { topo: y1 }); };
  let x = x0;
  for (const v of vaos) {
    const [e, d] = [v.x - v.l / 2, v.x + v.l / 2];
    pilar(x, e);
    x = d;
    const base = y0 + v.reta;
    m.com({ luz: m.luz * 0.75 }, () => {
      m.face([[e, y0, z], [e, y0, f], [e, base, f], [e, base, z]], a);
      m.face([[d, y0, f], [d, y0, z], [d, base, z], [d, base, f]], a);
    });
    for (let i = 0; i < n; i++) {
      const no = (k: number): readonly [number, number] => [v.x - (v.l / 2) * Math.cos((k / n) * Math.PI), base + (v.l / 2) * Math.sin((k / n) * Math.PI)];
      const [p, q] = [no(i), no(i + 1)];
      m.face([[p[0], p[1], z], [q[0], q[1], z], [q[0], y1, z], [p[0], y1, z]], a, { topo: y1 });
      m.face([[q[0], q[1], f], [p[0], p[1], f], [p[0], y1, f], [q[0], y1, f]], a, { topo: y1 });
      m.com({ luz: m.luz * 0.6 }, () => m.face([[p[0], p[1], z], [p[0], p[1], f], [q[0], q[1], f], [q[0], q[1], z]], a));
    }
  }
  pilar(x, x1);
  m.placa(x0, x1, y1 - 0.001, y1, z, a);
}

/** Cruz latina em pé, com a base em y. */
export function cruz(m: Malha, x: number, y: number, z: number, h: number, a: Acabamento): void {
  const e = h * 0.055;
  m.caixa(x - e, x + e, y, y + h, z - e, z + e, a);
  m.caixa(x - h * 0.27, x + h * 0.27, y + h * 0.64, y + h * 0.64 + e * 2, z - e, z + e, a);
}
