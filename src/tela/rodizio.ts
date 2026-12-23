/** Acima disto (m/s) a sombra do carro atrasada um quadro já se descola do pneu. */
const DEPRESSA = 1.2;

export interface Vez {
  /** Redesenhar o mapa de sombra. */
  sombra: boolean;
  /** Quantos espelhos redesenhar. */
  espelhos: number;
  /** Redesenhar a câmera de ré. */
  re: boolean;
}

/**
 * Reparte entre os quadros o que não precisa ser refeito em todos. Manobrando, um quadro refaz a sombra e um
 * espelho e o seguinte refaz dois espelhos; andando, a sombra vai em todos e os espelhos, um por quadro.
 * A câmera de ré toma a vez de um espelho: com ela acesa, nenhum quadro desenha a rua mais vezes que antes.
 */
export class Rodizio {
  /** Número fixo de espelhos por quadro, para as medições. */
  fixo: number | null = null;
  private par = false;
  private terco = 0;

  vez(velocidade: number, cameraRe = false): Vez {
    this.par = !this.par;
    this.terco = (this.terco + 1) % 3;
    const depressa = Math.abs(velocidade) > DEPRESSA;
    const sombra = this.par || depressa;
    const re = cameraRe && (depressa ? this.terco === 0 : this.par);
    return { sombra, espelhos: this.fixo ?? (re ? 0 : sombra ? 1 : 2), re };
  }
}
