import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import type { Esqueleto } from '../esqueleto';
import { O } from '../esqueleto';
import { type Pesar, type Tecelao, degrau, mistura } from './tecelao';

/** Cortes da cabeça: altura, centro z, meia largura, frente, nuca. Origem na junta com o pescoço, para uma pessoa de 1,70 m. */
const CORTES: readonly (readonly [number, number, number, number, number])[] = [
  [-0.064, 0.046, 0.012, 0.02, 0.02],
  [-0.06, 0.044, 0.03, 0.038, 0.036],
  [-0.046, 0.034, 0.05, 0.058, 0.058],
  [-0.02, 0.016, 0.067, 0.076, 0.082],
  [0.01, 0.005, 0.077, 0.087, 0.098],
  [0.04, 0, 0.082, 0.09, 0.106],
  [0.075, -0.002, 0.083, 0.091, 0.11],
  [0.11, -0.005, 0.081, 0.09, 0.108],
  [0.145, -0.008, 0.073, 0.081, 0.098],
  [0.175, -0.01, 0.057, 0.062, 0.076],
  [0.195, -0.011, 0.034, 0.037, 0.046],
  [0.205, -0.012, 0.004, 0.004, 0.006],
];
const TOPO = 0.205;
const BASE = -0.064;

/** Ponto na superfície da cabeça: ângulo (0 na frente, positivo para a esquerda) e altura, com folga para fora. */
export function rosto(a: number, y: number, folga = 0): V3 {
  const h = Math.min(TOPO, Math.max(BASE, y));
  let i = 0;
  while (i < CORTES.length - 2 && CORTES[i + 1]![0] < h) i++;
  const [p, q] = [CORTES[i]!, CORTES[i + 1]!];
  const t = (h - p[0]) / (q[0] - p[0]);
  const f = (k: 1 | 2 | 3 | 4) => mistura(p[k], q[k], t);
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const e = 2 / 2.25;
  // para cima a folga vira altura, para o cabelo não achatar no cocuruto
  const cima = degrau(0.1, TOPO, h);
  return [
    Math.sign(s) * Math.abs(s) ** e * (f(2) + folga * (1 - cima * 0.35)),
    h + folga * cima,
    f(1) + Math.sign(c) * Math.abs(c) ** e * ((c >= 0 ? f(3) : f(4)) + folga * (1 - cima * 0.35)),
  ];
}

export interface Rosto {
  /** Leva um ponto do espaço da cabeça (medidas de 1,70 m) para o corpo. */
  no: (p: V3) => V3;
  k: number;
}

export function criarRosto(e: Esqueleto): Rosto {
  const o = e.lugar[O.cabeca]!;
  const k = e.medidas.cabeca;
  return { k, no: (p) => [o[0] + p[0] * k, o[1] + p[1] * k, o[2] + p[2] * k] };
}

const tom = (cor: string, f: number, para = '#000000') => `#${new Color(cor).lerp(new Color(para), f).getHexString()}`;

const CABECA: Pesar = [['cabeca', 1]];

export function tecerCabeca(t: Tecelao, a: Aparencia, r: Rosto): void {
  const { no } = r;
  const m = a.silhueta === 'm';
  const velho = a.idade === 'idoso';
  const pele = { cor: a.pele, aspereza: 0.62 };
  t.vestir(pele);
  // crânio e rosto, com órbitas, maçãs e queixo
  const alturas = t.detalhe > 0.8 ? [-0.064, -0.06, -0.05, -0.036, -0.02, -0.004, 0.012, 0.026, 0.04, 0.054, 0.068, 0.084, 0.102, 0.125, 0.15, 0.175, 0.193, 0.205] : t.detalhe > 0.45 ? [-0.064, -0.05, -0.022, 0.01, 0.045, 0.08, 0.12, 0.165, 0.205] : [-0.064, -0.045, 0.0, 0.06, 0.125, 0.205];
  const n = t.lados(26, 7);
  const filas = alturas.map((y) => Array.from({ length: n }, (_, i) => {
    let g = (i / n) * Math.PI * 2;
    if (g > Math.PI) g -= Math.PI * 2;
    // mais pontos na frente, onde está o rosto
    g -= Math.sin(g) * 0.32;
    return t.ponto(no(esculpir(rosto(g, y), g, m)), CABECA);
  }));
  for (let k = 0; k + 1 < filas.length; k++) t.coser(filas[k]!, filas[k + 1]!, true);
  if (t.detalhe < 0.45) return;

  // orelhas
  for (const s of [1, -1]) {
    const [x, , z] = rosto(s * 1.62, 0.045);
    t.bola(no([x + s * 0.004, 0.045, z - 0.002]), [0.011 * r.k, 0.028 * r.k, 0.018 * r.k], CABECA, 8, 5, ([px, py, pz]) => [px + s * (o1(pz, z, r) * 0.5), py, pz]);
  }
  // nariz: ponte fina, asa larga
  const largo = m ? 1.1 : 0.95;
  t.bola(no([0, 0.03, 0.094]), [0.0135 * r.k * largo, 0.027 * r.k, 0.017 * r.k], CABECA, 10, 7, (p) => {
    const v = (p[1] - no([0, 0.03, 0])[1]) / (0.027 * r.k);
    const baixo = degrau(0.3, -0.6, v);
    return [p[0] * mistura(0.6, 1.25, baixo), p[1], p[2] + (baixo * 0.008 - 0.002) * r.k];
  });
  olhos(t, a, r);
  sobrancelhas(t, a, r, velho);
  boca(t, a, r);
}

