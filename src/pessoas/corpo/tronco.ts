import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O } from '../esqueleto';
import { type Anel, type Pesar, type Pesos, type Tecelao, anel, degrau, mistura } from './tecelao';

/** Alturas do tronco: 0 na junta das coxas, 1 na base do crânio. */
export interface Tronco {
  y: (f: number) => number;
  yCoxa: number;
  /** Corte do corpo nu nesta altura, com folga de roupa. */
  corte: (f: number, folga?: number) => Anel;
  pesar: Pesar;
}

/** f, meia largura, frente, costas. */
const HOMEM = [[-0.12, 0.158, 0.088, 0.112], [0.02, 0.16, 0.096, 0.118], [0.12, 0.151, 0.096, 0.1], [0.22, 0.146, 0.097, 0.09], [0.4, 0.152, 0.106, 0.096], [0.56, 0.16, 0.114, 0.106], [0.68, 0.163, 0.106, 0.108], [0.74, 0.166, 0.091, 0.104], [0.782, 0.153, 0.074, 0.095], [0.812, 0.12, 0.061, 0.082], [0.845, 0.077, 0.053, 0.066], [0.885, 0.056, 0.05, 0.056]] as const;
const MULHER = [[-0.12, 0.176, 0.09, 0.122], [0.02, 0.176, 0.094, 0.129], [0.12, 0.154, 0.087, 0.103], [0.24, 0.125, 0.081, 0.082], [0.4, 0.133, 0.088, 0.086], [0.56, 0.14, 0.096, 0.094], [0.68, 0.14, 0.088, 0.096], [0.74, 0.142, 0.075, 0.091], [0.782, 0.131, 0.061, 0.082], [0.812, 0.103, 0.051, 0.07], [0.845, 0.066, 0.046, 0.057], [0.885, 0.048, 0.044, 0.049]] as const;

export function criarTronco(e: Esqueleto): Tronco {
  const { k, m, gordo, magro } = e.medidas;
  const yCoxa = e.lugar[O.coxaE]![1];
  const alto = e.lugar[O.cabeca]![1] - yCoxa;
  const y = (f: number) => yCoxa + alto * f;
  const tabela = m ? HOMEM : MULHER;
  const corte = (f: number, folga = 0): Anel => {
    let i = 0;
    while (i < tabela.length - 2 && tabela[i + 1]![0] < f) i++;
    const [a, b] = [tabela[i]!, tabela[i + 1]!];
    const t = Math.min(1, Math.max(0, (f - a[0]) / (b[0] - a[0])));
    const v = (j: 1 | 2 | 3) => mistura(a[j], b[j], t);
    const barriga = Math.exp(-(((f - 0.2) / 0.24) ** 2));
    const geral = (1 + gordo * 0.1 - magro * 0.07) * k;
    return {
      c: [0, y(f), -0.012 * k * degrau(0.05, 0.4, f)],
      rx: v(1) * geral + (gordo * 0.05 * barriga + folga) * k,
      rf: v(2) * geral + (gordo * (m ? 0.11 : 0.075) * barriga + folga) * k,
      rt: v(3) * geral + (gordo * 0.03 * barriga + folga) * k,
    };
  };
  const [y1, y2, y3] = [e.lugar[O.cintura]![1], e.lugar[O.peito]![1], y(0.86)];
  const ombroX = e.medidas.ombro;
  const pesar = (p: V3): Pesos => {
    const s = degrau(y1 - 0.07 * k, y1 + 0.07 * k, p[1]);
    const u = degrau(y2 - 0.07 * k, y2 + 0.07 * k, p[1]);
    const n = degrau(y3 - 0.02 * k, y3 + 0.035 * k, p[1]);
    const o = u * degrau(0.5, 1, Math.abs(p[0]) / ombroX) * degrau(y(0.62), y(0.76), p[1]) * 0.55;
    return [['quadril', 1 - s], ['cintura', s * (1 - u)], ['peito', u * (1 - n) * (1 - o)], ['pescoco', n], [p[0] > 0 ? 'ombroE' : 'ombroD', o * (1 - n)]];
  };
  return { y, yCoxa, corte, pesar };
}

/** Volume do busto, do peito e do bumbum, somado ao corte liso. */
export function relevo(e: Esqueleto, t: Tronco): (p: V3, a: number) => V3 {
  const { k, m, gordo } = e.medidas;
  const alto = m ? 0.006 + gordo * 0.016 : 0.043 + gordo * 0.014;
  const yb = t.y(m ? 0.62 : 0.57);
  const yg = t.y(0.01);
  return (p, a) => {
    const g = Math.abs(a);
    const busto = alto * k * Math.exp(-(((p[1] - yb) / (0.055 * k)) ** 2)) * Math.exp(-(((g - 0.56) / 0.42) ** 2));
    const atras = (m ? 0.01 : 0.025) * k * Math.exp(-(((p[1] - yg) / (0.075 * k)) ** 2)) * Math.exp(-(((Math.PI - g - 0.5) / 0.45) ** 2));
    const espinha = -0.006 * k * Math.exp(-(((Math.PI - g) / 0.22) ** 2)) * degrau(t.y(0.1), t.y(0.3), p[1]) * degrau(t.y(0.8), t.y(0.65), p[1]);
    return [p[0] * (1 + busto * 0.4), p[1], p[2] + busto - atras - espinha];
  };
}

