import type { CarroDoTurno } from '../jogo/turno/frota';
import type { Plantao } from '../jogo/turno/plantao';
import { VAGAS } from '../lugares/restaurante/vagas';
import { botao, el } from './dom';

const SETAS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Quadro de chaves: um gancho por vaga, com a chave de quem está nela. Gancho vazio é vaga vazia. */
export class QuadroDeChaves {
  readonly raiz = el('div', { class: 'cobertura', hidden: '' });

  constructor(private readonly plantao: Plantao, private readonly aoPegar: (id: string) => void, private readonly aoFechar: () => void) {
    this.raiz.addEventListener('keydown', (e) => this.mover(e));
    // clicar fora do quadro volta para a rua
    this.raiz.addEventListener('click', (e) => e.target === this.raiz && this.aoFechar());
  }

  get aberto(): boolean {
    return !this.raiz.hidden;
  }

  /** `aoAlcance`: ele está ao lado do quadro e pode pegar uma chave. De longe, só lê onde está cada carro. */
  abrir(aoAlcance: boolean): void {
    const { turno } = this.plantao;
    const { pedido, cliente } = turno;
    const nos = new Map(turno.carros.filter((c) => c.pose).map((c) => [turno.onde(c), c]));
    const andar = (nome: string, alto: boolean) => el('section', {}, el('h3', {}, nome), el('div', { class: 'ganchos' },
      ...VAGAS.filter((v) => ((v.vaga.y ?? 0) > 1) === alto).map((v) => this.gancho(v.id, nos.get(v.id), aoAlcance))));
    const soltos = turno.carros.filter((c) => c.pose && !/^\d+$/.test(turno.onde(c)));
    this.raiz.replaceChildren(el('section', { class: 'chaves', role: 'dialog', 'aria-label': 'Quadro de chaves' },
      el('header', {},
        el('div', {}, el('h2', {}, 'Quadro de chaves'), el('p', {}, el('b', {}, pedido.tipo === 'guardar' ? 'Guardar: ' : 'Trazer até a porta: '), turno.resumo)),
        botao('Voltar', this.aoFechar, 'botao leve')),
      andar('Térreo', false),
      andar('Andar de cima', true),
      soltos.length > 0 && el('section', {}, el('h3', {}, 'Fora de vaga'), el('div', { class: 'ganchos' }, ...soltos.map((c) => this.gancho(turno.onde(c), c, aoAlcance)))),
      el('footer', {}, aoAlcance ? 'Pegue uma chave: clique, ou setas e Enter. Gancho vazio é vaga livre.' : 'As chaves ficam na parede, ao lado da porta do restaurante. Gancho vazio é vaga livre.'),
    ));
    this.raiz.hidden = false;
    const primeira = this.raiz.querySelector<HTMLElement>(`[data-carro='${cliente.id}']:not(:disabled)`) ?? this.raiz.querySelector<HTMLElement>('.chave:not(:disabled)');
    (primeira ?? this.raiz.querySelector<HTMLElement>('.botao'))?.focus();
  }

  fechar(): void {
    this.raiz.hidden = true;
  }

  private gancho(lugar: string, c: CarroDoTurno | undefined, aoAlcance: boolean): HTMLElement {
    const numero = el('b', {}, lugar);
    if (!c) return el('div', { class: 'chave vazia' }, numero);
    const b = el('button', { type: 'button', class: 'chave', 'data-carro': c.id, style: `--cor: ${c.cor.cor}`, 'aria-label': `${lugar}: ${c.ficha.nome} ${c.cor.nome}, ${c.dono}` },
      numero, el('i'), el('span', {}, c.ficha.nome), el('small', {}, c.dono));
    const { turno, naMao } = this.plantao;
    b.classList.toggle('pedida', c === turno.cliente && !turno.resolvido);
    b.classList.toggle('minha', naMao.has(c));
    b.disabled = !aoAlcance || naMao.has(c);
    b.addEventListener('click', () => this.aoPegar(c.id));
    return b;
  }

  /** As setas andam pelo quadro como os olhos: para a chave mais perto daquele lado. */
  private mover(e: KeyboardEvent): void {
    const seta = SETAS[e.key];
    const de = document.activeElement;
    if (!seta || !(de instanceof HTMLElement)) return;
    e.preventDefault();
    const meio = (o: Element) => { const r = o.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as const; };
    const [x, y] = meio(de);
    let [melhor, menor] = [null as HTMLElement | null, Infinity];
    for (const o of this.raiz.querySelectorAll<HTMLElement>('.chave:not(.vazia):not(:disabled)')) {
      const [a, b] = meio(o);
      const [frente, lado] = [(a - x) * seta[0] + (b - y) * seta[1], Math.abs((a - x) * seta[1] + (b - y) * seta[0])];
      if (frente > 4 && frente + lado * 3 < menor) [melhor, menor] = [o, frente + lado * 3];
    }
    melhor?.focus();
  }
}
