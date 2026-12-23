import { type PerspectiveCamera, Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';
import { el, svg } from './dom';

/** Alguém com alguma coisa em cima da cabeça. */
export interface Falante {
  /** Alto da cabeça, no mundo. */
  onde: V3;
  texto: string | null;
  bravo: boolean;
  /** Zonza: estrelinhas rodando. */
  zonza: boolean;
  /** De 1 a 0: quanto falta para perder a paciência. */
  paciencia?: number | null;
}

const ESTRELA = 'M12 1.8 L14.9 8.6 L22.2 9.2 L16.6 14 L18.3 21.2 L12 17.3 L5.7 21.2 L7.4 14 L1.8 9.2 L9.1 8.6 Z';
/** Daqui para lá não dá para ler. */
const LONGE = 34;
/** Gente perto da câmera tem a cabeça no alto da tela: o balão desce até aqui, em pixels, para caber abaixo dos avisos. */
const TOPO = 132;

class Balao {
  private readonly texto = el('span');
  private readonly estrelas = el('div', { class: 'estrelas' }, ...[0, 1, 2].map((i) => el('i', { style: `--n:${i}` }, svg('0 0 24 24', ['path', { d: ESTRELA, fill: 'currentColor' }]))));
  private readonly relogio = el('div', { class: 'paciencia' });
  readonly raiz = el('div', { class: 'balao', hidden: '' }, this.texto, this.estrelas, this.relogio);
  private escrito: string | null = '';

  mostrar(f: Falante, x: number, y: number, escala: number): void {
    if (f.texto !== this.escrito) {
      this.escrito = f.texto;
      this.texto.hidden = !f.texto;
      if (f.texto) this.texto.textContent = f.texto;
    }
    this.estrelas.hidden = !f.zonza;
    const p = f.paciencia ?? null;
    this.relogio.hidden = p === null || f.zonza;
    if (p !== null) {
      this.relogio.style.setProperty('--p', p.toFixed(3));
      this.relogio.classList.toggle('acabando', p < 0.3);
    }
    this.raiz.classList.toggle('espera', p !== null);
    this.raiz.classList.toggle('bravo', f.bravo);
    this.raiz.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${escala.toFixed(3)})`;
    this.raiz.hidden = false;
  }
}

/** Balões de fala e estrelinhas por cima de quem está na rua. */
export class Baloes {
  readonly raiz = el('div', { class: 'baloes', 'aria-hidden': 'true' });
  private readonly todos: Balao[] = [];
  private readonly p = new Vector3();

  atualizar(falantes: readonly Falante[], camera: PerspectiveCamera, largura: number, altura: number): void {
    let n = 0;
    for (const f of falantes) {
      this.p.set(...f.onde);
      const longe = this.p.distanceTo(camera.position);
      if (longe > LONGE) continue;
      this.p.project(camera);
      if (this.p.z > 1 || Math.abs(this.p.x) > 1.05 || Math.abs(this.p.y) > 1.1) continue;
      let b = this.todos[n];
      if (!b) {
        this.todos.push((b = new Balao()));
        this.raiz.append(b.raiz);
      }
      n++;
      b.mostrar(f, ((this.p.x + 1) / 2) * largura, Math.max(TOPO, ((1 - this.p.y) / 2) * altura), Math.max(0.62, Math.min(1.1, 9 / longe)));
    }
    for (; n < this.todos.length; n++) this.todos[n]!.raiz.hidden = true;
  }
}
