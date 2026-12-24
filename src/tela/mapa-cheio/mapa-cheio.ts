import './mapa-cheio.css';
import type { CidadeDaHistoria } from '../../historia/lugares';
import { escreverMetros, quantoFalta } from '../../jogo/falta';
import type { Pose } from '../../mapa/vaga';
import { botao, el } from '../dom';
import { COR } from '../fundo';
import { CampoDeBusca, type Sugestao } from './campo';
import { FundoDaCidade } from './fundo-da-cidade';
import { type LugarNoMapa, alfinete, escrever, jogador, lugarEm, pintarLugares } from './lugares';
import { Ocupados, escolherNomes } from './nomes';
import { type PontoDoMapa, Vista } from './vista';

/** O que muda de uma abertura para outra e a cada destino marcado. */
export interface NoMapaCheio {
  jogador: Pose;
  aPe: boolean;
  lugares: readonly LugarNoMapa[];
  marcado: (PontoDoMapa & { id: string; nome: string }) | null;
  rota: readonly PontoDoMapa[];
  /** Os lugares de sempre e os últimos a que ele foi, a um clique. */
  atalhos: readonly LugarNoMapa[];
  ultimos: readonly LugarNoMapa[];
  /** A pé e com o carro longe do destino: pode levá-lo junto. */
  ofereceCarro: boolean;
}

export interface AcoesDoMapa {
  /** O que mostrar agora. */
  ler(): NoMapaCheio;
  /** Marca um lugar da lista; nulo tira o destino. */
  marcar(l: LugarNoMapa | null): void;
  /** Marca um ponto qualquer. Falso se não há rua a menos de `alcance` metros. */
  marcarEm(x: number, z: number, alcance: number): boolean;
  /** As ruas e os lugares que parecem com o que se escreveu. */
  procurar(texto: string): readonly Sugestao[];
  fechar(): void;
  /** Vai direto para o destino marcado. Nulo: foi, e o mapa já fechou. */
  ir(trazerCarro: boolean, sabendo: boolean): { texto: string; podeSeguir: boolean } | null;
}

/** Quanto o painel da esquerda tapa do mapa, em pontos. */
const PAINEL = 336;
/** Mais que isto, em pontos, é arrastar, e não clicar. */
const ARRASTOU = 5;
/** O clique numa rua vale até isto dela, em pontos. */
const DEDO = 16;
/** Quanto a roda do mouse, os dois dedos e a pinça aproximam por ponto. */
const [RODA, PINCA] = [0.0024, 0.011];
/** Escala de quem abre o mapa sem destino, em pontos por metro. */
const EM_VOLTA = 0.85;
const DICA = 'Ou clique num lugar ou em qualquer rua. Arraste para andar pelo mapa e role para aproximar.';
const FONTES = ['640 13px', '640 13px', '560 12px', '500 11.5px'].map((f) => `${f} system-ui, sans-serif`);
const TINTAS = ['#f0e6cb', '#eceff0', '#cfd6d8', '#b4bdc0'];

/** O mapa da cidade na tela inteira: ruas, lugares, o caminho e onde ele está. Clicar marca para onde ir. */
export class MapaCheio {
  readonly raiz: HTMLElement;
  private readonly tela = el('canvas');
  private readonly g = this.tela.getContext('2d')!;
  private readonly vista = new Vista();
  private readonly fundo: FundoDaCidade;
  private readonly destino = el('div', { class: 'destinoMapa', hidden: '' });
  private readonly lista = el('ul', { class: 'lugaresMapa' });
  private readonly campo: CampoDeBusca;
  private readonly nota = el('p', { class: 'notaMapa' }, DICA);
  private readonly regua = el('div', { class: 'reguaMapa' }, el('i'), el('span'));
  private readonly atalhos = el('div', { class: 'atalhosMapa' });
  private readonly larguras = new Map<string, number>();
  /** O que impediu ou avisa antes de ir. */
  private impede: ReturnType<AcoesDoMapa['ir']> = null;
  private trazer = false;
  /** O destino foi marcado com Enter: o próximo Enter vai. */
  armado = false;
  private dados!: NoMapaCheio;
  private sobre: LugarNoMapa | null = null;
  private velho = true;
  private pego: { x: number; y: number; andou: boolean } | null = null;

