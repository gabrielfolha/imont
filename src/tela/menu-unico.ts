import './menu-unico.css';
import type { Opcoes } from '../jogo/ajustes';
import { CREDITOS_PESSOAS } from '../pessoas/creditos';
import type { Marcas } from '../real/marcas';
import { botao, el } from './dom';
import { LugaresMarcados } from './lugares-marcados';
import { gruposDeOpcoes } from './opcoes';
import { reais } from './painel-turno';
import { type Dia, hora } from './relogio-dia';

export interface AcoesDoMenu {
  jogar(): void;
  garagem(): void;
  /** O corpo e a roupa do personagem. */
  personagem(): void;
  teclas(): void;
  opcoesMudaram(): void;
  /** Esquece a vida do personagem. Ajustes, garagem e teclas ficam como estão. */
  doZero(): void;
}

/** O que o menu conta do jogo que está esperando. */
export interface Espera {
  /** Já houve jogo antes: o botão é Continuar. */
  comecou: boolean;
  dia: Dia | null;
  carro: string;
  cor: string;
}

type Pagina = 'inicio' | 'junto' | 'ajustes' | 'lugares' | 'creditos';

/** O menu do mundo único: não se escolhe fase nem modo, só se entra na vida de onde ela parou. */
export class MenuUnico {
  readonly raiz: HTMLElement;
  private readonly jogar: HTMLButtonElement;
  private readonly dia = el('p', { class: 'espera' });
  private readonly carro = el('b');
  private readonly tinta = el('i');
  private readonly paginas: Record<Pagina, HTMLElement>;
  private readonly grupos: ReturnType<typeof gruposDeOpcoes>;
  private readonly zero: HTMLButtonElement;
  private readonly lugares: LugaresMarcados;
  private readonly verLugares: HTMLButtonElement;
  private readonly verJunto = botao('Jogar junto', () => this.virar('junto'), 'botao leve');
  private pagina: Pagina = 'inicio';

  constructor(opcoes: Opcoes, creditos: readonly string[], private readonly marcas: Marcas, private readonly junto: { readonly raiz: HTMLElement; focar(): void }, private readonly acoes: AcoesDoMenu) {
    const g = (this.grupos = gruposDeOpcoes(opcoes, () => acoes.opcoesMudaram()));
    const ir = (nome: string, p: Pagina) => botao(nome, () => this.virar(p), 'botao leve');
    const voltar = () => el('div', { class: 'fila rodape' }, ir('Voltar', 'inicio'));
    this.jogar = botao('Jogar', () => acoes.jogar());
    this.zero = botao('Começar a vida do zero', () => this.pedirZero(), 'botao leve');
    this.verLugares = ir('', 'lugares');
    this.lugares = new LugaresMarcados(marcas, ir('Voltar', 'inicio'), () => this.contarLugares());
    this.paginas = {
      inicio: el('div', { class: 'pagina' },
        el('header', {}, el('h1', {}, 'iMont'), el('p', { class: 'sub' }, 'Você é manobrista numa cidade de morro. O resto é com você.')),
        el('div', { class: 'agora' }, el('div', { class: 'carroDaVez' }, this.tinta, el('span', {}, 'Seu carro ', this.carro)), this.dia),
        el('nav', { 'aria-label': 'Menu' }, this.jogar, this.verJunto, botao('Garagem', () => acoes.garagem(), 'botao leve'), botao('Personagem', () => acoes.personagem(), 'botao leve'), ir('Ajustes', 'ajustes'), botao('Teclas', () => acoes.teclas(), 'botao leve'), this.verLugares, ir('Créditos', 'creditos')),
        el('p', { class: 'creditos' }, 'Mapa da cidade: © colaboradores do OpenStreetMap.'),
      ),
      ajustes: el('div', { class: 'pagina' },
        el('h2', {}, 'Ajustes'), g.cambio.raiz, g.comandos.raiz, g.pedais.raiz, g.cameraRe.raiz, g.balanco.raiz, g.ajuda.raiz, g.som.raiz,
        el('p', { class: 'creditos' }, 'Dirigindo, a tecla T abre o ajuste fino do volante, dos pedais e da câmera.'),
        el('div', { class: 'fila rodape' }, ir('Voltar', 'inicio'), this.zero),
      ),
      junto: this.junto.raiz,
      lugares: this.lugares.raiz,
      creditos: el('div', { class: 'pagina' },
        el('h2', {}, 'Créditos'),
        el('p', {}, 'A cidade foi montada com dados abertos: ruas, prédios e nomes de comércio são os de lá. As fachadas, a história e a gente são inventadas.'),
        el('ul', {}, ...[...creditos, ...CREDITOS_PESSOAS].map((c) => el('li', {}, c))),
        el('p', {}, el('a', { href: './CREDITOS.txt', target: '_blank', rel: 'noopener' }, 'Texturas, programas e licenças')),
        voltar(),
      ),
    };
    this.raiz = el('div', { class: 'cobertura', hidden: '' }, el('div', { class: 'menu unico' }, ...Object.values(this.paginas)));
  }

  /** Abre sempre na primeira página. */
  mostrar(e: Espera): void {
    this.jogar.textContent = e.comecou ? 'Continuar' : 'Jogar';
    this.carro.textContent = e.carro;
    this.tinta.style.background = e.cor;
    this.dia.replaceChildren(...(e.dia ? [el('span', {}, `Dia ${e.dia.numero}, ${e.dia.semana}, ${hora(e.dia.minutos)}`), el('b', {}, reais(e.dia.dinheiro))] : []));
    this.dia.hidden = !e.dia;
    this.zero.hidden = !e.comecou;
    Object.values(this.grupos).forEach((g) => g.marcar());
    this.contarLugares();
    this.raiz.hidden = false;
    this.virar('inicio');
    this.jogar.focus({ preventScroll: true });
  }

  esconder(): void {
    this.raiz.hidden = true;
  }

  /** Esc: volta para a primeira página. Devolve falso se já está nela. */
  voltar(): boolean {
    if (this.pagina === 'inicio') return false;
    this.virar('inicio');
    return true;
  }

  /** A página de jogar com os amigos. */
  abrirJunto(): void {
    this.virar('junto');
  }

  /** Quantas pessoas há na sala, contando quem joga; 0 fora de uma. */
  contarSala(quantos: number): void {
    this.verJunto.textContent = quantos ? `Jogar junto (${quantos} na sala)` : 'Jogar junto';
  }

  private contarLugares(): void {
    const { length } = this.marcas.lista;
    this.verLugares.textContent = `Lugares marcados (${length})`;
    this.verLugares.hidden = !length;
  }

  private virar(p: Pagina): void {
    this.pagina = p;
    if (p === 'lugares') this.lugares.mostrar();
    for (const [nome, e] of Object.entries(this.paginas)) e.hidden = nome !== p;
    this.zero.textContent = 'Começar a vida do zero';
    this.raiz.scrollTop = 0;
    if (p === 'junto') this.junto.focar();
  }

  /** Só o segundo clique apaga. */
  private pedirZero(): void {
    const pergunta = 'Apagar dias e dinheiro? Clique de novo';
    if (this.zero.textContent !== pergunta) return void (this.zero.textContent = pergunta);
    this.acoes.doZero();
  }
}
