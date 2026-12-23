import { el, svg } from '../../tela/dom';
import type { PerguntaAberta } from '../caderno';
import { ELENCO } from '../elenco';
import type { Fim } from '../motor';
import { CAPACIDADE, RESERVA } from '../tanque';

export const corDe = (id: string): string => ELENCO[id]?.cor ?? '#9aa3a8';
export const rosto = (id: string, nome: string): HTMLElement => el('i', { class: 'rosto', style: `background:${corDe(id)}`, 'aria-hidden': 'true' }, nome.replace(/^(Seu|Dona?|Doutora?|Tio|Tia|Vó) /, '')[0]!.toUpperCase());

/** Quanto tempo uma frase fica na tela: dá para ler com calma, sem pressa de sumir. */
const leitura = (texto: string): number => Math.min(9, 2.2 + texto.length * 0.055);

/** O que as pessoas falam ali do lado, em legenda. Uma frase de cada vez, na ordem. */
export class Legenda {
  private readonly nome = el('b');
  private readonly texto = el('span');
  readonly raiz = el('p', { class: 'legenda', role: 'status' }, this.nome, this.texto);
  private readonly fila: { quem: string; nome: string; texto: string }[] = [];
  private falta = 0;

  dizer(quem: string, nome: string, texto: string): void {
    // conversa que ficou para trás não segura a de agora
    if (this.fila.length > 2) this.fila.shift();
    this.fila.push({ quem, nome, texto });
    if (this.falta > 1.6) this.falta = 1.6;
  }

  passo(dt: number): void {
    if ((this.falta -= dt) > 0) return;
    const f = this.fila.shift();
    this.raiz.classList.toggle('visivel', !!f);
    if (!f) return;
    this.nome.textContent = f.nome;
    this.nome.style.color = corDe(f.quem);
    this.texto.textContent = f.texto;
    this.falta = this.fila.length ? Math.min(3.2, leitura(f.texto)) : leitura(f.texto);
  }
}

/** Mensagem que chega com o celular no bolso, a pergunta que espera resposta e o cartão de quando a missão acaba. */
export class Bilhete {
  readonly raiz = el('div', { class: 'bilhetes', role: 'status' });
  private readonly recados: { e: HTMLElement; falta: number }[] = [];
  private pergunta: { e: HTMLElement; q: PerguntaAberta; prazo: HTMLElement; total: number } | null = null;
  private final: { e: HTMLElement; falta: number } | null = null;

  chegou(de: string, nome: string, texto: string): void {
    const e = el('div', { class: 'bilhete' }, rosto(de, nome), el('div', {}, el('b', {}, nome), el('p', {}, texto)), el('kbd', {}, 'Tab'));
    this.recados.push({ e, falta: leitura(texto) + 1.5 });
    if (this.recados.length > 2) this.recados.shift()!.e.remove();
    this.raiz.append(e);
  }

  /** A pergunta fica até ser respondida; as teclas 1 a 3 respondem sem tirar o celular do bolso. */
  perguntar(q: PerguntaAberta | null, nome: string, responder: (id: string) => void): void {
    this.pergunta?.e.remove();
    this.pergunta = null;
    if (!q) return;
    const prazo = el('u', { class: 'prazo', ...(q.falta === null && { hidden: '' }) });
    const e = el('div', { class: 'bilhete pergunta' }, rosto(q.de, nome), el('div', {}, el('b', {}, nome), el('p', {}, q.texto), respostas(q, responder), prazo));
    this.pergunta = { e, q, prazo, total: q.falta ?? 1 };
    this.raiz.append(e);
  }

  acabou(f: Fim): void {
    this.cartao(f.final.titulo, f.texto, f.final.nota, f.saldo);
  }

  /** O cartão do fim de uma missão ou do turno: de 0 a 3 na nota e o dinheiro que ficou. */
  cartao(titulo: string, texto: string, nota: number, saldo: number): void {
    this.final?.e.remove();
    const pontos = el('span', { class: 'notas', role: 'img', 'aria-label': `Nota ${nota} de 3` }, ...[1, 2, 3].map((n) => el('i', n <= nota ? { class: 'cheia' } : {})));
    const e = el('div', { class: 'bilhete final' }, el('div', {}, el('b', {}, titulo), el('p', {}, texto), el('div', { class: 'conta' }, pontos, saldo ? el('span', { class: saldo > 0 ? 'entrou' : 'saiu' }, dinheiro(saldo, true)) : null)));
    this.final = { e, falta: 6 + leitura(texto) };
    this.raiz.prepend(e);
  }

  /** Com o celular aberto as mensagens estão nele. */
  passo(dt: number, aberto: boolean): void {
    for (const r of [...this.recados]) {
      if ((r.falta -= dt) > 0 && !aberto) continue;
      r.e.remove();
      this.recados.splice(this.recados.indexOf(r), 1);
    }
    if (this.pergunta) {
      const { e, q, prazo, total } = this.pergunta;
      e.hidden = aberto;
      prazo.style.transform = `scaleX(${Math.max(0, (q.falta ?? 0) / total).toFixed(3)})`;
    }
    if (this.final && (this.final.falta -= dt) <= 0) {
      this.final.e.remove();
      this.final = null;
    }
  }
}

/** Os botões de resposta de uma pergunta, com a tecla de cada um. */
export function respostas(q: PerguntaAberta, responder: (id: string) => void): HTMLElement {
  return el('div', { class: 'respostas' }, ...q.opcoes.map((o, i) => {
    const b = el('button', { type: 'button' }, el('kbd', {}, String(i + 1)), o.texto);
    b.addEventListener('click', () => responder(o.id));
    return b;
  }));
}

export const dinheiro = (v: number, comSinal = false): string => `${v < 0 ? '−' : comSinal ? '+' : ''}R$ ${Math.abs(Math.round(v))}`;

/** O dia da semana e a hora, no canto. */
export class Relogio {
  readonly raiz = el('div', { class: 'relogioDoDia' });
  private antes = '';

  mostrar(texto: string): void {
    if (texto !== this.antes) this.raiz.textContent = this.antes = texto;
  }
}

/** O ponteiro do combustível, enquanto o painel de cada carro não tem o dele. */
export class Ponteiro {
  private readonly barra = el('u');
  readonly raiz = el('div', { class: 'combustivel', role: 'img' }, svg('0 0 24 24', ['path', { d: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6.5 6.5h5v4h-5zM14 11h2a2 2 0 0 1 2 2v4a1.6 1.6 0 0 0 3.2 0V9l-3.2-3.2', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }]), el('span', {}, this.barra));
  private antes = -1;

  mostrar(litros: number): void {
    const v = Math.round((litros / CAPACIDADE) * 100);
    if (v === this.antes) return;
    this.antes = v;
    this.barra.style.width = `${v}%`;
    this.raiz.classList.toggle('reserva', litros < RESERVA);
    this.raiz.setAttribute('aria-label', litros < RESERVA ? 'Combustível na reserva' : `Combustível: ${v}%`);
  }
}
