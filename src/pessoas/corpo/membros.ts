import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { type Anel, type Pesos, type Tecelao, anel, degrau } from './tecelao';

export type Lado = 'E' | 'D';
export const sinal = (l: Lado): 1 | -1 => (l === 'E' ? 1 : -1);
const osso = (n: string, l: Lado) => `${n}${l}` as Osso;

/** Braço nu: altura acima do punho, meia espessura (x), meia largura (z). */
const BRACO = [[0, 0.0195, 0.026], [0.035, 0.022, 0.027], [0.09, 0.03, 0.032], [0.165, 0.038, 0.041], [0.215, 0.038, 0.039], [0.245, 0.037, 0.038], [0.3, 0.041, 0.044], [0.37, 0.046, 0.051], [0.44, 0.048, 0.056], [0.5, 0.05, 0.059], [0.525, 0.045, 0.053], [0.545, 0.033, 0.04], [0.555, 0.018, 0.022]] as const;

export function tecerBraco(t: Tecelao, a: Aparencia, e: Esqueleto, l: Lado): void {
  const s = sinal(l);
  const { k, m, gordo, magro } = e.medidas;
  const [ombro, cotovelo, punho] = [e.lugar[O[osso('braco', l)]]!, e.lugar[O[osso('antebraco', l)]]!, e.lugar[O[osso('mao', l)]]!];
  const cheio = (m ? 1.05 : 0.86) * (1 + gordo * 0.2 - magro * 0.12) * (a.idade === 'idoso' ? 0.94 : 1);
  const topo = 0.505 * k;
  const pesar = (p: V3): Pesos => {
    const c = degrau(cotovelo[1] - 0.045 * k, cotovelo[1] + 0.045 * k, p[1]);
    const u = degrau(ombro[1] - 0.02 * k, ombro[1] + 0.05 * k, p[1]) * degrau(s * ombro[0] + 0.01 * k, s * ombro[0] - 0.05 * k, s * p[0]) * 0.6;
    const pulso = degrau(punho[1] + 0.03 * k, punho[1] - 0.005 * k, p[1]) * 0.5;
    return [[osso('antebraco', l), (1 - c) * (1 - pulso)], [osso('mao', l), pulso * (1 - c)], [osso('braco', l), c * (1 - u)], [osso('ombro', l), u]];
  };
  const tubo = (de: number, ate: number, folga: number, barra: number, ponta: boolean) => {
    const no = (h: number, x: number, z: number, f: number): Anel => {
      // no ombro o corte escorrega para dentro, para nascer do tronco
      const dentro = degrau(topo - 0.05 * k, topo + 0.05 * k, h * k) * 0.034 * k;
      f *= 1 - 0.55 * degrau(topo - 0.07 * k, topo + 0.03 * k, h * k);
      return anel(punho[1] + h * k, (x * cheio + f) * k, (z * cheio + f) * k, (z * cheio + f) * k, ombro[0] - s * dentro, ombro[2]);
    };
    const meio = (h: number) => {
      let i = 0;
      while (i < BRACO.length - 2 && BRACO[i + 1]![0] < h) i++;
      const [p, q] = [BRACO[i]!, BRACO[i + 1]!];
      const u = (h - p[0]) / (q[0] - p[0]);
      return [p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u] as const;
    };
    const [d0, a0] = [meio(de), meio(ate)];
    const lista = BRACO.filter((b) => b[0] > de + 0.012 && b[0] < ate - 0.008).map((b) => no(b[0], b[1], b[2], folga + barra * degrau(de + 0.1, de, b[0])));
    t.tubo([...(ponta ? [no(de + 0.008, d0[0], d0[1], folga - 0.006)] : []), no(de, d0[0], d0[1], folga + barra), ...lista, no(ate, a0[0], a0[1], folga)], pesar, { lados: 14, meios: 1, quina: 2.1, fechaFim: true });
  };
  const curta = a.cima === 'camiseta' || a.cima === 'polo';
  const nu = a.cima === 'regata';
  if (nu || curta) {
    t.vestir({ cor: a.pele, aspereza: 0.62 });
    tubo(0, nu ? 0.555 : 0.42, 0, 0, false);
  }
  if (!nu) {
    t.vestir({ cor: a.corCima, cor2: a.corDetalhe, estampa: a.estampa === 'faixa' ? 'lisa' : a.estampa });
    tubo(curta ? (m ? 0.345 : 0.385) : 0.012, 0.555, curta ? 0.009 : 0.0085, curta ? 0.007 : 0.003, true);
    if (a.cima === 'polo') {
      t.vestir({ cor: a.corDetalhe });
      tubo(m ? 0.341 : 0.381, m ? 0.362 : 0.402, 0.017, 0.0005, true);
    }
  }
  tecerMao(t, a, e, l);
}

