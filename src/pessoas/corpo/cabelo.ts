import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia, EstiloCabelo } from '../aparencia';
import type { Esqueleto } from '../esqueleto';
import { type Rosto, rosto } from './cabeca';
import { type Pesar, type Tecelao, anel, degrau, mistura } from './tecelao';

interface Corte {
  /** Altura da raiz: na testa, na têmpora, atrás da orelha e na nuca. */
  testa: number;
  tempora: number;
  orelha: number;
  nuca: number;
  /** Volume no alto, na frente, dos lados e atrás. */
  alto: number;
  frente: number;
  lado: number;
  atras: number;
  /** Altura e tamanho dos cachos. */
  cacho?: readonly [number, number];
}

const CORTES: Record<Exclude<EstiloCabelo, 'careca'>, Corte> = {
  curto: { testa: 0.132, tempora: 0.082, orelha: 0.034, nuca: -0.018, alto: 0.02, frente: 0.018, lado: 0.004, atras: 0.008, cacho: [0.0022, 6] },
  raspado: { testa: 0.132, tempora: 0.08, orelha: 0.03, nuca: -0.02, alto: 0.005, frente: 0.004, lado: 0.004, atras: 0.004 },
  cacheado: { testa: 0.122, tempora: 0.07, orelha: 0.02, nuca: -0.045, alto: 0.045, frente: 0.03, lado: 0.03, atras: 0.036, cacho: [0.011, 9] },
  black: { testa: 0.126, tempora: 0.08, orelha: 0.0, nuca: -0.04, alto: 0.082, frente: 0.05, lado: 0.062, atras: 0.07, cacho: [0.006, 13] },
  coque: { testa: 0.128, tempora: 0.078, orelha: 0.02, nuca: -0.03, alto: 0.012, frente: 0.009, lado: 0.007, atras: 0.012 },
  rabo: { testa: 0.128, tempora: 0.078, orelha: 0.02, nuca: -0.03, alto: 0.013, frente: 0.01, lado: 0.007, atras: 0.013 },
  longo: { testa: 0.13, tempora: 0.075, orelha: -0.01, nuca: -0.05, alto: 0.022, frente: 0.013, lado: 0.013, atras: 0.02 },
  chanel: { testa: 0.112, tempora: 0.06, orelha: -0.02, nuca: -0.05, alto: 0.026, frente: 0.016, lado: 0.018, atras: 0.024 },
};

const CABECA: Pesar = [['cabeca', 1]];
const abre = (h: number) => Math.abs(h);

/** Altura da raiz do cabelo para cada lado da cabeça (0 na testa, π na nuca). */
function raiz(c: Corte, a: number): number {
  const g = abre(a);
  if (g < 0.62) return mistura(c.testa, c.testa - 0.008, degrau(0, 0.62, g));
  if (g < 1.12) return mistura(c.testa - 0.008, c.tempora, degrau(0.62, 1.12, g));
  // costeleta na frente da orelha, contorno por trás dela
  if (g < 1.45) return mistura(c.tempora, c.orelha, degrau(1.12, 1.4, g));
  if (g < 1.95) return mistura(c.orelha, Math.max(c.orelha, 0.055), degrau(1.45, 1.6, g) * degrau(1.95, 1.8, g));
  return mistura(c.orelha, c.nuca, degrau(1.95, 2.5, g));
}

function volume(c: Corte, a: number, y: number): number {
  const g = abre(a);
  const lados = g < 1.4 ? mistura(c.frente, c.lado, degrau(0.3, 1.3, g)) : mistura(c.lado, c.atras, degrau(1.6, 2.7, g));
  const v = mistura(lados, c.alto, degrau(0.09, 0.165, y));
  if (!c.cacho) return v;
  const [h, q] = c.cacho;
  return v + h * degrau(0.204, 0.17, y) * (Math.sin(a * q + y * 60) * Math.cos(y * q * 14 + a * 2) + 0.4 * Math.sin(a * q * 2.1 - y * 130));
}

