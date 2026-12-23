import './a-pe.css';
import { type Rotulo, porExtenso } from '../jogo/turno/rotulo';
import { el, tinta } from './dom';

const PAPEL = { pedido: 'É o que o cliente pediu', prende: 'Está na frente do carro que o cliente pediu' } as const;

/** A tecla que faz alguma coisa agora: descer, entrar, entregar. Some quando não há nada a fazer. */
export class DicaTecla {
  private readonly texto = el('span');
  /** De quem é o carro, qual é e onde está. */
  private readonly quem = el('small');
  readonly raiz = el('div', { class: 'dicaTecla' }, el('kbd', {}, 'F'), el('div', {}, this.texto, this.quem));
  private atual = '';

  mostrar(texto: string | null, quem: Rotulo | null = null): void {
    const agora = [texto, quem?.papel, quem && porExtenso(quem)].join('|');
    if (agora === this.atual) return;
    this.atual = agora;
    this.raiz.classList.toggle('visivel', texto !== null);
    // some com o que dizia, sem encolher antes
    if (!texto) return;
    this.texto.textContent = texto;
    this.raiz.classList.toggle('comDono', !!quem);
    this.quem.replaceChildren();
    if (!quem) return;
    this.quem.append(tinta(quem.cor), porExtenso(quem));
    if (quem.papel) this.quem.append(el('em', { class: quem.papel }, PAPEL[quem.papel]));
  }
}
