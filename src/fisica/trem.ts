import { limitar, rumoA } from './matematica';

export type Marcha = 'P' | 'R' | 'N' | 'D';

export interface AjustesTrem {
  /** Multiplica a força do motor. */
  acelerador: number;
  /** Multiplica a força do freio. */
  freio: number;
  /** Velocidade de marcha lenta no plano, em km/h. */
  marchaLenta: number;
}

const FORCA_MAXIMA = 3100;
const FORCA_ARRANQUE_LENTA = 640;
const FREIO_MOTOR = -170;
const LIMITE_FRENTE = 40 / 3.6;
const LIMITE_RE = 16 / 3.6;
export const RESISTENCIA_ROLAGEM = 0.013;

/**
 * Força que o motor quer fazer nas rodas (N, positiva = empurra no sentido da marcha).
 * Imita um automático com conversor de torque: puxa sozinho em marcha lenta, com
 * força que some perto da velocidade de marcha lenta.
 */
export function forcaMotor(v: number, acelerador: number, massa: number, re: boolean, a: AjustesTrem): number {
  const alvo = a.marchaLenta / 3.6;
  const atrito = RESISTENCIA_ROLAGEM * massa * 9.81;
  const lenta = alvo <= 0 ? 0 : limitar(atrito + ((FORCA_ARRANQUE_LENTA - atrito) * (alvo - v)) / alvo, FREIO_MOTOR, FORCA_ARRANQUE_LENTA);
  const teto = re ? LIMITE_RE : LIMITE_FRENTE;
  const corte = limitar((teto - v) / 1.2, 0, 1);
  const pedal = acelerador ** 1.35 * FORCA_MAXIMA * a.acelerador * corte;
  return acelerador > 0.02 ? Math.max(lenta, 0) + pedal : lenta;
}

/** Motor + câmbio: atraso da força, troca de marcha e rotação para o som. */
export class TremDeForca {
  private forca = 0;
  rpm = 850;

  passo(marcha: Marcha, acelerador: number, v: number, massa: number, a: AjustesTrem, dt: number): number {
    const sentido = marcha === 'D' ? 1 : marcha === 'R' ? -1 : 0;
    const alvo = sentido === 0 ? 0 : sentido * forcaMotor(v * sentido, acelerador, massa, marcha === 'R', a);
    // a força chega em rampa: é isso que tira o tranco ao engatar e ao sair
    const passo = (Math.abs(alvo) < Math.abs(this.forca) ? 9000 : 5200) * dt;
    this.forca = rumoA(this.forca, alvo, passo);
    const giroRodas = 850 + Math.min(Math.abs(v), 12) * 165;
    const alvoRpm = Math.max(giroRodas, 850 + acelerador * (sentido === 0 ? 3400 : 1500));
    this.rpm += (alvoRpm - this.rpm) * (1 - Math.exp(-dt / 0.18));
    return this.forca;
  }

  zerar(): void {
    this.forca = 0;
    this.rpm = 850;
  }
}
