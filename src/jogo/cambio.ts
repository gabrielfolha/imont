import type { Transmissao } from '../carros/tipos';
import type { Marcha } from '../fisica/trem';

/** O que o jogador pede com os pés e as mãos. Tudo de 0 a 1, volante de -1 (direita) a 1 (esquerda). */
export interface Comando {
  frente: number;
  tras: number;
  volante: number;
  freioMao: number;
  /**
   * Pedais como em jogo de ação, no automático: parado, soltar e apertar o de trás dá ré, e os dois
   * trocam de papel. Sem isso, frente é sempre o acelerador e trás é sempre o freio, em qualquer
   * marcha, e o sentido é o da alavanca.
   */
  emJogo?: boolean;
}

export const COMANDO_NEUTRO: Comando = { frente: 0, tras: 0, volante: 0, freioMao: 0 };
export type ModoCambio = 'automatico' | 'manual';
/** O que se escolhe nos ajustes: o câmbio que cada carro tem na ficha, ou o mesmo em todos. */
export type EscolhaCambio = 'carro' | ModoCambio;

/** Como se troca de marcha neste carro. Dupla embreagem e CVT também têm P R N D. */
export const modoDe = (escolha: EscolhaCambio, { tipo }: Pick<Transmissao, 'tipo'>): ModoCambio => (escolha !== 'carro' ? escolha : tipo === 'manual' ? 'manual' : 'automatico');

const LIMIAR = 0.08;
const PARADO = 0.07;
/** Até esta velocidade (m/s) a ré entra. */
const QUASE_PARADO = 0.6;
/** Até esta (uns 15 km/h), a tecla R pede a ré e o carro vai parando para ela entrar. */
const DEVAGAR = 4.2;
/** Pé no freio enquanto a marcha pedida não entra. */
const FREIO_ESPERA = 0.25;
/** Segundos de acelerador que veio apertado de antes. */
const INSISTIU = 0.4;
/** Em modo de jogo, parado no freio por este tempo, o automático vai sozinho para P e segura o carro. */
const TEMPO_P = 0.7;
/** Freio de quem acabou de sentar ou de parar para isso e ainda não mexeu em nada. */
export const PE_NO_FREIO = 0.6;

/** As marchas da alavanca, na ordem em que aparecem no painel. No manual são as da ficha; o CVT não tem degraus. */
export function alavanca(modo: ModoCambio, { tipo, marchas }: Pick<Transmissao, 'tipo' | 'marchas'>): Marcha[] {
  if (modo === 'automatico') return ['P', 'R', 'N', 'D'];
  return ['R', 'N', ...(tipo === 'cvt' ? (['D'] as Marcha[]) : marchas.map((_, i) => String(i + 1) as Marcha))];
}

/**
 * Frente acelera e trás freia, sempre. A marcha só muda pela alavanca: R engata a ré e volta para a
 * frente. No automático, o primeiro toque no acelerador tira do P; no manual, ele põe a primeira, e
 * dali as marchas sobem e descem em sequência. A embreagem é do jogo: o motor não morre.
 * `emJogo` troca os pedais, no automático, pelo jeito dos jogos de ação.
 */
export class Cambio {
  private agora: Marcha = 'P';
  /** No manual não há P: até o primeiro toque no acelerador ou na alavanca, o pé segura o carro no freio. */
  peNoFreio = false;
  private apertouFrente = false;
  private apertouTras = false;
  /** Há quanto tempo o acelerador está apertado. */
  private acelerando = 0;
  private parado = 0;
  /** Marcha pedida pela tecla R que ainda não entrou, porque o carro está andando. */
  esperando: Marcha | null = null;

  /** Posições da alavanca neste carro. */
  readonly posicoes: readonly Marcha[];
  /** A primeira das de andar para a frente. */
  private readonly saida: Marcha;

  constructor(readonly modo: ModoCambio, transmissao: Pick<Transmissao, 'tipo' | 'marchas'>) {
    this.posicoes = alavanca(modo, transmissao);
    this.saida = this.posicoes[this.posicoes.indexOf('N') + 1]!;
    this.zerar();
  }

  get marcha(): Marcha {
    return this.agora;
  }

  /** Quem mexe na alavanca já não está em descanso. */
  set marcha(m: Marcha) {
    this.agora = m;
    this.peNoFreio = false;
  }

  /** Ainda está como quando sentou: em P ou, no manual, com o pé no freio. */
  get descansando(): boolean {
    return this.peNoFreio || this.agora === 'P';
  }

