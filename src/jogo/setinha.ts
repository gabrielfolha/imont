/** Parada este tempo (ms) por cima da rua, a setinha do mouse some. */
const SOME = 2000;

/** Esconde a setinha parada durante o jogo. Ela volta assim que se mexe, e nunca some por cima de um menu. */
export class Setinha {
  private espera = 0;

  /** `jogando` diz se dá para escondê-la agora. */
  constructor(private readonly rua: HTMLElement, private readonly jogando: () => boolean) {
    addEventListener('mousemove', () => this.esperar(), { passive: true });
    this.esperar();
  }

  private esperar(): void {
    if (this.rua.style.cursor) this.rua.style.cursor = '';
    clearTimeout(this.espera);
    this.espera = window.setTimeout(() => this.sumir(), SOME);
  }

  private sumir(): void {
    if (this.jogando()) this.rua.style.cursor = 'none';
    // no menu não há o que esconder: confere de novo mais tarde, sem depender de ela se mexer
    else this.espera = window.setTimeout(() => this.sumir(), SOME);
  }
}
