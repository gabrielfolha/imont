import type { Frente } from '../lugares/restaurante/frente';
import { ANDAR, PORTA, POSTES_ALTOS, SALAO } from '../lugares/restaurante/medidas';
import { TUBOS } from '../lugares/restaurante/moveis';
import { type Lugar3D, levar } from '../mapa/pedaco';
import { SEMPRE } from './horarios';
import type { LuzDeLoja } from './lojas';
import { SALAO_APAGA } from './salao';

/** As lâmpadas do salão, e as do estacionamento, que são de tubo e mais brancas. */
const [QUENTE, TUBO] = [[2.2, 1.22, 0.46], [0.92, 1, 0.9]] as const;

/** O que o salão, a porta e o letreiro do restaurante jogam na calçada e no pátio, e as lâmpadas do estacionamento, que não apagam. */
export function luzesDoRestaurante(lugar: Lugar3D, { calcada }: Pick<Frente, 'calcada'>): LuzDeLoja[] {
  const luz = (x: number, y: number, z: number, para: readonly [number, number], comprido: number, largo: number, tom: readonly [number, number, number], forca: number, apaga: number): LuzDeLoja => {
    const [ax, ay, az] = levar(lugar, [x, y, z]);
    const [bx, , bz] = levar(lugar, [x + para[0], 0, z + para[1]]);
    return { x: ax, y: ay, z: az, dx: bx - ax, dz: bz - az, comprido, largo, cor: [tom[0] * forca, tom[1] * forca, tom[2] * forca], apaga };
  };
  const doSalao = (x: number, z: number, para: readonly [number, number], comprido: number, largo: number, forca: number) => luz(x, z < 0 ? calcada(x) : 0, z, para, comprido, largo, QUENTE, forca, SALAO_APAGA);
  const meio = (SALAO.x0 + SALAO.x1) / 2;
  return [
    doSalao(PORTA.x, -1.7, [0, -1], 4.2, 3, 2.6),
    ...[-7.9, -5.5, 4.2].map((x) => doSalao(x, -1.5, [0, -1], 3.6, 2.3, 1.8)),
    ...[-2, 0, 2].map((d) => doSalao(meio + d, -0.9, [0, -1], 3, 2.6, 0.8)),
    ...[3.2, 7.2].map((z) => doSalao(SALAO.x1 + 1.5, z, [1, 0], 3, 2.2, 1.1)),
    doSalao(SALAO.x0 - 1.5, 3.2, [-1, 0], 3, 2.2, 1.1),
    ...TUBOS.map(({ x, z, pisca }) => luz(x, 0, z, [0, 1], 5.2, 5.2, TUBO, pisca ? 0.7 : 1.5, SEMPRE)),
    // a lâmpada em cima do portão de entrada e a do de saída
    ...[9.9, -12.8].map((x) => luz(x, 0, 2.6, [0, 1], 5, 4, TUBO, 1.3, SEMPRE)),
    ...POSTES_ALTOS.map(([x, z, vira]) => luz(x, ANDAR.y, z + vira * 1.5, [0, 1], 8.5, 8.5, TUBO, 1.5, SEMPRE)),
  ];
}
