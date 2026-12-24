import type { FichaCarro } from '../carros';
import type { Ajustes, Opcoes } from './ajustes';
import { Dedo } from './dedo';
import { FreioDeMao } from './freio-mao';
import type { ComandoCompleto, ComandosDeixados } from './partida';
import { Setinha } from './setinha';
import { VolanteTeclado, jeitoDoVolante, volantePorDedo } from './volante';

/** Coisas que acontecem uma vez a cada toque de tecla. */
export type Acao = 'camera' | 'recomecar' | 're' | 'subir' | 'descer' | 'neutro' | 'som' | 'ajustes' | 'pausar' | 'espelhos' | 'seguir' | 'setaEsquerda' | 'setaDireita' | 'alerta' | 'reduzida' | 'teclas' | 'porta' | 'chaves' | 'mapa' | 'marcar' | 'luzAlta' | 'falar' | 'amigos';

export const ACOES: Readonly<Record<string, Acao>> = {
  KeyC: 'camera', Backspace: 'recomecar', KeyR: 're', KeyM: 'mapa', KeyO: 'som', KeyT: 'ajustes', Escape: 'pausar', KeyN: 'neutro', KeyG: 'espelhos', Enter: 'seguir',
  KeyQ: 'setaEsquerda', KeyE: 'setaDireita', KeyP: 'alerta', KeyL: 'reduzida', KeyH: 'teclas', KeyF: 'porta', KeyB: 'chaves', KeyK: 'marcar', KeyJ: 'luzAlta', KeyY: 'falar', KeyI: 'amigos',
  ShiftLeft: 'subir', ShiftRight: 'subir', ControlLeft: 'descer', ControlRight: 'descer',
};

/** Pontos num evento só. Nenhum dedo anda isto: é o salto que o navegador dá às vezes ao prender o ponteiro. */
const SALTO = 250;
/** Parte da rapidez do volante que sobra com o motor apagado. */
const VOLANTE_PESADO = 0.35;
/** O Esc que solta o ponteiro ainda pode chegar como tecla até este tempo (ms) depois: não é outro toque. */
const MESMO_ESC = 300;

/** Teclado e trackpad. Guarda o ângulo do volante e devolve o comando do instante. */
export class Entrada {
  private readonly teclas = new Set<string>();
  volante = new VolanteTeclado(1);
  private maximo = 1;
  private readonly dedo = new Dedo();
  private readonly freioDeMao = new FreioDeMao();
  /** Comando imposto por teste automático, chamado a cada passo da física; nulo = jogador de verdade. */
  imposto: (() => Partial<ComandoCompleto>) | null = null;
  ativo = false;
  /** O jogador está fora do carro: o ponteiro gira a câmera, e as teclas andam. */
  aPe = false;
  /** Com o motor apagado não há direção hidráulica: o volante gira devagar. */
  pesado = false;
  aoAgir: (a: Acao) => void = () => undefined;
  /** Mexer o ponteiro preso, ou arrastar solto, para o olhar livre. */
  aoArrastar: (dx: number, dy: number) => void = () => undefined;
  /** Agora um clique na rua prende o ponteiro. */
  podePrender: () => boolean = () => true;
  /** Foi um clique na rua que prendeu o ponteiro da última vez. */
  prendeuNoClique = false;
  /** Mexeu o mouse solto no último instante. */
  get mexeu(): boolean {
    return performance.now() - this.mexeuEm < 200;
  }
  private mexeuEm = -1e4;
  private arrastando = false;
  /** O jogador vinha com o ponteiro preso: depois de uma pausa ou de um painel ele volta a prender. */
  private querPreso = false;
  /** Quem soltou foi o jogo, e não o Esc. */
  private larguei = false;
  private soltouEm = -1e4;
  /** O ponteiro estava preso até agora. */
  private vinhaPreso = false;
  /** O navegador ainda vai responder se prende o ponteiro. */
  private pedindo = false;

