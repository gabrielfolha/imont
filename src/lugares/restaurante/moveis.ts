import type { NomeObjeto } from '../../mapa/objetos';

/** Coisa parada do estacionamento em que se pode bater. O desenho e a física leem as mesmas medidas. */
export interface Movel {
  nome: Extract<NomeObjeto, 'guarita' | 'cancela' | 'extintor'>;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  base: number;
  topo: number;
}

/** Cabine da saída, no canto morto entre o portão, o salão e o pé da escada. */
export const CABINE: Movel = { nome: 'guarita', x0: -10.72, x1: -9.56, z0: 0.42, z1: 2.2, base: -0.1, topo: 2.3 };

/** Pé das cancelas, ao lado dos portões e fora do caminho do carro. O braço fica levantado: quem trabalha aqui não espera. */
export const CANCELAS: readonly Movel[] = [
  { nome: 'cancela', x0: -10.72, x1: -10.44, z0: 2.36, z1: 2.64, base: -0.1, topo: 1.4 },
  { nome: 'cancela', x0: 7.68, x1: 7.96, z0: 0.3, z1: 0.58, base: -0.1, topo: 1.4 },
];

/** Armário da mangueira de incêndio, preso numa parede que olha para -Z. */
export const ABRIGOS: readonly Movel[] = [
  { nome: 'extintor', x0: -11.4, x1: -10.8, z0: 18.83, z1: 19, base: 0.75, topo: 1.6 },
  { nome: 'extintor', x0: 15.9, x1: 16.5, z0: 28.88, z1: 29.05, base: 0.75, topo: 1.6 },
];

export const EXTINTORES: readonly Movel[] = [
  { nome: 'extintor', x0: -10.56, x1: -10.4, z0: 18.84, z1: 19, base: 0.55, topo: 1.15 },
  { nome: 'extintor', x0: 15.5, x1: 15.66, z0: 28.89, z1: 29.05, base: 0.55, topo: 1.15 },
  { nome: 'extintor', x0: 6, x1: 6.16, z0: 9.7, z1: 9.86, base: 0.55, topo: 1.15 },
];

export const MOVEIS: readonly Movel[] = [CABINE, ...CANCELAS, ...ABRIGOS, ...EXTINTORES];

/** Lâmpadas tubulares do térreo, pelo meio. `deLado`: o tubo corre ao longo de X. */
export interface Tubo {
  x: number;
  z: number;
  deLado?: boolean;
  /** A que está para queimar. */
  pisca?: boolean;
}
export const TUBOS: readonly Tubo[] = [
  { x: 9.6, z: 12.6 }, { x: 9.6, z: 17.2 }, { x: 9.6, z: 21.8 }, { x: 9.6, z: 26.6 },
  { x: 3.6, z: 13.4, deLado: true }, { x: -2.4, z: 13.4, deLado: true }, { x: -7.6, z: 13.4, deLado: true, pisca: true }, { x: -12.6, z: 13.4, deLado: true },
  { x: 2.4, z: 20.6, deLado: true }, { x: -2.4, z: 20.6, deLado: true }, { x: -7.2, z: 20.6, deLado: true },
];