  constructor(cidade: CidadeDaHistoria, creditos: string, private readonly acoes: AcoesDoMapa) {
    this.fundo = new FundoDaCidade(cidade);
    const { x0, x1, z0, z1 } = this.fundo.limites;
    this.vista.usarLimites(x0, x1, z0, z1);
    const redondo = (texto: string, nome: string, f: () => void) => {
      const b = botao(texto, f, '');
      b.setAttribute('aria-label', nome);
      b.title = nome;
      return b;
    };
    const fechar = botao('Fechar', () => acoes.fechar(), 'botao leve fecharMapa');
    fechar.append(el('kbd', {}, 'Esc'));
    this.campo = new CampoDeBusca((t) => acoes.procurar(t), (s, peloEnter) => this.achou(s, peloEnter));
    this.raiz = el('section', { class: 'mapaCheio', hidden: '', role: 'dialog', 'aria-label': 'Mapa da cidade' },
      this.tela,
      el('aside', { class: 'painelMapa' }, el('h2', {}, 'Para onde?'), this.campo.raiz, this.destino, this.nota, this.atalhos, this.lista),
      fechar,
      el('div', { class: 'aproximarMapa' },
        redondo('+', 'Aproximar', () => this.aproximar(1.8)),
        redondo('\u2212', 'Afastar', () => this.aproximar(1 / 1.8)),
        redondo('\u25ce', 'Onde estou', () => this.ondeEstou())),
      this.regua,
      el('small', { class: 'creditoDoMapa' }, creditos),
    );
    this.ouvir();
  }

  get aberto(): boolean {
    return !this.raiz.hidden;
  }

  /** O sombreado dos morros chega depois: o mapa não espera por ele. */
  usarRelevo(altura: (x: number, z: number) => number): void {
    this.fundo.usarRelevo(altura);
    this.velho = true;
  }

  /** Os números das ruas chegaram depois do mapa: a lista e o destino passam a usá-los. */
  numerar(): void {
    if (!this.aberto) return;
    this.campo.reler();
    this.reler();
  }

  mostrar(sim: boolean): void {
    this.raiz.hidden = !sim;
    this.pego = this.sobre = this.impede = null;
    this.armado = this.trazer = false;
    this.campo.limpar();
    if (!sim) return;
    this.campo.focar();
    this.nota.textContent = DICA;
    this.medir();
    this.reler();
    const { jogador: j, marcado } = this.dados;
    if (marcado) this.vista.enquadrar([j, marcado, ...this.dados.rota]);
    else this.vista.centrar(j, EM_VOLTA);
  }

  private medir(): void {
    const d = Math.min(2, devicePixelRatio);
    const { clientWidth: l, clientHeight: a } = this.raiz;
    if (this.tela.width !== l * d || this.tela.height !== a * d) [this.tela.width, this.tela.height] = [l * d, a * d];
    this.vista.usarTela(l, a, Math.min(PAINEL, l * 0.4));
    this.velho = true;
  }

