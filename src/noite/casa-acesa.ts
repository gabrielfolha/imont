import type { Planta } from '../casa/formato';
import { type Lugar3D, levar } from '../mapa/pedaco';
import { SEMPRE } from './horarios';
import type { LuzDeLoja } from './lojas';

/** Metade da mancha de cada lanterna, em metros, e a cor dela, já com a força. */
const [RAIO, COR] = [3.4, [1.05, 0.74, 0.42]] as const;

/** O que as lanternas do muro da casa do personagem jogam na calçada e no pátio. */
export function luzesDaCasa(lugar: Lugar3D, { lanternas }: Pick<Planta, 'lanternas'>): LuzDeLoja[] {
  return lanternas.map(([a, , b]) => {
    const [x, y, z] = levar(lugar, [a, 0, b]);
    return { x, y, z, dx: 0, dz: 1, comprido: RAIO, largo: RAIO, cor: COR, apaga: SEMPRE };
  });
}
