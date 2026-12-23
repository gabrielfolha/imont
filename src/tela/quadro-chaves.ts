import { pontas } from '../fisica/forma';
import type { CarroDoTurno } from '../jogo/turno/frota';
import { noAlto } from '../jogo/turno/lugar';
import type { Plantao } from '../jogo/turno/plantao';
import { ANDAR, LOTE, PORTA, PORTOES, RAMPA, SALAO } from '../lugares/restaurante/medidas';
import { VAGAS } from '../lugares/restaurante/vagas';
import { botao, el } from './dom';
import { chaveiro } from './painel-turno';

const SETAS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** O que cada planta mostra em Z: o térreo com um pedaço da rua, e o andar de cima. */
const ANDARES = [{ nome: 'Andar de cima', alto: true, z0: ANDAR.z0, z1: LOTE.z1 - 3.4 }, { nome: 'Térreo', alto: false, z0: -4.6, z1: LOTE.z1 }] as const;

interface Caixa { x: number; z: number; largura: number; fundo: number }
const entre = (x0: number, x1: number, z0: number, z1: number): Caixa => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, largura: x1 - x0, fundo: z1 - z0 });

/**
 * O quadro de chaves é a planta do estacionamento vista de quem está na calçada, de frente para o prédio: cada chave
 * fica pendurada onde o carro está. Quem está na frente de quem se vê, sem ninguém explicar.
 */
