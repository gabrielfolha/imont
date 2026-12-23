import type { Ajuda } from '../jogo/ajustes';
import type { Partida } from '../jogo/partida';
import './baloes.css';
import { Baloes } from './baloes';
import { DicaTecla } from './dica-tecla';
import { el, svg } from './dom';
import { QuadroInstrucao } from './instrucao';
import { Marcador } from './marcador';
import { PainelSensor } from './sensor';
import { ZonaDedo } from './zona-dedo';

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
  private readonly velocidade = el('b');
  private readonly marchas = el('div', { class: 'marchas' });
  private readonly teclaRe = el('small');
  private readonly aro = svg('0 0 100 100',
    ['circle', { cx: '50', cy: '50', r: '42', fill: 'none', stroke: 'currentColor', 'stroke-width': '9' }],
    ['path', { d: 'M12 46 H88 M50 50 V88', stroke: 'currentColor', 'stroke-width': '8', fill: 'none' }],
    ['circle', { cx: '50', cy: '50', r: '11', fill: 'currentColor' }],
    ['path', { d: 'M50 3 V15', stroke: '#f4b223', 'stroke-width': '7' }],
  );
  private readonly graus = el('span');
  private readonly setas = {
    esquerda: svg('0 0 24 24', ['path', { d: 'M2 12 L12 3 V8 H22 V16 H12 V21 Z', fill: 'currentColor' }]),
    direita: svg('0 0 24 24', ['path', { d: 'M22 12 L12 3 V8 H2 V16 H12 V21 Z', fill: 'currentColor' }]),
  };
  private readonly acelerador = el('i');
  private readonly freio = el('i');
  private readonly zona = new ZonaDedo();
  private readonly mao = el('div', { class: 'freioMao' }, svg('0 0 40 28',
    ['circle', { cx: '20', cy: '14', r: '9.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.6' }],
    ['path', { d: 'M8.5 3.5 A15.5 15.5 0 0 0 8.5 24.5 M31.5 3.5 A15.5 15.5 0 0 1 31.5 24.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.6', 'stroke-linecap': 'round' }],
    ['path', { d: 'M20 8.5 V15 M20 18.6 V19.4', stroke: 'currentColor', 'stroke-width': '2.8', 'stroke-linecap': 'round' }],
  ), 'freio de mão');
  private readonly reduzida = el('div', { class: 'reduzida', title: 'Tecla L' }, el('b', {}, 'L'), 'reduzida');
  private readonly rpm = el('i');
  private readonly rpmTexto = el('span');
  private readonly giro = el('div', { class: 'giro' }, this.rpm, this.rpmTexto);
  private readonly aviso = el('div', { class: 'aviso', role: 'status' });
  private ajuda: Ajuda = 'normal';
  private posicoes: readonly string[] = [];
  private avisoAte = 0;
  private resistindoDesde = 0;
  private medirEm = 0;
  private readonly escrito = new Map<HTMLElement, string>();

  constructor() {
    this.acelerador.style.setProperty('--cor', 'var(--verde)');
    this.freio.style.setProperty('--cor', 'var(--vermelho)');
    this.raiz.append(
      this.baloes.raiz,
      this.marcador.raiz,
      this.quadro.raiz,
      this.objetivo,
      this.sensor.raiz,
      el('div', { class: 'missao' }, this.titulo,
        el('div', { class: 'numeros' }, el('span', {}, 'Tempo ', this.tempo), el('span', {}, 'Toques ', this.toques))),
      el('div', { class: 'cantoDireito' }, el('kbd', {}, 'H'), ' teclas  ', el('span', {}, el('kbd', {}, 'T'), ' ajustes  ', el('kbd', {}, 'C'), ' câmera  ', el('kbd', {}, 'Esc'), ' menu')),
      this.aviso,
      this.dica.raiz,
      el('div', { class: 'painelCarro' },
        el('div', { class: 'volante' }, el('div', { class: 'seta' }, this.setas.esquerda, el('kbd', {}, 'Q')), this.aro, el('div', { class: 'seta' }, this.setas.direita, el('kbd', {}, 'E')), this.graus),
        el('div', { class: 'pedais' },
          el('div', { class: 'pedal' }, this.freio, 'freio'),
          el('div', { class: 'pedal' }, this.acelerador, 'acel.')),
        this.zona.raiz, this.mao, el('div', { class: 'alavanca' }, this.marchas, this.teclaRe), this.reduzida, this.giro,
        el('div', { class: 'velocidade' }, this.velocidade, el('span', {}, 'km/h'))),
    );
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

  avisar(t: string, tipo: 'ruim' | 'bom' | '' = '', duracao = 1.6): void {
    this.texto(this.aviso, t);
    this.aviso.className = `aviso visivel ${tipo}`;
    this.avisoAte = performance.now() + duracao * 1000;
  }

  /** `pe` é o dedo na zona dos pedais, quando eles estão no trackpad. */
  atualizar(p: Partida, volanteRad: number, pe: { posicao: number; zona: number } | null): void {
    this.texto(this.titulo, p.missao.nome);
    if (this.ajuda === 'completa') this.quadro.mostrar(p.instrucao, p.certo);
    else this.quadro.mostrarObjetivo(p.missao.instrucao);
    this.texto(this.tempo, segundos(p.tempo));
    this.texto(this.toques, String(p.toques));
    this.texto(this.velocidade, String(Math.round(Math.abs(p.carro.velocidade) * 3.6)));
    const graus = Math.round((-volanteRad * 180) / Math.PI);
    this.aro.style.transform = `rotate(${graus}deg)`;
    this.texto(this.graus, graus === 0 ? 'reto' : `${Math.abs(graus)}° ${graus > 0 ? 'dir.' : 'esq.'}`);
    for (const lado of ['esquerda', 'direita'] as const) this.setas[lado].classList.toggle('acesa', p.setas.luz(lado));
    this.acelerador.style.setProperty('--curso', p.pedais.acelerador.valor.toFixed(3));
    this.freio.style.setProperty('--curso', p.pedais.freio.valor.toFixed(3));
    this.zona.mostrar(pe, -p.carro.pedais.volante);
    this.mao.classList.toggle('ligado', p.carro.pedais.freioMao > 0.5);
    this.mao.classList.toggle('resistindo', p.resistindo);
    if (!p.resistindo) this.resistindoDesde = performance.now();
    else if (performance.now() - this.resistindoDesde > 700) this.avisar('Freio de mão puxado: Espaço solta', 'ruim', 0.3);
    this.atualizarMarchas(p);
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
  }

  private atualizarMarchas(p: Partida): void {
    const { modo, marcha, posicoes, esperando } = p.cambio;
    const { rpm, corte, reduzida } = p.carro.trem;
    if (this.posicoes !== posicoes) {
      this.posicoes = posicoes;
      this.marchas.replaceChildren(...posicoes.map((m) => el('span', {}, m)));
      this.marchas.classList.toggle('muitas', posicoes.length > 7);
      this.giro.hidden = modo !== 'manual';
      this.reduzida.hidden = !p.ficha.transmissao.reduzida;
    }
    this.reduzida.classList.toggle('ligada', reduzida);
    for (const s of this.marchas.children) {
      s.classList.toggle('ligada', s.textContent === marcha);
      s.classList.toggle('pedida', s.textContent === esperando);
    }
    this.marchas.classList.toggle('deRe', marcha === 'R');
    this.texto(this.teclaRe, esperando ? 'parando para engatar' : marcha === 'R' ? 'R volta para a frente' : 'R engata a ré');
    if (modo === 'manual') {
      this.rpm.style.setProperty('--rpm', String(Math.min(1, rpm / (corte * 1.06))));
      this.rpm.style.setProperty('--cor', rpm > corte * 0.94 ? 'var(--vermelho)' : 'var(--texto)');
      this.texto(this.rpmTexto, `${Math.round(rpm / 50) * 50} rpm`);
    }
  }
}
