import type { Ajustes, Opcoes } from './ajustes';
import type { ComandoCompleto } from './partida';
import { VolanteTeclado, volantePorDedo } from './volante';

/** Coisas que acontecem uma vez a cada toque de tecla. */
export type Acao = 'camera' | 'recomecar' | 're' | 'subir' | 'descer' | 'neutro' | 'som' | 'ajustes' | 'pausar' | 'espelhos' | 'seguir' | 'setaEsquerda' | 'setaDireita' | 'alerta';

/** A tecla E fica livre: é de entrar e sair do carro. */
export const ACOES: Readonly<Record<string, Acao>> = {
  KeyC: 'camera', Backspace: 'recomecar', KeyR: 're', KeyM: 'som', KeyT: 'ajustes', Escape: 'pausar', KeyN: 'neutro', KeyF: 'espelhos', Enter: 'seguir',
  Comma: 'setaEsquerda', Period: 'setaDireita', KeyP: 'alerta',
  ShiftLeft: 'subir', ShiftRight: 'subir', ControlLeft: 'descer', ControlRight: 'descer',
};

/** Teclado e trackpad. Guarda o ângulo do volante e devolve o comando do instante. */
export class Entrada {
  private readonly teclas = new Set<string>();
  volante = new VolanteTeclado(1);
  private maximo = 1;
  /** Comando imposto por teste automático, chamado a cada passo da física; nulo = jogador de verdade. */
  imposto: (() => Partial<ComandoCompleto>) | null = null;
  ativo = false;
  aoAgir: (a: Acao) => void = () => undefined;
  /** Arrastar o ponteiro na tela, para o olhar livre. */
  aoArrastar: (dx: number, dy: number) => void = () => undefined;
  private arrastando = false;

  constructor(private readonly alvo: HTMLElement, public ajustes: Ajustes, public opcoes: Opcoes) {
    addEventListener('keydown', (e) => this.apertar(e));
    addEventListener('keyup', (e) => {
      this.teclas.delete(e.code);
      // no macOS as teclas soltas junto com Command não avisam
      if (e.key === 'Meta') this.teclas.clear();
    });
    addEventListener('blur', () => this.teclas.clear());
    alvo.addEventListener('pointerdown', () => {
      if (this.ativo && this.opcoes.direcao === 'trackpad') void this.prender();
      else this.arrastando = true;
    });
    addEventListener('pointerup', () => (this.arrastando = false));
    addEventListener('mousemove', (e) => this.mover(e));
    document.addEventListener('pointerlockchange', () => {
      // Esc solta o ponteiro: vira pausa
      if (!this.preso && this.ativo && this.opcoes.direcao === 'trackpad') this.aoAgir('pausar');
    });
  }

  /** Cada carro tem o seu curso de volante, em radianos do centro ao batente. */
  usarVolante(maximo: number): void {
    this.maximo = maximo;
    this.volante = new VolanteTeclado(maximo);
  }

  get preso(): boolean {
    return document.pointerLockElement === this.alvo;
  }

  /** Prende o ponteiro com movimento bruto; se o navegador recusar, prende do jeito comum. */
  async prender(): Promise<void> {
    if (this.preso) return;
    try {
      await this.alvo.requestPointerLock({ unadjustedMovement: true });
    } catch {
      try {
        await this.alvo.requestPointerLock();
      } catch {
        // sem ponteiro preso o volante fica no teclado; um novo clique tenta de novo
      }
    }
  }

  soltar(): void {
    if (this.preso) document.exitPointerLock();
  }

  private apertar(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement && e.code !== 'KeyT' && e.code !== 'Escape') return;
    if (e.metaKey) return;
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
      this.volante.angulo = volantePorDedo(this.volante.angulo, e.movementX, this.ajustes.sensibilidadeTrackpad, this.maximo);
    } else if (this.arrastando) this.aoArrastar(e.movementX, e.movementY);
  }

  tecla(...codigos: string[]): boolean {
    return codigos.some((c) => this.teclas.has(c));
  }

  /** Chamado uma vez por passo da física. */
  comando(velocidade: number, dt: number): ComandoCompleto {
    if (this.imposto) return { frente: 0, tras: 0, volante: 0, freioMao: 0, analogico: true, meioPe: false, ...this.imposto() };
    const lado = Number(this.tecla('KeyA', 'ArrowLeft')) - Number(this.tecla('KeyD', 'ArrowRight'));
    const pelaTecla = this.opcoes.direcao === 'teclado' || lado !== 0;
    if (pelaTecla) {
      this.volante.passo(lado, velocidade, { rapidez: this.ajustes.giroVolante, retorno: this.ajustes.voltaVolante }, dt);
    }
    return {
      frente: Number(this.tecla('KeyW', 'ArrowUp')),
      tras: Number(this.tecla('KeyS', 'ArrowDown')),
      freioMao: Number(this.tecla('Space')),
      volante: this.volante.angulo / this.maximo,
      analogico: false,
      meioPe: this.tecla('AltLeft', 'AltRight'),
    };
  }

  zerar(): void {
    this.volante.angulo = 0;
  }
}
