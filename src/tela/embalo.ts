import type { Carro } from '../fisica/carro';
import { type Quat, type V3, girar, limitar, sub, tamanho } from '../fisica/matematica';

/** O que mudou na velocidade do carro desde a última vez, nos eixos dele (esquerda, cima, frente): em m/s e em rad/s. */
export interface Tranco {
  dv: V3;
  dw: V3;
}

const NADA: Tranco = { dv: [0, 0, 0], dw: [0, 0, 0] };
const G = 9.81;
/** Segundos em que a força medida se assenta: menos que isto é solavanco, e não freada nem curva. */
const ASSENTA = 0.07;

/** Sente o carro como quem está dentro dele: a força que empurra o corpo para trás, para a frente e para os lados. */
export class Embalo {
  /** Força de agora, em g, nos eixos do carro: esquerda, cima, frente. Freando, a da frente é negativa. */
  g: [number, number, number] = [0, 0, 0];
  private antes: { corpo: Carro['corpo']; pos: V3; vel: V3; ang: V3 } | null = null;

  medir({ corpo }: Pick<Carro, 'corpo'>, dt: number): Tranco {
    const ler = (v: { GetX(): number; GetY(): number; GetZ(): number }): V3 => [v.GetX(), v.GetY(), v.GetZ()];
    const [pos, vel, ang] = [ler(corpo.GetPosition()), ler(corpo.GetLinearVelocity()), ler(corpo.GetAngularVelocity())];
    const { antes } = this;
    this.antes = { corpo, pos, vel, ang };
    // outro carro, ou o mesmo posto noutro lugar: começa de novo, sem tranco
    const pulou = antes && tamanho(sub(pos, antes.pos)) > 0.5 + (tamanho(vel) + tamanho(antes.vel) + 2) * Math.max(dt, 0.02);
    if (!antes || antes.corpo !== corpo || pulou) {
      this.g = [0, 0, 0];
      return NADA;
    }
    if (dt <= 0) return NADA;
    const q = corpo.GetRotation();
    const volta: Quat = [-q.GetX(), -q.GetY(), -q.GetZ(), q.GetW()];
    const [dv, dw] = [girar(volta, sub(vel, antes.vel)), girar(volta, sub(ang, antes.ang))];
    const k = 1 - Math.exp(-dt / ASSENTA);
    this.g = this.g.map((g, i) => g + (dv[i]! / dt / G - g) * k) as [number, number, number];
    return { dv, dw };
  }
}

/**
 * Uma coisa presa ao carro por mola, amortecida no ponto em que volta sem balançar: a cabeça de quem dirige, a câmera de
 * trás. O carro muda de velocidade e ela fica para trás, tanto mais quanto mais forte; com força constante, para fora do
 * lugar em `força / firmeza²`.
 */
export class Presa {
  private x = 0;
  private v = 0;

  /** `firmeza` em rad/s. `ate`: o mais que ela sai do lugar, em metros ou radianos; perto dele, vai cedendo menos. */
  constructor(private readonly firmeza: number, private readonly ate: number) {}

  passar(tranco: number, dt: number): void {
    const { firmeza: w, ate } = this;
    // batida é um tranco sem tamanho: basta o que a leva até o fim do curso
    this.v = limitar(this.v - tranco, -4 * ate * w, 4 * ate * w);
    // a conta certa da mola, e não passo a passo: quadro demorado não a faz estourar
    const [k, u] = [Math.exp(-w * dt), this.v + w * this.x];
    this.x = (this.x + u * dt) * k;
    this.v = (this.v - w * u * dt) * k;
  }

  get saiu(): number {
    return this.ate * Math.tanh(this.x / this.ate);
  }

  soltar(): void {
    this.x = this.v = 0;
  }
}
