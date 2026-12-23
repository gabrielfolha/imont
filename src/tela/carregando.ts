import { el } from './dom';

/** Deixa o navegador desenhar antes do próximo trabalho pesado. Com a aba escondida não há quadro, então o relógio serve. */
export const respirar = (): Promise<void> => new Promise((ok) => {
  const relogio = setTimeout(ok, 60);
  requestAnimationFrame(() => setTimeout(() => (clearTimeout(relogio), ok()), 0));
});

/** Recebe o andamento da abertura, de 0 a 1, e devolve quando a tela já mostrou. */
export type Avisar = (parte: number, texto: string) => Promise<void>;

/** Tela de abertura: nome, o que está sendo feito e a barra. */
export class Carregando {
  private readonly barra = el('i');
  private readonly texto = el('p', { role: 'status' }, 'Abrindo');
  private readonly raiz = el('div', { class: 'carregando' }, el('div', {}, el('h1', {}, 'iMont'), el('div', { class: 'barra' }, this.barra), this.texto));

  constructor(app: HTMLElement) {
    app.append(this.raiz);
  }

  readonly avisar: Avisar = async (parte, texto) => {
    this.barra.style.transform = `scaleX(${parte.toFixed(3)})`;
    if (this.texto.textContent !== texto) this.texto.textContent = texto;
    await respirar();
  };

  sumir(): void {
    this.raiz.classList.add('sumindo');
    setTimeout(() => this.raiz.remove(), 350);
  }

  falhar(...mensagem: string[]): void {
    this.raiz.replaceChildren(el('div', {}, ...mensagem.map((m) => el('p', { class: 'erro' }, m))));
  }
}
