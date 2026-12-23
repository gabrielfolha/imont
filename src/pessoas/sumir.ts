import type { V3 } from '../fisica/matematica';
import { degrau } from './corpo/tecelao';

/** Até onde a pessoa some de todo, e de onde em diante aparece inteira, em metros da câmera. */
const SOME = 0.5;
const INTEIRA = 1.15;
const ALTURA = 1.8;

/** Quem cola na câmera some aos poucos, em vez de tapar a tela com a cabeça: 0 é inteira, 1 sumiu. `pe` é onde ela pisa. */
export function sumico(olho: { x: number; y: number; z: number }, pe: V3): number {
  const fora = Math.max(0, olho.y - pe[1] - ALTURA, pe[1] - olho.y);
  return degrau(INTEIRA, SOME, Math.hypot(olho.x - pe[0], olho.z - pe[2], fora));
}