  private ouvir(): void {
    const { tela } = this;
    tela.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      this.pego = { x: e.clientX, y: e.clientY, andou: false };
      tela.setPointerCapture(e.pointerId);
    });
    tela.addEventListener('pointermove', (e) => this.mover(e));
    tela.addEventListener('pointerup', (e) => {
      const clicou = this.pego && !this.pego.andou;
      this.pego = null;
      if (clicou) this.clicar(e.clientX, e.clientY);
    });
    tela.addEventListener('pointercancel', () => (this.pego = null));
    this.raiz.addEventListener('wheel', (e) => {
      if ((e.target as Element).closest('.painelMapa')) return;
      e.preventDefault();
      // a pinça do trackpad chega como roda com Ctrl
      const passo = Math.max(-140, Math.min(140, e.deltaY * (e.deltaMode ? 16 : 1)));
      this.vista.aproximar(Math.exp(-passo * (e.ctrlKey ? PINCA : RODA)), e.clientX, e.clientY);
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!this.aberto || e.metaKey || e.ctrlKey) return;
      if (e.key === '+' || e.key === '=') this.aproximar(1.5);
      else if (e.key === '-') this.aproximar(1 / 1.5);
      const seta = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[e.code];
      if (!seta) return;
      this.vista.arrastar(seta[0]!, seta[1]!);
      this.velho = true;
    });
    addEventListener('resize', () => this.aberto && this.medir());
  }

  private mover(e: PointerEvent): void {
    const { pego } = this;
    if (pego) {
      const [dx, dy] = [e.clientX - pego.x, e.clientY - pego.y];
      if (!pego.andou && Math.hypot(dx, dy) < ARRASTOU) return;
      this.vista.arrastar(dx, dy);
      this.pego = { x: e.clientX, y: e.clientY, andou: true };
      this.tela.style.cursor = 'grabbing';
      this.velho = true;
      return;
    }
    const sobre = lugarEm(this.dados.lugares, this.vista, this.dados.jogador, e.clientX, e.clientY);
    this.tela.style.cursor = sobre ? 'pointer' : '';
    if (sobre === this.sobre) return;
    this.sobre = sobre;
    this.velho = true;
  }

  private clicar(px: number, py: number): void {
    this.tela.style.cursor = '';
    const { marcado, lugares, jogador: eu } = this.dados;
    const l = lugarEm(lugares, this.vista, eu, px, py);
    if (l) return this.escolher(l);
    // em cima do alfinete, o clique tira o destino
    if (marcado) {
      const [x, y] = this.vista.naTela(marcado);
      if (Math.abs(px - x) < 14 && py < y + 6 && py > y - 38) return this.escolher(null);
    }
    const { x, z } = this.vista.noMapa(px, py);
    this.esquecer();
    const achou = this.acoes.marcarEm(x, z, Math.max(40, DEDO / this.vista.escala));
    this.nota.textContent = achou ? '' : 'Não tem rua aí perto.';
    this.reler();
  }

  /** Escolheu na busca: marca e mostra o caminho inteiro. */
  private achou(s: Sugestao, peloEnter: boolean): void {
    this.esquecer();
    this.armado = peloEnter;
    s.marcar();
    this.nota.textContent = '';
    this.reler();
    const { marcado, rota, jogador: j } = this.dados;
    if (marcado) this.vista.enquadrar([j, marcado, ...rota]);
  }

  private esquecer(): void {
    this.impede = null;
    this.armado = false;
  }

  private escolher(l: LugarNoMapa | null): void {
    this.esquecer();
    // clicar de novo no mesmo lugar desmarca
    this.acoes.marcar(l && l.id === this.dados.marcado?.id ? null : l);
    this.nota.textContent = this.acoes.ler().marcado ? '' : DICA;
    this.reler();
  }

  /** O botão "Ir agora", ou o segundo Enter. */
  irAgora(): void {
    if (!this.dados.marcado) return;
    this.impede = this.acoes.ir(this.trazer, this.impede?.podeSeguir === true);
    if (this.impede) this.reler();
  }

  /** Embaixo do destino: levar o carro, o aviso e o botão de ir. */
  private paraIr(): HTMLElement {
    const { impede, dados } = this;
    const ir = botao(impede?.podeSeguir ? 'Ir assim mesmo' : 'Ir agora', () => this.irAgora(), 'botao irAgora');
    if (this.armado) ir.append(el('kbd', {}, 'Enter'));
    const caixa = el('input', { type: 'checkbox' });
    caixa.checked = this.trazer;
    caixa.addEventListener('change', () => (this.trazer = caixa.checked));
    return el('div', { class: 'idaMapa' },
      dados.ofereceCarro && el('label', {}, caixa, 'Trazer meu carro junto'),
      impede && el('p', { role: 'status' }, impede.texto),
      (!impede || impede.podeSeguir) && ir);
  }

  /** Um clique num atalho: marca (sem desmarcar quem já está) e mostra o caminho. */
  private atalho(l: LugarNoMapa, texto: string): HTMLElement {
    return botao(texto, () => {
      this.esquecer();
      if (l.id !== this.dados.marcado?.id) this.acoes.marcar(l);
      this.nota.textContent = '';
      this.reler();
      const { marcado, rota, jogador: j } = this.dados;
      this.vista.enquadrar(marcado ? [j, marcado, ...rota] : [j, l]);
    }, 'atalho');
  }

  private aproximar(vezes: number): void {
    this.vista.aproximar(vezes);
  }

  private ondeEstou(): void {
    this.vista.centrar(this.dados.jogador, Math.max(EM_VOLTA, this.vista.escala));
    this.velho = true;
  }

  /** O destino ou os lugares mudaram: refaz o painel. */
  private reler(): void {
    const d = (this.dados = this.acoes.ler());
    this.velho = true;
    this.destino.hidden = !d.marcado;
    if (d.marcado) {
      const falta = quantoFalta(d.rota, d.aPe);
      this.destino.replaceChildren(
        el('div', {}, el('b', {}, d.marcado.nome), el('span', {}, falta ? `${falta.distancia}, uns ${falta.tempo}${d.aPe ? ' a pé' : ''}` : 'Sem caminho pelas ruas até aí.')),
        botao('Tirar', () => this.escolher(null), 'botao leve'),
        this.paraIr());
    }
    this.atalhos.replaceChildren(
      ...d.atalhos.map((l) => this.atalho(l, l.rotulo)),
      ...(d.ultimos.length ? [el('small', {}, 'Últimos'), ...d.ultimos.map((l) => this.atalho(l, l.nome))] : []));
    this.lista.replaceChildren(...d.lugares.map((l) => {
      const longe = Math.hypot(l.x - d.jogador.x, l.z - d.jogador.z);
      const b = el('button', { type: 'button', 'data-ponto': l.id, 'data-especie': l.especie, 'aria-pressed': String(l.id === d.marcado?.id) },
        el('i'), el('span', {}, el('b', {}, l.rotulo), l.nome !== l.rotulo && el('small', {}, l.nome)), el('em', {}, longe < 40 ? 'aqui' : escreverMetros(longe)));
      b.addEventListener('click', () => {
        this.escolher(l);
        const { marcado, rota, jogador: j } = this.dados;
        this.vista.enquadrar(marcado ? [j, marcado, ...rota] : [j, l]);
      });
      return el('li', {}, b);
    }));
  }

  /** Um quadro com o mapa aberto. Só desenha se algo mudou. */
  quadro(dt: number): void {
    if (this.vista.passo(dt)) this.velho = true;
    if (!this.velho) return;
    this.velho = false;
    this.desenhar();
  }

  private desenhar(): void {
    const { g, vista, dados } = this;
    const d = Math.min(2, devicePixelRatio);
    this.fundo.pintar(g, vista, d, dados.jogador);
    g.setTransform(d, 0, 0, d, 0, 0);
    this.caminho(dados.rota);
    const ocupados = new Ocupados();
    const [jx, jy] = vista.naTela(dados.jogador);
    ocupados.cabe(jx, jy, 0, 26);
    if (dados.marcado) {
      const [x, y] = vista.naTela(dados.marcado);
      ocupados.cabe(x, y - 20, 0, 22);
    }
    pintarLugares(g, dados.lugares, vista, dados.jogador, this.sobre, ocupados);
    this.ruas(ocupados);
    if (dados.marcado) alfinete(g, ...vista.naTela(dados.marcado));
    jogador(g, jx, jy, dados.jogador.rumo, dados.aPe);
    this.medida();
  }

  private caminho(rota: readonly PontoDoMapa[]): void {
    if (rota.length < 2) return;
    const { g, vista } = this;
    g.beginPath();
    rota.forEach((p, i) => (i ? g.lineTo(...vista.naTela(p)) : g.moveTo(...vista.naTela(p))));
    g.lineCap = g.lineJoin = 'round';
    for (const [cor, largura] of [['#15181a', 8.5], [COR.amarelo, 5]] as const) {
      g.strokeStyle = cor;
      g.lineWidth = largura;
      g.stroke();
    }
  }

  private ruas(ocupados: Ocupados): void {
    const { g, vista } = this;
    const fonte = (peso: number) => FONTES[Math.min(FONTES.length - 1, peso)]!;
    const medir = (texto: string, peso: number) => {
      const k = `${peso}${texto}`;
      let l = this.larguras.get(k);
      if (l === undefined) {
        g.font = fonte(peso);
        this.larguras.set(k, (l = g.measureText(texto).width));
      }
      return l;
    };
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const n of escolherNomes(this.fundo.inteiras, vista, medir, ocupados)) {
      g.font = fonte(n.peso);
      g.save();
      g.translate(n.x, n.y);
      g.rotate(n.giro);
      escrever(g, n.texto, 0, 0, TINTAS[Math.min(TINTAS.length - 1, n.peso)]!);
      g.restore();
    }
  }

  /** A régua: quanto é, na rua, este tanto de tela. */
  private medida(): void {
    const cabe = 130 / this.vista.escala;
    const casa = 10 ** Math.floor(Math.log10(cabe));
    const m = casa * (cabe >= casa * 5 ? 5 : cabe >= casa * 2 ? 2 : 1);
    (this.regua.firstChild as HTMLElement).style.width = `${m * this.vista.escala}px`;
    this.regua.lastChild!.textContent = m >= 1000 ? `${m / 1000} km` : `${m} m`;
  }
}
