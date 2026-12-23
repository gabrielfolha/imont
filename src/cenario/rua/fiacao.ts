import type { P3, Peca } from '../malha';

/** Um fio frouxo. `barriga` é quanto ele desce no meio, em metros. */
export interface Fio {
  de: P3;
  ate: P3;
  barriga: number;
  raio: number;
}

interface NoChao {
  x: number;
  z: number;
}

/** Os fios que saem juntos de um poste, nas coordenadas do mapa. No outro fim há outro poste ou, no ramal, a parede de uma casa. */
export interface Vao {
  postes: readonly [NoChao, NoChao | null];
  fios: readonly Fio[];
  /** O desenho deles parados. */
  peca: Peca;
}

/** Onde o fio parado passa, de 0 a 1: desce no meio como uma parábola. */
export const pontoDoFio = ({ de, ate, barriga }: Pick<Fio, 'de' | 'ate' | 'barriga'>, t: number): [number, number, number] =>
  [de[0] + (ate[0] - de[0]) * t, de[1] + (ate[1] - de[1]) * t - barriga * 4 * t * (1 - t), de[2] + (ate[2] - de[2]) * t];