export class QuadroDeChaves {
  readonly raiz = el('div', { class: 'cobertura', hidden: '' });
  private readonly detalhe = el('footer');
  private aoAlcance = false;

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
    this.aoAlcance = aoAlcance;
    const { cliente, pedido, resolvido } = this.plantao.turno;
    const texto = resolvido ? 'Ninguém esperando agora' : pedido.tipo === 'buscar' ? `${cliente.dono} quer este: ` : `${cliente.dono} deixou este: `;
    this.raiz.replaceChildren(el('section', { class: 'chaves', role: 'dialog', 'aria-label': 'Quadro de chaves' },
      el('header', {}, el('h2', {}, 'Chaves'), el('p', {}, texto, !resolvido && chaveiro(cliente)), botao('Voltar', this.aoFechar, 'botao leve')),
      ...ANDARES.map((a) => this.planta(a)),
      this.detalhe,
    ));
    this.raiz.hidden = false;
    this.detalhe.replaceChildren();
    (this.raiz.querySelector<HTMLElement>(`[data-carro='${cliente.id}']`) ?? this.raiz.querySelector<HTMLElement>('.chave'))?.focus();
  }

  fechar(): void {
    this.raiz.hidden = true;
  }

  private planta({ nome, alto, z0, z1 }: (typeof ANDARES)[number]): HTMLElement {
    const { turno } = this.plantao;
    const por = (e: HTMLElement, c: Caixa): HTMLElement => {
      e.style.cssText += `; left: ${(((LOTE.x1 - c.x - c.largura / 2) / (LOTE.x1 - LOTE.x0)) * 100).toFixed(2)}%; width: ${((c.largura / (LOTE.x1 - LOTE.x0)) * 100).toFixed(2)}%; top: calc(${(z1 - c.z - c.fundo / 2).toFixed(2)} * var(--m)); height: calc(${c.fundo.toFixed(2)} * var(--m))`;
      return e;
    };
    const parte = (classe: string, texto: string, c: Caixa) => por(el('div', { class: classe }, texto), c);
    const aqui = turno.carros.filter((c) => c.pose && noAlto(c.pose.y) === alto && c.pose.z > z0 && Math.abs(c.pose.x) < LOTE.x1);
    const ocupadas = new Set(aqui.map((c) => turno.onde(c)));
    const vagas = VAGAS.filter((v) => noAlto(v.vaga.y) === alto && !ocupadas.has(v.id)).map(({ id, vaga }) => {
      const deLado = Math.abs(Math.sin(vaga.rumo)) > 0.7;
      return parte('gancho', id, { x: vaga.x, z: vaga.z, largura: deLado ? vaga.comprimento : vaga.largura, fundo: deLado ? vaga.largura : vaga.comprimento });
    });
    const lugar = alto ? [parte('rampa', '', entre(RAMPA.x1, RAMPA.boca, z1 - 0.7, z1))] : [
      parte('salao', 'Panela Torta', entre(SALAO.x0, SALAO.x1, SALAO.z0, SALAO.z1)),
      parte('rampa', 'Rampa', entre(RAMPA.x1, RAMPA.boca, RAMPA.z0, RAMPA.z1)),
      parte('ruaDaPlanta', '', entre(LOTE.x0, LOTE.x1, z0, 0)),
      parte('portao', 'Entrada', entre(PORTOES.entrada.x0, PORTOES.entrada.x1, -1.6, 0)), parte('portao', 'Saída', entre(PORTOES.saida.x0, PORTOES.saida.x1, -1.6, 0)),
      parte('portao', 'Porta', entre(PORTA.x - 1.6, PORTA.x + 1.6, -1.6, 0)),
    ];
    return el('section', {}, el('h3', {}, nome),
      el('div', { class: 'planta', style: `height: calc(${(z1 - z0).toFixed(2)} * var(--m))` }, ...lugar, ...vagas, ...aqui.map((c) => por(this.chave(c), emCima(c)))));
  }

  private chave(c: CarroDoTurno): HTMLElement {
    const { turno } = this.plantao;
    const onde = turno.onde(c);
    const deitada = Math.abs(Math.sin(c.pose!.rumo)) > 0.7;
    const b = el('button', { type: 'button', class: deitada ? 'chave deitada' : 'chave', 'data-carro': c.id, style: `--cor: ${c.cor.cor}`, 'aria-label': `${onde}: ${c.ficha.nome} ${c.cor.nome}, ${c.dono}` },
      el('b', {}, /^\d+$/.test(onde) ? onde : ''), chaveiro(c));
    const { chaveCom } = this.plantao;
    b.classList.toggle('pedida', c === turno.cliente && !turno.resolvido);
    b.classList.toggle('fora', chaveCom(c) !== 'quadro');
    b.addEventListener('focus', () => this.contar(c));
    b.addEventListener('pointerenter', () => b.focus());
    b.addEventListener('click', () => this.aoAlcance && chaveCom(c) === 'quadro' && this.aoPegar(c.id));
    return b;
  }

  /** Embaixo do quadro: de quem é a chave em foco. */
  private contar(c: CarroDoTurno): void {
    const { turno, chaveCom } = this.plantao;
    const onde = turno.onde(c);
    const com = chaveCom(c);
    const chave = com === 'voce' ? ['A chave está com você'] : com === 'dono' ? [`A chave está com ${c.dono}`]
      : this.aoAlcance ? [el('kbd', {}, 'Enter'), ' pegar esta chave'] : ['As chaves ficam na parede, ao lado da porta'];
    const lugar = /^\d+$/.test(onde) ? `vaga ${onde}` : onde === 'rua' ? 'na rua' : onde;
    this.detalhe.replaceChildren(chaveiro(c), el('b', {}, c.dono), `${c.ficha.nome} ${c.cor.nome}, ${lugar}`, el('span', { class: 'teclas' }, ...chave));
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
    for (const o of this.raiz.querySelectorAll<HTMLElement>('.chave')) {
      const [a, b] = meio(o);
      const [frente, lado] = [(a - x) * seta[0] + (b - y) * seta[1], Math.abs((a - x) * seta[1] + (b - y) * seta[0])];
      if (frente > 4 && frente + lado * 3 < menor) [melhor, menor] = [o, frente + lado * 3];
    }
    melhor?.focus();
  }
}

/** O carro visto de cima, reto: na planta ninguém fica torto. */
function emCima({ ficha, pose }: CarroDoTurno): Caixa {
  const { x, z, rumo } = pose!;
  const { frente, traseira } = pontas(ficha);
  const d = (frente + traseira) / 2;
  const deLado = Math.abs(Math.sin(rumo)) > 0.7;
  // um pouco maior que o carro, para caber a etiqueta
  const [comprimento, largura] = [Math.max(4.6, ficha.comprimento), 2.24];
  return { x: x + Math.sin(rumo) * d, z: z + Math.cos(rumo) * d, largura: deLado ? comprimento : largura, fundo: deLado ? largura : comprimento };
}
