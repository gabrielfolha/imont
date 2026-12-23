import { type Quat, type V3, emVolta, juntar } from '../fisica/matematica';
import { anguloEntre } from './linha';
import type { Motorista } from './motorista';

/** Um carro em pé na rua: o chão embaixo do meio do entre-eixos, o giro inteiro e para onde apontam as rodas da frente. */
export interface EmPe {
  pos: V3;
  rot: Quat;
  esterco: number;
}

/** O carro com o para-choque da frente no metro `s` da viagem dele e os dois eixos no chão dali. */
export function emPe(m: Motorista, s: number, altura: (x: number, z: number) => number): EmPe {
  const { entreEixos } = m.veiculo;
  const [f, t] = m.eixos(s);
  const [yf, yt] = [altura(f.x, f.z), altura(t.x, t.z)];
  const rumo = Math.atan2(f.x - t.x, f.z - t.z);
  return {
    pos: [f.x - (Math.sin(rumo) * entreEixos) / 2, (yf + yt) / 2, f.z - (Math.cos(rumo) * entreEixos) / 2],
    rot: juntar(emVolta([0, 1, 0], rumo), emVolta([1, 0, 0], -Math.atan2(yf - yt, entreEixos))),
    esterco: Math.max(-0.62, Math.min(0.62, anguloEntre(rumo, f.rumo))),
  };
}
