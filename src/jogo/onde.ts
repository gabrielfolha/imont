import { gaveta } from './gaveta';

/** Onde o carro ficou e para onde ele olha. A altura separa os andares de um estacionamento. */
export interface Onde {
  x: number;
  y: number;
  z: number;
  rumo: number;
}

const PARTE = 'lugar';

export function limparOnde(bruto: unknown): Onde | null {
  const { x, y, z, rumo } = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Partial<Onde>;
  return [x, y, z, rumo].every((n) => typeof n === 'number' && Number.isFinite(n)) ? { x: x!, y: y!, z: z!, rumo: rumo! } : null;
}

export const lerOnde = (): Onde | null => limparOnde(gaveta.ler(PARTE));

const casas = (n: number, c: number): number => Number(n.toFixed(c));
export const salvarOnde = (o: Onde): void => gaveta.gravar(PARTE, { x: casas(o.x, 2), y: casas(o.y, 2), z: casas(o.z, 2), rumo: casas(o.rumo, 4) });
