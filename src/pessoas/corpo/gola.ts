import type { V3 } from '../../fisica/matematica';
import { OSSOS } from '../esqueleto';
import { achar } from './achar';
import { COLETE, LINHAS } from './camisa';
import type { Casca } from './casca';
import { curva, degrau, mistura, norma } from './contas';
import { P } from './molde';
import { type Obra, assentado, cortar, costurar } from './obra';
import { naFaixa } from './pregas';
import type { Linha } from './recorte';
import type { Pesos } from './tecelao';

const EM_PE = 0.03;
const pe: Linha = (q) => 0.005 - LINHAS.colarinho(q);
const topo: Linha = (q) => EM_PE + LINHAS.colarinho(q);
/** Sem gravata o primeiro botão fica aberto. */
const abertura: Linha = (q) => Math.abs(q.p[0]) - 0.005 - 0.55 * Math.max(0, -LINHAS.colarinho(q)) + Math.max(0, 0.05 - q.p[2]) * 3;

interface Coluna {
  p: V3;
  fora: V3;
  pesos: Pesos;
}

/** O que está por baixo da aba: a camisa, ou o colete onde ele passa. */
export function chao(o: Obra, camisa: Casca, colete: Casca | null): number[][] {
  const { mapa, d } = o.m;
  const l: number[][] = [];
  for (let i = 0; i < d.pontos; i++) {
    const p: V3 = [mapa.p[i * 3]!, mapa.p[i * 3 + 1]!, mapa.p[i * 3 + 2]!];
    // o pescoço também: a tira em pé fica entre ele e a aba
    if (mapa.parte[i] === P.cabeca && p[1] < 0.71) {
      const n = o.m.nor.subarray(i * 3, i * 3 + 3);
      l.push([...o.m.pos.subarray(i * 3, i * 3 + 3).map((x, w) => x + n[w]! * 0.0055 * o.e.escala), ...n]);
    }
    if (mapa.parte[i] !== P.tronco || p[1] < 0.5) continue;
    const q = { p, parte: P.tronco, s: p[1], volta: 0 };
    const c = colete && COLETE.every((f) => f(q) > -0.012) ? colete : camisa;
    l.push([...c.pos.subarray(i * 3, i * 3 + 3), ...c.nor.subarray(i * 3, i * 3 + 3)]);
  }
  return l;
}
/** Tira o ponto de dentro da roupa, medindo pelo plano dos pontos mais perto. */
export function empurrar(p: V3, l: readonly number[][], min: number): V3 {
  const q = [0, 0, 0, 0, 0, 0];
  let total = 0;
  for (const x of l) {
    const w = 1 / ((x[0]! - p[0]) ** 2 + (x[1]! - p[1]) ** 2 + (x[2]! - p[2]) ** 2 + 1e-6) ** 3;
    for (let i = 0; i < 6; i++) q[i]! += x[i]! * w;
    total += w;
  }
  const n = norma([q[3]!, q[4]!, q[5]!]);
  const f = (p[0] - q[0]! / total) * n[0] + (p[1] - q[1]! / total) * n[1] + (p[2] - q[2]! / total) * n[2];
  return f < min ? [p[0] + n[0] * (min - f), p[1] + n[1] * (min - f), p[2] + n[2] * (min - f)] : p;
}

