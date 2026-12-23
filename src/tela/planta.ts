import { GARAGEM, GUIAS_REBAIXADAS, RUA } from '../mapa/rua';

export type Ponto = [x: number, z: number];
export type TipoArea = 'calcada' | 'rua' | 'piso' | 'guia' | 'amarela' | 'branca';

/** Pedaço do chão visto de cima: um polígono em metros. */
export interface Area {
  tipo: TipoArea;
  pontos: Ponto[];
}

/** O chão do mapa em formas simples, na ordem de desenhar. Cada mapa entrega a sua; muros, carros e postes vêm dos obstáculos. */
export type Planta = readonly Area[];

export const retangulo = (x0: number, x1: number, z0: number, z1: number): Ponto[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Planta da rua de bairro, tirada das mesmas medidas que a física e o desenho usam. */
export function plantaDaRua(): Planta {
  const { meiaLargura: m, linhaMuro: muro, zInicio, zFim } = RUA;
  const areas: Area[] = [];
  const por = (tipo: TipoArea, x0: number, x1: number, z0: number, z1: number) => areas.push({ tipo, pontos: retangulo(x0, x1, z0, z1) });
  por('calcada', -muro, muro, zInicio, zFim);
  por('piso', -17.4, -muro + 0.01, -20.3, -7.7);
  por('rua', -m, m, zInicio, zFim);
  for (const s of [-1, 1]) por('guia', s * m - 0.07, s * m + 0.07, zInicio, zFim);
  for (const g of GUIAS_REBAIXADAS) {
    const s = g.lado === 'direito' ? -1 : 1;
    const [a, b] = [s * m - s * 0.08, s * muro].sort((p, q) => p - q) as [number, number];
    por('rua', a, b, g.z - g.largura / 2 + 0.4, g.z + g.largura / 2 - 0.4);
  }
  for (let z = zInicio + 3; z < zFim - 4; z += 5.2) if (z <= 24 || z >= 32) por('amarela', -0.09, 0.09, z, z + 2.6);
  for (let x = -3.9; x < 3.6; x += 0.82) por('branca', x, x + 0.42, 28.4, 31.4);
  por('amarela', -4.02, -3.1, GARAGEM.z - 1.9, GARAGEM.z + 1.9);
  return areas;
}
