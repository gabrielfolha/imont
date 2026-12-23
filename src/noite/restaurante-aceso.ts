import type { Frente } from '../lugares/restaurante/frente';
import { PORTA, SALAO } from '../lugares/restaurante/medidas';
import { type Lugar3D, levar } from '../mapa/pedaco';
import type { LuzDeLoja } from './lojas';

/** O minuto do dia em que o salão do restaurante fecha e apaga: dez para a meia-noite. */
export const SALAO_APAGA = 1430;

/** O que o salão, a porta e o letreiro do restaurante jogam na calçada e no pátio. */
export function luzesDoRestaurante(lugar: Lugar3D, { calcada }: Pick<Frente, 'calcada'>): LuzDeLoja[] {
  const luz = (x: number, z: number, para: readonly [number, number], comprido: number, largo: number, forca: number): LuzDeLoja => {
    const [ax, ay, az] = levar(lugar, [x, z < 0 ? calcada(x) : 0, z]);
    const [bx, , bz] = levar(lugar, [x + para[0], 0, z + para[1]]);
    return { x: ax, y: ay, z: az, dx: bx - ax, dz: bz - az, comprido, largo, cor: [1.0 * forca, 0.7 * forca, 0.4 * forca], apaga: SALAO_APAGA };
  };
  const meio = (SALAO.x0 + SALAO.x1) / 2;
  return [
    luz(PORTA.x, -1.7, [0, -1], 4.2, 3, 1.7),
    ...[-7.9, -5.5, 4.2].map((x) => luz(x, -1.5, [0, -1], 3, 2.1, 0.8)),
    ...[-2, 0, 2].map((d) => luz(meio + d, -0.9, [0, -1], 3, 2.6, 0.55)),
    ...[3.2, 7.2].map((z) => luz(SALAO.x1 + 1.5, z, [1, 0], 3, 2.2, 0.7)),
    luz(SALAO.x0 - 1.5, 3.2, [-1, 0], 3, 2.2, 0.7),
  ];
}
