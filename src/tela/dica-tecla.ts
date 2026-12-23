import './a-pe.css';
import { el } from './dom';

/** A tecla que faz alguma coisa agora: descer, entrar, entregar. Some quando não há nada a fazer. */
export class DicaTecla {
  private readonly texto = el('span');
  readonly raiz = el('div', { class: 'dicaTecla' }, el('kbd', {}, 'E'), this.texto);
  private atual: string | null = null;

  mostrar(texto: string | null): void {
    if (texto === this.atual) return;
    this.atual = texto;
    if (texto) this.texto.textContent = texto;
    this.raiz.classList.toggle('visivel', texto !== null);
  }
}