const o1 = (pz: number, z: number, r: Rosto) => Math.max(0, z * r.k - pz) * 0.6;

/** Relevo do rosto: olho fundo, maçã alta, têmpora, queixo. */
function esculpir(p: V3, g: number, m: boolean): V3 {
  const lado = Math.abs(p[0]);
  const frente = Math.max(0, Math.cos(g));
  const perto = (x: number, y: number, rx: number, ry: number) => Math.exp(-(((lado - x) / rx) ** 2) - ((p[1] - y) / ry) ** 2) * frente;
  const fora = -0.0075 * perto(0.033, 0.057, 0.02, 0.016) + 0.004 * perto(0.046, 0.02, 0.022, 0.02) + 0.005 * perto(0, -0.047, 0.022, 0.014) * (m ? 1.3 : 0.8) + 0.003 * perto(0.03, 0.09, 0.03, 0.01) * (m ? 1.4 : 0.5);
  const mandibula = m ? 0.004 * Math.exp(-(((p[1] + 0.025) / 0.022) ** 2)) * Math.abs(Math.sin(g)) : -0.003 * Math.exp(-(((p[1] + 0.02) / 0.03) ** 2)) * Math.abs(Math.sin(g));
  return [p[0] + Math.sign(p[0]) * mandibula, p[1], p[2] + fora];
}

function olhos(t: Tecelao, a: Aparencia, r: Rosto): void {
  const { no, k } = r;
  const y = 0.057;
  const f = a.silhueta === 'f';
  for (const s of [1, -1]) {
    const c: V3 = [s * 0.0325, y, 0.0725];
    t.vestir({ cor: '#f3efe9', aspereza: 0.25 });
    t.bola(no(c), [0.0185 * k, 0.0155 * k, 0.0145 * k], CABECA, 12, 8);
    // íris e pupila: discos encostados no globo, presos no osso que olha para os lados
    for (const [raio, cor, dz] of [[0.0106, a.pele < '#c0' ? '#35200f' : '#5a3a20', 0.0152], [0.0056, '#080706', 0.0158], [0.0023, '#ffffff', 0.0164]] as const) {
      t.vestir({ cor, aspereza: 0.2 });
      const brilho = raio < 0.003;
      disco(t, no([c[0] + (brilho ? 0.0028 : -s * 0.0006), y + (brilho ? 0.0034 : 0), c[2] + dz]), raio * k, raio * k * (brilho ? 1 : 1.08), 0.0032 * k * (raio / 0.0106), [['olhos', 1]]);
    }
    // pálpebra de cima: casca que gira em volta do eixo dos olhos
    t.vestir({ cor: tom(a.pele, 0.12), aspereza: 0.6 });
    casca(t, no(c), [0.02 * k, 0.0172 * k, 0.0166 * k], -0.25, 1.02, [['palpebra', 1]]);
    if (f) t.vestir({ cor: '#1a1210', aspereza: 0.6 });
    // cílio ou dobra: borda escura que fecha o olho
    else t.vestir({ cor: tom(a.pele, 0.55), aspereza: 0.6 });
    casca(t, no(c), [0.0205 * k, 0.0177 * k, 0.0173 * k], 0.9, f ? 1.16 : 1.05, [['palpebra', 1]]);
    // pálpebra de baixo, parada
    t.vestir({ cor: tom(a.pele, 0.1), aspereza: 0.6 });
    casca(t, no(c), [0.0198 * k, 0.017 * k, 0.016 * k], 2.5, 3.3, CABECA);
  }
}

/** Disco abaulado virado para +Z. */
function disco(t: Tecelao, c: V3, rx: number, ry: number, fundo: number, pesar: Pesar): void {
  const n = t.lados(12, 6);
  const meio = t.ponto(c, pesar);
  const volta = Array.from({ length: n }, (_, i) => {
    const g = (i / n) * Math.PI * 2;
    return t.ponto([c[0] + Math.cos(g) * rx, c[1] + Math.sin(g) * ry, c[2] - fundo], pesar);
  });
  for (let i = 0; i < n; i++) t.tri(meio, volta[i]!, volta[(i + 1) % n]!);
}

