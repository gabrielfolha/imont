import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import { O } from '../esqueleto';
import { degrau, mistura, norma } from './contas';
import { P } from './molde';
import { type Obra, cortar, costurar } from './obra';
import { naFaixa } from './pregas';
import type { Linha } from './recorte';

const CORES_DE_OLHO = ['#2a1710', '#2e1a10', '#3b2414', '#4a2f17', '#5a3f1e', '#4d5a3a'] as const;
const NADA = naFaixa('camiseta', 0);

/** Globo parado, com a íris solta por cima: é ela que olha para os lados. */
export function tecerOlhos(o: Obra): void {
  const { t, e, m, a, nivel } = o;
  const [gx, gy, gz] = e.juntas.globo;
  // o olho cabe justo atrás das pálpebras
  let raio = 1;
  for (let i = 0; i < m.d.pontos; i++) {
    if (m.mapa.parte[i] !== P.cabeca || m.d.lado[i]! < 0) continue;
    const d = Math.hypot(m.pos[i * 3]! - gx, m.pos[i * 3 + 1]! - gy, m.pos[i * 3 + 2]! - gz);
    if (d > 0.008) raio = Math.min(raio, d);
  }
  raio *= 0.99;
  const lados = [12, 7, 5][nivel]!;
  const semente = [...a.pele + a.corCabelo + a.corCima].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
  const cor = CORES_DE_OLHO[a.tracos[0] > 0.6 ? semente % 3 : semente % CORES_DE_OLHO.length]!;
  for (const s of [1, -1]) {
    const c: V3 = [gx * s, gy, gz];
    const volta = (ang: number, r: number, osso: 'cabeca' | 'olhos', luz: (d: V3) => number) => Array.from({ length: lados }, (_, i) => {
      const b = (i / lados) * Math.PI * 2;
      const d: V3 = [Math.sin(ang) * Math.cos(b), Math.sin(ang) * Math.sin(b), Math.cos(ang)];
      return t.pontoPronto([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], d, [O[osso]], [255], 0, NADA, luz(d), 0, 1);
    });
    // a pálpebra faz sombra em cima; o canto é um pouco mais escuro
    const sombra = (d: V3) => mistura(1, 0.42, degrau(0.05, 0.4, d[1])) * mistura(1, 0.7, degrau(0.45, 0.8, Math.abs(d[0])));
    t.vestir({ cor: '#cdc3ba', aspereza: 0.22 });
    const branco = (nivel > 1 ? [0.3, 1.2] : [0.3, 0.7, 1.3]).map((q) => volta(q, raio, 'cabeca', sombra));
    for (let k = 0; k + 1 < branco.length; k++) t.coser(branco[k + 1]!, branco[k]!, true);
    const r = raio * 1.02;
    if (nivel > 1) {
      // de longe só o escuro do olho aparece
      t.vestir({ cor: '#1a110d', aspereza: 0.2 });
      const l = volta(0.46, r, 'olhos', () => 1);
      for (let i = 1; i + 1 < lados; i++) t.tri(l[0]!, l[i]!, l[i + 1]!);
      continue;
    }
    t.vestir({ cor: '#120c0a', aspereza: 0.1 });
    const borda = volta(0.575, r, 'olhos', sombra);
    t.vestir({ cor, aspereza: 0.08 });
    const iris = [volta(0.5, r * 1.012, 'olhos', (d) => sombra(d) * 0.9), volta(0.24, r * 1.018, 'olhos', (d) => sombra(d) * 1.5)];
    t.coser(borda, iris[0]!, true);
    t.coser(iris[0]!, iris[1]!, true);
    t.vestir({ cor: '#050404', aspereza: 0.05 });
    const pupila = volta(0.2, r * 1.019, 'olhos', () => 1);
    t.coser(iris[1]!, pupila, true);
    const meio = t.pontoPronto([c[0], c[1], c[2] + r * 1.02], [0, 0, 1], [O.olhos], [255], 0, NADA, 1, 0, 1);
    for (let i = 0; i < lados; i++) t.tri(meio, pupila[i]!, pupila[(i + 1) % lados]!);
  }
}

