import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { type Lado, sinal } from './membros';
import { type Anel, type Pesos, type Tecelao, degrau, mistura } from './tecelao';

/** z (do calcanhar à ponta), meia largura, altura do peito do pé, desvio para fora. */
const PE = [[-0.078, 0.014, 0.034, 0], [-0.07, 0.026, 0.05, 0], [-0.04, 0.033, 0.062, 0], [0, 0.034, 0.066, 0], [0.045, 0.037, 0.055, 0.001], [0.09, 0.043, 0.038, 0.003], [0.125, 0.045, 0.028, 0.003], [0.15, 0.04, 0.022, 0.001], [0.164, 0.026, 0.014, -0.001]] as const;
const TENIS = [[-0.092, 0.016, 0.055, 0], [-0.084, 0.031, 0.088, 0], [-0.05, 0.04, 0.097, 0], [-0.005, 0.042, 0.093, 0], [0.04, 0.044, 0.081, 0.001], [0.085, 0.049, 0.063, 0.003], [0.13, 0.05, 0.052, 0.003], [0.165, 0.043, 0.046, 0.001], [0.187, 0.026, 0.035, 0], [0.193, 0.01, 0.024, 0]] as const;
const SAPATO = [[-0.088, 0.016, 0.048, 0], [-0.08, 0.029, 0.074, 0], [-0.045, 0.036, 0.08, 0], [0, 0.037, 0.078, 0], [0.045, 0.039, 0.066, 0.001], [0.09, 0.045, 0.05, 0.003], [0.135, 0.045, 0.04, 0.003], [0.175, 0.036, 0.034, 0.001], [0.2, 0.02, 0.026, 0], [0.206, 0.008, 0.018, 0]] as const;

type Perfil = readonly (readonly [number, number, number, number])[];
const tom = (c: string, f: number, para = '#000000') => `#${new Color(c).lerp(new Color(para), f).getHexString()}`;

export function tecerPe(t: Tecelao, a: Aparencia, e: Esqueleto, l: Lado): void {
  const s = sinal(l);
  const { k, m, solado } = e.medidas;
  const g = k * (m ? 1.02 : 0.93);
  const x0 = e.lugar[O[`pe${l}` as Osso]]![0];
  const zNo = e.lugar[O[`ponta${l}` as Osso]]![2];
  const pesarEm = (tras: Osso, frente: Osso) => (p: V3): Pesos => {
    const d = degrau(zNo - 0.018 * k, zNo + 0.018 * k, p[2]);
    return [[tras, 1 - d], [frente, d]];
  };
  const pesar = pesarEm(`pe${l}` as Osso, `ponta${l}` as Osso);
  const doChinelo = pesarEm(`chinelo${l}` as Osso, `chineloPonta${l}` as Osso);
  const tubo = (perfil: Perfil, base: number, folga: number, lados: number) => {
    const aneis = perfil.map(([z, w, h, dx]): Anel => ({ c: [x0 + s * dx * g, base + h * 0.42 * k, z * g], rx: w * g + folga, rf: h * 0.58 * k + folga, rt: h * 0.6 * k }));
    t.tubo(aneis, pesar, { lados, meios: 0, eixo: 'z', quina: 2.35, fechaInicio: true, fechaFim: true, moldar: ([x, y, z]) => [x, Math.max(base - 0.002, y), z] });
  };
  /** Sola: contorno do pé em pé reto, com borda viva. */
  const sola = (perfil: Perfil, folga: number, alto: number, salto = 0, peso = pesar) => {
    const aneis = perfil.map(([z, w, , dx], i): Anel => {
      const ponta = i === 0 ? -folga : i === perfil.length - 1 ? folga : 0;
      return { c: [x0 + s * dx * g, alto / 2, z * g + ponta], rx: w * g + folga, rf: alto / 2, rt: alto / 2 };
    });
    t.tubo(aneis, peso, { lados: 8, meios: 0, eixo: 'z', quina: 9, fechaInicio: true, fechaFim: true, moldar: ([x, y, z]) => [x, salto > 0 && y < alto / 2 && z > -0.02 * k && z < 0.05 * k ? salto : y, z] });
  };

  if (a.calcado === 'chinelo') {
    t.vestir({ cor: a.pele, aspereza: 0.62 });
    tubo(PE, solado, 0, 14);
    if (t.detalhe > 0.6) {
      const dedos = [[-0.026, 0.163, 0.0125], [-0.0075, 0.168, 0.0098], [0.0075, 0.162, 0.0092], [0.021, 0.153, 0.0086], [0.033, 0.142, 0.008]] as const;
      for (const [dx, z, r] of dedos) t.bola([x0 + s * dx * g, solado + r * 0.85 * k, z * g], [r * 0.95 * g, r * 0.9 * k, r * 1.35 * g], [[`ponta${l}` as Osso, 1]], 8, 5);
    }
    t.vestir({ cor: a.corCalcado, aspereza: 0.8 });
    sola(PE.map(([z, w, h, dx]) => [z * 1.05 + 0.002, w * 1.02, h, dx] as const), 0.005 * k, solado, 0, doChinelo);
    // tira em V, do vão do dedão aos lados
    t.vestir({ cor: tom(a.corCalcado, 0.35, a.corCalcado > '#c' ? '#2b6fc2' : '#000000'), aspereza: 0.6 });
    const vao: V3 = [x0 - s * 0.0165 * g, solado + 0.018 * k, 0.142 * g];
    for (const [px, pz] of [[-0.036, 0.03], [0.038, 0.03]] as const) {
      const meio: V3 = [x0 + s * mistura(-0.0165, px, 0.55) * g, solado + 0.052 * k, 0.082 * g];
      t.correia([vao, meio, [x0 + s * px * g, solado + 0.038 * k, pz * 1.35 * g], [x0 + s * px * 1.08 * g, solado, pz * g]], 0.011 * k, 0.004 * k, doChinelo, (p) => [(p[0] - x0) * 6, 1, 0]);
    }
    return;
  }
  const bota = a.calcado === 'bota';
  const perfil = a.calcado === 'tenis' ? TENIS : bota ? TENIS.map(([z, w, h, d]) => [z, w, h * 1.12, d] as const) : SAPATO;
  t.vestir({ cor: a.corCalcado, aspereza: a.calcado === 'tenis' ? 0.8 : bota ? 0.7 : 0.38 });
  tubo(perfil, solado * 0.8, 0, 14);
  const branca = a.calcado === 'tenis';
  t.vestir({ cor: branca ? '#e9e6de' : tom(a.corCalcado, 0.55), aspereza: 0.85 });
  sola(perfil, branca ? 0.004 * k : 0.0025 * k, solado, branca ? 0 : solado * 0.55);
  if (branca && t.detalhe > 0.6) {
    // cadarço
    t.vestir({ cor: a.corCalcado > '#c' ? '#c9c5bb' : '#f0ede6', aspereza: 0.9 });
    for (let i = 0; i < 4; i++) {
      const z = (0.028 + i * 0.019) * g;
      const y = solado * 0.8 + mistura(0.0855, 0.063, i / 3) * k;
      t.correia([[x0 - 0.02 * g, y - 0.006 * k, z], [x0, y + 0.001 * k, z + 0.002], [x0 + 0.02 * g, y - 0.006 * k, z]], 0.007 * k, 0.003 * k, pesar, () => [0, 1, 0.25]);
    }
  }
}