  constructor(private readonly alvo: HTMLElement, public ajustes: Ajustes, public opcoes: Opcoes) {
    addEventListener('keydown', (e) => this.apertar(e));
    addEventListener('keyup', (e) => {
      this.teclas.delete(e.code);
      // no macOS as teclas soltas junto com Command não avisam
      if (e.key === 'Meta') this.teclas.clear();
    });
    addEventListener('blur', () => this.teclas.clear());
    alvo.addEventListener('pointerdown', () => {
      if (this.preso) return this.dedo.soltar();
      // se o navegador recusar o ponteiro preso, dirigindo pelo teclado ainda dá para arrastar
      this.arrastando = !this.ativo || !(this.peloTrackpad || this.aPe);
      if (!this.ativo || !this.podePrender()) return;
      this.prendeuNoClique = true;
      void this.prender();
    });
    addEventListener('pointerup', () => (this.arrastando = false));
    addEventListener('mousemove', (e) => this.mover(e));
    document.addEventListener('pointerlockchange', () => {
      const { larguei, vinhaPreso } = this;
      this.larguei = false;
      this.vinhaPreso = this.preso;
      if (this.preso) return void (this.querPreso = true);
      // só é o Esc se havia ponteiro preso: quem volta de outra página recebe um aviso de solto antes do primeiro preso
      if (larguei || !vinhaPreso) return;
      this.querPreso = this.prendeuNoClique = false;
      this.soltouEm = performance.now();
      // Esc solta o ponteiro: a pé, e com o volante nele, vira pausa. Dirigindo pelo teclado o jogo segue
      if (this.ativo && !this.soOlha) this.aoAgir('pausar');
    });
    new Setinha(alvo, () => this.ativo && !this.preso);
  }

  /** Cada carro tem o seu curso de volante, em radianos do centro ao batente, o seu jeito de virar e o seu freio de mão. */
  usarVolante(maximo: number, ficha?: FichaCarro): void {
    this.freioDeMao.eletrico = !!ficha?.freioEletrico;
    this.maximo = maximo;
    this.volante = new VolanteTeclado(maximo, ficha && jeitoDoVolante(ficha));
  }

  private get leveza(): number {
    return this.pesado ? VOLANTE_PESADO : 1;
  }

  /** O dedo vira o volante, com ou sem os pedais. */
  get peloTrackpad(): boolean {
    return this.opcoes.direcao !== 'teclado';
  }

  /** Dirigindo pelo teclado, o ponteiro preso só olha em volta. */
  private get soOlha(): boolean {
    return !this.peloTrackpad && !this.aPe;
  }

  /** Onde o dedo está na zona dos pedais, para mostrar na tela; nulo nos outros modos. */
  get pe(): { posicao: number; zona: number } | null {
    return this.opcoes.direcao === 'pedais' ? { posicao: this.dedo.pe, zona: this.ajustes.zonaNeutra } : null;
  }

  /** Tira o dedo dos pedais: um clique, a troca de marcha para a ré. */
  tirarPe(): void {
    this.dedo.soltar();
  }

  get preso(): boolean {
    return document.pointerLockElement === this.alvo;
  }

  /** Prende o ponteiro com movimento bruto; se o navegador recusar, prende do jeito comum. */
  async prender(): Promise<void> {
    // o segundo pedido soltaria o primeiro
    if (this.preso || this.pedindo) return;
    this.pedindo = true;
    try {
      await this.alvo.requestPointerLock({ unadjustedMovement: true });
    } catch {
      try {
        await this.alvo.requestPointerLock();
      } catch {
        // sem ponteiro preso o volante fica no teclado; um novo clique tenta de novo
      }
    } finally {
      this.pedindo = false;
    }
  }

  /** De volta ao jogo: prende o ponteiro de quem precisa dele preso ou já vinha assim. */
  async retomar(): Promise<void> {
    if (!this.imposto && (!this.soOlha || this.querPreso)) await this.prender();
  }

  soltar(): void {
    this.dedo.soltar();
    if (!this.preso) return;
    this.larguei = true;
    document.exitPointerLock();
  }

  private apertar(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement && e.code !== 'KeyT' && e.code !== 'Escape') return;
    if (e.metaKey) return;
    // dirigindo pelo teclado, o primeiro Esc só devolve a setinha
    if (e.code === 'Escape' && this.ativo && this.soOlha) {
      if (this.preso) return document.exitPointerLock();
      if (performance.now() - this.soltouEm < MESMO_ESC) return;
    }
    // Enter num botão já é um clique
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return;
    const jogo = ['Space', 'Backspace', 'AltLeft', 'AltRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
    if (this.ativo && (jogo.includes(e.code) || e.altKey || e.ctrlKey)) e.preventDefault();
    if (!e.repeat) {
      this.teclas.add(e.code);
      const a = ACOES[e.code];
      if (a) this.aoAgir(a);
    }
  }

