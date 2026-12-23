import type { FichaCarro } from '../carros/tipos';

/** Do calor de um litro, quanto vira força no motor, em joules. */
const APROVEITA = 1.12e7;
/** Alternador, ventoinha e bomba, em watts: é o que o motor gasta mesmo parado. */
const ACESSORIOS = 1200;
/** Quantas vezes o tanque anda mais depressa que na vida: uns 20 minutos de cidade gastam perto de meio tanque. */
export const SEDE = 20;
/** Parte do tanque em que a luz da reserva acende. */
export const RESERVA = 0.12;

/** Litros que cabem. */
export const capacidadeDe = (f: Pick<FichaCarro, 'tanque'>): number => f.tanque ?? 47;

/** Litros gastos em `dt` segundos com o motor queimando `potencia` watts. */
export const gasto = (potencia: number, dt: number): number => ((Math.max(0, potencia) + ACESSORIOS) / APROVEITA) * SEDE * dt;

/** Quanto há no tanque de um carro que não é do jogador, de 0,3 a 0,9: o mesmo número dá sempre o mesmo. */
export function nivelDe(documento: number, semente = 1): number {
  const x = Math.sin(documento * 12.9898 + semente * 78.233) * 43758.5453;
  return 0.3 + 0.6 * (x - Math.floor(x));
}
