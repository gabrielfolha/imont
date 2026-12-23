import type { CarroDoTurno } from '../jogo/turno/frota';
import type { Plantao } from '../jogo/turno/plantao';
import { porExtenso } from '../jogo/turno/rotulo';
import { el, tinta } from './dom';

export const reais = (n: number): string => `R$ ${n}`;

/** O chaveiro de um carro: a cor dele e a placa, como na etiqueta da chave. */
export const chaveiro = (c: CarroDoTurno): HTMLElement => el('span', { class: 'chaveiro', style: `--cor: ${c.cor.cor}` }, el('i'), c.placa);

/** No canto da tela: de quem é a vez, quem está na frente do carro dele, quanta paciência ainda tem e quanto já entrou no bolso. */
export class PainelTurno {
  private readonly titulo = el('h2');
  private readonly quem = el('p');
  private readonly chave = el('div');
  /** Quem não deixa o carro pedido sair. */
  private readonly presos = el('div');
  private readonly barra = el('i');
  private readonly humor = el('small');
  private readonly espera = el('div', { class: 'espera' }, el('div', { class: 'animo' }, this.barra), this.humor);
  private readonly bolso = el('b');
  private readonly caixa = el('span', { class: 'bolso' }, 'Gorjetas ', this.bolso);
  private readonly depois = el('p', { class: 'depois' });
  readonly raiz = el('div', { class: 'missao turno' },
    this.titulo, this.quem, this.chave, this.presos, this.espera,
    el('div', { class: 'numeros' }, this.caixa, el('span', {}, el('kbd', {}, 'B'), ' chaves')),
    this.depois);
  private antes = '';

  atualizar({ turno: t, presos, rotulo }: Pick<Plantao, 'turno' | 'presos' | 'rotulo'>): void {
    const p = t.paciencia;
    const naFrente = presos.map((c) => rotulo(c));
    const agora = [...naFrente.map(porExtenso), t.escala.id, t.pedido.carro, t.pedido.tipo, t.resolvido, Math.round(p * 100), t.ganho, t.resumo, t.depois].join('|');
    if (agora === this.antes) return;
    this.antes = agora;
    const guardar = t.pedido.tipo === 'guardar';
    this.titulo.textContent = guardar ? `Guardar o carro de ${t.cliente.dono}` : `${t.cliente.dono} quer o carro na porta`;
    this.quem.textContent = t.resumo;
    this.chave.replaceChildren(chaveiro(t.cliente));
    this.presos.replaceChildren(...naFrente.map((r) => el('p', { class: 'prende' }, tinta(r.cor), el('span', {}, 'Na frente dele: ', el('b', {}, porExtenso(r))))));
    this.espera.hidden = guardar;
    this.barra.style.setProperty('--resta', p.toFixed(2));
    this.barra.dataset.humor = p > 0.6 ? 'bom' : p > 0.25 ? 'medio' : 'ruim';
    this.humor.textContent = p === 1 ? 'Esperando sem pressa' : p > 0.6 ? 'Esperando' : p > 0.25 ? 'Olhando o relógio' : p > 0 ? 'Suspirando alto' : 'Contando para todo mundo';
    this.bolso.textContent = reais(t.ganho);
    this.depois.textContent = t.depois ? `Depois: ${t.depois}` : '';
  }

  /** O dinheiro sai do meio da tela, onde está o cliente, e cai no bolso. */
  receber(valor: number): void {
    const nota = el('i', { class: 'entrou' }, `+ ${reais(valor)}`);
    this.caixa.append(nota);
    setTimeout(() => nota.remove(), 1600);
  }
}
