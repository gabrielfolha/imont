import { limitar, rumoA } from '../fisica/matematica';

export interface AjustesPedais {
  /** Segundos segurando a tecla até o freio chegar ao fundo, manobrando devagar. */
  tempoFreio: number;
  /** Até onde o pedal vai com Shift apertado, de 0 a 1. */
  meioPe: number;
}

const TEMPO_ACELERADOR = 0.9;
const TEMPO_SOLTAR = 0.28;
/** De manobra (até 1,5 m/s) a 30 km/h o pé fica mais rápido: quem freia na rua pisa quatro vezes mais ligeiro que quem encaixa na vaga. */
const PISADA = { devagar: 1.5, rapido: 8.3, fracao: 0.25 };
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

  passo(pedido: { acelerador: number; freio: number }, analogico: boolean, meioPe: boolean, a: AjustesPedais, dt: number, velocidade = 0): { acelerador: number; freio: number } {
    const limite = meioPe ? a.meioPe : 1;
    const pressa = limitar((Math.abs(velocidade) - PISADA.devagar) / (PISADA.rapido - PISADA.devagar), 0, 1);
    const tempoFreio = a.tempoFreio * (1 - (1 - PISADA.fracao) * pressa);
    return {
      acelerador: this.acelerador.passo(pedido.acelerador, analogico, limite, TEMPO_ACELERADOR, dt),
      freio: this.freio.passo(pedido.freio, analogico, limite, tempoFreio, dt),
    };
  }

  /** O pé já estava no freio, com pelo menos esta força: o carro não escorrega enquanto o pedal desce. */
  pousarNoFreio(forca: number): void {
    this.freio.valor = Math.max(this.freio.valor, forca);
  }

  zerar(): void {
    this.acelerador.valor = this.freio.valor = 0;
  }
}