export function tecerCabelo(t: Tecelao, a: Aparencia, r: Rosto, e: Esqueleto): void {
  const cor = a.corCabelo;
  const claro = `#${new Color(cor).lerp(new Color('#c9a27a'), 0.13).getHexString()}`;
  barba(t, a, r);
  if (a.cabelo === 'careca') return;
  const c = CORTES[a.cabelo];
  const fios = { cor, cor2: claro, estampa: 'fios', aspereza: a.cabelo === 'raspado' ? 0.83 : 0.58 } as const;
  t.vestir(fios);
  // debaixo do chapéu o cabelo murcha
  const cabe = a.chapeu === 'nenhum' ? 1 : 0.45;
  const n = t.lados(30, 9);
  const m = Math.max(3, Math.round(9 * t.detalhe));
  const filas = Array.from({ length: m + 2 }, (_, j) => Array.from({ length: n }, (_, i) => {
    let g = (i / n) * Math.PI * 2;
    if (g > Math.PI) g -= Math.PI * 2;
    const y0 = raiz(c, g) + Math.sin(g * 23) * 0.0016 + Math.sin(g * 41 + 1) * 0.0012;
    // a primeira fileira encosta na pele, para a borda parecer cabelo e não capacete
    const u = Math.max(0, j - 1) / m;
    const y = mistura(y0, 0.205, 1 - (1 - u) ** 1.35);
    const borda = j === 0 ? -0.004 : volume(c, g, y) * cabe * mistura(0.45, 1, degrau(0, 0.3, u));
    return t.ponto(r.no(rosto(g, y - (j === 1 ? 0.004 : 0), borda)), CABECA, g * 0.09, y);
  }));
  for (let k = 0; k + 1 < filas.length; k++) t.coser(filas[k]!, filas[k + 1]!, true);

  if (t.detalhe < 0.3) return;
  const k = r.k;
  if (a.cabelo === 'coque') {
    const y = a.chapeu === 'nenhum' ? 0.15 : 0.03;
    t.bola(r.no([0, y, a.chapeu === 'nenhum' ? -0.128 : -0.13]), [0.041 * k, 0.038 * k, 0.034 * k], CABECA, 12, 8, (p) => [p[0] * (1 + 0.04 * Math.sin(p[1] * 160)), p[1], p[2]]);
  } else if (a.cabelo === 'rabo') {
    const y = a.chapeu === 'nenhum' ? 0.075 : 0.02;
    const p = (dy: number, z: number, rx: number, rf: number) => ({ ...anel(0, rx * k, rf * k), c: r.no([0, y + dy, z]) });
    const cai: Pesar = (q) => {
      const u = degrau(r.no([0, y, 0])[1], r.no([0, y - 0.24, 0])[1], q[1]);
      return [['cabeca', 1 - u * 0.55], ['peito', u * 0.55]];
    };
    t.tubo([p(-0.235, -0.125, 0.004, 0.004), p(-0.2, -0.135, 0.02, 0.014), p(-0.12, -0.158, 0.031, 0.022), p(-0.045, -0.163, 0.03, 0.022), p(-0.005, -0.143, 0.019, 0.017), p(0.012, -0.115, 0.013, 0.013)], cai, { lados: 9, fechaInicio: true });
  } else if (a.cabelo === 'longo' || a.cabelo === 'chanel') madeixa(t, a, r, e);
}

