import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { type Anel, type Pesos, type Tecelao, degrau, mistura } from './tecelao';

type Lado = 'E' | 'D';
/** z (do calcanhar à ponta), meia largura, altura, desvio para fora. Pé médio de 27 cm. */
type Perfil = readonly (readonly [number, number, number, number])[];
const SAPATO: Perfil = [[-0.081, 0.012, 0.05, 0.004], [-0.075, 0.027, 0.074, 0.004], [-0.05, 0.034, 0.083, 0.004], [-0.015, 0.036, 0.086, 0.004], [0.02, 0.036, 0.083, 0.003], [0.055, 0.039, 0.068, 0.001], [0.09, 0.0445, 0.054, -0.001], [0.125, 0.0475, 0.045, -0.003], [0.16, 0.0445, 0.039, -0.005], [0.19, 0.036, 0.034, -0.008], [0.213, 0.022, 0.027, -0.01], [0.222, 0.008, 0.019, -0.011]];
const TENIS: Perfil = [[-0.084, 0.014, 0.058, 0.004], [-0.077, 0.031, 0.086, 0.004], [-0.048, 0.0385, 0.094, 0.004], [-0.01, 0.04, 0.094, 0.004], [0.028, 0.04, 0.088, 0.003], [0.062, 0.043, 0.074, 0.001], [0.098, 0.049, 0.06, -0.001], [0.135, 0.051, 0.053, -0.003], [0.168, 0.0475, 0.048, -0.005], [0.197, 0.037, 0.042, -0.008], [0.214, 0.022, 0.034, -0.01], [0.221, 0.008, 0.025, -0.011]];
/** Contorno da sola do chinelo. */
const CHINELO: Perfil = [[-0.078, 0.012, 0, 0.004], [-0.066, 0.028, 0, 0.004], [-0.03, 0.036, 0, 0.004], [0.03, 0.039, 0, 0.003], [0.08, 0.045, 0, 0], [0.13, 0.0515, 0, -0.005], [0.17, 0.049, 0, -0.008], [0.2, 0.037, 0, -0.011], [0.217, 0.014, 0, -0.014]];

/** Cor dos reforços do tênis, por cor do tênis. */
const REFORCO: Readonly<Record<string, string>> = { '#f4f1e8': '#8f9bb0', '#2a2d33': '#6b7078', '#d8453a': '#f1ece0', '#5b6673': '#2f353f' };

const tom = (c: string, f: number, para = '#000000') => `#${new Color(c).lerp(new Color(para), f).getHexString()}`;

