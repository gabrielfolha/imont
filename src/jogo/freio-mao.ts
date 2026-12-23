/** Segurar a tecla por mais que isto (s) com o carro andando é um puxão, e não um toque. */
const PUXAO = 0.35;
/** Acima disto (m/s) o carro está andando. */
const ANDANDO = 0.5;

/**
 * Alavanca do freio de mão. Um toque puxa e ela fica; outro toque solta. Com o carro andando, segurar
 * puxa só enquanto se segura, para dar um puxão numa curva sem esquecer a alavanca em cima. Quem segura
 * até o carro parar fica com ele puxado. No de botão, andando, soltar a tecla sempre solta o freio.
 */
export class FreioDeMao {
  puxado = false;
  eletrico = false;
  private apertada = false;
  private puxao = false;
  private tempo = 0;

  /** Chamado a cada passo da física com a tecla do momento. Devolve se a alavanca está puxada. */
  passo(tecla: boolean, velocidade: number, dt: number): boolean {
    if (tecla && !this.apertada) {
      this.puxado = !this.puxado;
      this.puxao = this.puxado && Math.abs(velocidade) > ANDANDO;
      this.tempo = 0;
    } else if (tecla) this.tempo += dt;
    else if (this.apertada && this.puxao && Math.abs(velocidade) > ANDANDO && (this.eletrico || this.tempo > PUXAO)) this.puxado = false;
    this.apertada = tecla;
    return this.puxado;
  }

  /** A alavanca como ela já estava no carro em que se entrou. */
  receber(puxado: boolean, teclaApertada: boolean): void {
    this.zerar(teclaApertada);
    this.puxado = puxado;
  }

  /** Alavanca embaixo. Uma tecla que já vem apertada de outra tela não conta como toque. */
  zerar(teclaApertada: boolean): void {
    this.puxado = this.puxao = false;
    this.apertada = teclaApertada;
  }
}
