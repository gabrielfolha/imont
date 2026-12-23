import type { FichaCarro } from '../carros';
import { geometriaDirecao, volanteUtil } from '../fisica/direcao';
import { limitar, rumoA } from '../fisica/matematica';

export interface AjustesVolante {
  /** Graus por segundo com a tecla segurada. */
  rapidez: number;
  /** Graus por segundo que o volante volta sozinho a 10 km/h. */
  retorno: number;
}

/** O que cada carro muda no volante do teclado. */
export interface JeitoVolante {
  /** Contra 1. */
  rapidez: number;
  /** Parte do curso que serve a esta velocidade, em m/s. */
  util: (v: number) => number;
}

export function jeitoDoVolante(f: FichaCarro): JeitoVolante | undefined {
  const g = geometriaDirecao(f);
  return f.direcao && { rapidez: f.direcao.rapidez, util: (v) => volanteUtil(f, g, v) };
}

/**
 * Volante no teclado. Responde na hora e não guarda embalo: um toque dá um acerto fino,
 * segurar vai até o batente em menos de um segundo, e a tecla contrária desvira em dobro até o centro.
 */
export class VolanteTeclado {
  /** Radianos, positivo para a esquerda. */
  angulo = 0;
  private segurando = 0;
  private ultima = 0;

  constructor(private readonly maximo: number, private readonly jeito?: JeitoVolante) {}

  passo(direcao: number, velocidadeCarro: number, a: AjustesVolante, dt: number): number {
    const v = Math.abs(velocidadeCarro);
    if (direcao !== 0) {
      if (direcao !== this.ultima) this.segurando = 0;
      this.segurando += dt;
      const desvirando = this.angulo * direcao < 0;
      const toque = desvirando ? 1 : limitar(0.35 + this.segurando / 0.18, 0.35, 1);
      const calma = this.jeito ? this.jeito.rapidez * limitar(1.2 - v * 0.015, 0.7, 1) : 1;
      const giro = ((a.rapidez * Math.PI) / 180) * (desvirando ? 2 : toque) * limitar(1.1 - v * 0.05, 0.55, 1) * calma;
      // correndo, o batente do teclado encurta: ninguém dá volta e meia de volante a 40 km/h
      const batente = this.maximo * Math.min(limitar(1.12 - v * 0.065, 0.4, 1), this.jeito?.util(v) ?? 1);
      if (desvirando) this.angulo = rumoA(this.angulo, 0, giro * dt);
      // quem segura a tecla e acelera vai abrindo a mão
      else if (this.jeito && Math.abs(this.angulo) > batente) this.angulo = rumoA(this.angulo, Math.sign(this.angulo) * batente, 0.5 * giro * dt);
      else if (Math.abs(this.angulo) < batente) this.angulo = limitar(this.angulo + direcao * giro * dt, -batente, batente);
    } else {
      this.segurando = 0;
      // o caster do pneu só desvira com o carro rolando
      const volta = ((a.retorno * Math.PI) / 180) * limitar((v - 0.12) / 1.6, 0, 1.5);
      const suave = Math.min(volta, Math.abs(this.angulo) * 6 + 0.05);
      if (v > 0.12) this.angulo = rumoA(this.angulo, 0, suave * dt);
    }
    this.ultima = direcao;
    return this.angulo;
  }
}

/** Trackpad no modo Volante: cada ponto que o dedo anda gira um tanto, e o volante fica onde parou. */
export function volantePorDedo(angulo: number, movimentoX: number, grausPorPonto: number, maximo: number): number {
  return limitar(angulo - (movimentoX * grausPorPonto * Math.PI) / 180, -maximo, maximo);
}
