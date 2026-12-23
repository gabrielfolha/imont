import type { FichaCarro } from '../carros/tipos';
import { CHEIO, capacidadeDe } from '../fisica/tanque';

/** Metros por segundo de uma quadra à outra sem pressa, com as esquinas e os sinais na conta. */
const RITMO = 6.5;

/** Litros que este carro gasta numa viagem calma. */
export const litrosPara = (metros: number, f: Pick<FichaCarro, 'tanque'>): number => (capacidadeDe(f) * metros) / (RITMO * CHEIO);
