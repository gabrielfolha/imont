import './posto.css';
import { type Pedido, LIBRAS, MURCHO, VALORES, custo } from '../jogo/posto';
import type { Pressoes } from '../jogo/posses';
import { botao, el, svg } from './dom';

export const dinheiro = (v: number): string => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const litros = (v: number): string => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} L`;

const PASSOS: Record<string, 1 | -1> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
const NOMES = ['dianteiro esquerdo', 'dianteiro direito', 'traseiro esquerdo', 'traseiro direito'] as const;

/** Uma saída para quem ficou sem gasolina. */
export interface Saida {
  nome: string;
  detalhe: string;
  fazer(): void;
}

/** O que se faz parado ao lado do carro: a bomba, o calibrador e a pane seca. O jogo espera atrás. */
export class PainelPosto {
  readonly raiz = el('div', { class: 'cobertura', hidden: '' });
  private readonly fala = el('p', { class: 'falaPosto', role: 'status' });
  private readonly bolso = el('footer');
  private readonly valor = el('b');
  private readonly quanto = el('b');
  private readonly nivel = el('i');
  private botoes: HTMLButtonElement[] = [];
  private gatilho: HTMLButtonElement | null = null;
  private pneus: { raiz: HTMLElement; libras: HTMLElement }[] = [];

  constructor(private readonly aoFechar: () => void) {
    this.raiz.addEventListener('keydown', (e) => this.mover(e));
    this.raiz.addEventListener('click', (e) => e.target === this.raiz && this.aoFechar());
  }

  get aberto(): boolean {
    return !this.raiz.hidden;
  }

  fechar(): void {
    this.raiz.hidden = true;
    this.gatilho = null;
  }

  private abrir(nome: string, sub: string, ...meio: (Node | string)[]): void {
    this.raiz.replaceChildren(el('section', { class: 'posto', role: 'dialog', 'aria-label': nome },
      el('header', {}, el('div', {}, el('h2', {}, nome), el('p', {}, sub)), botao('Voltar', this.aoFechar, 'botao leve')),
      ...meio));
    this.raiz.hidden = false;
  }

  dizer(texto: string): void {
    this.fala.textContent = `“${texto}”`;
  }

  /** O visor da bomba e a régua do tanque. */
  mostrarBomba(posto: number, nivel: number): void {
    this.valor.textContent = dinheiro(custo(posto));
    this.quanto.textContent = litros(posto);
    this.nivel.style.setProperty('--nivel', nivel.toFixed(3));
  }

  mostrarBolso(reais: number): void {
    this.bolso.textContent = reais >= 0 ? `No bolso: ${dinheiro(reais)}` : `Pendurado no caderninho: ${dinheiro(-reais)}`;
  }

  bomba(aoPedir: (p: Pedido) => void, aoSoltar: () => void): void {
    this.botoes = [...VALORES.map((v) => botao(`R$ ${v}`, () => aoPedir(v))), botao('Completar', () => aoPedir('completar'))];
    this.gatilho = botao('Soltar o gatilho', aoSoltar, 'botao leve');
    this.abrir('Bomba de gasolina', 'O frentista já está com a mangueira na mão.', this.fala,
      el('div', { class: 'visorBomba' }, el('div', {}, el('small', {}, 'a pagar'), this.valor), el('div', {}, el('small', {}, 'entrou'), this.quanto)),
      el('div', { class: 'reguaTanque', 'aria-hidden': 'true' }, el('span', {}, 'R'), this.nivel, el('span', {}, 'C')),
      el('div', { class: 'fila' }, ...this.botoes, this.gatilho), this.bolso);
    this.ocupar(false);
  }

  /** Enquanto enche ou sopra, só dá para esperar ou soltar. `cabe`: há o que comprar. */
  ocupar(sim: boolean, cabe = true): void {
    const { gatilho } = this;
    for (const b of this.botoes) b.disabled = sim || !cabe;
    if (gatilho) gatilho.hidden = !sim;
    if (sim) gatilho?.focus();
    else (this.botoes.find((b) => !b.disabled) ?? this.raiz.querySelector<HTMLElement>('.botao.leve'))?.focus();
  }

  calibrador(certa: readonly [number, number], aoCalibrar: (alvo: [number, number]) => void): void {
    const alvo: [number, number] = [...certa];
    this.pneus = NOMES.map((nome) => {
      const libras = el('b');
      return { libras, raiz: el('div', { class: 'umPneu', role: 'img', 'aria-label': nome }, libras, el('small', {}, 'lb')) };
    });
    const escolha = (i: 0 | 1, nome: string) => {
      const n = el('b', { 'aria-live': 'polite' }, String(alvo[i]));
      const somar = (d: number) => () => void (n.textContent = String((alvo[i] = Math.min(LIBRAS.max, Math.max(LIBRAS.min, alvo[i] + d)))));
      const [menos, mais] = [botao('−', somar(-1), 'botao leve'), botao('+', somar(1), 'botao leve')];
      menos.setAttribute('aria-label', `${nome}: menos uma libra`);
      mais.setAttribute('aria-label', `${nome}: mais uma libra`);
      this.botoes.push(menos, mais);
      return el('div', { class: 'escolhaLibras' }, el('span', {}, nome, el('small', {}, `certo: ${certa[i]}`)), menos, n, mais);
    };
    this.botoes = [];
    const encher = botao('Calibrar', () => aoCalibrar([...alvo]));
    const escolhas = el('div', { class: 'escolhas' }, escolha(0, 'Da frente'), escolha(1, 'De trás'), encher);
    this.botoes.unshift(encher);
    this.gatilho = null;
    const [de, dd, te, td] = this.pneus.map((p) => p.raiz) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    const carro = svg('0 0 60 120',
      ['rect', { x: '4', y: '3', width: '52', height: '114', rx: '17', fill: 'rgba(255,255,255,0.1)', stroke: 'currentColor', 'stroke-width': '1.6' }],
      ['path', { d: 'M11 41 Q30 31 49 41 L45 53 Q30 48 15 53 Z M15 91 Q30 95 45 91 L48 101 Q30 107 12 101 Z', fill: 'currentColor', opacity: '0.42' }],
    );
    this.abrir('Calibrador', 'Escolha as libras; ele sopra um pneu de cada vez.', this.fala,
      el('div', { class: 'calibrador' }, el('div', { class: 'quatroPneus' }, de, carro, dd, te, td), escolhas));
    this.ocupar(false);
  }

  /** As libras de agora em cada pneu. `enchendo`: qual está com a mangueira. */
  mostrarPneus(pressao: Pressoes, certa: Pressoes): void {
    this.pneus.forEach(({ raiz, libras }, i) => {
      const r = pressao[i]! / certa[i]!;
      libras.textContent = String(Math.round(pressao[i]!));
      raiz.dataset.estado = r < MURCHO ? 'murcho' : r < 0.93 ? 'baixo' : r > 1.12 ? 'duro' : 'certo';
    });
  }

  pane(sub: string, saidas: readonly Saida[], reais: number): void {
    this.gatilho = null;
    this.botoes = saidas.map(({ nome, detalhe, fazer }) => {
      const b = botao(nome, fazer, 'saida');
      b.append(el('small', {}, detalhe));
      return b;
    });
    this.mostrarBolso(reais);
    this.abrir('Pane seca', sub, el('div', { class: 'saidas' }, ...this.botoes), this.bolso);
    this.ocupar(false);
  }

  /** As setas andam pelos botões; Enter escolhe. */
  private mover(e: KeyboardEvent): void {
    const passo = PASSOS[e.key];
    if (!passo) return;
    e.preventDefault();
    const todos = [...this.raiz.querySelectorAll<HTMLButtonElement>('button:not(:disabled):not([hidden])')];
    const aqui = todos.indexOf(document.activeElement as HTMLButtonElement);
    todos[(aqui + passo + todos.length) % todos.length]?.focus();
  }
}
