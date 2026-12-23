import { el } from './dom';
import { reais } from './painel-turno';

/** O que a tela mostra do dia. Quem cuida do dia preenche; aqui só se desenha. */
export interface Dia {
  /** O primeiro é 1. */
  numero: number;
  /** Por extenso: 'sexta'. */
  semana: string;
  /** Minutos desde a meia-noite. */
  minutos: number;
  dinheiro: number;
}

export const hora = (minutos: number): string => `${Math.floor(minutos / 60) % 24}:${String(Math.floor(minutos % 60)).padStart(2, '0')}`;

/** Hora e dinheiro, em cima do mapa pequeno. */
export class RelogioDoDia {
  private readonly quando = el('span');
  private readonly bolso = el('b');
  readonly raiz = el('div', { class: 'relogioDia', hidden: '' }, this.quando, this.bolso);
  private antes = '';

  mostrar(d: Dia | null): void {
    this.raiz.hidden = !d;
    if (!d) return;
    const agora = `${d.semana}, ${hora(d.minutos)}|${reais(d.dinheiro)}`;
    if (agora === this.antes) return;
    this.antes = agora;
    [this.quando.textContent, this.bolso.textContent] = agora.split('|') as [string, string];
  }
}
