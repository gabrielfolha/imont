import type { Partida } from '../jogo/partida';
import { ROTACAO } from '../fisica/trem';
import { el, svg } from './dom';

const MARCHAS = { automatico: ['P', 'R', 'N', 'D'], manual: ['R', 'N', '1', '2', '3', '4', '5'] } as const;

export const segundos = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Informações por cima do jogo. Só escreve no DOM quando o texto muda. */
export class Hud {
  readonly raiz = el('div', { class: 'hud', hidden: '' });
  private readonly titulo = el('h2');
  private readonly instrucao = el('p');
  private readonly tempo = el('b');
  private readonly toques = el('b');
  private readonly velocidade = el('b');
  private readonly marchas = el('div', { class: 'marchas' });
  private readonly aro = svg('0 0 100 100',
    ['circle', { cx: '50', cy: '50', r: '42', fill: 'none', stroke: 'currentColor', 'stroke-width': '9' }],
    ['path', { d: 'M12 46 H88 M50 50 V88', stroke: 'currentColor', 'stroke-width': '8', fill: 'none' }],
    ['circle', { cx: '50', cy: '50', r: '11', fill: 'currentColor' }],
    ['path', { d: 'M50 3 V15', stroke: '#f4b223', 'stroke-width': '7' }],
  );
  private readonly graus = el('span');
  private readonly acelerador = el('i');
  private readonly freio = el('i');
  private readonly mao = el('div', { class: 'freioMao' }, 'freio de mão');
  private readonly rpm = el('i');
  private readonly rpmTexto = el('span');
  private readonly giro = el('div', { class: 'giro' }, this.rpm, this.rpmTexto);
  private readonly aviso = el('div', { class: 'aviso', role: 'status' });
  private modo = '';
  private avisoAte = 0;
  private readonly escrito = new Map<HTMLElement, string>();

  constructor() {
    this.acelerador.style.setProperty('--cor', 'var(--verde)');
    this.freio.style.setProperty('--cor', 'var(--vermelho)');
    this.raiz.append(
      el('div', { class: 'missao' }, this.titulo, this.instrucao,
        el('div', { class: 'numeros' }, el('span', {}, 'Tempo ', this.tempo), el('span', {}, 'Toques ', this.toques))),
      el('div', { class: 'cantoDireito' }, el('kbd', {}, 'T'), ' ajustes  ', el('kbd', {}, 'C'), ' câmera  ', el('kbd', {}, 'Esc'), ' menu'),
      this.aviso,
      el('div', { class: 'painelCarro' },
        el('div', { class: 'volante' }, this.aro, this.graus),
        el('div', { class: 'pedais' },
          el('div', { class: 'pedal' }, this.freio, 'freio'),
          el('div', { class: 'pedal' }, this.acelerador, 'acel.')),
        this.mao, this.marchas, this.giro,
        el('div', { class: 'velocidade' }, this.velocidade, el('span', {}, 'km/h'))),
    );
  }

  private texto(e: HTMLElement, t: string): void {
    if (this.escrito.get(e) === t) return;
    this.escrito.set(e, t);
    e.textContent = t;
  }

  avisar(t: string, tipo: 'ruim' | 'bom' | '' = '', duracao = 1.6): void {
    this.texto(this.aviso, t);
    this.aviso.className = `aviso visivel ${tipo}`;
    this.avisoAte = performance.now() + duracao * 1000;
  }

  atualizar(p: Partida, volanteRad: number): void {
    this.texto(this.titulo, p.missao.nome);
    this.texto(this.instrucao, p.missao.instrucao);
    this.texto(this.tempo, segundos(p.tempo));
    this.texto(this.toques, String(p.toques));
    this.texto(this.velocidade, String(Math.round(Math.abs(p.carro.velocidade) * 3.6)));
    const graus = Math.round((-volanteRad * 180) / Math.PI);
    this.aro.style.transform = `rotate(${graus}deg)`;
    this.texto(this.graus, graus === 0 ? 'reto' : `${Math.abs(graus)}° ${graus > 0 ? 'dir.' : 'esq.'}`);
    this.acelerador.style.setProperty('--curso', p.pedais.acelerador.valor.toFixed(3));
    this.freio.style.setProperty('--curso', p.pedais.freio.valor.toFixed(3));
    this.mao.classList.toggle('ligado', p.carro.pedais.freioMao > 0.5);
    this.atualizarMarchas(p);
    if (performance.now() > this.avisoAte) this.aviso.classList.remove('visivel');
  }

  private atualizarMarchas(p: Partida): void {
    const { modo, marcha } = p.cambio;
    if (this.modo !== modo) {
      this.modo = modo;
      this.marchas.replaceChildren(...MARCHAS[modo].map((m) => el('span', {}, m)));
      this.giro.hidden = modo !== 'manual';
    }
    for (const s of this.marchas.children) s.classList.toggle('ligada', s.textContent === marcha);
    if (modo === 'manual') {
      const rpm = p.carro.trem.rpm;
      this.rpm.style.setProperty('--rpm', String(Math.min(1, rpm / (ROTACAO.corte + 400))));
      this.rpm.style.setProperty('--cor', rpm > ROTACAO.corte - 400 ? 'var(--vermelho)' : 'var(--texto)');
      this.texto(this.rpmTexto, `${Math.round(rpm / 50) * 50} rpm`);
    }
  }
}