/** Colarinho da camisa social e da polo: a tira em pé no pescoço e a aba que dobra por cima dela. */
export function tecerGola(o: Obra, camisa: Casca, colete: Casca | null): void {
  const { t, a, e, m, nivel } = o;
  const k = e.escala;
  const polo = a.cima === 'polo';
  const fechada = Boolean(a.gravata);
  const corte = cortar(o, `gola-${fechada}`, () => ({
    cabe: (p) => p === P.tronco || p === P.cabeca, cortes: fechada ? [pe, topo] : [pe, topo, abertura], barras: [], pano: (q) => ['camiseta', Math.atan2(q.p[0], q.p[2]) / Math.PI / 2, 0],
  }));
  t.vestir({ cor: polo && a.corDetalhe !== a.corCima ? a.corDetalhe : a.corCima, estampa: polo ? 'lisa' : a.estampa === 'xadrez' ? 'xadrez' : 'lisa', cor2: a.corDetalhe }).medir('camisa');
  const folga = (i: number) => (0.0035 + 0.003 * degrau(0.012, -0.02, corte.r.mapa[i]!.p[2])) * k;
  const g = nivel > 1 ? assentado(corte.r, m, folga) : costurar(o, corte, m, { extra: folga, forca: 0, alisar: 4, luz: () => 0.62 });

  // a beirada de cima, em colunas de uma ponta da gola à outra
  const beira = corte.r.beiras.filter((b) => b.linha === 1).flatMap((b) => b.pontos);
  const centro = beira.reduce((s, i) => s + g.pos[i]![2], 0) / beira.length;
  const l = beira.map((i) => ({ i, g: Math.atan2(g.pos[i]![0], g.pos[i]![2] - centro) })).sort((x, y) => x.g - y.g);
  const n = [26, 12, 7][nivel]!;
  const frente = fechada ? 0.12 : Math.max(0.12, ...l.map((x) => (Math.abs(x.g) < 1 ? Math.abs(x.g) : 0)).filter((x) => x > 0).sort((x, y) => x - y).slice(0, 1));
  const colunas = Array.from({ length: n + 1 }, (_, c): Coluna => {
    // de um lado da frente, por trás, até o outro lado
    const ang = frente + (c / n) * (Math.PI * 2 - frente * 2);
    const q = ang > Math.PI ? ang - Math.PI * 2 : ang;
    let j = l.findIndex((x) => x.g > q);
    if (j < 0) j = 0;
    const [x, y] = [l[(j + l.length - 1) % l.length]!, l[j]!];
    const vao = (y.g - x.g + Math.PI * 4) % (Math.PI * 2) || 1;
    const u = Math.min(1, ((q - x.g + Math.PI * 4) % (Math.PI * 2)) / vao);
    const [p0, p1] = [g.pos[x.i]!, g.pos[y.i]!];
    const p = [0, 1, 2].map((w) => mistura(p0[w]!, p1[w]!, u)) as unknown as V3;
    const pesos = Array.from({ length: 4 }, (_, w) => [OSSOS[corte.r.ossos[x.i * 4 + w]!]!, corte.r.pesos[x.i * 4 + w]!] as const);
    return { p, fora: norma([Math.sin(q), 0, Math.cos(q)]), pesos };
  });
  for (let v = 0; v < 3; v++) {
    const antes = colunas.map((c) => c.p);
    for (let c = 1; c < n; c++) colunas[c]!.p = [0, 1, 2].map((w) => antes[c]![w]! * 0.5 + (antes[c - 1]![w]! + antes[c + 1]![w]!) * 0.25) as unknown as V3;
  }
  const roupa = chao(o, camisa, colete);
  const cai = curva([[0, 0.034], [0.55, 0.032], [0.8, 0.039], [1, polo ? 0.046 : 0.056]]);
  const abre = curva([[0, 0.013], [0.5, 0.022], [0.85, 0.018], [1, 0.013]]);
  /** Fração `f` do caminho da dobra até a ponta. */
  const fila = (f: number, dentro = 0) => colunas.map(({ p, fora, pesos }, c) => {
    const lado = (c / n) * 2 - 1;
    const q = Math.abs(lado);
    // a ponta da gola abre para o lado
    const vai = -Math.sign(lado) * 0.03 * degrau(0.55, 1, q) * f;
    const desce = cai(q) * f - 0.0035 * Math.sin(Math.min(1, f * 5) * Math.PI * 0.5) * (1 - f);
    const sai = mistura(0.004 * degrau(0, 0.12, f), abre(q), f) - dentro;
    let r: V3 = [p[0] + (fora[0] * sai + fora[2] * vai) * k, p[1] - (desce - dentro * 0.4) * k, p[2] + (fora[2] * sai - fora[0] * vai) * k];
    if (f > 0) r = empurrar(r, roupa, (dentro ? 0.004 : mistura(0.002, 0.0075, Math.min(1, f * 3))) * k);
    const w = degrau(0.1, 0.9, f);
    const total = pesos.reduce((s, x) => s + x[1], 0);
    return t.ponto(r, [...pesos.map(([b, x]) => [b, (x / total) * (1 - w)] as const), ['peito', w] as const].reduce<[(typeof OSSOS)[number], number][]>((s, [b, x]) => {
      const ja = s.find((y) => y[0] === b);
      if (ja) ja[1] += x;
      else s.push([b, x]);
      return s;
    }, []), 0, 0, [0, naFaixa('camiseta', 0), 0, dentro ? 1 : (1 - f) * cai(q)]);
  });
  const filas = (nivel === 0 ? [0, 0.08, 0.35, 0.7, 1] : nivel === 1 ? [0, 0.3, 1] : [0, 1]).map((f) => fila(f));
  for (let f = 0; f + 1 < filas.length; f++) t.coser(filas[f + 1]!, filas[f]!, false);
  if (nivel === 0) t.coser(fila(0.97, 0.003), filas.at(-1)!, false);
  if (a.gravata) tecerBorboleta(o, colunas[0]!.p, colunas[n]!.p);
}

