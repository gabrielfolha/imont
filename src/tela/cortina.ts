import { el } from './dom';

const DESCER = 170;
const SUBIR = 220;

/** Tela preta de passagem: cobre a troca de carro ou de lugar e diz em uma linha o que aconteceu no meio. */
export class Cortina {
  private readonly texto = el('p');
  readonly raiz = el('div', { class: 'cortina', role: 'status' }, this.texto);

  /** Cobre e avisa quando já está escuro: para o que leva um tempo sabido só na hora. */
  cobrir(texto: string): Promise<void> {
    this.texto.textContent = texto;
    this.raiz.classList.add('fechada');
    return new Promise((pronto) => setTimeout(pronto, DESCER));
  }

  descobrir(pronto: () => void): void {
    this.raiz.classList.remove('fechada');
    setTimeout(pronto, SUBIR);
  }

  /** Cobre, roda `trocar` no escuro, deixa ler o texto e descobre, chamando `pronto`. */
  passar(texto: string, trocar: () => void, pronto: () => void): void {
    this.texto.textContent = texto;
    this.raiz.classList.add('fechada');
    setTimeout(() => {
      trocar();
      setTimeout(() => {
        this.raiz.classList.remove('fechada');
        pronto();
      }, texto ? 900 : SUBIR);
    }, DESCER);
  }
}
