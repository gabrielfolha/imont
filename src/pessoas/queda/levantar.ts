import type { V3 } from '../../fisica/matematica';
import type { Encaixe, PeLivre } from '../anim/animador';
import type { Chao } from '../anim/passos';
import { degrau } from '../corpo/tecelao';
import { canal } from '../embarque';
import { type Esqueleto, O } from '../esqueleto';

/** Chão em que a pessoa está, com a frente dela em `rumo`. */
export interface Terreiro {
  x: number;
  z: number;
  rumo: number;
  chao: Chao;
}

/** Um movimento no chão, do começo ao fim. `t` em segundos. */
export interface Manobra {
  dura: number;
  em(t: number): Encaixe;
}

type Chaves = readonly (readonly number[])[];

interface Roteiro {
  dura: number;
  /** Bacia: lado, altura, frente (m); inclinação, tombo e dobra do tronco (rad); joelho para cima (1) ou para baixo (-1). */
  bacia: Chaves;
  /** Tornozelo: lado, altura, frente (m) e ponta do pé para baixo (rad). Lado positivo é o de fora de cada perna. */
  pes: Record<'E' | 'D', Chaves>;
  /** Punho: lado, altura, frente (m) e firmeza (0 a 1). */
  maos: Record<'E' | 'D', Chaves>;
}

/** Costas no chão: senta zonza, junta os pés, põe a mão no chão e sobe. */
const DE_COSTAS: Roteiro = {
  dura: 3.5,
  bacia: [
    [0, 0, 0.125, 0, -1.5, 0, 0.1, 1], [0.35, 0, 0.125, 0, -1.4, 0, 0.35, 1], [1.05, 0, 0.125, 0, -0.42, 0, 0.62, 1], [1.7, 0, 0.12, 0.01, -0.36, 0.05, 0.7, 1],
    [2.25, 0, 0.34, 0.27, 0.45, 0.06, 0.72, 0.6], [2.95, 0, 0.84, 0.4, 0.3, 0, 0.35, 0.1], [3.5, 0, 0.9, 0.42, 0.04, 0, 0.06, 0],
  ],
  pes: {
    E: [[0, 0.12, 0.07, 0.8, -1.2], [0.5, 0.13, 0.07, 0.76, -1.1], [1.1, 0.15, 0.08, 0.6, -0.3], [1.65, 0.15, 0.08, 0.56, -0.1], [2.05, 0.11, 0.076, 0.42, 0]],
    D: [[0, 0.12, 0.07, 0.78, -1.2], [0.4, 0.13, 0.07, 0.72, -1.0], [0.9, 0.16, 0.08, 0.5, -0.2], [1.5, 0.15, 0.08, 0.5, 0], [1.95, 0.11, 0.076, 0.37, 0]],
  },
  maos: {
    E: [[0, 0.34, 0.05, -0.2, 0.3], [0.5, 0.36, 0.04, -0.3, 1], [1.6, 0.3, 0.04, -0.24, 1], [2.05, 0.2, 0.3, 0.35, 0.7], [2.6, 0.12, 0.5, 0.56, 0.8], [3.1, 0.14, 0.6, 0.5, 0]],
    D: [[0, 0.34, 0.05, -0.2, 0.3], [0.5, 0.36, 0.04, -0.28, 1], [1.75, 0.3, 0.04, -0.2, 1], [2.15, 0.3, 0.05, 0.2, 1], [2.5, 0.2, 0.45, 0.5, 0.8], [3.1, 0.14, 0.62, 0.5, 0]],
  },
};