/** Por dentro da boca: escuro, com os dentes de cima. */
export function tecerBoca(o: Obra): void {
  const { t, a, m, nivel } = o;
  if (nivel > 1) return;
  // o lábio de cima desta pessoa, no meio da boca
  let [perto, onde] = [1, 0];
  const { p } = m.mapa;
  for (let i = 0; i < m.d.pontos; i++) {
    if (m.mapa.parte[i] !== P.cabeca || p[i * 3 + 2]! < 0.1) continue;
    const d = Math.hypot(p[i * 3]!, p[i * 3 + 1]! - 0.7315);
    if (d < perto) [perto, onde] = [d, i];
  }
  const [, y, z] = m.pos.subarray(onde * 3, onde * 3 + 3) as unknown as V3;
  const k = o.e.escala;
  const fila = (dy: number, dz: number, osso: number, n: V3, largo = 0.026) => [-1, -0.6, 0, 0.6, 1].map((x) => t.pontoPronto([x * largo * k, y + dy * k, z + (dz - x * x * 0.012) * k], n, [osso], [255], 0, NADA, 1, 0, 1));
  // de meia distância a malha deixa a boca entreaberta: ali o fundo é quase da cor do lábio, e ela parece fechada
  t.vestir({ cor: nivel > 0 ? `#${new Color(a.pele).multiply(new Color('#b0706a')).getHexString()}` : '#2a0f0e', aspereza: 0.6 });
  const f: V3 = [0, 0, 1];
  t.coser(fila(-0.012, -0.0065, O.boca, f), fila(0.006, -0.0065, O.cabeca, f), false);
  if (nivel > 0) return;
  t.vestir({ cor: '#d8cfc0', aspereza: 0.25 });
  t.coser(fila(-0.004, -0.0055, O.cabeca, f, 0.02), fila(0.005, -0.005, O.cabeca, norma([0, 0.3, 1]), 0.02), false);
}

const curvaDaSobrancelha = (x: number) => 0.8185 + 0.0062 * Math.sin(degrau(0.008, 0.06, x) * Math.PI * 0.95) + 0.001 * degrau(0.03, 0.01, x);
const sobrancelha: Linha = ({ p: [px, y, z], parte }) => {
  const x = Math.abs(px);
  if (parte !== P.cabeca || z < 0.07) return -0.05;
  const meia = mistura(0.0042, 0.0019, degrau(0.03, 0.056, x)) * degrau(0.004, 0.02, x) ** 0.5;
  return Math.min(meia - Math.abs(y - curvaDaSobrancelha(x)), (x - 0.0095) * 0.7, (0.0565 - x) * 0.7);
};

export function tecerSobrancelhas(o: Obra): void {
  const { t, a, m, nivel } = o;
  if (nivel > 1) return;
  const corte = cortar(o, 'sobrancelha', () => ({ cabe: (p) => p === P.cabeca, cortes: [sobrancelha], fino: 1, pano: ({ p }) => ['fios', (p[1] - Math.abs(p[0]) * 0.3) / 0.04, 0.3 + Math.abs(p[0]) * 3] }));
  const mulher = a.silhueta === 'f';
  // a da mulher é mais rala e mais clara
  const pele = new Color(a.pele);
  const fio = new Color(a.idade === 'idoso' ? '#77716b' : a.corCabelo).lerp(pele, mulher ? 0.38 : 0.1);
  const c = new Color();
  t.vestir({ cor: a.corCabelo, estampa: 'fios', aspereza: 0.8 });
  // na beirada o fio é ralo e a pele aparece por baixo: a cor vai da pele para o cabelo, sem recorte duro
  const dentro = (i: number) => degrau(-0.0006, 0.0019, corte.r.ate[0]![i]!);
  costurar(o, corte, m, { extra: (i) => 0.0004 + 0.0007 * dentro(i), quanto: (i) => 0.5 + 0.55 * dentro(i), tinta: (i) => t.tingir(c.copy(pele).lerp(fio, 0.4 + 0.6 * dentro(i)), fio), luz: () => 0.9, beira: 1 });
}
