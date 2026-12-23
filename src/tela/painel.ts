import type { ModeloCarro } from '../carros';
import type { Carro } from '../fisica/carro';
import { RESERVA } from '../fisica/tanque';
import type { Partida } from '../jogo/partida';
import { MURCHO } from '../jogo/posto';
import { el, svg } from './dom';
import { estiloDe } from './painel-estilos';
import { QuadroDoCarro } from './quadro-carro';
import { ZonaDedo } from './zona-dedo';

/** Altura dos mostradores, em pontos. */
const ALTURA = 112;
/** Milissegundos com as luzes de aviso acesas quando se liga o carro: é ele dizendo que se conferiu. */
const CONFERE = 1000;
/** Segundos acelerando contra o freio de mão até o aviso por escrito. */
const TEIMOSIA = 0.7;

const flecha = (d: string) => svg('0 0 24 24', ['path', { d, fill: 'currentColor' }]);
const BOMBA = 'M4 21 V5 a2 2 0 0 1 2-2 h6 a2 2 0 0 1 2 2 V21 M2.5 21 H15.5 M6.5 6.5 h5 v4 h-5 Z M14 12 h2 a1.6 1.6 0 0 1 1.6 1.6 V17 a1.6 1.6 0 0 0 3.2 0 V9 L17.5 5.6';
const traco = { fill: 'none', stroke: 'currentColor', 'stroke-width': '2.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

/** O controle de estabilidade do carro. Os dois são opcionais aqui para a luz ficar escondida em quem ainda não o tem. */
type ComEstabilidade = Carro & { readonly temEstabilidade?: boolean; readonly estabilidadeAgindo?: boolean };

/** O quadro do carro na tela: os mostradores do próprio modelo, as luzes-espia e, ao lado, o volante e os pedais. */
export class PainelCarro {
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
  private readonly setas = { esquerda: flecha('M2 12 L12 3 V8 H22 V16 H12 V21 Z'), direita: flecha('M22 12 L12 3 V8 H2 V16 H12 V21 Z') };
  private readonly acelerador = el('i');
  private readonly freio = el('i');
  private readonly zona = new ZonaDedo();
  private readonly mao = el('div', { class: 'freioMao' }, svg('0 0 40 28',
    ['circle', { cx: '20', cy: '14', r: '9.5', ...traco }],
    ['path', { d: 'M8.5 3.5 A15.5 15.5 0 0 0 8.5 24.5 M31.5 3.5 A15.5 15.5 0 0 1 31.5 24.5', ...traco }],
    ['path', { d: 'M20 8.5 V15 M20 18.6 V19.4', ...traco }],
  ), el('kbd', {}, 'Espaço'));
  private readonly abs = el('div', { class: 'abs', title: 'ABS' }, svg('0 0 40 28',
    ['circle', { cx: '20', cy: '14', r: '10.5', ...traco, 'stroke-width': '2.2' }],
    ['path', { d: 'M8 3.5 A16 16 0 0 0 8 24.5 M32 3.5 A16 16 0 0 1 32 24.5', ...traco }],
    // as três letras em traço: assim não dependem da letra de cada painel
    ['path', { d: 'M12.6 17 L14.5 11 L16.4 17 M13.3 15.2 H15.7 M18.5 11 V17 H20.3 A1.5 1.5 0 0 0 20.3 14 H18.5 M18.5 14 H20 A1.5 1.5 0 0 0 20 11 H18.5 M27 11.8 A1.7 1.5 0 0 0 23.9 12.4 C23.9 14.3 27.2 13.7 27.2 15.6 A1.7 1.5 0 0 1 23.8 16.2', ...traco, 'stroke-width': '1.3' }],
  ));
  private readonly estabilidade = el('div', { class: 'espia estabilidade', title: 'Controle de estabilidade' }, svg('0 0 24 24',
    // o carro de trás e, embaixo, os dois riscos de pneu que se cruzam
    ['path', { d: 'M5 11.5 L6.8 5.6 A1.8 1.8 0 0 1 8.5 4.4 H15.5 A1.8 1.8 0 0 1 17.2 5.6 L19 11.5 M4 11.5 H20 V15 H4 Z', ...traco, 'stroke-width': '1.9' }],
    ['path', { d: 'M9.6 17.6 C5.4 19 10.6 20.2 6.4 22 M17.6 17.6 C13.4 19 18.6 20.2 14.4 22', ...traco, 'stroke-width': '1.9' }],
  ));
  private readonly tanque = el('div', { class: 'tanque' }, svg('0 0 24 24', ['path', { d: BOMBA, ...traco, 'stroke-width': '1.9' }]), el('i'));
  private readonly reserva = el('div', { class: 'espia', title: 'Reserva' }, svg('0 0 24 24', ['path', { d: BOMBA, ...traco, 'stroke-width': '2.1' }]));
  private readonly pneu = el('div', { class: 'espia', title: 'Pneu murcho' }, svg('0 0 24 24',
    // o pneu cortado, com a exclamação dentro
    ['path', { d: 'M7 4 C2.5 9 3 15 6.5 18.5 H17.5 C21 15 21.5 9 17 4 M6 21.5 H18 M12 6.5 V12.5 M12 15.4 V15.7', ...traco, 'stroke-width': '2.1' }],
  ));
  /** A placa de sentido proibido, pequena, no canto do quadro: só aparece quando se anda contra o sentido da rua. */
  private readonly contramao = el('div', { class: 'contramao', title: 'Contramão' }, svg('0 0 24 24',
    ['circle', { cx: '12', cy: '12', r: '11', fill: '#f4f2ea' }], ['circle', { cx: '12', cy: '12', r: '10', fill: '#c8201c' }], ['path', { d: 'M5.5 10.2 H18.5 V13.8 H5.5 Z', fill: '#f4f2ea' }]));
  private readonly reduzida = el('div', { class: 'reduzida' }, el('b', {}, 'L'), 'reduzida');
  private readonly rpm = el('i');
  private readonly rpmTexto = el('span');
  private readonly giro = el('div', { class: 'giro' }, this.rpm, this.rpmTexto);
  private readonly mostradores = el('div', { class: 'mostradores' });
  readonly raiz: HTMLElement;
  private quadro: QuadroDoCarro | null = null;
  private readonly quadros = new WeakMap<ModeloCarro, QuadroDoCarro>();
  private posicoes: readonly string[] = [];
  private resistindoDesde = 0;
  private ligouEm = 0;
  private readonly escrito = new Map<HTMLElement, string>();

  constructor(private readonly avisar: (texto: string) => void) {
    this.acelerador.style.setProperty('--cor', 'var(--verde)');
    this.freio.style.setProperty('--cor', 'var(--vermelho)');
    const seta = (lado: 'esquerda' | 'direita', letra: string) => el('div', { class: 'seta' }, this.setas[lado], el('kbd', {}, letra));
    this.raiz = el('div', { class: 'painelCarro' },
      el('div', { class: 'maos' },
        el('div', { class: 'volante' }, this.aro, this.graus),
        el('div', { class: 'pedais' }, el('div', { class: 'pedal' }, this.freio, 'freio'), el('div', { class: 'pedal' }, this.acelerador, 'acel.')),
        this.zona.raiz),
      el('div', { class: 'quadro' },
        this.contramao,
        this.mostradores,
        el('div', { class: 'espias' },
          seta('esquerda', 'Q'), el('div', { class: 'luzes' }, el('div', {}, this.abs, this.estabilidade), el('div', {}, this.reserva, this.pneu)), this.mao,
          el('div', { class: 'alavanca' }, this.marchas, this.teclaRe),
          this.reduzida, this.giro, this.tanque,
          el('div', { class: 'velocidade' }, this.velocidade, el('span', {}, 'km/h')),
          seta('direita', 'E'))));
  }

  /** O jogador sentou e ligou o carro. */
  ligar(): void {
    this.ligouEm = performance.now();
  }

  avisarContramao(sim: boolean): void {
    this.contramao.classList.toggle('acesa', sim);
  }

  /** O carro da vez: a arte sai do modelo dele, com a moldura, a luz e a letra dele. */
  usarCarro(id: string, modelo: ModeloCarro): void {
    const e = estiloDe(id);
    for (const [k, v] of [['--luz', e.luz], ['--moldura', e.moldura], ['--canto', `${e.canto}px`], ['--fonte', e.fonte]] as const) this.raiz.style.setProperty(k, v);
    let q = this.quadros.get(modelo);
    if (!q) this.quadros.set(modelo, (q = new QuadroDoCarro(modelo, ALTURA * Math.min(2, devicePixelRatio))));
    this.quadro = q.proporcao ? q : null;
    this.mostradores.replaceChildren(...(this.quadro ? [q.tela] : []));
    if (q.proporcao) q.tela.style.width = `${ALTURA * q.proporcao}px`;
    this.mostradores.hidden = !this.quadro;
    // o combustível é o do mostrador do carro; só quem não tem quadro ganha o desenho genérico
    this.tanque.hidden = !!this.quadro;
    this.raiz.classList.toggle('comNumero', !!this.quadro && e.numero);
    this.posicoes = [];
    this.ligar();
  }

  private texto(e: HTMLElement, t: string): void {
    if (this.escrito.get(e) === t) return;
    this.escrito.set(e, t);
    e.textContent = t;
  }

  /** `pe` é o dedo na zona dos pedais, quando eles estão no trackpad. `dentro`: o quadro de verdade está à vista. */
  atualizar(p: Partida, volanteRad: number, pe: { posicao: number; zona: number } | null, dentro: boolean): void {
    const agora = performance.now();
    if (!dentro) this.quadro?.atualizar(agora);
    this.texto(this.velocidade, String(Math.round(Math.abs(p.carro.velocidade) * 3.6)));
    const graus = Math.round((-volanteRad * 180) / Math.PI);
    this.aro.style.transform = `rotate(${graus}deg)`;
    this.texto(this.graus, graus === 0 ? 'reto' : `${Math.abs(graus)}° ${graus > 0 ? 'dir.' : 'esq.'}`);
    for (const lado of ['esquerda', 'direita'] as const) this.setas[lado].classList.toggle('acesa', p.setas.luz(lado));
    this.acelerador.style.setProperty('--curso', p.pedais.acelerador.valor.toFixed(3));
    this.freio.style.setProperty('--curso', p.pedais.freio.valor.toFixed(3));
    this.zona.mostrar(pe, -p.carro.pedais.volante);
    const { absAgindo, ficha, temEstabilidade, estabilidadeAgindo } = p.carro as ComEstabilidade;
    this.abs.hidden = !!ficha.semAbs;
    const confere = agora - this.ligouEm < CONFERE;
    this.abs.classList.toggle('acesa', absAgindo || confere);
    this.abs.classList.toggle('agindo', absAgindo);
    this.estabilidade.hidden = !temEstabilidade;
    this.estabilidade.classList.toggle('acesa', !!estabilidadeAgindo || confere);
    this.estabilidade.classList.toggle('agindo', !!estabilidadeAgindo);
    const { nivel, pressao, calibragem } = p.carro;
    this.reserva.classList.toggle('acesa', nivel < RESERVA || confere);
    this.pneu.classList.toggle('acesa', pressao.some((q, i) => q < MURCHO * calibragem[i < 2 ? 0 : 1]) || confere);
    if (!this.tanque.hidden) this.tanque.style.setProperty('--nivel', nivel.toFixed(2));
    this.mao.classList.toggle('ligado', p.carro.pedais.freioMao > 0.5);
    this.mao.classList.toggle('resistindo', !!p.resistindo);
    if (!p.resistindo) this.resistindoDesde = agora;
    else if (agora - this.resistindoDesde > TEIMOSIA * 1000) this.avisar('Freio de mão puxado: Espaço solta');
    this.atualizarMarchas(p);
  }

  private atualizarMarchas(p: Partida): void {
    const { modo, marcha, posicoes, esperando } = p.cambio;
    const { rpm, corte, reduzida } = p.carro.trem;
    if (this.posicoes !== posicoes) {
      this.posicoes = posicoes;
      this.marchas.replaceChildren(...posicoes.map((m) => el('span', {}, m)));
      this.marchas.classList.toggle('muitas', posicoes.length > 7);
      // com mostradores, o conta-giros é o do carro
      this.giro.hidden = modo !== 'manual' || !!this.quadro;
      this.reduzida.hidden = !p.ficha.transmissao.reduzida;
    }
    this.reduzida.classList.toggle('ligada', reduzida);
    for (const s of this.marchas.children) {
      s.classList.toggle('ligada', s.textContent === marcha);
      s.classList.toggle('pedida', s.textContent === esperando);
    }
    this.marchas.classList.toggle('deRe', marcha === 'R');
    this.texto(this.teclaRe, esperando ? 'parando para engatar' : marcha === 'R' ? 'R volta para a frente' : 'R engata a ré');
    if (this.giro.hidden) return;
    this.rpm.style.setProperty('--rpm', String(Math.min(1, rpm / (corte * 1.06))));
    this.rpm.style.setProperty('--cor', rpm > corte * 0.94 ? 'var(--vermelho)' : 'var(--luz)');
    this.texto(this.rpmTexto, `${Math.round(rpm / 50) * 50} rpm`);
  }
}
