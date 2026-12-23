import type { NomeGesto } from '../anim/gestos';
import { type Ocasiao, frase } from '../falas';
import { darAVolta } from '../mente/vao';
import type { CarroComPortas } from '../pela-porta';
import type { Personagem, Ponto } from './personagem';
import { distancia } from '../mente/plano';
import { DE_FRENTE, type Maos, Troca } from './troca';

/** O lugar em que os clientes chegam, somem e esperam. `rumo` é para onde a porta olha. */
export interface Fachada {
  dentro: Ponto;
  fora: Ponto;
  /** Na calçada, ao lado da porta. */
  espera: Ponto;
  rumo: number;
}

/** Quem recebe a chave. */
export interface Atendente extends Maos {
  /** Está de pé na rua, e não dentro de um carro nem passando pela porta. */
  readonly aPe: boolean;
  readonly rapidez: number;
  /** Uma cena curta em que o jogador não manda nele. */
  ocupado: boolean;
}

export type Estado = 'vindo' | 'chegando' | 'comAChave' | 'entregando' | 'jantando' | 'saindo' | 'esperando' | 'acertando' | 'indo' | 'aoVolante' | 'foi';

export interface Acerto {
  valor: number;
  toques: number;
  /** Quanta paciência tinha sobrado, de 1 a 0. */
  paciencia: number;
  /** O ponteiro do tanque voltou mais baixo. */
  gasolina?: boolean;
}

/** A que distância o cliente vai até o manobrista, e a que distância o chama. */
const PERTO = 3.2;
const LONGE = 7;
/** Daqui o manobrista espera parado, em metros. */
const ESPERA = 2.2;
const ESPERANDO: readonly NomeGesto[] = ['relogio', 'cocar', 'relogio'];

/** Um cliente do restaurante: chega dirigindo, entrega a chave, janta, espera o carro e vai embora. Quem conta o tempo e a gorjeta é a missão. */
export class Cliente {
  estado: Estado = 'jantando';
  /** De 1 a 0, contada por quem manda na missão. Muda o que ele diz e como espera. */
  paciencia = 1;
  carro: CarroComPortas | null = null;
  aoMudar: (e: Estado) => void = () => undefined;
  private faixa = 0;
  private proxima = 0;
  private ha = 0;
  private troca: Troca | null = null;

  constructor(readonly quem: Personagem, private readonly casa: Fachada, private readonly manobrista: Atendente) {}

  private dizer(o: Ocasiao): void {
    this.quem.p.dizer(frase(o, this.quem.p.sorte));
  }

  private ir(e: Estado): void {
    this.estado = e;
    this.ha = this.proxima = 0;
    this.aoMudar(e);
  }

  /** Uma vez por quadro. */
  passo(dt: number): void {
    this.ha += dt;
    const { p } = this.quem;
    // caiu no meio da troca: cada um recolhe a mão, e a cena recomeça quando ele levantar
    if (p.caida && this.troca) this.largarTroca();
    p.paciencia = this.estado === 'esperando' ? this.paciencia : null;
    this.quem.passo(dt);
  }

  private largarTroca(): void {
    this.troca?.largar();
    this.troca = null;
    this.manobrista.ocupado = false;
  }

  private carroNoCaminho(ate: Ponto): Ponto[] {
    const { p } = this.quem;
    const forma = this.quem.formaDe(this.carro!);
    return darAVolta(forma, [p.x, p.z], [ate[0], ate[1]]);
  }

  /** Vem ao volante deste carro. */
  vir(carro: CarroComPortas): void {
    this.largarTroca();
    this.carro = carro;
    this.quem.parar().sentarEm(carro);
    this.ir('vindo');
  }

  /** O carro dele chegou, e o manobrista ainda está dentro. */
  chamar(): void {
    if (this.estado !== 'esperando') return;
    this.dizer('dentro');
    this.quem.p.fazer('chamar');
    this.proxima = 6;
  }

  /** Está neste carro, parado na frente do restaurante. Desce, espera na calçada e entrega a chave dizendo `fala`. */
  chegar(carro: CarroComPortas, fala: string): void {
    const { quem, casa } = this;
    this.carro = carro;
    this.ir('chegando');
    quem.parar().sentarEm(carro).esperar(0.5).descer()
      .irPor(() => this.carroNoCaminho(casa.espera), casa.rumo)
      .chamar(() => (this.ir('comAChave'), this.dizer('chegou')))
      .depois((dt) => this.comAChave(dt));
    this.entregar(fala);
  }

  private entregar(fala: string): void {
    const { quem, casa } = this;
    let recebeu = false;
    quem
      .depois((dt) => {
        if (recebeu || !this.manobrista.aPe) return true;
        if (!this.dar(dt, 'chave')) return false;
        return (recebeu = true);
      })
      .chamar(() => (recebeu ? quem.p.dizer(fala) : this.dizer('jaEntrou')))
      .chamar(() => this.ir('entregando'))
      .esperar(0.7)
      .irPor(() => [casa.fora]).atravessar(...casa.dentro).sumir().chamar(() => this.ir('jantando'));
  }

  /** Parado com a chave na mão, até o manobrista chegar perto (ou ir entrando no carro). */
  private comAChave(dt: number): boolean {
    const { p } = this.quem;
    const { manobrista: m } = this;
    const longe = Math.hypot(m.x - p.x, m.z - p.z);
    if (!m.aPe && this.ha > 2.5) return true;
    if (m.aPe && longe < PERTO && m.rapidez < 2.6 && this.ha > 1) return true;
    this.quem.virar(dt, m.aPe && longe < LONGE * 2 ? Math.atan2(m.x - p.x, m.z - p.z) : this.casa.rumo);
    p.olhar = [m.x, 1.5, m.z];
    if ((this.proxima += dt) > 7) {
      this.proxima = p.sorte() * -4;
      this.dizer('chave');
      p.fazer(longe > LONGE ? 'chamar' : 'relogio');
    }
    return false;
  }

