import type { Vizinhanca } from '../jogo/incomodo';
import type { Portao, Rua } from './elenco';

/** Do portão para dentro e para a calçada, em metros. */
const [ATRAS, NA_CALCADA] = [1, 0.9];

/** O portão mais perto deste ponto: é por ele que o morador aparece. */
export function portaoDe({ bocas }: Pick<Vizinhanca, 'bocas'>, x: number, z: number): Portao {
  const longe = (b: { x: number; z: number }) => Math.hypot(b.x - x, b.z - z);
  const b = bocas.reduce((m, o) => (longe(o) < longe(m) ? o : m));
  const [s, c] = [Math.sin(b.rumo), Math.cos(b.rumo)];
  return { dentro: [b.x - s * ATRAS, b.z - c * ATRAS], fora: [b.x + s * NA_CALCADA, b.z + c * NA_CALCADA] };
}

/** A rua como os vizinhos que reclamam precisam dela. */
export const ruaDasQueixas = (lugar: Vizinhanca, jogador: Rua['jogador'], buzinar: Rua['buzinar']): Rua => ({ portao: (x, z) => portaoDe(lugar, x, z), jogador, buzinar });