/** Dedos: posição em z, comprimento e grossura, do indicador ao mindinho. */
const DEDOS = [[0.0265, 0.068, 0.0092], [0.0088, 0.077, 0.0096], [-0.0092, 0.07, 0.0092], [-0.026, 0.055, 0.0082]] as const;

function tecerMao(t: Tecelao, a: Aparencia, e: Esqueleto, l: Lado): void {
  const s = sinal(l);
  const { k, m } = e.medidas;
  const g = k * (m ? 1.12 : 1);
  const [x, y, z] = e.lugar[O[osso('mao', l)]]!;
  const no = O[osso('dedos', l)];
  const yNo = e.lugar[no]![1];
  const palma: Pesos = [[osso('mao', l), 1]];
  t.vestir({ cor: a.pele, aspereza: 0.6 });
  if (t.detalhe < 0.45) {
    // de longe a mão é uma luva
    t.tubo([anel(y - 0.165 * k, 0.008 * g, 0.018 * g, 0.018 * g, x - s * 0.012 * k, z), anel(y - 0.1 * k, 0.013 * g, 0.035 * g, 0.035 * g, x, z), anel(y - 0.05 * k, 0.015 * g, 0.034 * g, 0.034 * g, x, z), anel(y + 0.01 * k, 0.018 * g, 0.025 * g, 0.025 * g, x, z)], palma, { lados: 7, meios: 0, fechaInicio: true });
    return;
  }
  const corpo = (p: V3): Pesos => {
    const d = degrau(yNo + 0.012 * k, yNo - 0.014 * k, p[1]);
    return [[osso('mao', l), 1 - d], [osso('dedos', l), d]];
  };
  t.tubo([anel(yNo - 0.008 * k, 0.0085 * g, 0.034 * g, 0.034 * g, x - s * 0.001, z), anel(yNo + 0.012 * k, 0.0125 * g, 0.0385 * g, 0.037 * g, x, z), anel(y - 0.05 * k, 0.0155 * g, 0.038 * g, 0.035 * g, x, z), anel(y - 0.02 * k, 0.0165 * g, 0.031 * g, 0.03 * g, x, z), anel(y + 0.012 * k, 0.0175 * g, 0.0245 * g, 0.0245 * g, x, z)], corpo, { lados: 14, meios: 1, quina: 2.5, fechaInicio: true });
  for (const [dz, c, r] of DEDOS) {
    // dedo levemente dobrado para a palma, como mão solta
    const no3 = (u: number, w: number): Anel => anel(yNo + 0.004 * k - u * c * g * (1 - u * 0.12), r * g * w, r * g * w * 1.02, r * g * w * 1.02, x - s * (0.002 + u * u * 0.024) * g, z + dz * g * (1 - u * 0.08));
    t.tubo([no3(1.01, 0.35), no3(0.94, 0.82), no3(0.7, 0.94), no3(0.38, 1), no3(0, 1.04)], corpo, { lados: 7, meios: 0, fechaInicio: true });
  }
  // polegar: nasce na base da palma e aponta para a frente e para baixo
  const p0: V3 = [x - s * 0.006 * g, y - 0.022 * k, z + 0.022 * g];
  const pol = (u: number, w: number): Anel => anel(p0[1] - u * 0.062 * g, 0.0112 * g * w, 0.0118 * g * w, 0.0118 * g * w, p0[0] - s * (u * 0.012 - u * u * 0.004) * g, p0[2] + (u * 0.042 - u * u * 0.012) * g);
  const doPolegar = (p: V3): Pesos => {
    const d = degrau(p0[1] - 0.03 * k, p0[1] - 0.05 * k, p[1]) * 0.35;
    return [[osso('mao', l), 1 - d], [osso('dedos', l), d]];
  };
  t.tubo([pol(1.03, 0.4), pol(0.95, 0.82), pol(0.6, 0.95), pol(0.25, 1.15), pol(-0.1, 1.1)], doPolegar, { lados: 8, meios: 0, fechaInicio: true });
}

