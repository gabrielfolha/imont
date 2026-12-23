import type { FichaCarro } from '../carros';

export interface Geometria {
  /** Raio de giro mínimo do meio do eixo traseiro. */
  raioMinimo: number;
  /** Esterço máximo da "roda do meio" imaginária, em radianos. */
  estercoMaximo: number;
  /** Volante no batente, em radianos (metade do curso total). */
  volanteMaximo: number;
}

/**
 * Tira o esterço máximo do diâmetro de giro da ficha. O diâmetro entre guias é
 * o círculo da borda de fora do pneu dianteiro externo.
 */
export function geometriaDirecao(f: FichaCarro): Geometria {
  const raioRodaExterna = f.diametroGiro / 2 - f.larguraPneu / 2;
  const raioMinimo = Math.sqrt(raioRodaExterna ** 2 - f.entreEixos ** 2) - f.bitolaDianteira / 2;
  return {
    raioMinimo,
    estercoMaximo: Math.atan(f.entreEixos / raioMinimo),
    volanteMaximo: f.voltasVolante * Math.PI,
  };
}

/**
 * Ackermann: as duas rodas dianteiras apontam para o mesmo centro de giro,
 * então a de dentro vira mais. `volante` vai de -1 (direita) a 1 (esquerda).
 */
export function esterco(f: FichaCarro, g: Geometria, volante: number): { de: number; dd: number } {
  const meio = volante * g.estercoMaximo;
  if (Math.abs(meio) < 1e-6) return { de: 0, dd: 0 };
  const raio = f.entreEixos / Math.tan(meio);
  const b = f.bitolaDianteira / 2;
  return { de: Math.atan(f.entreEixos / (raio - b)), dd: Math.atan(f.entreEixos / (raio + b)) };
}
