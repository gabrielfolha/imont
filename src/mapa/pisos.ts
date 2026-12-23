/** Tipos de piso e o atrito de um pneu comum em cada um. */
export const ATRITO = { asfaltoSeco: 0.95, asfaltoMolhado: 0.62, terra: 0.55, lama: 0.28 } as const;
export type Piso = keyof typeof ATRITO;

/** Consulta que a física faz por roda. Hoje a rua inteira é asfalto seco. */
export type PisoEm = (x: number, z: number) => Piso;
export const pisoDaRua: PisoEm = () => 'asfaltoSeco';
