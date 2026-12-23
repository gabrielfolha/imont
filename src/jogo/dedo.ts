import { limitar } from '../fisica/matematica';

/** Guardado por evento do que o dedo vinha fazendo: uns cinco eventos de memória. */
const MEMORIA = 0.72;

/**
 * O dedo no trackpad como pé direito. Para a frente aperta o acelerador, para trás aperta o freio e,
 * no meio, uma zona em que o pé não encosta em nada. Como num pedal, ele fica onde parou.
 */
export class Dedo {
  /** 1 é o acelerador no fundo, -1 é o freio no fundo, 0 é o meio. */
  pe = 0;
  private lateral = 0;
  private reto = 0;

  /**
   * O dedo andou `dx`, `dy` pontos (y para baixo, como na tela). Devolve quanto do lado vale para o volante.
   * Ninguém desliza em linha reta: quem vai para os lados não mexe no pedal sem querer, e quem aperta o
   * pedal não torce o volante. Na diagonal valem os dois.
   */
  mover(dx: number, dy: number, porcentoPorPonto: number): number {
    this.lateral = this.lateral * MEMORIA + Math.abs(dx);
    this.reto = this.reto * MEMORIA + Math.abs(dy);
    const parteReta = this.reto / Math.max(1e-6, this.reto + this.lateral);
    this.pe = limitar(this.pe - (dy * peso(parteReta) * porcentoPorPonto) / 100, -1, 1);
    return dx * peso(1 - parteReta);
  }

  /** Curso de cada pedal, de 0 a 1, contado a partir da borda da zona neutra. */
  pedais(zona: number): { frente: number; tras: number } {
    const curso = Math.max(0, Math.abs(this.pe) - zona) / (1 - zona);
    return this.pe > 0 ? { frente: curso, tras: 0 } : { frente: 0, tras: curso };
  }

  /** Tira o pé na hora. */
  soltar(): void {
    this.pe = this.lateral = this.reto = 0;
  }
}

/** 0 para um movimento quase todo no outro eixo, 1 a partir de uns 35 graus. */
const peso = (parte: number): number => {
  const t = limitar((parte - 0.18) / 0.22, 0, 1);
  return t * t * (3 - 2 * t);
};