/** De bruços: empurra o chão, fica de quatro, planta um pé e sobe. */
const DE_BRUCOS: Roteiro = {
  dura: 3.2,
  bacia: [
    [0, 0, 0.155, 0, 1.5, 0, 0, -1], [0.4, 0, 0.165, 0, 1.42, 0, -0.1, -1], [1.1, 0, 0.52, -0.06, 1.12, 0, 0.12, -0.6], [1.5, 0, 0.53, -0.05, 1.1, 0, 0.1, -0.5],
    [2.0, 0.02, 0.56, 0.02, 0.62, 0.05, 0.4, 0], [2.7, 0, 0.84, 0.2, 0.32, 0, 0.35, 0], [3.2, 0, 0.9, 0.24, 0.04, 0, 0.06, 0],
  ],
  pes: {
    E: [[0, 0.1, 0.08, -0.8, 2.4], [0.5, 0.1, 0.08, -0.78, 2.2], [1.1, 0.1, 0.1, -0.5, 1.35], [2.05, 0.1, 0.1, -0.44, 1.1], [2.4, 0.1, 0.14, 0.0, 0.5], [2.7, 0.1, 0.076, 0.2, 0]],
    D: [[0, 0.1, 0.08, -0.8, 2.4], [0.5, 0.1, 0.08, -0.78, 2.2], [1.1, 0.1, 0.1, -0.5, 1.35], [1.5, 0.1, 0.1, -0.48, 1.35], [1.75, 0.13, 0.16, -0.05, 0.6], [2.0, 0.12, 0.076, 0.28, 0]],
  },
  maos: {
    E: [[0, 0.3, 0.04, 0.4, 0.5], [0.4, 0.27, 0.04, 0.42, 1], [1.8, 0.2, 0.04, 0.46, 1], [2.3, 0.14, 0.46, 0.44, 0.7], [2.9, 0.14, 0.6, 0.35, 0]],
    D: [[0, 0.3, 0.04, 0.4, 0.5], [0.4, 0.27, 0.04, 0.42, 1], [1.5, 0.2, 0.04, 0.46, 1], [2.0, 0.12, 0.5, 0.4, 1], [2.5, 0.12, 0.56, 0.44, 0.8], [3.0, 0.14, 0.62, 0.35, 0]],
  },
};

/** Empurrão leve: perde o passo, cai sentada, fica um tempo reclamando ali mesmo e levanta. */
const SENTADA = 2.6;
const CAI_SENTADA: Roteiro = {
  dura: 0.62 + SENTADA + 1.85,
  bacia: [
    [0, 0, 0.9, 0, 0, 0, 0, 0], [0.2, 0, 0.8, -0.14, -0.1, 0.04, 0.4, 0.2], [0.5, 0, 0.13, -0.42, -0.45, 0, 0.42, 1], [0.62, 0, 0.16, -0.43, -0.3, 0, 0.62, 1], [0.76, 0, 0.12, -0.44, -0.34, 0, 0.52, 1],
    [0.62 + SENTADA, 0, 0.12, -0.44, -0.34, 0, 0.6, 1], [1.17 + SENTADA, 0, 0.34, -0.17, 0.45, 0.06, 0.72, 0.6], [1.9 + SENTADA, 0, 0.84, -0.04, 0.3, 0, 0.35, 0.1], [2.47 + SENTADA, 0, 0.9, -0.02, 0.04, 0, 0.06, 0],
  ],
  pes: {
    E: [[0, 0.1, 0.076, 0, 0], [0.14, 0.1, 0.076, 0, 0], [0.34, 0.14, 0.24, 0.1, -0.5], [0.56, 0.17, 0.08, 0.2, -0.35], [0.5 + SENTADA, 0.17, 0.08, 0.2, -0.3], [0.95 + SENTADA, 0.11, 0.076, -0.02, 0]],
    D: [[0, 0.1, 0.076, 0, 0], [0.24, 0.1, 0.076, 0, 0], [0.44, 0.13, 0.2, 0.05, -0.4], [0.62, 0.16, 0.08, 0.08, -0.15], [0.4 + SENTADA, 0.16, 0.08, 0.08, -0.1], [0.85 + SENTADA, 0.11, 0.076, -0.07, 0]],
  },
  maos: {
    E: [[0, 0.3, 0.9, 0.1, 0], [0.18, 0.52, 1.15, 0.05, 0.9], [0.5, 0.36, 0.04, -0.68, 1], [1.0, 0.33, 0.04, -0.66, 1], [1.4, 0.33, 0.04, -0.66, 0], [0.55 + SENTADA, 0.3, 0.04, -0.62, 1], [1.0 + SENTADA, 0.2, 0.3, -0.1, 0.7], [1.55 + SENTADA, 0.12, 0.5, 0.12, 0.8], [2.05 + SENTADA, 0.14, 0.6, 0.05, 0]],
    D: [[0, 0.3, 0.9, 0.1, 0], [0.18, 0.55, 1.2, 0.0, 0.9], [0.5, 0.36, 0.04, -0.66, 1], [0.9, 0.33, 0.04, -0.62, 1], [1.3, 0.33, 0.04, -0.62, 0], [0.6 + SENTADA, 0.3, 0.04, -0.6, 1], [1.1 + SENTADA, 0.3, 0.05, -0.25, 1], [1.45 + SENTADA, 0.2, 0.45, 0.05, 0.8], [2.05 + SENTADA, 0.14, 0.62, 0.05, 0]],
  },
};
/** Enquanto fica sentada, com as mãos livres para reclamar: do instante tal ao tal. */
export const RECLAMA_SENTADA = [1.45, 0.45 + SENTADA] as const;