/** Tubo do tronco entre duas alturas, com barra virada para dentro nas pontas abertas. */
export function tecerTronco(t: Tecelao, e: Esqueleto, b: Tronco, de: number, ate: number, folga: number, o: { barra?: number; gola?: boolean; pesar?: Pesar } = {}): void {
  const fs = [-0.12, -0.05, 0.02, 0.12, 0.22, 0.32, 0.42, 0.5, 0.57, 0.64, 0.7, 0.74, 0.765, 0.785, 0.802, 0.818, 0.835, 0.855, 0.885].filter((f) => f > de + 0.014 && f < ate - 0.012);
  const abre = (f: number, d: number): Anel => {
    const c = b.corte(f, folga + d);
    return c;
  };
  const dentro = (f: number, dy: number): Anel => {
    const c = abre(f, -0.012);
    return { ...c, c: [c.c[0], c.c[1] + dy * e.medidas.k, c.c[2]] };
  };
  const solta = o.barra ?? 0;
  const aneis = [dentro(de, 0.01), abre(de, solta), ...fs.map((f) => abre(f, solta * degrau(0.25, de, f))), abre(ate, 0), ...(o.gola ? [dentro(ate, -0.004)] : [])];
  t.tubo(aneis, o.pesar ?? b.pesar, { lados: 26, meios: 0, quina: 2.35, moldar: relevo(e, b) });
}

/** Pescoço, e o colo e as costas de fora quando a roupa é de alcinha. */
export function tecerPescoco(t: Tecelao, a: Aparencia, e: Esqueleto, b: Tronco): void {
  const { k, m, cabeca } = e.medidas;
  const topo = e.lugar[O.cabeca]!;
  const w = (m ? 0.054 : 0.045) * k * (1 + e.medidas.gordo * 0.16);
  const [y0, y1] = [b.y(0.8), topo[1] + 0.004 * cabeca];
  const pesar = (p: V3): Pesos => {
    const u = degrau(b.y(0.82), b.y(0.9), p[1]);
    const c = degrau(b.y(0.94), y1, p[1]);
    return [['peito', 1 - u], ['pescoco', u * (1 - c)], ['cabeca', c]];
  };
  t.vestir({ cor: a.pele, aspereza: 0.62 });
  t.tubo([anel(y0, w * 1.35, w * 1.05, w * 1.3, 0, -0.02 * k), anel(mistura(y0, y1, 0.35), w * 1.04, w, w * 1.08, 0, -0.018 * k), anel(mistura(y0, y1, 0.7), w * 0.98, w * 0.96, w, 0, -0.012 * k), anel(y1, w * 1.02, w * 0.9, w * 1.05, 0, -0.01 * k)], pesar, { lados: 16, meios: 1 });
  if (a.cima === 'regata') tecerTronco(t, e, b, 0.46, 0.87, 0, { gola: true });
}

/** Saia ou vestido: roda por fora das duas coxas. */
export function tecerSaia(t: Tecelao, e: Esqueleto, b: Tronco, de: number, comprimento: number, roda: number): void {
  const { k, coxa } = e.medidas;
  const fim = b.yCoxa - coxa * comprimento;
  const barriga = b.corte(0.02, 0.0175);
  // no vestido a saia nasce por dentro do corpete; na saia comum ela prende a blusa
  const cos = de < 0.15 ? 0.004 : 0.0185;
  const pesar = (p: V3): Pesos => {
    const s = degrau(b.y(0.1), b.yCoxa - 0.1 * k, p[1]) * 0.86;
    const l = degrau(-0.1 * k, 0.1 * k, p[0]);
    return p[1] > b.y(0.12) ? (typeof b.pesar === 'function' ? b.pesar(p) : b.pesar) : [['quadril', 1 - s], ['coxaE', s * l], ['coxaD', s * (1 - l)]];
  };
  const aba = (y: number, u: number, dentro = 0): Anel => anel(y, barriga.rx * (1 + roda * u) - dentro, barriga.rf * (1.02 + roda * 1.5 * u) - dentro, barriga.rt * (1 + roda * 1.05 * u) - dentro);
  const m = relevo(e, b);
  const pregas = (p: V3, a: number): V3 => {
    const q = m(p, a);
    const u = degrau(b.y(0.05), fim, p[1]) * roda * 0.05 * k * Math.cos(a * 9);
    return [q[0] + Math.sin(a) * u, q[1], q[2] + Math.cos(a) * u];
  };
  const quedas = [1, 0.8, 0.58, 0.36, 0.16];
  t.tubo([aba(fim + 0.008, 1, 0.012 * k), ...quedas.map((u) => aba(mistura(b.yCoxa, fim, u), u)), barriga, b.corte(0.08, mistura(0.0175, cos, 0.5)), b.corte(de, cos), { ...b.corte(de, cos - 0.012), c: [0, b.y(de) - 0.004 * k, b.corte(de).c[2]] as V3 }], pesar, { lados: 30, meios: 0, quina: 2.35, moldar: pregas });
}
