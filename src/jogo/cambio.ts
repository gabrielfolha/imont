import type { Marcha } from '../fisica/trem';

/** O que o jogador pede, venha do teclado ou do controle. Tudo de 0 a 1, volante de -1 a 1. */
export interface Comando {
  frente: number;
  tras: number;
  volante: number;
  freioMao: number;
}

export const COMANDO_NEUTRO: Comando = { frente: 0, tras: 0, volante: 0, freioMao: 0 };

const LIMIAR = 0.08;
const PARADO = 0.07;
/** Parado no freio por este tempo, o câmbio vai sozinho para P e segura o carro. */
const TEMPO_P = 0.7;

/**
 * Câmbio automático com dois comandos. Andando, o comando contrário freia. Parado,
 * soltar e apertar de novo inverte o sentido. Segurar o freio parado engata o P.
 */
export class Cambio {
  marcha: Marcha = 'P';
  private apertouFrente = false;
  private apertouTras = false;
  private parado = 0;

  passo(c: Comando, velocidade: number, dt: number): { marcha: Marcha; acelerador: number; freio: number } {
    const frente = c.frente > LIMIAR;
    const tras = c.tras > LIMIAR;
    const novoFrente = frente && !this.apertouFrente;
    const novoTras = tras && !this.apertouTras;
    this.apertouFrente = frente;
    this.apertouTras = tras;
    const parado = Math.abs(velocidade) < PARADO;
    this.parado = parado ? this.parado + dt : 0;

    if (parado || this.marcha === 'P' || this.marcha === 'N') {
      if (novoFrente && !tras) this.marcha = 'D';
      else if (novoTras && !frente) this.marcha = 'R';
    }
    const { acelerador, freio } = this.pedais(c);
    const segurando = freio > LIMIAR || c.freioMao > 0.5;
    if (this.parado > TEMPO_P && segurando && acelerador < LIMIAR && this.marcha !== 'N') this.marcha = 'P';
    return { marcha: this.marcha, acelerador, freio };
  }

  private pedais(c: Comando): { acelerador: number; freio: number } {
    if (this.marcha === 'D') return { acelerador: c.frente, freio: c.tras };
    if (this.marcha === 'R') return { acelerador: c.tras, freio: c.frente };
    return { acelerador: 0, freio: Math.max(c.frente, c.tras) };
  }

  alternarNeutro(): void {
    this.marcha = this.marcha === 'N' ? 'D' : 'N';
  }

  zerar(marcha: Marcha = 'P'): void {
    this.marcha = marcha;
    this.parado = 0;
    this.apertouFrente = this.apertouTras = true;
  }
}
