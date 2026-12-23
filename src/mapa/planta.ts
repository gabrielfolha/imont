export type TipoArea = 'calcada' | 'rua' | 'piso' | 'guia' | 'amarela' | 'branca';

/** Pedaço do chão visto de cima: um polígono em metros. `y` diz o andar, onde há mais de um. */
export interface Area {
  tipo: TipoArea;
  pontos: [x: number, z: number][];
  y?: number;
}

/** O chão do mapa em formas simples, na ordem de desenhar. Muros, carros e postes vêm dos obstáculos. */
export type Planta = readonly Area[];

export const retangulo = (x0: number, x1: number, z0: number, z1: number): [number, number][] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
