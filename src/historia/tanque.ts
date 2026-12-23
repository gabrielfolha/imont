import { gasto } from '../fisica/tanque';

/** De uma quadra à outra sem pressa, com as esquinas na conta: watts que o motor queima e metros por segundo. */
const [QUEIMA, RITMO] = [7000, 7.5];

/** Litros de uma viagem numa tocada calma. */
export const litrosPara = (metros: number): number => (metros * gasto(QUEIMA, 1)) / RITMO;