/** Sapato, tênis, bota ou chinelo, tecido com o pé no chão. O pé descalço é a própria pele. */
export function tecerCalcado(t: Tecelao, a: Aparencia, e: Esqueleto, l: Lado, nivel: number): void {
  const s = l === 'E' ? 1 : -1;
  const { solado } = e.medidas;
  const k = e.escala;
  const [x0] = e.lugar[O[`pe${l}`]]!;
  const zNo = e.lugar[O[`ponta${l}`]]![2];
  const pesarEm = (tras: Osso, frente: Osso) => (p: V3): Pesos => {
    const d = degrau(zNo - 0.02 * k, zNo + 0.018 * k, p[2]);
    return [[tras, 1 - d], [frente, d]];
  };
  const pesar = pesarEm(`pe${l}`, `ponta${l}`);
  const pula = (i: number, total: number) => nivel === 0 || i === total - 1 || i % (nivel + 1) === 0;
  const sola = (perfil: Perfil, folga: number, alto: number, salto: number, peso: (p: V3) => Pesos) => {
    const aneis = perfil.map(([z, w, , dx], i): Anel => ({ c: [x0 + s * dx * k, alto / 2, z * k + (i === 0 ? -folga : i === perfil.length - 1 ? folga : 0)], rx: w * k + folga, rf: alto / 2, rt: alto / 2 }));
    t.tubo(aneis.filter((_, i) => pula(i, aneis.length)), peso, { lados: [8, 6, 4][nivel]! / t.detalhe, meios: 0, eixo: 'z', quina: 7, fechaInicio: true, fechaFim: true, moldar: ([x, y, z]) => [x, y < alto / 2 && salto > 0 && z > -0.012 * k ? Math.max(y, salto * degrau(-0.012 * k, -0.004 * k, z) * degrau(0.115 * k, 0.06 * k, z)) : y + (z > 0.17 * k ? 0.006 * k * degrau(0.17 * k, 0.225 * k, z) : 0), z] });
  };
  if (a.calcado === 'chinelo') {
    const doChinelo = pesarEm(`chinelo${l}`, `chineloPonta${l}`);
    t.vestir({ cor: a.corCalcado, aspereza: 0.8 });
    sola(CHINELO, 0.003 * k, solado, 0, doChinelo);
    if (nivel > 1) return;
    t.vestir({ cor: tom(a.corCalcado, 0.35, a.corCalcado > '#c' ? '#2b6fc2' : '#000000'), aspereza: 0.6 });
    const vao: V3 = [x0 - s * 0.026 * k, solado + 0.013 * k, 0.163 * k];
    for (const [px, meioX, meioY, fimZ] of [[-0.043, -0.037, 0.056, 0.055], [0.049, 0.018, 0.05, 0.045]] as const) t.correia([vao, [x0 + s * mistura(-0.026, meioX, 0.6) * k, solado + 0.042 * k, 0.132 * k], [x0 + s * meioX * k, solado + meioY * k, 0.1 * k], [x0 + s * px * 0.97 * k, solado + 0.026 * k, (fimZ + 0.018) * k], [x0 + s * px * k, solado * 0.7, fimZ * k]], 0.011 * k, 0.004 * k, doChinelo, (p) => [(p[0] - x0) * 7, 1, 0]);
    return;
  }
  const bota = a.calcado === 'bota';
  const tenis = a.calcado === 'tenis';
  const perfil = tenis ? TENIS : bota ? TENIS.map(([z, w, h, d]) => [z, w, h * 1.1, d] as const) : SAPATO;
  const base = solado * 0.75;
  t.vestir({ cor: a.corCalcado, aspereza: tenis ? 0.82 : bota ? 0.6 : 0.34 });
  const corpo = perfil.map(([z, w, h, dx]): Anel => ({ c: [x0 + s * dx * k, base + h * 0.4 * k, z * k], rx: w * k, rf: h * 0.6 * k, rt: h * 0.6 * k }));
  // o cano abre um pouco e o peito do pé é mais fino em cima que embaixo
  const cabedal = (aneis: Anel[], inicio: boolean, fim: boolean) => t.tubo(aneis, pesar, { lados: [12, 8, 6][nivel]! / t.detalhe, meios: 0, eixo: 'z', quina: 2.5, fechaInicio: inicio, fechaFim: fim, moldar: ([x, y, z]) => {
    const alto = degrau(base + 0.03 * k, base + 0.085 * k, y);
    return [x0 + (x - x0) * (1 - 0.2 * alto), Math.max(base - 0.002, y), z];
  } });
  cabedal(corpo.filter((_, i) => pula(i, corpo.length)), true, true);
  if (tenis && nivel === 0) {
    // biqueira e reforço do calcanhar, de outra cor
    t.vestir({ cor: REFORCO[a.corCalcado] ?? tom(a.corCalcado, 0.3), aspereza: 0.7 });
    const g = 0.0016 * k;
    const maior = (r: Anel, i: number): Anel => ({ c: [r.c[0], r.c[1], r.c[2] + (i === 0 ? -g : i === corpo.length - 1 ? g : 0)], rx: r.rx + g, rf: r.rf + g, rt: r.rt + g });
    cabedal(corpo.map(maior).slice(8), false, true);
    if (a.baixo !== 'calca') cabedal(corpo.map(maior).slice(0, 3), true, false);
  }
  t.vestir({ cor: tenis ? '#e4e0d6' : tom(a.corCalcado, 0.5), aspereza: tenis ? 0.8 : 0.55 });
  sola(perfil, (tenis ? 0.0035 : 0.004) * k, solado, tenis ? 0 : solado * 0.6, pesar);
  if (nivel > 0) return;
  // cadarço por cima da língua
  t.vestir({ cor: tenis ? (a.corCalcado > '#c' ? '#c9c5bb' : '#f0ede6') : tom(a.corCalcado, 0.25, '#555555'), aspereza: 0.85 });
  const altura = (z: number) => { let i = 0; while (i < perfil.length - 2 && perfil[i + 1]![0] < z) i++; const [p, q] = [perfil[i]!, perfil[i + 1]!]; return base + mistura(p[2], q[2], (z - p[0]) / (q[0] - p[0])) * k; };
  for (let i = 0; i < 3; i++) {
    const z = (a.baixo === 'calca' ? 0.069 : 0.05) + i * 0.014;
    const y = altura(z);
    t.correia([[x0 - 0.017 * k, y - 0.0075 * k, z * k], [x0, y + 0.0005 * k, (z + 0.002) * k], [x0 + 0.017 * k, y - 0.0075 * k, z * k]], 0.0055 * k, 0.0026 * k, pesar, () => [0, 1, 0.3]);
  }
}
