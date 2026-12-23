import { limitar, rumoA } from '../fisica/matematica';

export interface AjustesVolante {
  /** Graus por segundo com a tecla segurada. */
  rapidez: number;
  /** Graus por segundo que o volante volta sozinho a 10 km/h. */
  retorno: number;
}

/** Volante no teclado: começa devagar para acertos finos e acelera se a tecla continua apertada. */
export class VolanteTeclado {
  /** Radianos, positivo para a esquerda. */
  angulo = 0;
  private velocidade = 0;

  constructor(private readonly maximo: number) {}

  passo(direcao: number, velocidadeCarro: number, a: AjustesVolante, dt: number): number {
    const v = Math.abs(velocidadeCarro);
    if (direcao !== 0) {
      // sem assistência hidráulica: parado o volante é mais pesado; correndo, mais contido
      const peso = v < 0.15 ? 0.8 : limitar(1.05 - v * 0.055, 0.45, 1);
      const alvo = direcao * ((a.rapidez * Math.PI) / 180) * peso;
      const arranque = alvo * 0.3;
      if (Math.sign(this.velocidade) !== Math.sign(alvo) || Math.abs(this.velocidade) < Math.abs(arranque)) this.velocidade = arranque;
      this.velocidade += (alvo - this.velocidade) * (1 - Math.exp(-dt / 0.22));
      this.angulo = limitar(this.angulo + this.velocidade * dt, -this.maximo, this.maximo);
    } else {
      this.velocidade = 0;
      // o caster do pneu só desvira com o carro rolando
      const volta = ((a.retorno * Math.PI) / 180) * limitar((v - 0.12) / 2.65, 0, 1.6);
      const suave = Math.min(volta, Math.abs(this.angulo) * 3.5 + 0.02);
      if (v > 0.12) this.angulo = rumoA(this.angulo, 0, suave * dt);
    }
    return this.angulo;
  }
}

/** Trackpad no modo Volante: cada ponto que o dedo anda gira um tanto, e o volante fica onde parou. */
export function volantePorDedo(angulo: number, movimentoX: number, grausPorPonto: number, maximo: number): number {
  return limitar(angulo - (movimentoX * grausPorPonto * Math.PI) / 180, -maximo, maximo);
}
