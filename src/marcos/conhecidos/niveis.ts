import type { Ponto } from '../tipos';
import type { Chao } from './marco';

/*
 * A praça é baixa e a igreja fica num terraço: da calçada em anéis sobe a escadaria em meia-lua, e o adro, o jardim do
 * mausoléu e a faixa ao lado da nave ficam todos no mesmo plano, segurados por muro. As medidas saíram de uma foto de
 * licença livre, com a posição da máquina calculada pelos pontos do OpenStreetMap.
 */

/** Meio dos anéis da calçada. */
export const C: Ponto = [145.6, 104.5];
/** Raio do pé e da crista da escadaria. */
export const DEGRAU = 25.04;
export const ADRO = 29.1;
export const DEGRAUS = 14;
/** Altura do piso acima do terreno: cobre as diferenças da malha do chão. */
export const PISO = 0.05;
const ESPELHO = 0.165;

export const peDaEscada = (chao: Chao): number => chao(C[0] + DEGRAU, C[1]) + PISO;
export const nivelAdro = (chao: Chao): number => peDaEscada(chao) + DEGRAUS * ESPELHO;
/** Piso da nave: dois degraus acima do adro. */
export const nivelIgreja = (chao: Chao): number => nivelAdro(chao) + 0.36;

/** Ângulos do canteiro da palmeira e da rampa que sobe ao lado dele, até a mureta do jardim. */
export const PALMA = [0.3, 0.43] as const;
export const RAMPA = [0.43, 0.567] as const;
const [RAMPA_PE, RAMPA_ALTO] = [22.2, 29.4];
/** A rampa de bloquete: sobe em linha reta do largo ao adro. */
export const rampa = (chao: Chao): Chao => {
  const a = nivelAdro(chao);
  return (x, z) => {
    const t = Math.min(1, Math.max(0, (Math.hypot(x - C[0], z - C[1]) - RAMPA_PE) / (RAMPA_ALTO - RAMPA_PE)));
    const b = chao(x, z) + PISO;
    return b + (a - b) * t;
  };
};

/** O terraço da igreja: plano até o morro alcançar, e dali em diante o próprio terreno. */
export const terraco = (chao: Chao): Chao => {
  const a = nivelAdro(chao);
  return (x, z) => Math.max(a, chao(x, z) + PISO);
};