  passo(c: Comando, velocidade: number, dt: number): { marcha: Marcha; acelerador: number; freio: number } {
    const frente = c.frente > LIMIAR;
    const tras = c.tras > LIMIAR;
    const novoFrente = frente && !this.apertouFrente;
    const novoTras = tras && !this.apertouTras;
    this.apertouFrente = frente;
    this.apertouTras = tras;
    this.acelerando = frente ? this.acelerando + dt : 0;
    if (this.esperando) {
      if (Math.abs(velocidade) > QUASE_PARADO) return { marcha: 'N', acelerador: 0, freio: Math.max(c.tras, FREIO_ESPERA) };
      this.engatar(this.esperando);
    }
    if (this.modo === 'manual') {
      const pisou = novoFrente || this.acelerando > INSISTIU;
      if (this.peNoFreio) {
        if (!pisou) return { marcha: this.marcha, acelerador: 0, freio: Math.max(c.tras, PE_NO_FREIO) };
        this.marcha = this.marcha === 'N' ? this.saida : this.marcha;
      }
      // quem parou em marcha alta sai em primeira, senão o carro mal se mexe
      const alta = this.posicoes.indexOf(this.marcha) > this.posicoes.indexOf(this.saida) + 1;
      if (novoFrente && alta && Math.abs(velocidade) < QUASE_PARADO) this.marcha = this.saida;
      return { marcha: this.marcha, acelerador: c.frente, freio: c.tras };
    }
    if (!c.emJogo) {
      // quem já vinha com o W apertado da tela anterior também sai, se insistir
      if ((novoFrente || this.acelerando > INSISTIU) && (this.marcha === 'P' || this.marcha === 'N')) this.marcha = 'D';
      return { marcha: this.marcha, acelerador: this.marcha === 'P' || this.marcha === 'N' ? 0 : c.frente, freio: c.tras };
    }
    const parado = Math.abs(velocidade) < PARADO;
    this.parado = parado ? this.parado + dt : 0;
    if (parado || this.marcha === 'P' || this.marcha === 'N') {
      if (novoFrente && !tras) this.marcha = 'D';
      else if (novoTras && !frente) this.marcha = 'R';
    }
    const { acelerador, freio } = this.pedaisAutomatico(c);
    const segurando = freio > LIMIAR || c.freioMao > 0.5;
    if (this.parado > TEMPO_P && segurando && acelerador < LIMIAR && this.marcha !== 'N') this.marcha = 'P';
    return { marcha: this.marcha, acelerador, freio };
  }

  private pedaisAutomatico(c: Comando): { acelerador: number; freio: number } {
    if (this.marcha === 'D') return { acelerador: c.frente, freio: c.tras };
    if (this.marcha === 'R') return { acelerador: c.tras, freio: c.frente };
    return { acelerador: 0, freio: Math.max(c.frente, c.tras) };
  }

  /** Sobe (1) ou desce (-1) uma marcha no manual. Devolve falso se a troca não foi aceita. */
  trocar(sentido: 1 | -1, velocidade: number): boolean {
    if (this.modo !== 'manual') return false;
    const nova = this.posicoes[this.posicoes.indexOf(this.marcha) + sentido];
    if (!nova || (nova === 'R' && Math.abs(velocidade) > QUASE_PARADO)) return false;
    // de ré andando não engata primeira de uma vez
    if (nova === this.saida && velocidade < -QUASE_PARADO) return false;
    this.engatar(nova);
    return true;
  }

  /**
   * Tecla R: engata a ré ou volta para a frente. Andando devagar, o carro para e só então a marcha
   * entra; outro toque desiste. Devolve falso se vai rápido demais para isso.
   */
  alternarRe(velocidade: number): boolean {
    if (this.esperando) {
      this.esperando = null;
      return true;
    }
    if (Math.abs(velocidade) > DEVAGAR) return false;
    const nova = this.marcha === 'R' ? this.saida : 'R';
    if (Math.abs(velocidade) > QUASE_PARADO) this.esperando = nova;
    else this.engatar(nova);
    return true;
  }

  /** A alavanca como outro motorista a deixou. Se este câmbio não tem a posição, fica no neutro ou, no automático, em P. */
  receber(marcha: Marcha): void {
    this.zerar();
    if (this.modo === 'manual' && this.posicoes.includes(marcha)) this.agora = marcha;
  }

  /**
   * Toma o lugar de `velho` no mesmo carro, no meio do caminho: quem está andando continua na marcha
   * em que está. `engatada` é a que o D tinha escolhido.
   */
  continuar(velho: Cambio, engatada: number): void {
    if (velho.descansando) return;
    const { marcha } = velho;
    const ultima = this.posicoes.length - 1;
    const aFrente = this.modo === 'automatico' ? 'D' : this.posicoes[Math.min(ultima, this.posicoes.indexOf('N') + Math.max(1, engatada))]!;
    this.marcha = marcha === 'R' || marcha === 'N' ? marcha : aFrente;
    if (velho.esperando) this.esperando = velho.esperando === 'R' ? 'R' : this.saida;
  }

  private engatar(marcha: Marcha): void {
    this.marcha = marcha;
    this.esperando = null;
    this.parado = 0;
  }

  /** Missão terminada: o automático vai para P. */
  estacionar(): void {
    this.esperando = null;
    if (this.modo === 'automatico') this.marcha = 'P';
  }

  zerar(): void {
    this.marcha = this.modo === 'manual' ? 'N' : 'P';
    this.peNoFreio = this.modo === 'manual';
    this.esperando = null;
    this.parado = this.acelerando = 0;
    this.apertouFrente = this.apertouTras = true;
  }
}
