import type { Icone, Instrucao } from '../jogo/guia';
import { el, svg } from './dom';

const traco = (d: string) => ['path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }] as [string, Record<string, string>];
const DESENHO: Record<Icone, string> = {
  frente: 'M16 27 V6 M8 14 L16 6 L24 14',
  re: 'M16 5 V26 M8 18 L16 26 L24 18',
  reDireita: 'M10 5 V13 Q10 21 18 21 H26 M20 14.5 L26.5 21 L20 27.5',
  reEsquerda: 'M22 5 V13 Q22 21 14 21 H6 M12 14.5 L5.5 21 L12 27.5',
  pare: 'M11 4 H21 L28 11 V21 L21 28 H11 L4 21 V11 Z M11 16 H21',
  mao: 'M7 26 L23 9 M20 6 L26 12 M4 28 H14',
};

/** Quanto o objetivo fica na tela no começo, em milissegundos. */
const LER = 6000;

/** No alto da tela: a etapa do momento, com o que fazer e quanto falta, ou só o objetivo, no começo. */
export class QuadroInstrucao {
  private readonly texto = el('strong');
  private readonly nota = el('span');
  private readonly passos = el('div', { class: 'passos' });
  private readonly icone = el('div', { class: 'icone' });
  readonly raiz = el('div', { class: 'instrucao', role: 'status' }, this.icone, el('div', {}, this.texto, this.nota, this.passos));
  private antes: Partial<Instrucao> = {};
  private ate = 0;

  /** A missão começou: conta o tempo de ler o objetivo e mostra a primeira etapa como novidade. */
  reiniciar(): void {
    this.antes = {};
    this.ate = performance.now() + LER;
  }

  /** Uma linha com o objetivo, que some depois de lida. */
  mostrarObjetivo(texto: string): void {
    this.raiz.classList.add('objetivoSo');
    this.raiz.classList.toggle('lida', performance.now() > this.ate);
    if (this.antes.texto === texto) return;
    this.antes = { texto };
    this.texto.textContent = texto;
  }

  mostrar(i: Instrucao, certo: boolean): void {
    const a = this.antes;
    this.raiz.classList.remove('objetivoSo', 'lida');
    if (a.texto !== i.texto) this.texto.textContent = i.texto;
    if (a.nota !== i.nota) this.nota.textContent = i.nota;
    if (a.icone !== i.icone) this.icone.replaceChildren(svg('0 0 32 32', traco(DESENHO[i.icone])));
    if (a.total !== i.total) this.passos.replaceChildren(...Array.from({ length: i.total }, () => el('i')));
    if (a.etapa !== i.etapa || a.total !== i.total) {
      [...this.passos.children].forEach((p, k) => (p.className = k + 1 < i.etapa ? 'feito' : k + 1 === i.etapa ? 'agora' : ''));
      this.raiz.classList.remove('nova');
      // reinicia a animação de entrada a cada etapa
      void this.raiz.offsetWidth;
      this.raiz.classList.add('nova');
    }
    this.raiz.classList.toggle('bom', certo);
    this.antes = i;
  }
}