/** Perna nua: altura acima do tornozelo, meia largura, frente, trás. */
const PERNA = [[-0.03, 0.03, 0.032, 0.034], [0.02, 0.029, 0.031, 0.035], [0.08, 0.032, 0.032, 0.039], [0.17, 0.043, 0.038, 0.053], [0.27, 0.05, 0.043, 0.061], [0.345, 0.046, 0.047, 0.05], [0.395, 0.049, 0.054, 0.045], [0.45, 0.055, 0.058, 0.051], [0.56, 0.068, 0.071, 0.064], [0.68, 0.079, 0.083, 0.077], [0.77, 0.08, 0.084, 0.085], [0.83, 0.056, 0.06, 0.068]] as const;

export function pesarPerna(e: Esqueleto, l: Lado): (p: V3) => Pesos {
  const { k } = e.medidas;
  const [yc, yj, yt] = [e.lugar[O.coxaE]![1], e.lugar[O.canelaE]![1], e.lugar[O.peE]![1]];
  return (p) => {
    const j = degrau(yj - 0.055 * k, yj + 0.055 * k, p[1]);
    const q = degrau(yc - 0.04 * k, yc + 0.07 * k, p[1]) * 0.7;
    const t = degrau(yt + 0.02 * k, yt - 0.025 * k, p[1]);
    return [[osso('canela', l), (1 - j) * (1 - t)], [osso('pe', l), t], [osso('coxa', l), j * (1 - q)], ['quadril', q]];
  };
}

export function tecerPerna(t: Tecelao, a: Aparencia, e: Esqueleto, l: Lado): void {
  const { k, m, gordo, magro } = e.medidas;
  const [x, y] = e.lugar[O[osso('pe', l)]]!;
  const cheio = (m ? 1 : 0.97) * (1 + gordo * 0.17 - magro * 0.12);
  const no = (h: number, rx: number, rf: number, rt: number, f: number): Anel => anel(y + h * k, (rx * cheio + f) * k, (rf * cheio + f) * k, (rt * cheio + f) * k, x, -0.004 * k);
  const em = (h: number) => {
    let i = 0;
    while (i < PERNA.length - 2 && PERNA[i + 1]![0] < h) i++;
    const [p, q] = [PERNA[i]!, PERNA[i + 1]!];
    const u = Math.min(1, Math.max(0, (h - p[0]) / (q[0] - p[0])));
    return [1, 2, 3].map((j) => p[j]! + (q[j]! - p[j]!) * u) as [number, number, number];
  };
  const pesar = pesarPerna(e, l);
  const tubo = (de: number, ate: number, folga: (h: number) => number, barra: boolean) => {
    const h = [de, ...PERNA.map((p) => p[0]).filter((v) => v > de + 0.02 && v < ate - 0.02), ate];
    const aneis = h.map((v) => no(v, ...em(v), folga(v)));
    if (barra) aneis.unshift(no(de + 0.012, ...em(de), folga(de) - 0.012));
    t.tubo(aneis, pesar, { lados: 16, meios: 1, quina: 2.1 });
  };
  const barras = { calca: -0.02, bermuda: 0.4, short: 0.6, saia: 0.9, vestido: 0.9 } as const;
  const barra = barras[a.baixo];
  if (a.baixo !== 'calca') {
    t.vestir({ cor: a.pele, aspereza: 0.62 });
    tubo(-0.03, Math.min(0.83, barra + 0.06), () => 0, false);
  }
  if (barra < 0.8) {
    t.vestir({ cor: a.corBaixo, estampa: a.estampaBaixo, cor2: a.estampaBaixo === 'refletiva' ? a.corDetalhe : a.corBaixo });
    const calca = (h: number) => 0.009 + 0.014 * degrau(0.32, 0.02, h) + 0.004 * degrau(0.45, 0.3, h);
    const larga = (h: number) => 0.012 + 0.014 * degrau(barra + 0.2, barra, h);
    tubo(barra, 0.83, a.baixo === 'calca' ? calca : larga, true);
  }
}