function encenar(r: Roteiro, e: Esqueleto, onde: Terreiro): Manobra {
  const { k, bacia } = e.medidas;
  const { x, z, rumo, chao } = onde;
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const dePe = e.lugar[O.quadril]![1] - 0.012;
  const em = (lado: number, alto: number, frente: number): V3 => {
    const [px, pz] = [x + lado * k * c + frente * k * s, z - lado * k * s + frente * k * c];
    return [px, chao(px, pz) + alto, pz];
  };
  // a altura de quem está de pé vem do esqueleto (o solado conta); perto do chão, da escala
  const altura = (h: number) => (h / 0.9) * dePe;
  return {
    dura: r.dura,
    em(t) {
      const [qx, qy, qz, inclina, tomba, curva, sentado] = canal(r.bacia, t) as [number, number, number, number, number, number, number];
      const pe = (l: 'E' | 'D'): PeLivre => {
        const [px, py, pz, inclina] = canal(r.pes[l], t) as [number, number, number, number];
        const lado = l === 'E' ? 1 : -1;
        const p = em(lado * (px - 0.1 + (bacia / k) * 0.96), 0, pz);
        const { tornozelo } = e.medidas;
        const ponta = -1.15 * degrau(0.25, 1.1, inclina) * degrau(2.1, 1.6, inclina);
        // a bola do pé, a ponta dos dedos e o calcanhar, abaixo do tornozelo: nenhum entra no chão
        const [c1, s1] = [Math.cos(inclina), Math.sin(inclina)];
        const bola = tornozelo * c1 + 0.115 * k * s1;
        const abaixo = Math.max(bola, bola + 0.075 * k * Math.sin(inclina + ponta) - 0.045 * k * ponta, tornozelo * c1 - 0.06 * k * s1);
        return { p: [p[0], p[1] + Math.max(py * k, abaixo), p[2]], rumo: rumo + lado * 0.1, inclina, ponta };
      };
      const mao = (l: 'E' | 'D') => {
        const [px, py, pz, forca] = canal(r.maos[l], t) as [number, number, number, number];
        return { p: em((l === 'E' ? 1 : -1) * px, py * k, pz), forca, espalma: forca * degrau(0.2, 0.06, py) };
      };
      return {
        quadril: em(qx, altura(qy), qz), rumo, inclina, tomba, curva, sentado,
        pes: { E: pe('E'), D: pe('D') }, maos: { E: mao('E'), D: mao('D') },
      };
    },
  };
}

export const levantar = (deCostas: boolean, e: Esqueleto, onde: Terreiro): Manobra => encenar(deCostas ? DE_COSTAS : DE_BRUCOS, e, onde);
export const cairSentada = (e: Esqueleto, onde: Terreiro): Manobra => encenar(CAI_SENTADA, e, onde);
