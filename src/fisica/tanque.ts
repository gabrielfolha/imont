import type { FichaCarro } from '../carros/tipos';

/** Quanto dura um tanque cheio dirigindo pela cidade sem pressa, em segundos: três dias de casa ao trabalho e de volta, com um passeio em cada. É muito menos que na vida, para se notar numa partida. */
export const CHEIO = 70 * 60;
/** Alternador, ventoinha e bomba, em watts: é o que o motor gasta mesmo parado. */
const ACESSORIOS = 1200;
/** O que o motor entrega em média por quilo de carro, em watts, numa viagem de ponta a ponta da cidade, com ladeira, esquina e sinal: medido. */
const POR_QUILO = 9.5;
/** Parte do tanque em que a luz da reserva acende. */
export const RESERVA = 0.12;

/** Litros que cabem. */
export const capacidadeDe = (f: Pick<FichaCarro, 'tanque'>): number => f.tanque ?? 47;

/** Litros gastos em `dt` segundos com o motor queimando `potencia` watts. Cada carro bebe na medida do tanque e do peso dele. */
export const gasto = (potencia: number, dt: number, f: Pick<FichaCarro, 'massa' | 'tanque'>): number =>
  (capacidadeDe(f) * dt * (Math.max(0, potencia) + ACESSORIOS)) / (CHEIO * (ACESSORIOS + POR_QUILO * f.massa));

/** Quanto há no tanque de um carro que não é do jogador, de 0,3 a 0,9: o mesmo número dá sempre o mesmo. */
export function nivelDe(documento: number, semente = 1): number {
  const x = Math.sin(documento * 12.9898 + semente * 78.233) * 43758.5453;
  return 0.3 + 0.6 * (x - Math.floor(x));
}
