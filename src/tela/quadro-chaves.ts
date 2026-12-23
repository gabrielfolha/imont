import './chaves.css';
import type { CarroDaRua } from '../fisica/frota';
import { pontas } from '../fisica/forma';
import type { CarroDoTurno } from '../jogo/turno/frota';
import { noAlto } from '../jogo/turno/lugar';
import type { Plantao } from '../jogo/turno/plantao';
import { type Rotulo, haQuanto, lugarEmPalavras, nomeDaVaga, porExtenso } from '../jogo/turno/rotulo';
import { CONTA, type Visita } from '../jogo/turno/visita';
import { ANDAR, LOTE, PORTA, PORTOES, RAMPA, SALAO } from '../lugares/restaurante/medidas';
import { VAGAS } from '../lugares/restaurante/vagas';
import { botao, el, tinta } from './dom';
import { contagem } from './painel-turno';

const SETAS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** O que cada planta mostra em Z: o térreo com um pedaço da rua, e o andar de cima. */
const ANDARES = [{ nome: 'Andar de cima', alto: true, z0: ANDAR.z0, z1: LOTE.z1 - 3.4 }, { nome: 'Térreo', alto: false, z0: -4.6, z1: LOTE.z1 }] as const;

/** O que ele disse ao largar o carro sobre quanto ia ficar. */
const PISTA = { rapido: ', disse que é rapidinho', demora: ', disse que vai longe' } as const;

/** O que cada cliente está fazendo, para quem olha o quadro se organizar. O que pede pressa vem primeiro. */
const MESAS: readonly { fase: Visita['fase']; diz: (v: Visita) => string; classe?: string }[] = [
  { fase: 'naPorta', diz: (v) => `esperando na porta ${haQuanto(v.ha)}`, classe: 'espera' },
  { fase: 'conta', diz: (v) => `pediu a conta: na porta em ${Math.max(5, Math.ceil((CONTA - v.ha) / 5) * 5)} s`, classe: 'conta' },
  { fase: 'chegando', diz: (v) => (v.naRua ? `esperando na rua ${haQuanto(v.naRua)}` : 'chegando agora'), classe: 'espera' },
  { fase: 'jantando', diz: (v) => `${v.guardado ? 'à mesa' : 'carro na faixa, à mesa'} ${haQuanto(v.aMesa)}${v.jantar.pista ? PISTA[v.jantar.pista] : ''}` },
];

interface Caixa { x: number; z: number; largura: number; fundo: number }
const entre = (x0: number, x1: number, z0: number, z1: number): Caixa => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, largura: x1 - x0, fundo: z1 - z0 });

/**
 * O quadro de chaves é a planta do estacionamento vista de quem está na calçada, de frente para o prédio: cada chave
 * fica pendurada onde o carro está, e a do carro pedido e as de quem o prende saltam aos olhos. É só para olhar:
 * escolher uma chave faz o marcador apontar para o carro dela.
 */
export class QuadroDeChaves {
  readonly raiz = el('div', { class: 'cobertura', hidden: '' });
  private readonly detalhe = el('footer');

  constructor(private readonly plantao: Plantao, private readonly aoProcurar: (id: string) => void, private readonly aoFechar: () => void) {
    this.raiz.addEventListener('keydown', (e) => this.mover(e));
    // clicar fora do quadro volta para a rua
    this.raiz.addEventListener('click', (e) => e.target === this.raiz && this.aoFechar());
  }

  get aberto(): boolean {
    return !this.raiz.hidden;
  }

  abrir(): void {
    const { cliente } = this.plantao.turno;
    this.raiz.replaceChildren(el('section', { class: 'chaves', role: 'dialog', 'aria-label': 'Quadro de chaves' },
      el('header', {}, el('div', {}, el('h2', {}, 'Chaves'), el('small', {}, contagem(this.plantao))), el('div', { class: 'deQuem' }, ...this.importantes()), botao('Voltar', this.aoFechar, 'botao leve')),
      this.mesas(),
      ...ANDARES.map((a) => this.planta(a)),
      this.detalhe,
    ));
    this.raiz.hidden = false;
    this.detalhe.replaceChildren();
    (this.raiz.querySelector<HTMLElement>(`[data-carro='${cliente?.id ?? ''}']`) ?? this.raiz.querySelector<HTMLElement>('button.chave'))?.focus();
  }

  fechar(): void {
    this.raiz.hidden = true;
  }

  /** O carro pedido e, junto dele, quem está na frente. */
  private importantes(): HTMLElement[] {
    const { turno, presos } = this.plantao;
    const { pedido } = turno;
    const c = pedido && this.plantao.carro(pedido.visita.carro);
    if (!c) return [el('p', {}, 'Ninguém pediu o carro ainda')];
    const { tipo, visita: { dono, fase } } = pedido;
    const linha = (papel: 'pedido' | 'prende', antes: string, r: Rotulo) => el('p', { class: papel }, tinta(r.cor), el('span', {}, antes, el('b', {}, porExtenso(r))));
    const oPedido = this.plantao.rotulo(c);
    return [
      linha('pedido', tipo === 'guardar' ? `${dono} deixou: ` : fase === 'conta' ? `${dono} vai querer: ` : `${dono} quer: `, oPedido),
      ...presos.map((p) => linha('prende', `Na frente do ${oPedido.carro} ${oPedido.doDono}: `, this.plantao.rotulo(p))),
    ];
  }

