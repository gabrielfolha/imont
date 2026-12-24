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
  /** A porta mais perto de onde se larga o carro. Com ela, quem chega nem sai de perto dele: dá a chave ou a deixa no contato, e entra por ali. */
  doPatio?: {
    dentro: Ponto;
    fora: Ponto;
    /** Por onde se anda até ela, para quem parou longe. */
    por?(de: Ponto): readonly Ponto[];
  };
}

/** Quem recebe a chave. */
export interface Atendente extends Maos {
  /** Está de pé na rua, e não dentro de um carro nem passando pela porta. */
  readonly aPe: boolean;
  readonly rapidez: number;
  /** Uma cena curta em que o jogador não manda nele. Um cliente de cada vez. */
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
/** Do lado do carro, quanto tempo procura o manobrista antes de deixar a chave no contato, em segundos. */
const PROCURA = 7;
/** Com o carro na porta, quanto espera por quem lhe dê a chave e quanto tenta chegar a ele, antes de deixar a gorjeta com a casa e ir embora, em segundos. */
const [SEM_NINGUEM, SEM_CHEGAR] = [8, 20];
/** Até onde (m) dele, ou do carro que trouxe, o manobrista ainda está por ali. */
const [POR_ALI, DO_CARRO] = [9, 3];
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
  /** O manobrista está parado por causa deste cliente, e não de outro. */
  private comigo = false;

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
    if (this.comigo) this.manobrista.ocupado = this.comigo = false;
  }

  private segurar(): void {
    this.manobrista.ocupado = this.comigo = true;
  }

  /** O manobrista está de pé e não está com outro cliente. */
  private get atende(): boolean {
    const { manobrista: m } = this;
    return m.aPe && (this.comigo || !m.ocupado);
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

  /** Parou na faixa de entrega: desce e dá a chave a quem estiver por perto ou, sem ninguém, deixa no contato e vai jantar. */
  private largar(fala: string, { dentro, fora, por }: NonNullable<Fachada['doPatio']>): void {
    const { quem } = this;
    let deu = false;
    quem.parar().sentarEm(this.carro!).esperar(0.5).descer()
      .chamar(() => (this.ir('comAChave'), this.dizer('chegou')))
      .depois((dt) => this.procurar(dt))
      .depois((dt) => {
        if (deu || !this.atende || this.longe > LONGE * 1.5 || (!this.troca && this.ha > PROCURA * 2.5)) return true;
        return (deu = this.dar(dt, 'chave'));
      })
      .chamar(() => {
        // ele pode ter entrado noutro carro no meio da conversa
        this.largarTroca();
        if (deu) fala && quem.p.dizer(fala);
        else this.dizer('noContato');
        this.ir('entregando');
      })
      .esperar(0.7)
      .irPor(() => {
        const [primeiro = fora, ...resto] = [...(por?.([quem.p.x, quem.p.z]) ?? []), fora];
        return [...this.carroNoCaminho(primeiro), ...resto];
      }).atravessar(...dentro).sumir().chamar(() => this.ir('jantando'));
  }

  /** Metros até o manobrista. */
  private get longe(): number {
    const { manobrista: m, quem: { p } } = this;
    return Math.hypot(m.x - p.x, m.z - p.z);
  }

  /** O manobrista está perto dele ou ao lado do carro, que pode ter parado na outra ponta da frente do restaurante. */
  private get porAli(): boolean {
    const { manobrista: m, carro } = this;
    return this.longe < POR_ALI || (!!carro && distancia(this.quem.formaDe(carro), m.x, m.z).d < DO_CARRO);
  }

  /** De pé ao lado do carro, com a chave na mão: acena para o manobrista até ele estar perto ou acabar a vontade de esperar. */
  private procurar(dt: number): boolean {
    const { manobrista: m, quem: { p } } = this;
    if (this.ha > PROCURA || (!m.aPe && this.ha > 1.5)) return true;
    if (this.atende && this.longe < LONGE && m.rapidez < 2.6 && this.ha > 0.6) return true;
    this.quem.virar(dt, Math.atan2(m.x - p.x, m.z - p.z));
    p.olhar = [m.x, 1.5, m.z];
    if (this.proxima === 0 && this.ha > 1.6) {
      this.proxima = 1;
      p.fazer('chamar');
    }
    return false;
  }

  /** Está neste carro, parado. Desce, entrega a chave dizendo `fala`, se ainda não disse, e entra. */
  chegar(carro: CarroComPortas, fala: string): void {
    const { quem, casa } = this;
    this.carro = carro;
    this.ir('chegando');
    if (casa.doPatio) return this.largar(fala, casa.doPatio);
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
      .chamar(() => (recebeu ? fala && quem.p.dizer(fala) : this.dizer('jaEntrou')))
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
    if (m.ocupado && !this.comigo) {
      quem.virar(dt, Math.atan2(m.x - p.x, m.z - p.z));
      return false;
    }
    if (!this.troca) {
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      const { onde: [x, z], livre } = this.deFrentePara(m);
      if (d < ESPERA && livre) this.segurar();
      if ((!livre || Math.abs(d - DE_FRENTE) > 0.06) && !quem.encostar(dt, x, z, this.carro)) return false;
      this.segurar();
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

  /**
   * O carro chegou na porta: pega a chave, acerta a gorjeta conforme o serviço, entra e fica ao volante. Se o manobrista já foi
   * atrás de outro carro, não fica plantado na frente do restaurante: a chave está no contato, e a gorjeta fica com a casa.
   */
  receber(carro: CarroComPortas, a: Acerto): void {
    const { quem, manobrista: m } = this;
    const { p } = quem;
    this.carro = carro;
    this.paciencia = a.paciencia;
    this.ir('acertando');
    let chamou = 5;
    let sozinho = false;
    const trocar = (o: 'chave' | 'nota', ao: 'cliente' | 'manobrista') => {
      let ha = 0;
      return (dt: number): boolean => {
        if (sozinho || this.troca || (ha += dt) < SEM_CHEGAR) return sozinho || this.dar(dt, o, ao);
        this.largarTroca();
        return (sozinho = true);
      };
    };
    quem.parar().depois((dt) => {
      if (this.atende && m.rapidez < 2.6 && this.porAli) return true;
      if (this.ha > SEM_NINGUEM) return (sozinho = true);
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
    quem.depois(trocar('chave', 'manobrista'));
    if (a.valor > 0) {
      quem.chamar(() => {
        p.humor = a.toques || a.gasolina || a.paciencia < 0.3 ? -0.2 : 0.8;
        if (!a.toques) this.dizer(a.gasolina ? 'gasolina' : sozinho ? 'comACasa' : a.paciencia < 0.5 ? 'demorou' : 'contente');
      }).depois(trocar('nota', 'cliente')).fazer('agradecer');
    } else quem.dizer(frase('semGorjeta', p.sorte)).fazer('reclamar');
    quem.chamar(() => this.ir('indo')).entrarEm(carro).chamar(() => this.ir('aoVolante'));
  }

  /** Foi embora com o carro. */
  partir(): void {
    this.quem.parar().sumir();
    this.quem.passo(0);
    this.ir('foi');
  }

  /** Alguma coisa o segurou no carro ou no caminho da porta: já está lá dentro. */
  entrarLogo(): void {
    this.largarTroca();
    this.quem.parar().sumir();
    this.quem.passo(0);
    this.ir('jantando');
  }

  /** A missão recomeçou. */
  zerar(): void {
    this.largarTroca();
    this.quem.parar().sumir();
    this.quem.passo(0);
    this.estado = 'jantando';
  }
}