  /** Vai até o manobrista e as mãos se encontram. `ao` é quem dá: o cliente ou o manobrista. */
  private dar(dt: number, o: 'chave' | 'nota', ao: 'cliente' | 'manobrista' = 'cliente'): boolean {
    const { quem, manobrista: m } = this;
    const { p } = quem;
    if (!this.troca) {
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      const { onde: [x, z], livre } = this.deFrentePara(m);
      if (d < ESPERA && livre) m.ocupado = true;
      if ((!livre || Math.abs(d - DE_FRENTE) > 0.06) && !quem.encostar(dt, x, z, this.carro)) return false;
      m.ocupado = true;
      this.troca = ao === 'cliente' ? new Troca(quem.maos, m, o) : new Troca(m, quem.maos, o);
    }
    if (!this.troca.passo(dt)) return false;
    this.largarTroca();
    if (ao === 'cliente' && o === 'nota') m.fazer('guardar');
    return true;
  }

  /** Um passo à frente do manobrista, do lado em que o cliente está. Com o carro no meio (`livre` falso), o lado mais perto fora dele. */
  private deFrentePara(m: Maos): { onde: Ponto; livre: boolean } {
    const { p } = this.quem;
    const dele = Math.atan2(p.x - m.x, p.z - m.z);
    const forma = this.carro && this.quem.formaDe(this.carro);
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = dele + (k * Math.PI) / 6;
      const onde: Ponto = [m.x + Math.sin(a) * DE_FRENTE, m.z + Math.cos(a) * DE_FRENTE];
      if (!forma || distancia(forma, ...onde).d > 0.25) return { onde, livre: k === 0 };
    }
    return { onde: [m.x, m.z], livre: false };
  }

  /** Terminou de jantar: sai, diz o que quer e espera o carro na calçada. */
  pedir(fala: string): void {
    const { quem, casa } = this;
    this.faixa = 0;
    this.paciencia = 1;
    this.ir('saindo');
    quem.parar().aparecer(casa.dentro[0], casa.dentro[1], casa.rumo).atravessar(...casa.fora).irPor(() => [casa.espera], casa.rumo)
      .chamar(() => (quem.p.dizer(fala, 5), this.ir('esperando')))
      .depois((dt) => this.esperar(dt));
  }

  /** Olha o relógio, cruza os braços e reclama, cada vez mais, conforme a paciência acaba. */
  private esperar(dt: number): boolean {
    const { p } = this.quem;
    const faixa = this.paciencia > 0.72 ? 0 : this.paciencia > 0.3 ? 1 : 2;
    this.quem.virar(dt, this.casa.rumo);
    p.humor = [0.2, -0.35, -1][faixa]!;
    this.proxima -= dt;
    if (faixa > this.faixa) {
      this.faixa = faixa;
      this.proxima = 0;
    }
    if (this.ha < 5.5 || this.proxima > 0) return false;
    this.proxima = [15, 11, 7.5][faixa]! * (0.8 + p.sorte() * 0.5);
    const u = p.sorte();
    if (u < [0.35, 0.6, 0.85][faixa]!) {
      this.dizer((['espera', 'demora', 'esgotou'] as const)[faixa]!);
      p.fazer(faixa === 2 ? 'reclamar' : 'relogio');
    } else if (u < 0.8) p.fazer(ESPERANDO[Math.floor(p.sorte() * ESPERANDO.length)]!);
    else p.fazer(faixa ? 'bracos' : 'celular', 6);
    return false;
  }

  /** O carro chegou na porta: pega a chave, acerta a gorjeta conforme o serviço, entra e fica ao volante. */
  receber(carro: CarroComPortas, a: Acerto): void {
    const { quem, manobrista: m } = this;
    const { p } = quem;
    this.carro = carro;
    this.paciencia = a.paciencia;
    this.ir('acertando');
    let chamou = 5;
    quem.parar().depois((dt) => {
      if (m.aPe && m.rapidez < 2.6 && Math.hypot(m.x - p.x, m.z - p.z) < 9) return true;
      quem.virar(dt, Math.atan2(m.x - p.x, m.z - p.z));
      if ((chamou += dt) > 8 && !m.aPe) {
        chamou = 0;
        this.dizer('dentro');
        p.fazer('chamar');
      }
      return false;
    });
    if (a.toques > 0) {
      quem.chamar(() => {
        const { pos } = carro.foto();
        p.olhar = [pos[0], 0.7, pos[2]];
        p.humor = -0.6;
        this.dizer('raspou');
      }).fazer('reclamar');
    }
    quem.depois((dt) => this.dar(dt, 'chave', 'manobrista'));
    if (a.valor > 0) {
      quem.chamar(() => {
        p.humor = a.toques || a.gasolina || a.paciencia < 0.3 ? -0.2 : 0.8;
        if (!a.toques) this.dizer(a.gasolina ? 'gasolina' : a.paciencia < 0.5 ? 'demorou' : 'contente');
      }).depois((dt) => this.dar(dt, 'nota')).fazer('agradecer');
    } else quem.dizer(frase('semGorjeta', p.sorte)).fazer('reclamar');
    quem.chamar(() => this.ir('indo')).entrarEm(carro).chamar(() => this.ir('aoVolante'));
  }

  /** Foi embora com o carro. */
  partir(): void {
    this.quem.parar().sumir();
    this.quem.passo(0);
    this.ir('foi');
  }

  /** A missão recomeçou. */
  zerar(): void {
    this.largarTroca();
    this.quem.parar().sumir();
    this.quem.passo(0);
    this.estado = 'jantando';
  }
}
