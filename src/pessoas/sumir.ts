import type { V3 } from '../fisica/matematica';
import { degrau } from './corpo/tecelao';

/** Até onde a pessoa some de todo, e de onde em diante aparece inteira, em metros da câmera. */
const PASSANTE = [0.42, 0.85] as const;
/** Quem se joga só some quando a câmera está quase dentro dele: num cômodo pequeno é ela que sobe para o ombro. */
const DELE = [0.24, 0.42] as const;
const ALTURA = 1.8;

/** Quem cola na câmera some aos poucos, em vez de tapar a tela com a cabeça: 0 é inteira, 1 sumiu. `pe` é onde ela pisa. */
export function sumico(olho: { x: number; y: number; z: number }, pe: V3, dele = false): number {
  const fora = Math.max(0, olho.y - pe[1] - ALTURA, pe[1] - olho.y);
  const [some, inteira] = dele ? DELE : PASSANTE;
  return degrau(inteira, some, Math.hypot(olho.x - pe[0], olho.z - pe[2], fora));
}
