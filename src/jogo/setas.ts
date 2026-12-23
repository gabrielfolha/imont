export type LadoSeta = 'esquerda' | 'direita';

/** Meia volta do relé: acende e apaga umas 90 vezes por minuto, o ritmo dos carros de rua. */
const MEIO_CICLO = 0.33;
/** Virou o volante mais que isto para o lado da seta: na volta ao centro ela desliga. */
const ARMAR = (75 * Math.PI) / 180;
const SOLTAR = (20 * Math.PI) / 180;

/** Alavanca das setas e pisca-alerta, com o relé e a trava que desliga quando o volante volta. */
export class Setas {
  lado: LadoSeta | null = null;
  alerta = false;
  /** As lâmpadas ligadas estão acesas neste instante. */
  acesa = false;
  /** O relé bateu: acendeu (verdadeiro) ou apagou. */
  aoBater: (acendeu: boolean) => void = () => undefined;
  private relogio = 0;
  private armada = false;

  /** Empurra a alavanca: liga o lado, ou desliga se já era ele. */
  alternar(lado: LadoSeta): void {
    this.lado = this.lado === lado ? null : lado;
    this.armada = false;
    if (!this.alerta) this.recomecar();
  }

  alternarAlerta(): void {
    this.alerta = !this.alerta;
    this.recomecar();
  }

  /** Está sinalizando para esse lado, aceso ou no intervalo da piscada. */
  indica(lado: LadoSeta): boolean {
    return this.alerta || this.lado === lado;
  }

  luz(lado: LadoSeta): boolean {
    return this.acesa && this.indica(lado);
  }

  /** `volante` em radianos, positivo para a esquerda. */
  passo(volante: number, dt: number): void {
    if (this.lado) {
      const paraOLado = this.lado === 'esquerda' ? volante : -volante;
      if (paraOLado > ARMAR) this.armada = true;
      else if (this.armada && paraOLado < SOLTAR) {
        this.lado = null;
        this.armada = false;
        if (!this.alerta) this.recomecar();
      }
    }
    if (!this.lado && !this.alerta) return;
    this.relogio += dt;
    if (this.relogio < MEIO_CICLO) return;
    this.relogio -= MEIO_CICLO;
    this.acesa = !this.acesa;
    this.aoBater(this.acesa);
  }

  zerar(): void {
    this.lado = null;
    this.alerta = this.acesa = this.armada = false;
    this.relogio = 0;
  }

  /** Ligar acende na hora; desligar apaga na hora. */
  private recomecar(): void {
    const ligada = this.alerta || this.lado !== null;
    if (this.acesa !== ligada) this.aoBater(ligada);
    this.acesa = ligada;
    this.relogio = 0;
  }
}
