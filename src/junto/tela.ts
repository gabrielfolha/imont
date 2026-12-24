import './junto.css';
import { type PerspectiveCamera, Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';
import { botao, el } from '../tela/dom';
import { LETRAS } from './mensagens';

/** As frases de um toque: o número ou o clique manda. Curtas, para ler de dentro do carro. */
export const FRASES = ['Oi!', 'Vem comigo', 'Espera aí', 'Entra no carro', 'Vamos comer?', 'Boa!', 'Foi mal', 'Já volto'] as const;

/** De que distância o nome aparece, em metros: colado na câmera ele taparia a pessoa, e longe seria só sujeira. */
const NOME = { de: 3.2, inteiro: 5, some: 90, ate: 130 } as const;

export interface NomeNaTela {
  nome: string;
  cor: string;
  /** Um palmo acima da cabeça, ou do teto do carro. */
  onde: V3;
}

class Etiqueta {
  readonly raiz = el('div', { class: 'nomeAmigo', hidden: '' });
  private escrito = '';

  mostrar({ nome, cor }: NomeNaTela, x: number, y: number, escala: number, quanto: number): void {
    if (this.escrito !== nome + cor) {
      this.escrito = nome + cor;
      this.raiz.textContent = nome;
      this.raiz.style.setProperty('--cor', cor);
    }
    this.raiz.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${escala.toFixed(3)})`;
    this.raiz.style.opacity = quanto.toFixed(2);
    this.raiz.hidden = false;
  }
}

/** Os nomes em cima da cabeça dos amigos. */
export class Nomes {
  readonly raiz = el('div', { class: 'nomesAmigos', 'aria-hidden': 'true' });
  private readonly todas: Etiqueta[] = [];
  private readonly p = new Vector3();

  atualizar(nomes: readonly NomeNaTela[], camera: PerspectiveCamera, largura: number, altura: number): void {
    let n = 0;
    for (const f of nomes) {
      this.p.set(...f.onde);
      const longe = this.p.distanceTo(camera.position);
      if (longe < NOME.de || longe > NOME.ate) continue;
      this.p.project(camera);
      if (this.p.z > 1 || Math.abs(this.p.x) > 1.05 || Math.abs(this.p.y) > 1.05) continue;
      let e = this.todas[n];
      if (!e) {
        this.todas.push((e = new Etiqueta()));
        this.raiz.append(e.raiz);
      }
      n++;
      const quanto = Math.min(1, (longe - NOME.de) / (NOME.inteiro - NOME.de), (NOME.ate - longe) / (NOME.ate - NOME.some));
      e.mostrar(f, ((this.p.x + 1) / 2) * largura, ((1 - this.p.y) / 2) * altura, Math.max(0.72, Math.min(1, 14 / longe)), quanto);
    }
    for (; n < this.todas.length; n++) this.todas[n]!.raiz.hidden = true;
  }
}

/** Um campo de texto no meio do jogo: enquanto ele está aberto, as letras são dele, e não do carro. */
function soDele(campo: HTMLInputElement, enter: () => void, esc: () => void): void {
  campo.addEventListener('keydown', (e) => {
    e.stopPropagation();
    // o Enter que escolhe um acento ou uma palavra do teclado do sistema ainda não é o de mandar
    if (e.isComposing) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') enter();
    else if (e.code === 'Escape' || e.code === 'Tab') esc();
    else return;
    e.preventDefault();
  });
}

/** Tecla Y: frases prontas, uma por número, e um campo para escrever. Aberto, o jogo segue. */
export class Conversa {
  private readonly campo = el('input', { type: 'text', maxlength: String(LETRAS.fala), placeholder: 'Escreva e aperte Enter', 'aria-label': 'Falar com os amigos', autocomplete: 'off', spellcheck: 'false' });
  private readonly ditas = el('ol', { class: 'ditas', 'aria-live': 'polite' });
  private readonly caixa = el('div', { class: 'falar', hidden: '' }, el('div', { class: 'frases' }, ...FRASES.map((f, i) => el('button', { type: 'button', 'data-n': String(i + 1) }, el('kbd', {}, String(i + 1)), f))), this.campo);
  readonly raiz = el('div', { class: 'conversa' }, this.ditas, this.caixa);

  constructor(private readonly falar: (texto: string) => void, private readonly aoMexer: (aberta: boolean) => void) {
    soDele(this.campo, () => {
      this.falar(this.campo.value);
      this.abrir(false);
    }, () => this.abrir(false));
    // com o campo vazio, um número é uma das frases
    this.campo.addEventListener('keydown', (e) => {
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      const frase = n && !this.campo.value ? FRASES[Number(n) - 1] : undefined;
      if (!frase) return;
      e.preventDefault();
      this.dizer(frase);
    });
    this.campo.addEventListener('blur', () => this.abrir(false));
    for (const b of this.caixa.querySelectorAll('button')) {
      // o clique não pode tirar o foco do campo antes de valer
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', () => this.dizer(FRASES[Number(b.dataset.n) - 1]!));
    }
  }

  private dizer(frase: string): void {
    this.falar(frase);
    this.abrir(false);
  }

  get aberta(): boolean {
    return !this.caixa.hidden;
  }

  abrir(sim: boolean): void {
    if (sim === this.aberta) return;
    this.caixa.hidden = !sim;
    this.campo.value = '';
    if (sim) this.campo.focus({ preventScroll: true });
    else this.campo.blur();
    this.aoMexer(sim);
  }

  /** O que alguém disse fica na lista por uns segundos, também para quem está longe e não vê o balão. */
  disse(nome: string, cor: string, texto: string): void {
    const linha = el('li', {}, el('b', { style: `--cor: ${cor}` }, nome), ' ', texto);
    this.ditas.append(linha);
    while (this.ditas.childElementCount > 5) this.ditas.firstElementChild!.remove();
    setTimeout(() => linha.classList.add('indo'), 9000);
    setTimeout(() => linha.remove(), 9600);
  }
}

/** Uma pessoa na lista da sala. */
export interface NaLista {
  id: string;
  nome: string;
  cor: string;
  /** "340 m", "voltando", "no seu carro". */
  onde: string;
  /** Dá para ir até ele agora. */
  ir: boolean;
}

export interface AcoesDaSala {
  criar(nome: string): void;
  entrar(nome: string): void;
  sair(): void;
  irAte(id: string): void;
  voltar(): void;
}

export type FaseDaSala = 'fora' | 'convite' | 'abrindo' | 'dentro';

/** A página "Jogar junto" do menu: o apelido, o link e quem está na sala. */
export class PaginaDaSala {
  private readonly nome = el('input', { type: 'text', maxlength: String(LETRAS.nome), autocomplete: 'off', spellcheck: 'false', placeholder: 'Como os amigos chamam você' });
  private readonly explica = el('p');
  private readonly rotulo = el('label', { class: 'apelido' }, 'Seu apelido', this.nome);
  private readonly link = el('input', { type: 'text', readonly: '', 'aria-label': 'Link da sala', class: 'linkDaSala' });
  private readonly copia = botao('Copiar link', () => void this.copiarLink());
  private readonly comLink = el('div', { class: 'comLink' }, this.link, this.copia);
  private readonly lista = el('ul', { class: 'naSala' });
  private readonly vai = botao('Criar a sala e copiar o link', () => this.ir());
  private readonly sai = botao('Sair da sala', () => this.acoes.sair(), 'botao leve');
  private readonly aviso = el('small', { class: 'avisoDaSala' }, 'Vocês ficam ligados direto um ao outro, sem servidor no meio: quem está na sala consegue ver o endereço de internet dos outros. Mande o link só a quem você conhece.');
  readonly raiz = el('div', { class: 'pagina jogarJunto' }, el('h2', {}, 'Jogar junto'), this.explica, this.rotulo, this.comLink, this.lista, this.vai, this.aviso, el('div', { class: 'fila rodape' }, botao('Voltar', () => this.acoes.voltar(), 'botao leve'), this.sai));
  private fase: FaseDaSala = 'fora';
  private escrita = '';

  constructor(private readonly acoes: AcoesDaSala) {
    soDele(this.nome, () => this.ir(), () => this.acoes.voltar());
    this.link.addEventListener('focus', () => this.link.select());
  }

  private ir(): void {
    if (this.fase === 'fora') this.acoes.criar(this.nome.value);
    else if (this.fase === 'convite') this.acoes.entrar(this.nome.value);
  }

  async copiarLink(): Promise<void> {
    const foi = await navigator.clipboard.writeText(this.link.value).then(() => true, () => false);
    this.copia.textContent = foi ? 'Link copiado' : 'Copie o link ao lado';
    if (!foi) this.link.select();
    setTimeout(() => (this.copia.textContent = 'Copiar link'), 2500);
  }

  mostrar(fase: FaseDaSala, apelido: string, link: string, explica: string): void {
    this.fase = fase;
    const fora = fase === 'fora' || fase === 'convite';
    if (!this.nome.value) this.nome.value = apelido;
    this.explica.textContent = explica;
    this.rotulo.hidden = this.vai.hidden = this.aviso.hidden = !fora;
    this.vai.textContent = fase === 'convite' ? 'Entrar na sala' : 'Criar a sala e copiar o link';
    this.comLink.hidden = this.lista.hidden = this.sai.hidden = fora;
    this.link.value = link;
  }

  focar(): void {
    if (!this.rotulo.hidden) this.nome.focus({ preventScroll: true });
  }

  /** Só mexe na página quando alguma coisa mudou: um botão refeito perderia o clique. */
  listar(gente: readonly NaLista[], eu: string): void {
    const agora = JSON.stringify([gente, eu]);
    if (agora === this.escrita) return;
    this.escrita = agora;
    this.lista.replaceChildren(
      el('li', {}, el('i', { style: '--cor: var(--texto)' }), el('b', {}, `${eu} (você)`)),
      ...gente.map((g) => el('li', {}, el('i', { style: `--cor: ${g.cor}` }), el('b', {}, g.nome), el('span', {}, g.onde), g.ir && botao('Ir até ele', () => this.acoes.irAte(g.id), 'botao leve'))),
    );
  }
}