/** Faixa de uma bola entre dois ângulos em volta do eixo X: 0 é em cima, π/2 na frente, π embaixo. */
function casca(t: Tecelao, c: V3, r: V3, de: number, ate: number, pesar: Pesar): void {
  const n = t.lados(9, 5);
  const m = Math.max(2, Math.round((ate - de) * 3.2 * Math.max(0.6, t.detalhe)));
  const filas = Array.from({ length: m + 1 }, (_, j) => {
    const g = de + ((ate - de) * j) / m;
    return Array.from({ length: n + 1 }, (_, i) => {
      const lat = (i / n - 0.5) * Math.PI * 0.94;
      return t.ponto([c[0] + Math.sin(lat) * r[0], c[1] + Math.cos(lat) * Math.cos(g) * r[1], c[2] + Math.cos(lat) * Math.sin(g) * r[2]], pesar);
    });
  });
  for (let j = 0; j < m; j++) t.coser(filas[j + 1]!, filas[j]!, false);
}

/** A ponta de dentro anda com o osso; a de fora quase não: descer franze, subir assusta. */
function sobrancelhas(t: Tecelao, a: Aparencia, r: Rosto, velho: boolean): void {
  const m = a.silhueta === 'm';
  const base = a.cabelo === 'careca' && !velho ? '#2b1b13' : a.corCabelo;
  t.vestir({ cor: velho ? tom(base, 0.25) : tom(base, 0.1), aspereza: 0.9 });
  const g = m ? 0.0066 : 0.0042;
  for (const s of [1, -1]) {
    const n = 5;
    const cima: number[] = [];
    const baixo: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const ang = s * mistura(0.17, 0.62, u);
      const y = 0.0835 + Math.sin(u * 2.3) * 0.0065 - u * 0.003;
      const w = g * (1 - u * 0.55);
      const pesar: Pesar = [['sobrancelha', mistura(1, 0.35, u)], ['cabeca', mistura(0, 0.65, u)]];
      cima.push(t.ponto(r.no(rosto(ang, y + w, 0.0045)), pesar));
      baixo.push(t.ponto(r.no(rosto(ang, y - w, 0.0055)), pesar));
    }
    if (s > 0) t.coser(baixo, cima, false);
    else t.coser(cima, baixo, false);
  }
}

/** Boca: cantos presos no rosto, lábios que abrem quando o osso da boca estica. */
function boca(t: Tecelao, a: Aparencia, r: Rosto): void {
  const { no, k } = r;
  const n = t.lados(14, 8);
  const y0 = -0.013;
  const f = a.silhueta === 'f';
  const labio = f ? tom(a.pele, 0.42, '#8e2a34') : tom(a.pele, 0.3, '#6a2a28');
  const anelBoca = (cor: string, lx: number, ly: number, fora: number) => {
    t.vestir({ cor, aspereza: 0.5 });
    return Array.from({ length: n }, (_, i) => {
      const g = (i / n) * Math.PI * 2;
      const [c, s] = [Math.cos(g), Math.sin(g)];
      const canto = Math.abs(c) ** 3;
      const p = rosto((c * lx) / 0.088, y0 + s * ly + canto * 0.007, fora);
      return t.ponto(no(p), [['boca', 1 - canto * 0.92], ['cabeca', canto * 0.92]]);
    });
  };
  // o osso da boca em repouso é a boca aberta; fechada, ele achata em Y
  const fora = anelBoca(labio, 0.0285, 0.0175, 0.0012);
  const meio = anelBoca(labio, 0.0265, 0.0125, 0.0042);
  const borda = anelBoca('#2a0f10', 0.0245, 0.0095, 0.0036);
  t.coser(fora, meio, true);
  t.coser(meio, borda, true);
  const fundo = t.ponto(no([0, y0, 0.0925]), [['boca', 1]]);
  for (let i = 0; i < n; i++) t.tri(fundo, borda[i]!, borda[(i + 1) % n]!);
  // dentes de cima
  t.vestir({ cor: '#efe9df', aspereza: 0.4 });
  const q = (x: number, y: number) => t.ponto(no([x, y, 0.0945 - Math.abs(x) * 0.25]), [['boca', 1]]);
  const [e1, e2, e3, e4, e5, e6] = [q(-0.017, y0 + 0.0025), q(0, y0 + 0.002), q(0.017, y0 + 0.0025), q(0.015, y0 + 0.0078), q(0, y0 + 0.0088), q(-0.015, y0 + 0.0078)];
  t.tri(e1, e2, e6);
  t.tri(e6, e2, e5);
  t.tri(e2, e3, e4);
  t.tri(e2, e4, e5);
  void k;
}
