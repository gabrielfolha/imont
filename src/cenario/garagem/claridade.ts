import { TUBOS } from '../../lugares/restaurante/moveis';
import { ANDAR, RAMPA, SALAO } from '../../lugares/restaurante/medidas';

/** Altura do forro do térreo. */
export const TETO = ANDAR.y - ANDAR.laje;
/** Topo da mureta do andar de cima. */
export const TOPO = ANDAR.y + ANDAR.mureta;

const cai = (d: number, alcance: number) => Math.exp(-((d / alcance) ** 2));

/** Quanto cada lâmpada clareia o que está a `d` metros dela. */
const daLampada = (x: number, z: number, alcance: number): number => TUBOS.reduce((s, t) => s + (t.pisca ? 0.6 : 1) * cai(Math.hypot(Math.max(0, Math.abs(x - t.x) - (t.deLado ? 0.5 : 0)), Math.max(0, Math.abs(z - t.z) - (t.deLado ? 0 : 0.5))), alcance), 0);

/** O céu que entra pela frente aberta e pela boca da rampa. */
function doCeu(x: number, z: number): number {
  const fundo = z - ANDAR.z0;
  const atrasDoSalao = Math.max(0, Math.min(x - SALAO.x0, SALAO.x1 - x));
  const frente = 0.62 * Math.exp(-Math.hypot(fundo, atrasDoSalao * 0.8) / 2.6);
  // atrás da parede da rampa não chega nada dela
  const rampa = x < RAMPA.boca - 0.05 ? 0 : 0.5 * Math.exp(-Math.hypot(x - RAMPA.boca, Math.max(0, RAMPA.z0 - z)) / 2.2);
  return frente + rampa;
}

/** A rampa é um corredor sem teto: quanto mais fundo, menos céu. */
const naRampa = (y: number): number => Math.min(1, 1 - 0.13 * (TOPO - y));

/**
 * Quanto da luz do céu chega num ponto do estacionamento, de 0 a 1: aberto em cima e no pátio da frente,
 * escuro embaixo da laje, com uma poça de luz embaixo de cada lâmpada.
 */
export function claridade(x: number, y: number, z: number): number {
  if (y > TETO + 0.05 || z <= ANDAR.z0) return 1;
  if (z > RAMPA.z0 - 0.02 && x < RAMPA.boca) return naRampa(y);
  return Math.min(1, 0.25 + doCeu(x, z) + 0.52 * daLampada(x, z, 1.6) * (0.55 + 0.45 * Math.min(1, Math.max(0, 1.6 - y))));
}

/** A mesma conta para o forro, que só vê o chão: claro colado na lâmpada e escuro no resto. */
export const claridadeDoForro = (x: number, z: number): number => Math.min(1, 0.22 + 0.6 * doCeu(x, z) + 0.42 * daLampada(x, z, 1.1));

/** Quina escurece: `d` é a distância até o outro plano. */
export const quina = (d: number): number => 1 - 0.42 * Math.exp(-Math.max(0, d) / 0.2);
