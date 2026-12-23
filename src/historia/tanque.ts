import type { Leitura } from './tipos';

/** O carro do jogo bebe mais que o de verdade: a cidade é pequena e abastecer faz parte da vida. */
const SEDE = 8;
export const CAPACIDADE = 45;
/** Abaixo disto a luz da reserva acende. */
export const RESERVA = 5;
export const PRECO_LITRO = 6;
const POR_SEGUNDO = (0.9 / 3600) * SEDE;
const POR_METRO = (0.1 / 1000) * SEDE;

/** Litros gastos neste passo: a marcha lenta, a distância e o pé. Quem desce desliga o motor. */
export const gasto = (l: Leitura): number => l.pe ? 0 : (POR_SEGUNDO + POR_METRO * Math.abs(l.velocidade) * (0.65 + 0.8 * l.acelerador)) * l.dt;

/** Litros de uma viagem numa tocada calma, e quantos metros um tanto de litros rende. */
const TOCADA = POR_METRO * 0.85 + POR_SEGUNDO / 7;
export const litrosPara = (metros: number): number => metros * TOCADA;
export const autonomia = (litros: number): number => litros / TOCADA;
