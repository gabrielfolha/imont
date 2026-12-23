/** Acima disto (m/s) a sombra do carro atrasada um quadro já se descola do pneu. */
const DEPRESSA = 1.2;

export interface Vez {
  /** Redesenhar o mapa de sombra. */
  sombra: boolean;
  /** Quantos espelhos redesenhar. */
  espelhos: number;
}

/**
 * Reparte entre os quadros o que não precisa ser refeito em todos. Manobrando, um quadro refaz a sombra e um
 * espelho e o seguinte refaz dois espelhos; andando, a sombra vai em todos e os espelhos, um por quadro.
 */
export class Rodizio {
  /** Número fixo de espelhos por quadro, para as medições. */
  fixo: number | null = null;
  private par = false;

  vez(velocidade: number): Vez {
    this.par = !this.par;
    const sombra = this.par || Math.abs(velocidade) > DEPRESSA;
    return { sombra, espelhos: this.fixo ?? (sombra ? 1 : 2) };
  }
}
