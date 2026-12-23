import { gravar, ler } from '../jogo/ajustes';
import type { Partida } from '../jogo/partida';

const CHAVE = 'imont.sabe.re';
/** Quantas vezes a dica aparece na vida de quem joga. */
const VEZES = 2;

/** A dica da ré: aparece no começo ou se a pessoa pisa no S parado esperando andar para trás. Duas vezes na vida, e some de vez no primeiro R. */
export class LicaoRe {
  /** Quantas vezes já apareceu. Quem já engatou a ré não precisa de mais nenhuma. */
  private vistas = lidas(ler(CHAVE));
  private freando = true;
  private parado = 0;
  /** Até quando a dica está na tela, em ms. */
  private visivelAte = 0;

  constructor(private readonly avisar: (texto: string, segundos: number) => void) {}

  comecou(): void {
    this.freando = true;
    this.mostrar('R engata a ré, W acelera', 6);
  }

  /** Uma vez por quadro, com o carro na mão do jogador. */
  olhar(p: Partida, dt: number): void {
    if (this.vistas >= VEZES) return;
    const freando = p.pedais.freio.valor > 0.05;
    if (freando && !this.freando && this.parado > 0.4) this.mostrar('S só freia. R engata a ré, W acelera', 4);
    this.freando = freando;
    this.parado = Math.abs(p.carro.velocidade) < 0.05 ? this.parado + dt : 0;
  }

  /** Fora do carro não há pedal nem dica dele. */
  saiu(): void {
    this.freando = true;
    this.parado = 0;
    if (performance.now() < this.visivelAte) this.avisar('', 0);
    this.visivelAte = 0;
  }

  aprendeu(): void {
    if (this.vistas < VEZES) this.lembrar(VEZES);
  }

  private mostrar(texto: string, segundos: number): void {
    if (this.vistas >= VEZES) return;
    this.avisar(texto, segundos);
    this.visivelAte = performance.now() + segundos * 1000;
    this.lembrar(this.vistas + 1);
  }

  private lembrar(vistas: number): void {
    this.vistas = vistas;
    gravar(CHAVE, vistas);
  }
}

const CHAVE_MANUAL = 'imont.sabe.manual';

/** As teclas da marcha, uma vez na vida: quando ele sai com o primeiro carro manual. */
export class LicaoManual {
  private sabe = ler(CHAVE_MANUAL) === true;

  constructor(private readonly avisar: (texto: string, segundos: number) => void) {}

  /** Uma vez por quadro. Antes de o carro andar a dica se perderia atrás do menu ou do aviso do freio de mão. */
  olhar({ dirigindo, cambio, carro }: Pick<Partida, 'dirigindo' | 'cambio' | 'carro'>): void {
    if (this.sabe || !dirigindo || cambio.modo !== 'manual' || cambio.descansando || Math.abs(carro.velocidade) < 0.6) return;
    this.sabe = true;
    gravar(CHAVE_MANUAL, true);
    this.avisar('Carro manual: Shift sobe a marcha, Ctrl desce', 5);
  }
}

/** Antes se guardava só `true`, de quem já tinha engatado a ré. */
const lidas = (v: unknown): number => (v === true ? VEZES : typeof v === 'number' ? v : 0);
