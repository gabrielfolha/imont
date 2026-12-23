import type { V3 } from '../fisica/matematica';
import { type NomeObjeto, type Objeto, SEM_GIRO } from './objetos';
import { alturaChao } from './terreno';

export type NomeMiudeza = Extract<NomeObjeto, 'cone' | 'cavalete' | 'saco' | 'vaso' | 'orelhao' | 'banco' | 'grade' | 'portao'>;

export interface Miudeza {
  nome: NomeMiudeza;
  x: number;
  z: number;
  /** O comprido fica ao longo da rua, e não atravessado nela. */
  aoLongo?: boolean;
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
  portao: [1.5, 1.025, 0.0275],
};

/** O que fica largado na rua e na calçada, e sai voando quando o carro encosta. */
export const MIUDEZAS: readonly Miudeza[] = [
  // buraco sinalizado na outra mão
  { nome: 'cavalete', x: 3.75, z: 13.3 },
  { nome: 'cone', x: 2.9, z: 13.9 },
  { nome: 'cone', x: 2.85, z: 15.4 },
  { nome: 'cone', x: 2.95, z: 17 },
  { nome: 'cone', x: 3.9, z: 17.9 },
  // dia de lixeiro
  { nome: 'saco', x: -5.2, z: -4.55 },
  { nome: 'saco', x: -5.35, z: -3.95 },
  { nome: 'saco', x: 5.25, z: 12.3 },
  // na porta do prédio
  { nome: 'vaso', x: -7.2, z: -8.4 },
  { nome: 'vaso', x: -7.2, z: -9.7 },
  { nome: 'orelhao', x: -5.25, z: 21.6 },
  { nome: 'banco', x: 7.05, z: 5.4, aoLongo: true },
  // gradil que leva o pedestre para a faixa
  { nome: 'grade', x: 4.86, z: 24.7, aoLongo: true },
  { nome: 'grade', x: 4.86, z: 26.2, aoLongo: true },
  { nome: 'portao', x: 7.4725, z: -27, aoLongo: true },
  { nome: 'portao', x: 7.4725, z: 21, aoLongo: true },
];

export function objetoDaMiudeza({ nome, x, z, aoLongo }: Miudeza): Objeto {
  const [l, a, c] = MEIA[nome];
  const pos: V3 = [x, alturaChao(x, z) + a, z];
  if (nome === 'vaso' || nome === 'orelhao') return { nome, forma: { tipo: 'cilindro', raio: l, altura: a * 2 }, pos, rot: SEM_GIRO };
  return { nome, forma: { tipo: 'caixa', meia: aoLongo ? [c, a, l] : [l, a, c] }, pos, rot: SEM_GIRO };
}
