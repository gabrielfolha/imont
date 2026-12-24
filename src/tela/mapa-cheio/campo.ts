import { el } from '../dom';

/** Uma linha da lista que aparece enquanto se escreve. */
export interface Sugestao {
  id: string;
  titulo: string;
  /** O que separa uma rua da outra de mesmo nome. */
  detalhe: string;
  /** Até ele, em linha reta. */
  longe: string;
  marcar(): void;
}

/** O campo do alto do mapa: rua com número ou nome de lugar. O que se escreve some quando o mapa fecha. */
export class CampoDeBusca {
  private readonly campo = el('input', {
    type: 'text', role: 'combobox', placeholder: 'Rua e número, ou um lugar', 'aria-label': 'Para onde? Rua e número, ou um lugar', 'aria-autocomplete': 'list', 'aria-controls': 'achadosNoMapa', 'aria-expanded': 'false',
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '80',
  });
  private readonly lista = el('ul', { id: 'achadosNoMapa', role: 'listbox', 'aria-label': 'Resultados', hidden: '' });
  private readonly nada = el('p', { role: 'status' });
  readonly raiz = el('div', { class: 'buscaMapa' }, this.campo, this.lista, this.nada);
  private achados: readonly Sugestao[] = [];
  private qual = 0;
  /** A tecla que abriu o mapa ainda está apertada: nem ela nem a repetição dela são escrita. */
  private apertada = false;

  constructor(private readonly procurar: (texto: string) => readonly Sugestao[], private readonly escolher: (s: Sugestao, peloEnter: boolean) => void) {
    const { campo } = this;
    campo.addEventListener('input', () => this.ler());
    campo.addEventListener('focus', () => this.ler());
    campo.addEventListener('blur', () => this.mostrar([]));
    campo.addEventListener('keydown', (e) => this.apertar(e));
    campo.addEventListener('beforeinput', (e) => this.apertada && e.inputType === 'insertText' && e.preventDefault());
    addEventListener('keyup', () => (this.apertada = false));
    // clicar na lista não tira o cursor do campo antes da hora
    this.lista.addEventListener('pointerdown', (e) => e.preventDefault());
    this.lista.addEventListener('mousedown', (e) => e.preventDefault());
  }

  /** Põe o cursor no campo, depois da tecla ou do clique que abriu o mapa. */
  focar(): void {
    this.apertada = true;
    setTimeout(() => this.raiz.offsetParent && this.campo.focus(), 0);
  }

  /** Mudou o que se acha: refaz a lista de quem está no meio da busca. */
  reler(): void {
    if (document.activeElement === this.campo) this.ler();
  }

  limpar(): void {
    this.campo.value = '';
    this.mostrar([]);
  }

  private apertar(e: KeyboardEvent): void {
    // enquanto ele escreve, nenhuma tecla é do jogo nem do mapa
    e.stopPropagation();
    if (this.apertada && e.repeat) return e.preventDefault();
    this.apertada = false;
    // no meio de um acento ou de outra escrita composta, Enter e setas são dela
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.limpar();
      this.campo.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      this.pegar(this.achados[this.qual], true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = this.achados.length;
      if (n) this.apontar((this.qual + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    }
  }

  private ler(): void {
    this.mostrar(this.procurar(this.campo.value));
    this.nada.textContent = !this.achados.length && this.campo.value.trim().length > 2 ? 'Nada com esse nome na cidade.' : '';
  }

  private mostrar(achados: readonly Sugestao[]): void {
    this.achados = achados;
    this.nada.textContent = '';
    this.lista.hidden = !achados.length;
    this.campo.setAttribute('aria-expanded', String(achados.length > 0));
    this.lista.replaceChildren(...achados.map((s, i) => {
      const li = el('li', { id: `achado${i}`, role: 'option', 'data-achado': s.id }, el('span', {}, el('b', {}, s.titulo), s.detalhe && el('small', {}, s.detalhe)), el('em', {}, s.longe));
      li.addEventListener('pointermove', () => this.qual !== i && this.apontar(i));
      li.addEventListener('click', () => this.pegar(s));
      return li;
    }));
    this.apontar(0);
  }

  private apontar(i: number): void {
    this.qual = i;
    [...this.lista.children].forEach((li, k) => li.setAttribute('aria-selected', String(k === i)));
    if (this.achados.length) this.campo.setAttribute('aria-activedescendant', `achado${i}`);
    else this.campo.removeAttribute('aria-activedescendant');
  }

  /** Marcou: o campo esvazia e as teclas voltam a ser do mapa. Marcado pelo Enter, outro Enter vai direto para lá. */
  private pegar(s: Sugestao | undefined, peloEnter = false): void {
    if (!s) return;
    this.limpar();
    this.campo.blur();
    this.escolher(s, peloEnter);
  }
}
