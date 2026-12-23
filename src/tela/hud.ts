import './lugares.css';
import type { Ajuda } from '../jogo/ajustes';
import type { Partida } from '../jogo/partida';
import './baloes.css';
import { Baloes } from './baloes';
import { DicaTecla } from './dica-tecla';
import { el } from './dom';
import { QuadroInstrucao } from './instrucao';
import { LicaoManual } from './licao';
import { Marcador } from './marcador';
import { PainelCarro } from './painel';
import { PainelSensor } from './sensor';

export const segundos = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Informações por cima do jogo. Só escreve no DOM quando o texto muda. */
export class Hud {
  readonly raiz = el('div', { class: 'hud', hidden: '' });
  readonly marcador = new Marcador();
  readonly sensor = new PainelSensor();
  readonly dica = new DicaTecla();
  readonly baloes = new Baloes();
  private readonly quadro = new QuadroInstrucao();
  private readonly titulo = el('h2');
  private readonly objetivo = el('div', { class: 'objetivo' });
  private readonly tempo = el('b');
  private readonly toques = el('b');
  readonly painel = new PainelCarro((t) => this.avisar(t, 'ruim', 0.3));
  private readonly canto = el('div', { class: 'cantoDireito' });
  private readonly aviso = el('div', { class: 'aviso', role: 'status' });
  /** Daqui para baixo, em pontos, o canto da esquerda está livre: é onde cabe o espelho desse lado. */
  livreEsquerda = 92;
  private ajuda: Ajuda = 'normal';
  private readonly licaoManual = new LicaoManual((t, s) => this.avisar(t, '', s));
  private avisoAte = 0;
  private medirEm = 0;
  private readonly escrito = new Map<HTMLElement, string>();

  constructor() {
    this.lembrarTeclas([['H', 'teclas'], ['T', 'ajustes'], ['Esc', 'menu']]);
    this.raiz.append(
      this.baloes.raiz,
      this.marcador.raiz,
      this.quadro.raiz,
      this.objetivo,
      this.sensor.raiz,
      el('div', { class: 'missao' }, this.titulo,
        el('div', { class: 'numeros' }, el('span', {}, 'Tempo ', this.tempo), el('span', {}, 'Toques ', this.toques))),
      this.canto,
      this.aviso,
      this.painel.raiz,
      this.dica.raiz,
    );
  }

  /** As teclas que ficam no alto, à direita. Com pouco espaço, só a primeira. */
  lembrarTeclas(teclas: readonly [tecla: string, faz: string][]): void {
    const [primeira, ...outras] = teclas.map(([t, faz]) => [el('kbd', {}, t), ` ${faz}  `]);
    this.canto.replaceChildren(...primeira!, el('span', {}, ...outras.flat()));
  }

  /** Troca o minimapa e a visão dos pneus: cada mapa e cada carro tem os seus. */
  porMapas(...mapas: { raiz: HTMLElement }[]): void {
    this.raiz.querySelectorAll('.minimapa, .pneus').forEach((e) => e.remove());
    this.raiz.append(...mapas.map((m) => m.raiz));
  }

  /** No turno do manobrista, o pedido do cliente toma o lugar do tempo e dos toques. */
  porTurno(painel: { raiz: HTMLElement } | null): void {
    this.raiz.querySelector('.turno')?.remove();
    this.raiz.classList.toggle('emTurno', painel !== null);
    if (painel) this.raiz.append(painel.raiz);
  }

  /** O que fica por cima da imagem. O estilo esconde o resto pelo atributo. */
  usarAjuda(a: Ajuda): void {
    this.ajuda = this.raiz.dataset.ajuda = a;
    this.quadro.reiniciar();
  }

  /** A missão começou ou recomeçou. */
  reiniciar(): void {
    this.quadro.reiniciar();
  }

  private texto(e: HTMLElement, t: string): void {
    if (this.escrito.get(e) === t) return;
    this.escrito.set(e, t);
    e.textContent = t;
  }

  /** Legenda da apresentação; nulo tira a legenda e devolve os instrumentos. */
  apresentar(nome: string | null, instrucao = ''): void {
    this.raiz.classList.toggle('apresentando', nome !== null);
    if (nome !== null) this.objetivo.replaceChildren(el('h2', {}, nome), el('p', {}, instrucao), el('small', {}, 'Qualquer tecla pula'));
  }

  /** Há um aviso na tela. */
  get avisando(): boolean {
    return performance.now() < this.avisoAte;
  }

  avisar(t: string, tipo: 'ruim' | 'bom' | '' = '', duracao = 1.6): void {
    if (!t) return;
    this.texto(this.aviso, t);
    this.aviso.className = `aviso visivel ${tipo}`;
    this.avisoAte = performance.now() + duracao * 1000;
  }

  /** `pe` é o dedo na zona dos pedais, quando eles estão no trackpad. `dentro`: a câmera é a do motorista. */
  atualizar(p: Partida, volanteRad: number, pe: { posicao: number; zona: number } | null, dentro: boolean): void {
    this.raiz.classList.toggle('dentro', dentro);
    this.raiz.classList.toggle('re', p.cambio.marcha === 'R');
    this.licaoManual.olhar(p);
    this.texto(this.titulo, p.missao.nome);
    if (this.ajuda === 'completa') this.quadro.mostrar(p.instrucao, p.certo);
    else this.quadro.mostrarObjetivo(p.missao.instrucao);
    this.texto(this.tempo, segundos(p.tempo));
    this.texto(this.toques, String(p.toques));
    this.painel.atualizar(p, volanteRad, pe, dentro);
    this.medirQuadro();
    if (performance.now() > this.avisoAte) this.aviso.classList.remove('visivel');
  }

  /** Diz ao marcador onde está o quadro. Medir obriga o navegador a refazer o leiaute: quatro vezes por segundo basta. */
  private medirQuadro(): void {
    if (performance.now() < this.medirEm) return;
    this.medirEm = performance.now() + 250;
    const { raiz } = this.quadro;
    this.marcador.quadro.meiaLargura = raiz.offsetWidth / 2;
    this.marcador.quadro.pe = raiz.offsetTop + raiz.offsetHeight;
    const pedido = this.raiz.querySelector<HTMLElement>('.missao.turno') ?? this.raiz.querySelector<HTMLElement>('.missao')!;
    this.livreEsquerda = pedido.offsetHeight ? pedido.offsetTop + pedido.offsetHeight + 14 : 18;
  }
}