  /** Quem está à mesa há quanto tempo, quem já pediu a conta e quem espera. */
  private mesas(): HTMLElement {
    const { visitas } = this.plantao.turno;
    return el('ul', { class: 'mesas' }, ...MESAS.flatMap(({ fase, diz, classe }) => visitas.filter((v) => v.fase === fase).sort((a, b) => b.ha - a.ha)
      .map((v) => el('li', classe ? { class: classe } : {}, tinta(v.carro.cor.cor), el('b', {}, v.dono), ` ${diz(v)}`))));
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
    const vagas = VAGAS.filter((v) => noAlto(v.vaga.y) === alto && !ocupadas.has(v.id)).map(({ nome, vaga }) => {
      const deLado = Math.abs(Math.sin(vaga.rumo)) > 0.7;
      return parte('gancho', nome, { x: vaga.x, z: vaga.z, largura: deLado ? vaga.comprimento : vaga.largura, fundo: deLado ? vaga.largura : vaga.comprimento });
    });
    const lugar = alto ? [parte('rampa', '', entre(RAMPA.x1, RAMPA.boca, z1 - 0.7, z1))] : [
      parte('salao', 'Panela Torta', entre(SALAO.x0, SALAO.x1, SALAO.z0, SALAO.z1)),
      parte('rampa', 'Rampa', entre(RAMPA.x1, RAMPA.boca, RAMPA.z0, RAMPA.z1)),
      parte('ruaDaPlanta', '', entre(LOTE.x0, LOTE.x1, z0, 0)),
      parte('portao', 'Entrada', entre(PORTOES.entrada.x0, PORTOES.entrada.x1, -1.6, 0)), parte('portao', 'Saída', entre(PORTOES.saida.x0, PORTOES.saida.x1, -1.6, 0)),
      parte('portao', 'Porta', entre(PORTA.x - 1.6, PORTA.x + 1.6, -1.6, 0)),
    ];
    // o carro que é dele e o de quem mora na rua não têm chave aqui, mas ocupam o chão do mesmo jeito
    const semChave = this.plantao.noPatio.filter((c) => !this.plantao.de(c)).map((c) => ({ c, ficha: c.carro.ficha, pose: turno.sitio.poseDe(c) })).filter(({ pose }) => noAlto(pose.y) === alto && pose.z > z0);
    return el('section', {}, el('h3', {}, nome),
      el('div', { class: 'planta', style: `height: calc(${(z1 - z0).toFixed(2)} * var(--m))` }, ...lugar, ...vagas,
        ...semChave.map((o) => por(el('div', { class: 'chave deFora', style: `--cor: ${o.c.identidade.cor}` }, el('span', {}, o.ficha.nome), el('span', {}, this.plantao.rotulo(o.c).doDono)), emCima(o))),
        ...aqui.map((c) => por(this.chave(c), emCima(c)))));
  }

  private chave(c: CarroDoTurno): HTMLElement {
    const onde = this.plantao.turno.onde(c);
    const deitada = Math.abs(Math.sin(c.pose!.rumo)) > 0.7;
    const b = el('button', { type: 'button', class: 'chave', 'data-carro': c.id, style: `--cor: ${c.cor.cor}`, 'aria-label': `${lugarEmPalavras(onde)}: ${c.ficha.nome} ${c.cor.nome}, ${c.dono}` },
      el('b', {}, nomeDaVaga(onde)),
      // na vaga de lado só cabem o número e a cor: o resto aparece embaixo do quadro
      ...(deitada ? [] : [el('span', {}, c.ficha.nome), el('span', {}, c.dono)]));
    const real = this.plantao.carro(c);
    const papel = real && this.plantao.rotulo(real).papel;
    if (papel) b.classList.add(papel);
    b.addEventListener('focus', () => real && this.contar(real));
    b.addEventListener('pointerenter', () => b.focus());
    b.addEventListener('click', () => this.aoProcurar(c.id));
    return b;
  }

  /** Embaixo do quadro: de quem é a chave em foco. */
  private contar(c: CarroDaRua): void {
    const r = this.plantao.rotulo(c);
    this.detalhe.replaceChildren(tinta(r.cor), el('b', {}, porExtenso(r)), el('span', { class: 'teclas' }, el('kbd', {}, 'Enter'), ' mostrar onde está'));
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
    for (const o of this.raiz.querySelectorAll<HTMLElement>('button.chave')) {
      const [a, b] = meio(o);
      const [frente, lado] = [(a - x) * seta[0] + (b - y) * seta[1], Math.abs((a - x) * seta[1] + (b - y) * seta[0])];
      if (frente > 4 && frente + lado * 3 < menor) [melhor, menor] = [o, frente + lado * 3];
    }
    melhor?.focus();
  }
}

/** O carro visto de cima, reto: na planta ninguém fica torto. */
function emCima({ ficha, pose }: Pick<CarroDoTurno, 'ficha' | 'pose'>): Caixa {
  const { x, z, rumo } = pose!;
  const { frente, traseira } = pontas(ficha);
  const d = (frente + traseira) / 2;
  const deLado = Math.abs(Math.sin(rumo)) > 0.7;
  // um pouco maior que o carro, para caber a etiqueta
  const [comprimento, largura] = [Math.max(4.6, ficha.comprimento), 2.24];
  return { x: x + Math.sin(rumo) * d, z: z + Math.cos(rumo) * d, largura: deLado ? comprimento : largura, fundo: deLado ? largura : comprimento };
}