/** Cabelo solto: cortina atrás e dos lados, aberta na frente, que cai até o ombro. */
function madeixa(t: Tecelao, a: Aparencia, r: Rosto, e: Esqueleto): void {
  const longo = a.cabelo === 'longo';
  const fim = longo ? -0.15 : -0.052;
  const n = t.lados(20, 8);
  const m = Math.max(3, Math.round((longo ? 8 : 5) * t.detalhe));
  const chapeu = a.chapeu === 'nenhum' ? 1 : 0.6;
  const fila = (y: number, dentro: number) => Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const abertura = mistura(1.18, 1.3, degrau(0.05, -0.05, y));
    const g = mistura(abertura, Math.PI * 2 - abertura, u);
    const ponta = Math.sin(u * Math.PI) ** 0.35;
    const base = rosto(g, Math.max(y, 0.02), 0);
    const cheio = (longo ? 0.021 : 0.024) * chapeu * ponta * mistura(1, 1.25, degrau(0.06, -0.06, y)) - dentro;
    const [dx, dz] = [Math.sin(g), Math.cos(g)];
    // abaixo do queixo a cortina fecha para o pescoço e para as costas
    const desce = degrau(0.0, fim, y);
    const x = (base[0] + dx * cheio) * mistura(1, longo ? 0.98 : 1.02, desce);
    const z = base[2] + dz * cheio - desce * (longo ? 0.004 : 0) + (longo ? 0 : 0.012 * desce * Math.max(0, dz + 0.4));
    const onda = longo ? Math.sin(y * 55 + u * 9) * 0.003 * desce : 0;
    const solto = longo ? desce * 0.6 : 0;
    return t.ponto(r.no([x + onda, y, z]), [['cabeca', 1 - solto], ['peito', solto]], g * 0.09, y);
  });
  const ys = Array.from({ length: m + 1 }, (_, j) => mistura(fim, 0.09, j / m));
  const fora = ys.map((y) => fila(y, 0));
  const interno = ys.map((y) => fila(y, 0.016));
  for (let j = 0; j < m; j++) {
    t.coser(fora[j]!, fora[j + 1]!, false);
    t.coser(interno[j + 1]!, interno[j]!, false);
  }
  t.coser(interno[0]!, fora[0]!, false);
  for (const i of [0, n]) {
    const a1 = fora.map((f) => f[i]!);
    const b1 = interno.map((f) => f[i]!);
    if (i === 0) t.coser(a1, b1, false);
    else t.coser(b1, a1, false);
  }
  void e;
}

function barba(t: Tecelao, a: Aparencia, r: Rosto): void {
  if (a.barba === 'nenhuma' || t.detalhe < 0.45) return;
  const pele = new Color(a.pele);
  const cor = a.barba === 'rala' ? pele.lerp(new Color(a.corCabelo), 0.45) : new Color(a.corCabelo);
  t.vestir({ cor: `#${cor.getHexString()}`, aspereza: 0.95 });
  const g = a.barba === 'cheia' ? 0.012 : 0.0032;
  const n = t.lados(22, 10);
  if (a.barba !== 'bigode') {
    // do queixo às costeletas, desviando da boca
    const m = 5;
    const filas = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => {
      const ang = mistura(-1.42, 1.42, i / n);
      const lado = degrau(0.3, 1.25, Math.abs(ang));
      const topo = mistura(-0.036, 0.035, lado);
      const u = j / m;
      const y = mistura(-0.0635, topo, u);
      const f = g * Math.sin(Math.min(1, u * 1.6 + 0.15) * Math.PI * 0.5) * (u > 0.99 ? 0.1 : 1) * mistura(1, 0.5, lado);
      const [px, py, pz] = rosto(ang, y, f);
      return t.ponto(r.no([px, py - g * (1 - u) * 0.8, pz]), [['cabeca', 1]]);
    }));
    for (let j = 0; j < m; j++) t.coser(filas[j]!, filas[j + 1]!, false);
  }
  const b: V3[] = Array.from({ length: 9 }, (_, i) => {
    const u = i / 4 - 1;
    return rosto(u * 0.36, 0.0105 - Math.abs(u) ** 1.6 * 0.012, 0.001);
  });
  const w = a.barba === 'rala' ? 0.0045 : 0.0068;
  const linha = (d: number, f: number) => b.map(([x, y, z], i) => t.ponto(r.no([x, y + d * (1 - Math.abs(i / 4 - 1) * 0.55), z + f]), [['cabeca', 1]]));
  const [l0, l1, l2] = [linha(-w, 0.0005), linha(0, g * 0.55 + 0.0025), linha(w, 0)];
  t.coser(l0, l1, false);
  t.coser(l1, l2, false);
}