/** Gravata-borboleta no meio da gola. */
function tecerBorboleta(o: Obra, e: V3, d: V3): void {
  const { t, a, nivel } = o;
  const k = o.e.escala;
  const c: V3 = [0, (e[1] + d[1]) / 2 - 0.0145 * k, Math.max(e[2], d[2]) + 0.011 * k];
  const presa: Pesos = [['peito', 0.55], ['pescoco', 0.45]];
  const n = [10, 5, 3][nivel]!;
  // da presilha para a ponta: distância do meio, meia altura e meia grossura
  const perfil = ([[0.004, 0.0062, 0.0052], [0.012, 0.0105, 0.0066], [0.027, 0.0178, 0.0085], [0.041, 0.0208, 0.0072], [0.0515, 0.0215, 0.0036]] as const).filter((_, i) => nivel === 0 || i % 2 === 0);
  for (const s of [1, -1]) {
    const filas = perfil.map(([x, h, g], i) => {
      t.vestir({ cor: a.gravata!, aspereza: 0.45 });
      return Array.from({ length: n }, (_, j) => {
        const b = (j / n) * Math.PI * 2;
        const [co, se] = [Math.cos(b), Math.sin(b)];
        // duas pregas que saem do nó
        const prega = 1 - 0.28 * Math.max(0, Math.cos(se * 6)) * (1 - i / perfil.length);
        return t.ponto([c[0] + s * x * k, c[1] + Math.sign(se) * Math.abs(se) ** 0.7 * h * k, c[2] + (co * g * prega - x * 0.22 - x * x * 2.2) * k], presa);
      });
    });
    for (let i = 0; i + 1 < filas.length; i++) s < 0 ? t.coser(filas[i]!, filas[i + 1]!, true) : t.coser(filas[i + 1]!, filas[i]!, true);
    const fim = filas.at(-1)!;
    const meio = t.ponto([c[0] + s * 0.0505 * k, c[1], c[2] - 0.0165 * k], presa);
    for (let j = 0; j < n; j++) s < 0 ? t.tri(meio, fim[(j + 1) % n]!, fim[j]!) : t.tri(meio, fim[j]!, fim[(j + 1) % n]!);
  }
  t.caixa([c[0], c[1], c[2] + 0.001 * k], [0.0062 * k, 0.0085 * k, 0.0068 * k], presa);
}

/** Crachá no peito: placa clara com moldura e o nome riscado. */
export function tecerCracha(o: Obra, c: Casca): void {
  const { t, a, nivel } = o;
  if (nivel > 1) return;
  const q = achar(o, c, -0.083, 0.462);
  if (!q) return;
  const k = o.e.escala;
  const n = q.n;
  const x = norma([n[2], 0, -n[0]]);
  const y: V3 = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  const placa = (w: number, h: number, alto: number, grosso: number, dx = 0, dy = 0) => {
    const em = (u: number, v: number, f: number): V3 => [0, 1, 2].map((i) => q.p[i]! + (x[i]! * (dx + u * w) + y[i]! * (dy + v * h) + n[i]! * f) * k) as unknown as V3;
    const volta = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    const cima = volta.map(([u, v]) => t.ponto(em(u, v, alto), q.pesos));
    t.tri(cima[0]!, cima[1]!, cima[2]!);
    t.tri(cima[0]!, cima[2]!, cima[3]!);
    if (grosso === 0) return;
    const [b, d] = [alto, alto - grosso].map((f) => volta.map(([u, v]) => t.ponto(em(u, v, f), q.pesos)));
    t.coser(d!, b!, true);
  };
  t.vestir({ cor: a.corDetalhe, aspereza: 0.35 });
  placa(0.031, 0.0105, 0.0055, 0.006);
  t.vestir({ cor: '#f3efe4', aspereza: 0.4 });
  placa(0.0295, 0.009, 0.0058, 0);
  if (nivel > 0) return;
  t.vestir({ cor: '#3a2a26', aspereza: 0.6 });
  placa(0.017, 0.0017, 0.0061, 0, 0, 0.0026);
  placa(0.011, 0.0011, 0.0061, 0, 0, -0.0034);
}
