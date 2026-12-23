import { type Marcas, nomeDaRua } from '../real/marcas';
import { botaoCopiar } from './copiar';
import { botao, el } from './dom';
import { hora } from './relogio-dia';

/** A página do menu com os lugares que ele marcou jogando. */
export class LugaresMarcados {
  readonly raiz: HTMLElement;
  private readonly lista = el('ol');
  private readonly nenhum = el('p', {}, 'Nenhum lugar marcado. Jogando, a tecla K marca onde você está.');
  private readonly copiar = botaoCopiar('Copiar tudo', () => this.marcas.texto);
  private readonly limpar = botao('Limpar', () => this.pedirLimpar(), 'botao leve');

  constructor(private readonly marcas: Marcas, voltar: HTMLElement, private readonly aoMudar: () => void) {
    this.raiz = el('div', { class: 'pagina' }, el('h2', {}, 'Lugares marcados'), this.nenhum, this.lista, el('div', { class: 'fila' }, this.copiar, this.limpar), el('div', { class: 'fila rodape' }, voltar));
  }

  mostrar(): void {
    const { lista } = this.marcas;
    this.lista.replaceChildren(...lista.map((m) => el('li', {}, `${nomeDaRua(m)}, dia ${m.dia}, ${hora(m.minutos)}`)));
    this.nenhum.hidden = lista.length > 0;
    this.lista.hidden = this.copiar.hidden = this.limpar.hidden = !lista.length;
    this.limpar.textContent = 'Limpar';
    // o texto que ficou para copiar à mão é de antes
    this.raiz.querySelector('textarea')?.remove();
  }

  /** Só o segundo clique apaga. */
  private pedirLimpar(): void {
    const pergunta = 'Apagar todos? Clique de novo';
    if (this.limpar.textContent !== pergunta) return void (this.limpar.textContent = pergunta);
    this.marcas.limpar();
    this.mostrar();
    this.aoMudar();
  }
}
