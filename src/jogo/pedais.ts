import { limitar, rumoA } from '../fisica/matematica';

export interface AjustesPedais {
  /** Segundos segurando a tecla até o freio chegar ao fundo. */
  tempoFreio: number;
  /** Até onde o pedal vai com Shift apertado, de 0 a 1. */
  meioPe: number;
}

const TEMPO_ACELERADOR = 0.9;
const TEMPO_SOLTAR = 0.28;
/** O pé já encosta no pedal com um pouquinho de curso. */
const ENCOSTO = 0.1;

/** Curso de um pedal. No teclado ele enche aos poucos; no controle segue o gatilho. */
class Pedal {
  valor = 0;

  passo(pedido: number, analogico: boolean, limite: number, tempo: number, dt: number): number {
    if (analogico) return (this.valor = limitar(pedido, 0, 1));
    const alvo = Math.min(pedido, limite);
    if (alvo > this.valor) this.valor = Math.min(alvo, Math.max(this.valor, Math.min(ENCOSTO, alvo)) + dt / tempo);
    else this.valor = rumoA(this.valor, alvo, dt / TEMPO_SOLTAR);
    return this.valor;
  }
}

/** Os dois pés do motorista, entre o que o câmbio decidiu e a física. */
export class Pedais {
  readonly acelerador = new Pedal();
  readonly freio = new Pedal();

  passo(pedido: { acelerador: number; freio: number }, analogico: boolean, meioPe: boolean, a: AjustesPedais, dt: number): { acelerador: number; freio: number } {
    const limite = meioPe ? a.meioPe : 1;
    return {
      acelerador: this.acelerador.passo(pedido.acelerador, analogico, limite, TEMPO_ACELERADOR, dt),
      freio: this.freio.passo(pedido.freio, analogico, limite, a.tempoFreio, dt),
    };
  }

  zerar(): void {
    this.acelerador.valor = this.freio.valor = 0;
  }
}
