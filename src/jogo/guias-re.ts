import type { FichaCarro } from '../carros';
import { contorno, pontas } from '../fisica/forma';

/** O que as guias precisam saber do carro. */
export type NaRe = Pick<FichaCarro, 'entreEixos' | 'bitolaDianteira' | 'balancoDianteiro' | 'comprimento' | 'largura'>;

/** Até onde vai cada cor (m), contando do para-choque pelo caminho do carro. */
export const FAIXAS = { vermelha: 0.5, amarela: 1.5, verde: 3 } as const;
/** Abaixo desta curvatura (1/m), um raio de 10 km, o carro anda reto. */
const RETO = 1e-4;

/** Ponto no chão, no espaço do carro: x para a esquerda, z para a frente. */
export type NoChao = [x: number, z: number];

/**
 * Curvatura do caminho do meio do eixo de trás, tirada dos ângulos das duas rodas da frente: positiva com o centro da
 * curva à esquerda. É a conta de `esterco` ao contrário, uma vez por roda.
 */
export function curvatura(f: Pick<FichaCarro, 'entreEixos' | 'bitolaDianteira'>, de: number, dd: number): number {
  const b = f.bitolaDianteira / 2;
  const [e, d] = [Math.tan(de), Math.tan(dd)];
  return (e / (f.entreEixos + b * e) + d / (f.entreEixos - b * d)) / 2;
}

/**
 * Por onde passa a traseira do carro de ré. A guia de dentro da curva é a lateral na altura do eixo de trás, o ponto que
 * chega mais perto do centro; a de fora é a quina de trás. A frente abre mais que isso, como em qualquer carro.
 */
export class GuiasRe {
  /** O para-choque de trás e as quinas, no espaço do carro. */
  readonly traseira: number;
  private readonly quinas: NoChao[];
  private k = 0;

  constructor(private readonly f: NaRe) {
    this.traseira = pontas(f as FichaCarro).traseira;
    this.quinas = contorno(f as FichaCarro).filter(([x, z]) => x > 0 && z < 0);
  }

  /** As rodas da frente viraram. Devolve falso se o traçado continua o mesmo. */
  virar(de: number, dd: number): boolean {
    const k = curvatura(this.f, de, dd);
    if (Math.abs(k - this.k) < RETO / 2) return false;
    this.k = k;
    return true;
  }

  /** O ponto da guia deste lado (1 é o esquerdo) onde o para-choque chega depois de o carro recuar `s` metros. */
  ponto(lado: 1 | -1, s: number): NoChao {
    const meia = this.f.largura / 2;
    if (Math.abs(this.k) < RETO) return [lado * meia, this.traseira - s];
    const raio = 1 / this.k;
    const giro = Math.abs(raio);
    const eixo = -this.f.entreEixos / 2;
    const dentro = Math.sign(raio) === lado;
    const r = dentro ? giro - meia : Math.max(...this.quinas.map(([x, z]) => Math.hypot(giro + x, z - eixo)));
    const a = Math.asin(Math.min(1, (eixo - this.traseira) / r)) + s / giro;
    return [raio - Math.sign(raio) * r * Math.cos(a), eixo - r * Math.sin(a)];
  }
}
