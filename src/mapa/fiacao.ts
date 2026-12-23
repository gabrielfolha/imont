import type { V3 } from '../fisica/matematica';
import type { Mapa } from './mapa';
import { type Lugar3D, NO_LUGAR, levar } from './pedaco';
import { ehRua } from './pedacoRua';

/** Um fio entre dois postes. `barriga` é quanto ele desce no meio. */
export interface Fio {
  de: V3;
  ate: V3;
  barriga: number;
  raio: number;
}

/** Os fios que vão de um poste ao seguinte. */
export interface Vao {
  postes: readonly [{ x: number; z: number }, { x: number; z: number }];
  fios: Fio[];
}

/** Onde cada fio se prende, a partir do pé do poste: quatro na cruzeta e três de telefone, mais baixos e embolados. */
export const PRESILHAS: readonly (readonly [dx: number, altura: number])[] = [[-0.8, 7.18], [-0.3, 7.18], [0.3, 7.18], [0.8, 7.18], [-0.16, 5.0], [-0.17, 4.82], [-0.14, 4.7]];

/** A fiação de uma fila de postes, na ordem em que os fios passam por eles. `lugar` a leva para as coordenadas do mapa. */
export function criarFiacao(postes: readonly { x: number; z: number }[], chao: (x: number, z: number) => number, lugar: Lugar3D = NO_LUGAR): Vao[] {
  const pontas = postes.map((p) => PRESILHAS.map(([dx, h]) => levar(lugar, [p.x + dx, chao(p.x, p.z) + h, p.z])));
  const pes = postes.map((p) => {
    const [x, , z] = levar(lugar, [p.x, 0, p.z]);
    return { x, z };
  });
  return pontas.slice(1).map((ate, i) => ({
    postes: [pes[i]!, pes[i + 1]!],
    fios: ate.map((c, k) => ({ de: pontas[i]![k]!, ate: c, barriga: k < 4 ? 0.55 : 0.75 + (k % 3) * 0.16, raio: k < 4 ? 0.011 : 0.017 })),
  }));
}

/** Os vãos de fio de todas as ruas do mapa. */
export const fiacaoDo = (mapa: Mapa): Vao[] => mapa.pecas.flatMap(({ pedaco, lugar }) => (ehRua(pedaco) ? criarFiacao(pedaco.config.postes, pedaco.altura, lugar) : []));

/** O fio parado, em `n` pontos: desce no meio como uma parábola. */
export const pontosDoFio = ({ de, ate, barriga }: Fio, n: number): V3[] =>
  Array.from({ length: n }, (_, j) => {
    const t = j / (n - 1);
    return [de[0] + (ate[0] - de[0]) * t, de[1] + (ate[1] - de[1]) * t - barriga * 4 * t * (1 - t), de[2] + (ate[2] - de[2]) * t];
  });
