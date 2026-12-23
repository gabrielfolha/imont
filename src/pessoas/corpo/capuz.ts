import type { V3 } from '../../fisica/matematica';
import { OSSOS } from '../esqueleto';
import { achar } from './achar';
import type { Casca } from './casca';
import { curva, degrau, mistura, norma } from './contas';
import { chao, empurrar } from './gola';
import type { Corte, Obra } from './obra';
import { naFaixa } from './pregas';
import type { Pesos } from './tecelao';

/** O corte do capuz caído, do decote para fora: quanto sai e quanto sobe, em metros. Na frente é só um rolinho; atrás é um saco nas costas. */
const FRENTE = { sai: curva([[0, -0.004], [0.22, -0.002], [0.45, 0.011], [0.7, 0.024], [1, 0.02]]), sobe: curva([[0, -0.004], [0.22, 0.017], [0.45, 0.022], [0.7, 0.006], [1, -0.018]]) };
const COSTAS = { sai: curva([[0, -0.008], [0.14, -0.004], [0.28, 0.02], [0.42, 0.05], [0.62, 0.066], [0.82, 0.056], [1, 0.012]]), sobe: curva([[0, -0.01], [0.14, 0.03], [0.28, 0.04], [0.42, 0.02], [0.62, -0.05], [0.82, -0.115], [1, -0.142]]) };

/** Capuz do moletom, caído nas costas, e os dois cordões na frente. `g` é a camisa costurada, de onde sai a beira do decote. */
export function tecerCapuz(o: Obra, corte: Corte, g: { pos: V3[] }, camisa: Casca): void {
  const { t, a, e, nivel } = o;
  const k = e.escala;
  const beira = corte.r.beiras.filter((b) => b.linha === 0).flatMap((b) => b.pontos);
  if (beira.length < 3) return;
  const centro = beira.reduce((s, i) => s + g.pos[i]![2], 0) / beira.length;
  const l = beira.map((i) => ({ i, g: Math.atan2(g.pos[i]![0], g.pos[i]![2] - centro) })).sort((x, y) => x.g - y.g);
  const n = [26, 14, 8][nivel]!;
  const roupa = chao(o, camisa, null);
  const colunas = Array.from({ length: n }, (_, c) => {
    const ang = (c / n) * Math.PI * 2 - Math.PI;
    let j = l.findIndex((x) => x.g > ang);
    if (j < 0) j = 0;
    const [x, y] = [l[(j + l.length - 1) % l.length]!, l[j]!];
    const u = Math.min(1, ((ang - x.g + Math.PI * 4) % (Math.PI * 2)) / ((y.g - x.g + Math.PI * 4) % (Math.PI * 2) || 1));
    const p = [0, 1, 2].map((w) => mistura(g.pos[x.i]![w]!, g.pos[y.i]![w]!, u)) as unknown as V3;
    const pesos: Pesos = Array.from({ length: 4 }, (_, w) => [OSSOS[corte.r.ossos[x.i * 4 + w]!]!, corte.r.pesos[x.i * 4 + w]! / 255] as const);
    return { ang, p, pesos, atras: degrau(0.75, 2.35, Math.abs(ang)) };
  });
  t.vestir({ cor: a.corCima, aspereza: 0.95 });
  const fs = [[0, 0.09, 0.18, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88, 1], [0, 0.16, 0.32, 0.55, 0.8, 1], [0, 0.28, 0.62, 1]][nivel]!;
  const filas = fs.map((f) => colunas.map(({ ang, p, pesos, atras }) => {
    const [s, c] = [Math.sin(ang), Math.cos(ang)];
    // pano mole: umas ondas no saco
    const onda = 0.0045 * Math.sin(ang * 5 + f * 4) * atras * degrau(0.2, 0.5, f) * degrau(1, 0.8, f);
    const sai = (mistura(FRENTE.sai(f), COSTAS.sai(f), atras) + onda) * k;
    const sobe = mistura(FRENTE.sobe(f), COSTAS.sobe(f), atras) * k;
    // o saco fecha para o meio das costas
    const fecha = 1 - 0.28 * degrau(0.45, 1, f) * atras;
    let r: V3 = [(p[0] + s * sai) * fecha, p[1] + sobe, p[2] + c * sai];
    if (f > 0.3) r = empurrar(r, roupa, mistura(0.012, 0.003, degrau(0.6, 1, f)) * k);
    const w = degrau(0.1, 0.6, f);
    const soma = new Map<(typeof OSSOS)[number], number>([['peito', w]]);
    for (const [b, x] of pesos) soma.set(b, (soma.get(b) ?? 0) + x * (1 - w));
    // por dentro da dobra, perto do pescoço, quase não chega luz
    t.sombra = () => mistura(0.55, 1, degrau(0.05, 0.3, f)) * mistura(1, 0.7, degrau(0.8, 1, f));
    return t.ponto(r, [...soma], 0, 0, [0, naFaixa('camiseta', 0), 0, 1]);
  }));
  for (let f = 0; f + 1 < filas.length; f++) t.coser(filas[f + 1]!, filas[f]!, true);
  t.sombra = () => 1;
  if (nivel > 0) return;
  t.vestir({ cor: a.corDetalhe, aspereza: 0.8 });
  for (const s of [1, -1]) {
    const pontos = [0.578, 0.55, 0.52, 0.49, s > 0 ? 0.462 : 0.471].flatMap((y, i) => achar(o, camisa, s * (0.026 + 0.006 * i), y) ?? []);
    if (pontos.length < 3) continue;
    t.correia(pontos.map(({ p, n: v }) => [p[0] + v[0] * 0.0015, p[1] + v[1] * 0.0015, p[2] + v[2] * 0.0015]), 0.0062 * k, 0.0042 * k, [['peito', 1]], () => norma([0, 0.1, 1]));
  }
}
