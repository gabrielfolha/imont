import type { Marcha } from '../fisica/trem';

/** O que o jogador pede com os pés e as mãos. Tudo de 0 a 1, volante de -1 (direita) a 1 (esquerda). */
export interface Comando {
  frente: number;
  tras: number;
  volante: number;
  freioMao: number;
  /**
   * Frente é sempre o acelerador e trás é sempre o freio, também no automático. A ré fica por conta da
   * tecla R, como na alavanca de um carro de verdade.
   */
  pes?: boolean;
}

export const COMANDO_NEUTRO: Comando = { frente: 0, tras: 0, volante: 0, freioMao: 0 };
export type ModoCambio = 'automatico' | 'manual';

const LIMIAR = 0.08;
const PARADO = 0.07;
/** Até esta velocidade (m/s) a ré entra pela tecla R. */
const QUASE_PARADO = 0.6;
/** Parado no freio por este tempo, o automático vai sozinho para P e segura o carro. */
const TEMPO_P = 0.7;
const SEQUENCIA: Marcha[] = ['R', 'N', '1', '2', '3', '4', '5'];

/**
 * Automático: andando, o comando contrário freia; parado, soltar e apertar de novo inverte o
 * sentido; segurar o freio parado engata o P.
 * Com `pes`, frente e trás são os dois pedais em qualquer marcha.
 * Manual: frente é sempre acelerador, trás é sempre freio, e as marchas sobem e descem em sequência.
 */
export class Cambio {
  marcha: Marcha = 'P';
  private apertouFrente = false;
  private apertouTras = false;
  private parado = 0;

  constructor(readonly modo: ModoCambio = 'automatico') {
    this.zerar();
  }

  passo(c: Comando, velocidade: number, dt: number): { marcha: Marcha; acelerador: number; freio: number } {
    if (this.modo === 'manual') return { marcha: this.marcha, acelerador: c.frente, freio: c.tras };
    const frente = c.frente > LIMIAR;
    const tras = c.tras > LIMIAR;
    const novoFrente = frente && !this.apertouFrente;
    const novoTras = tras && !this.apertouTras;
    this.apertouFrente = frente;
    this.apertouTras = tras;
    const parado = Math.abs(velocidade) < PARADO;
    this.parado = parado ? this.parado + dt : 0;

    if (c.pes) {
      if (this.marcha === 'P' && novoFrente) this.marcha = 'D';
      // aqui o pé no freio não põe em P: ele espera o próximo comando na mesma marcha
      if (this.parado > TEMPO_P && c.freioMao > 0.5 && c.frente < LIMIAR && this.marcha !== 'N') this.marcha = 'P';
      const solto = this.marcha === 'P' || this.marcha === 'N';
      return { marcha: this.marcha, acelerador: solto ? 0 : c.frente, freio: c.tras };
    }
    if (parado || this.marcha === 'P' || this.marcha === 'N') {
      if (novoFrente && !tras) this.marcha = 'D';
      else if (novoTras && !frente) this.marcha = 'R';
    }
    const { acelerador, freio } = this.pedaisAutomatico(c);
    const segurando = freio > LIMIAR || c.freioMao > 0.5;
    if (this.parado > TEMPO_P && segurando && acelerador < LIMIAR && this.marcha !== 'N') this.marcha = 'P';
    return { marcha: this.marcha, acelerador, freio };
  }

  private pedaisAutomatico(c: Comando): { acelerador: number; freio: number } {
    if (this.marcha === 'D') return { acelerador: c.frente, freio: c.tras };
    if (this.marcha === 'R') return { acelerador: c.tras, freio: c.frente };
    return { acelerador: 0, freio: Math.max(c.frente, c.tras) };
  }

  /** Sobe (1) ou desce (-1) uma marcha no manual. Devolve falso se a troca não foi aceita. */
  trocar(sentido: 1 | -1, velocidade: number): boolean {
    if (this.modo !== 'manual') return false;
    const nova = SEQUENCIA[SEQUENCIA.indexOf(this.marcha) + sentido];
    if (!nova || (nova === 'R' && Math.abs(velocidade) > QUASE_PARADO)) return false;
    // de ré andando não engata primeira de uma vez
    if (nova === '1' && velocidade < -QUASE_PARADO) return false;
    this.marcha = nova;
    return true;
  }

  /** Tecla R: engata a ré quase parado; de novo, volta para a frente. */
  alternarRe(velocidade: number): boolean {
    if (Math.abs(velocidade) > QUASE_PARADO) return false;
    if (this.marcha === 'R') this.marcha = this.modo === 'manual' ? '1' : 'D';
    else this.marcha = 'R';
    this.parado = 0;
    return true;
  }

  zerar(): void {
    this.marcha = this.modo === 'manual' ? 'N' : 'P';
    this.parado = 0;
    this.apertouFrente = this.apertouTras = true;
  }
}
