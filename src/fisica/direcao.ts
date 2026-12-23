import type { FichaCarro } from '../carros';
import { PISOS } from './pisos';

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

/** Aceleração de lado que o carro aguenta no asfalto bom e seco, em m/s²: a dianteira solta primeiro. */
export function aguentaDeLado({ aderencia = 1, pneuMisto, direcao }: FichaCarro): number {
  const deLado = direcao ? direcao.lateral * (1 - direcao.abre) : 1;
  return 9.4 * PISOS.asfalto.atrito[0] * aderencia * (pneuMisto ? 0.96 : 1) * deLado;
}

/**
 * Parte do curso do volante que ainda serve para alguma coisa a `v` m/s. Acima dela o pneu só arrasta:
 * na mão de verdade ninguém chega lá, mas a tecla é sempre um volante no fundo.
 */
export function volanteUtil(f: FichaCarro, g: Geometria, v: number): number {
  if (!f.direcao) return 1;
  const curva = Math.atan((f.entreEixos * aguentaDeLado(f)) / Math.max(1, v * v));
  return Math.min(1, (curva + (f.direcao.exagero * Math.PI) / 180) / g.estercoMaximo);
}
