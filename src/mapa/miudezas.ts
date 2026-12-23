import { type V3, emVolta } from '../fisica/matematica';
import { type NomeObjeto, type Objeto, SEM_GIRO } from './objetos';

export type NomeMiudeza = Extract<NomeObjeto, 'cone' | 'cavalete' | 'saco' | 'vaso' | 'orelhao' | 'banco' | 'grade'>;

/** Coisa largada na rua ou na calçada, que o carro derruba. */
export interface Miudeza {
  nome: NomeMiudeza;
  x: number;
  z: number;
  /** Para onde olha a frente dela: 0 olha para -Z. */
  rumo?: number;
}

/** Metade da largura, da altura e do fundo de cada uma, em metros. O vaso conta com a planta. */
export const MEIA: Record<NomeMiudeza, V3> = {
  cone: [0.18, 0.35, 0.18],
  cavalete: [0.6, 0.5, 0.25],
  saco: [0.28, 0.26, 0.28],
  vaso: [0.27, 0.62, 0.27],
  orelhao: [0.16, 1.0, 0.16],
  banco: [0.75, 0.42, 0.26],
  grade: [0.7, 0.5, 0.03],
};

export function objetoDaMiudeza({ nome, x, z, rumo = 0 }: Miudeza, altura: (x: number, z: number) => number): Objeto {
  const [l, a, c] = MEIA[nome];
  const pos: V3 = [x, altura(x, z) + a, z];
  if (nome === 'vaso' || nome === 'orelhao') return { nome, forma: { tipo: 'cilindro', raio: l, altura: a * 2 }, pos, rot: SEM_GIRO };
  return { nome, forma: { tipo: 'caixa', meia: [l, a, c] }, pos, rot: rumo === 0 ? SEM_GIRO : emVolta([0, 1, 0], rumo) };
}
