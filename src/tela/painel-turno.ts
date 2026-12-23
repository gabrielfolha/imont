import type { Plantao } from '../jogo/turno/plantao';
import { porExtenso } from '../jogo/turno/rotulo';
import { el, tinta } from './dom';

export const reais = (n: number): string => `R$ ${n}`;

/** No canto da tela: o que o cliente quer, quem está na frente do carro dele, quanta paciência ainda tem e quanto já entrou no bolso. */
export class PainelTurno {
  private readonly titulo = el('h2');
  private readonly quem = el('p');
  /** Quem não deixa o carro pedido sair. */
  private readonly presos = el('div');
  private readonly barra = el('i');
  private readonly humor = el('small');
  private readonly bolso = el('b');
  private readonly depois = el('p', { class: 'depois' });
  readonly raiz = el('div', { class: 'missao turno' },
    this.titulo, this.quem, this.presos,
    el('div', { class: 'paciencia' }, this.barra), this.humor,
    el('div', { class: 'numeros' }, el('span', {}, 'Gorjetas ', this.bolso), el('span', {}, el('kbd', {}, 'B'), ' chaves')),
    this.depois);
  private antes = '';

  atualizar({ turno: t, presos, rotulo }: Pick<Plantao, 'turno' | 'presos' | 'rotulo'>): void {
    const p = t.paciencia;
    const naFrente = presos.map((c) => rotulo(c));
    const agora = [...naFrente.map(porExtenso), t.escala.id, t.pedido.carro, t.resolvido, Math.round(p * 100), t.ganho, t.resumo, t.depois].join('|');
    if (agora === this.antes) return;
    this.antes = agora;
    this.titulo.textContent = t.pedido.tipo === 'guardar' ? 'Guardar no estacionamento' : 'Trazer até a porta';
    this.quem.textContent = t.resumo;
    this.presos.replaceChildren(...naFrente.map((r) => el('p', { class: 'prende' }, tinta(r.cor), el('span', {}, 'Na frente dele: ', el('b', {}, porExtenso(r))))));
    this.barra.style.setProperty('--resta', p.toFixed(2));
    this.barra.dataset.humor = p > 0.6 ? 'bom' : p > 0.25 ? 'medio' : 'ruim';
    this.humor.textContent = p === 1 ? 'Cliente tranquilo' : p > 0.6 ? 'Cliente esperando' : p > 0.25 ? 'Cliente olhando o relógio' : p > 0 ? 'Cliente suspirando alto' : 'Cliente contando para todo mundo';
    this.bolso.textContent = reais(t.ganho);
    this.depois.textContent = t.depois ? `Depois: ${t.depois}` : '';
  }
}
