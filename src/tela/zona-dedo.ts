import { el } from './dom';

/** O trackpad em miniatura: a faixa do meio é o neutro, em cima acelera, embaixo freia, e o ponto é o dedo. */
export class ZonaDedo {
  private readonly ponto = el('i');
  private readonly nome = el('span');
  private readonly area = el('div', { class: 'area' }, el('u'), this.ponto);
  readonly raiz = el('div', { class: 'zonaDedo', hidden: '' }, this.area, this.nome);
  private antes = '';

  /** `lado` de -1 (volante todo para a esquerda) a 1 (todo para a direita). */
  mostrar(pe: { posicao: number; zona: number } | null, lado: number): void {
    this.raiz.hidden = pe === null;
    if (!pe) return;
    const { posicao, zona } = pe;
    const [x, y] = [(50 + lado * 44).toFixed(1), (50 - posicao * 42).toFixed(1)];
    const chave = `${x} ${y} ${zona}`;
    if (chave === this.antes) return;
    this.antes = chave;
    this.area.style.setProperty('--zona', `${zona * 84}%`);
    this.ponto.style.left = `${x}%`;
    this.ponto.style.top = `${y}%`;
    const estado = Math.abs(posicao) <= zona ? 'solto' : posicao > 0 ? 'acelera' : 'freia';
    this.raiz.dataset.pe = estado;
    this.nome.textContent = estado;
  }
}