  private mover(e: MouseEvent): void {
    if (this.preso && this.ativo) {
      if (Math.abs(e.movementX) > SALTO || Math.abs(e.movementY) > SALTO) return;
      if (this.soOlha || this.aPe) return this.aoArrastar(e.movementX, e.movementY);
      const { inverterPedais, inverterVolante, sensibilidadePedal } = this.ajustes;
      const x = inverterVolante ? -e.movementX : e.movementX;
      const y = inverterPedais ? -e.movementY : e.movementY;
      const giro = this.opcoes.direcao === 'pedais' ? this.dedo.mover(x, y, sensibilidadePedal) : x;
      this.volante.angulo = volantePorDedo(this.volante.angulo, giro, this.ajustes.sensibilidadeTrackpad * this.leveza, this.maximo);
      return;
    }
    if (e.movementX || e.movementY) this.mexeuEm = performance.now();
    if (this.arrastando) this.aoArrastar(e.movementX, e.movementY);
  }

  tecla(...codigos: string[]): boolean {
    return codigos.some((c) => this.teclas.has(c));
  }

  /** Teclas de quem está a pé. */
  andar(): { frente: number; lado: number; correr: boolean } {
    if (!this.ativo) return { frente: 0, lado: 0, correr: false };
    const t = (...c: string[]) => Number(this.tecla(...c));
    return { frente: t('KeyW', 'ArrowUp') - t('KeyS', 'ArrowDown'), lado: t('KeyA', 'ArrowLeft') - t('KeyD', 'ArrowRight'), correr: this.tecla('ShiftLeft', 'ShiftRight') };
  }

  /** Já fora do banco: ninguém mexe em nada até a física saber que ele desceu. */
  largado(): ComandoCompleto {
    return { frente: 0, tras: 0, volante: this.volante.angulo / this.maximo, freioMao: Number(this.freioDeMao.puxado), analogico: true, meioPe: false };
  }

  /** Deixa a alavanca do freio de mão puxada, como quem vai descer. */
  puxarFreio(): void {
    this.freioDeMao.puxado = true;
  }

  /** Chamado uma vez por passo da física. */
  comando(velocidade: number, dt: number): ComandoCompleto {
    if (this.imposto) return { frente: 0, tras: 0, volante: 0, freioMao: 0, analogico: true, meioPe: false, ...this.imposto() };
    const lado = Number(this.tecla('KeyA', 'ArrowLeft')) - Number(this.tecla('KeyD', 'ArrowRight'));
    const pelaTecla = !this.peloTrackpad || lado !== 0;
    if (pelaTecla) {
      this.volante.passo(lado, velocidade, { rapidez: this.ajustes.giroVolante * this.leveza, retorno: this.ajustes.voltaVolante }, dt);
    }
    const teclas = { frente: Number(this.tecla('KeyW', 'ArrowUp')), tras: Number(this.tecla('KeyS', 'ArrowDown')) };
    // uma tecla de pedal manda no dedo, e o dedo recomeça do meio
    const pelaTeclaPedal = teclas.frente + teclas.tras > 0;
    if (pelaTeclaPedal) this.dedo.soltar();
    const dedo = this.opcoes.direcao === 'pedais';
    const peloDedo = dedo && !pelaTeclaPedal;
    return {
      ...(peloDedo ? this.dedo.pedais(this.ajustes.zonaNeutra) : teclas),
      freioMao: Number(this.freioDeMao.passo(this.tecla('Space'), velocidade, dt)),
      volante: this.volante.angulo / this.maximo,
      analogico: peloDedo,
      // com o dedo os pedais são sempre como no carro: ele não solta e aperta, desliza
      emJogo: this.opcoes.pedais === 'jogo' && !dedo,
      meioPe: this.tecla('AltLeft', 'AltRight'),
    };
  }

  /** As mãos chegam a comandos que alguém já deixou assim. */
  receber({ volante, freioMao }: ComandosDeixados): void {
    this.volante.angulo = volante * this.maximo;
    this.dedo.soltar();
    this.freioDeMao.receber(freioMao > 0.5, this.tecla('Space'));
  }

  zerar(): void {
    this.volante.angulo = 0;
    this.dedo.soltar();
    this.freioDeMao.zerar(this.tecla('Space'));
  }
}
