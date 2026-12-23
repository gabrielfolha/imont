import type { V3 } from '../fisica/matematica';
import type { Encaixe } from './anim/animador';
import type { Chao } from './anim/passos';
import { degrau, mistura } from './corpo/tecelao';
import type { Esqueleto } from './esqueleto';

/** Onde alguém se senta: o meio do assento, o chão em que os pés ficam e quanto já sentou, de 0 (em pé na frente dele) a 1. */
export interface Assento {
  x: number;
  y: number;
  z: number;
  /** Para onde olha quem está sentado. */
  rumo: number;
  piso: number;
  u: number;
}

/** Do meio do assento até onde se fica em pé para sentar, em metros. */
export const NA_FRENTE = 0.42;

/** O chão em (x, z) para quem está num lugar marcado: debaixo de um telhado, ou no alto de um degrau, vale o do lugar (`piso`). */
export function chaoSob(chao: Chao, piso: number | null, x: number, z: number): number {
  const y = chao(x, z);
  return piso !== null && Math.abs(y - piso) > 1 ? piso : y;
}

/** O corpo num instante de sentar, em coordenadas do mundo. `nasPernas` é quanto as mãos descansam nas coxas, de 0 a 1. */
export function noAssento({ medidas: m, lugar }: Esqueleto, { x, y, z, rumo, piso, u }: Assento, nasPernas: number): Encaixe {
  const [s, k] = [Math.sin(rumo), Math.cos(rumo)];
  const em = (lado: number, alto: number, frente: number): V3 => [x + k * lado + s * frente, alto, z - s * lado + k * frente];
  const t = degrau(0, 1, u);
  const pe = (l: 1 | -1): Encaixe['pes']['E'] => ({ p: em(l * mistura(m.bacia, 0.1, t), piso + m.tornozelo, NA_FRENTE), rumo: rumo + l * 0.08, inclina: 0 });
  const mao: Encaixe['maos']['E'] = { p: em(0, y + 0.2, 0.25), forca: t * nasPernas, naCoxa: 1 };
  return {
    // o corpo vai para trás antes de descer, e se dobra para não cair de costas
    quadril: em(0, mistura(piso + lugar[0]![1] - 0.012, y + 0.07, degrau(0.1, 1, u)), mistura(NA_FRENTE, -0.05, degrau(0, 0.85, u))),
    rumo, inclina: -0.14 * t, tomba: 0, curva: 0.06 + 0.62 * Math.sin(Math.PI * t), sentado: t,
    pes: { E: pe(1), D: pe(-1) }, maos: { E: mao, D: mao },
  };
}
