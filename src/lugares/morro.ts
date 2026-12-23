import { ALTURA_CALCADA } from '../mapa/perfilRua';
import { longitudinal } from '../mapa/relevo';

/**
 * A altura da Rua Pitangueira ao longo dela, medida do piso do restaurante: desce até o fundo, onde corre a água,
 * sobe devagar em frente ao lote e fica íngreme depois dele. `x` é o do restaurante.
 */
export const MORRO = longitudinal([[-42, 0.75], [-31, -0.5], [-27, -0.66], [-14, -0.36], [9, 0.26], [21, 0.56], [27, 1.06], [43, 3.31], [56, 3.6]], 4);

/** Altura da calçada em frente ao restaurante: abaixo do piso dele no portão de saída e acima no de entrada. */
export const calcadaDoRestaurante = (x: number): number => MORRO.alturaEm(x) + ALTURA_CALCADA;
