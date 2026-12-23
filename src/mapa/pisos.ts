import type { PisoEm } from '../fisica/pisos';
import { RUA } from './rua';

export type { MolhadoEm, Piso, PisoEm } from '../fisica/pisos';

/** A rua do jogo: asfalto até a guia, calçada até os muros e concreto na garagem. */
export const pisoDaRua: PisoEm = (x) => {
  const d = Math.abs(x);
  if (d < RUA.meiaLargura) return 'asfalto';
  return d < RUA.linhaMuro ? 'calcada' : 'concreto';
};
