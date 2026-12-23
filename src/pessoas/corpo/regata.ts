import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import type { Esqueleto } from '../esqueleto';
import { type Tecelao, degrau, mistura } from './tecelao';
import { type Tronco, relevo } from './tronco';

/** Regata e corpete: decote na frente e nas costas, cava no lado e alça por cima do ombro. */
export function tecerRegata(t: Tecelao, a: Aparencia, e: Esqueleto, b: Tronco, de: number, vestido: boolean): void {
  const { k, m } = e.medidas;
  const n = t.lados(44, 16);
  const molde = relevo(e, b);
  const [colo, costas, cava] = m ? [0.715, 0.75, 0.66] : [0.69, 0.71, 0.672];
  const [meio, atras] = m ? [0.86, 2.24] : [0.8, 2.3];
  const larga = m ? 0.24 : 0.17;
  const alca = 0.79;
  /** Altura da beirada de cima em cada lado do corpo. */
  const topo = (g: number) => {
    const alto = (c: number, w: number) => 1 - degrau(w, w + 0.2, Math.abs(g - c));
    const base = g < meio ? colo : g > atras ? costas : cava;
    return mistura(base, alca, Math.max(alto(meio, larga), alto(atras, larga)));
  };
  const no = (f: number, g: number, folga: number): V3 => {
    const c = b.corte(f, folga);
    const [s, q] = [Math.abs(g) >= Math.PI ? 0 : Math.sin(g), Math.cos(g)];
    const p: V3 = [Math.sign(s) * Math.abs(s) ** 0.85 * c.rx, c.c[1], c.c[2] + Math.sign(q) * Math.abs(q) ** 0.85 * (q > 0 ? c.rf : c.rt)];
    return molde(p, g);
  };
  t.vestir({ cor: a.corCima, cor2: a.corDetalhe, estampa: a.estampa });
  const linhas = Math.max(7, Math.round(13 * t.detalhe));
  const folga = vestido ? 0.0105 : 0.012;
  const barra = vestido ? 0.008 : 0.01;
  // começa e acaba no meio das costas, com o ponto da emenda repetido: a estampa não pode dar a volta de uma vez
  const filas = Array.from({ length: linhas + 2 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => {
    const g = (i / n) * Math.PI * 2 - Math.PI;
    const alto = topo(Math.abs(g));
    const u = Math.min(1, j / linhas);
    const f = mistura(de, alto, u);
    // a última fileira vira para dentro e fecha a beirada na pele
    const d = j > linhas ? 0.001 : folga + barra * degrau(0.3, 0, u);
    return t.ponto(no(f, g, d), b.pesar, g * 0.13 * k, b.y(f) - b.y(de));
  }));
  for (let j = 0; j + 1 < filas.length; j++) t.coser(filas[j]!, filas[j + 1]!, false);
  for (const f of filas) t.emendar(f[0]!, f[n]!);
  if (vestido) t.vestir({ cor: a.corCima, aspereza: 0.88 });
  for (const s of [1, -1]) {
    const caminho = [[0.77, meio], [0.79, meio + 0.08], [0.803, 1.2], [0.807, 1.55], [0.803, 1.9], [0.79, atras - 0.08], [0.77, atras]].map(([f, g]) => no(f!, s * g!, 0.006));
    t.correia(caminho, larga * (m ? 0.24 : 0.2) * k, 0.006 * k, b.pesar, (p) => [p[0] * 0.5, 0.12 * degrau(b.y(0.75), b.y(0.8), p[1]) + 0.01, p[2] + 0.01]);
  }
}
