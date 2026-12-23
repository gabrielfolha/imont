import type { CarroDoTurno } from '../jogo/turno/frota';
import type { Plantao } from '../jogo/turno/plantao';
import { porExtenso } from '../jogo/turno/rotulo';
import type { Pedido, Turno } from '../jogo/turno/turno';
import { CONTA } from '../jogo/turno/visita';
import { el, tinta } from './dom';

export const reais = (n: number): string => `R$ ${n}`;

/** O chaveiro de um carro: a cor dele e a placa, como na etiqueta da chave. */
export const chaveiro = (c: CarroDoTurno): HTMLElement => el('span', { class: 'chaveiro', style: `--cor: ${c.cor.cor}` }, el('i'), c.placa);

/** Quem está de pé na porta, pela paciência que ainda tem. */
const humorDe = (p: number): string => (p === 1 ? 'Esperando sem pressa' : p > 0.6 ? 'Esperando' : p > 0.25 ? 'Olhando o relógio' : p > 0 ? 'Suspirando alto' : 'Contando para todo mundo');

/** O pedido numa frase. */
function emPalavras({ tipo, visita: { dono, fase } }: Pedido): string {
  if (tipo === 'guardar') return `Guardar o carro de ${dono}`;
  return fase === 'conta' ? `${dono} pediu a conta` : `${dono} quer o carro na porta`;
}

/** O que o cliente está fazendo, ou o que disse. */
function detalhe({ tipo, visita: v }: Pedido): string {
  if (tipo === 'guardar') return 'Está na faixa de entrega. Escolha a vaga.';
  return v.fase === 'conta' ? `Na porta em ${Math.max(5, Math.ceil((CONTA - v.ha) / 5) * 5)} s` : `"${v.jantar.pede}"`;
}

/** Os outros que precisam de alguma coisa e, se não há nenhum, como anda a noite. */
function outros(t: Turno): string {
  const resto = t.pedidos.filter((p) => p.visita !== t.pedido?.visita);
  if (!resto.length) return t.pedido ? t.movimento : '';
  return `Também: ${resto.map(({ tipo, visita: { dono, fase } }) => `${dono} (${tipo === 'guardar' ? 'na faixa' : fase === 'conta' ? 'na conta' : 'na porta'})`).join(', ')}`;
}

/** No canto da tela: do que cuidar agora, quem está na frente do carro, a paciência de quem espera, quem vem depois e quanto já entrou no bolso. */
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
    const { pedido } = t;
    const naPorta = pedido?.visita.fase === 'naPorta';
    const p = pedido ? t.paciencia(pedido.visita) : 1;
    const naFrente = presos.map((c) => rotulo(c));
    const titulo = pedido ? emPalavras(pedido) : 'Tudo em ordem';
    const quem = pedido ? detalhe(pedido) : t.movimento || 'Ninguém precisa de nada agora';
    const depois = outros(t);
    const agora = [...naFrente.map(porExtenso), t.escala.id, pedido?.visita.id, titulo, quem, Math.round(p * 100), t.ganho, depois].join('|');
    if (agora === this.antes) return;
    this.antes = agora;
    this.titulo.textContent = titulo;
    this.quem.textContent = quem;
    this.chave.replaceChildren(...(pedido ? [chaveiro(pedido.visita.carro)] : []));
    this.presos.replaceChildren(...naFrente.map((r) => el('p', { class: 'prende' }, tinta(r.cor), el('span', {}, 'Na frente dele: ', el('b', {}, porExtenso(r))))));
    this.espera.hidden = !naPorta;
    this.barra.style.setProperty('--resta', p.toFixed(2));
    this.barra.dataset.humor = p > 0.6 ? 'bom' : p > 0.25 ? 'medio' : 'ruim';
    this.humor.textContent = humorDe(p);
    this.bolso.textContent = reais(t.ganho);
    this.depois.textContent = depois;
  }

  /** O dinheiro sai do meio da tela, onde está o cliente, e cai no bolso. */
  receber(valor: number): void {
    const nota = el('i', { class: 'entrou' }, `+ ${reais(valor)}`);
    this.caixa.append(nota);
    setTimeout(() => nota.remove(), 1600);
  }
}
