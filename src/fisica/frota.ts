import type { FichaCarro } from '../carros';
import { DO_JOGADOR, type Dono, type Identidade, PLACA_DO_JOGADOR, type Parada, comoParou, identificar } from '../mapa/identidade';
import type { Objeto } from '../mapa/objetos';
import { AMORTECE_GIRO, Carro, type EstadoCarro, type FotoCarro, misturarFotos } from './carro';
import type { Impacto, Pancada } from './impacto';
import { ateLataria } from './forma';
import { type Quat, type V3, girar, noLugar, rumoDe, sub, vezes } from './matematica';
import type { EspelhoTocado, Mundo } from './mundo';
import type { PisoEm } from './pisos';
import { capacidadeDe, nivelDe } from './tanque';

export type ObjetoCarro = Objeto & { forma: Extract<Objeto['forma'], { tipo: 'carro' }> };

/** Um amassado, nas medidas do carro: X para a esquerda, Y para cima e Z para a frente. */
export interface Batida {
  onde: V3;
  /** Para onde a lataria foi empurrada, com tamanho 1. */
  direcao: V3;
  /** Velocidade da pancada mais forte neste ponto, m/s. */
  velocidade: number;
  /** Soma dos empurrões, em N·s, e das energias, em joules, das pancadas neste ponto. */
  impulso: number;
  energia: number;
  vezes: number;
}

/** Como um retrovisor de fora dobrou. `em` é nulo quando foi gente. */
export type Dobrou = Omit<EspelhoTocado, 'movel'>;

/** Um carro do mundo. Dirigido ou parado, é sempre o mesmo: só muda quem está dentro. */
export interface CarroDaRua {
  /** Número de chegada. Não muda nunca nem volta a ser usado, mesmo que o carro vá embora. */
  readonly indice: number;
  readonly carro: Carro;
  /** Onde ele está, para quem não precisa da física. `pos` e `rot` são trocados quando ele se mexe. */
  readonly objeto: ObjetoCarro;
  readonly identidade: Identidade;
  /** Tranco, em m/s ganhos de uma vez, que solta o freio de mão dele. */
  readonly cabo: number;
  readonly batidas: Batida[];
}

interface NaRua extends CarroDaRua {
  /** Segundos quase sem se mexer. */
  quieto: number;
  /** Segundos sem sair de `ancora`, mesmo tremendo. */
  aqui: number;
  ancora: FotoCarro;
  antes: FotoCarro;
  agora: FotoCarro;
  /** Como estava no começo. */
  origem: EstadoCarro;
  /** Onde o puseram da última vez, sem ter ido até lá andando. */
  posto: V3;
}

export interface NovoCarro extends Partial<Parada> {
  dono?: Dono;
  retrovisores?: V3[];
  /** De que número saem a placa, o dono e o jeito que o carro foi deixado. Sem isto, é a ordem de chegada. */
  documento?: number;
  /** Rodas da frente que alguém deixou viradas, de -1 a 1. */
  volante?: number;
  /** Já esteve no mundo: volta como estava, com a lataria e o lugar de onde saiu. */
  volta?: Volta;
}

/** Tudo de um carro que saiu do mundo e pode voltar. */
export interface Volta {
  estado: EstadoCarro;
  batidas: readonly Batida[];
  /** Onde o mapa o pôs da primeira vez. */
  posto: V3;
}

/** Abaixo disto (m/s ou rad/s) por este tempo, o carro dorme. */
const CALMO = 0.001;
const TEMPO_CALMO = 0.4;
/** Com alguma coisa caída em cima ele treme nas molas para sempre, sem sair do lugar: menos que isto, em metros e em rad, por este tempo, em s, e também dorme. */
const NO_LUGAR = { anda: 0.002, gira: 0.004, tempo: 1.5 };
/** Pancada que além do freio de mão faz a marcha escapar, em m/s a mais. */
const ESCAPA_MARCHA = 1.2;
/** Batida mais leve que isto (J) não deixa marca, e duas a menos disto (m) são o mesmo amassado. */
const DEIXA_MARCA = 40;
const MESMO_LUGAR = 0.25;
const MAXIMO_DE_BATIDAS = 24;
const OUTRO_ANDAR = 1.6;
/** Do meio do carro, mais longe que isto (m) não há retrovisor; e meia largura de um. */
const ALCANCE_DO_ESPELHO = 7;
const MEIO_ESPELHO = 0.08;

/**
 * Todos os carros do mundo. Os que se mexem têm a física completa; os parados dormem e quase não custam: o
 * Jolt os acorda quando alguma coisa encosta, e eles voltam a dormir quando sossegam.
 */
export class Frota {
  private readonly lista: NaRua[] = [];
  private chegaram = 0;
  /** Sobe cada vez que algum carro parado se mexe ou muda de estado, para quem desenha saber que mudou. */
  versao = 0;
  /** Sobe a cada marca nova na lataria de alguém. */
  versaoDosAmassados = 0;
  /** O tranco soltou o freio de mão de um carro parado. */
  aoSoltarFreio: (c: CarroDaRua) => void = () => undefined;
  /** Um retrovisor deste carro dobrou ou, com nulo, alguém os abriu. */
  aoDobrar: (c: CarroDaRua, e: Dobrou | null) => void = () => undefined;
  private readonly porObjeto = new Map<Objeto, NaRua>();
  /** Quem tem retrovisor no meio do caminho. */
  private readonly dobrando = new Set<NaRua>();

  /** `piso` diz o que há debaixo de cada pneu neste mapa. */
  constructor(readonly mundo: Mundo, parados: readonly Objeto[], private readonly semente = 1, private readonly piso?: PisoEm) {
    for (const o of parados) if (o.forma.tipo === 'carro') this.por(o as ObjetoCarro);
    this.assentar();
  }

  get carros(): readonly CarroDaRua[] {
    return this.lista;
  }

  /** O carro a que este objeto da lista de obstáculos pertence. */
  de(o: Objeto): CarroDaRua | undefined {
    return this.porObjeto.get(o);
  }

  /** Os que estão se mexendo ou foram tocados agora há pouco, com quem dirige junto. */
  get acordados(): readonly CarroDaRua[] {
    return this.lista.filter((c) => !c.carro.dormindo);
  }

  /** Põe mais um carro no mundo, parado e sem ninguém dentro. */
  por(o: ObjetoCarro, novo: NovoCarro = {}): CarroDaRua {
    const indice = this.chegaram++;
    const { ficha } = o.forma;
    const objeto: ObjetoCarro = { ...o };
    const carro = new Carro(this.mundo, ficha, o.pos, o.rot, novo.retrovisores, objeto);
    if (this.piso) carro.pisoEm = this.piso;
    const naLadeira = Math.abs(girar(o.rot, [0, 0, 1])[1]) > 0.04;
    const documento = novo.documento ?? indice;
    const parou = { ...comoParou(documento, ficha, naLadeira, this.semente), ...novo };
    // quem já tem documento chega com ele
    const { placa, dono = novo.dono } = o.forma;
    const identidade = { ...identificar(documento, o, this.semente), ...(placa && { placa }), ...(dono && { dono }), ...(dono?.id === DO_JOGADOR.id && { placa: PLACA_DO_JOGADOR }) };
    carro.ocupado = false;
    carro.pedais = { marcha: parou.marcha, acelerador: 0, freio: 0, freioMao: parou.freioMao, volante: novo.volante ?? 0 };
    carro.tanque = capacidadeDe(ficha) * nivelDe(documento, this.semente);
    const { volta } = novo;
    if (volta) carro.repor(volta.estado);
    const foto = carro.foto();
    const c: NaRua = {
      indice, carro, objeto, identidade, cabo: parou.cabo, batidas: volta ? structuredClone([...volta.batidas]) : [], quieto: 0, aqui: 0, ancora: foto, antes: foto, agora: foto, origem: carro.guardar(), posto: volta?.posto ?? o.pos,
    };
    this.lista.push(c);
    this.porObjeto.set(objeto, c);
    this.versao++;
    return c;
  }

  /** O carro foi embora do mapa. */
  tirar(c: CarroDaRua): void {
    const n = this.numero(c);
    this.lista.splice(this.lista.indexOf(n), 1);
    this.porObjeto.delete(c.objeto);
    this.dobrando.delete(n);
    c.carro.destruir();
    this.versao++;
  }

  private numero(c: CarroDaRua): NaRua {
    const n = this.porObjeto.get(c.objeto);
    if (!n) throw new Error(`O carro ${c.identidade.placa} não está na rua`);
    return n;
  }

  /** Antes de alguém ver, cada carro acha o seu ponto de repouso: na ladeira o peso vai para o eixo de baixo. */
  private assentar(): void {
    for (const { carro } of this.lista) carro.amortecer(8, 8);
    for (let i = 0; i < 240; i++) {
      this.passo(1 / 240);
      if (i > 24 && this.lista.every((c) => c.carro.agito < CALMO)) break;
    }
    for (const c of this.lista) {
      c.carro.amortecer(0, AMORTECE_GIRO);
      this.dormir(c);
      c.origem = c.carro.guardar();
      c.batidas.length = 0;
    }
  }

  /** Um passo do mundo inteiro. */
  passo(dt: number): void {
    const acordados: NaRua[] = [];
    for (const c of this.lista) if (!c.carro.dormindo) acordados.push(c);
    for (const { carro } of acordados) carro.aplicarForcas(dt);
    this.mundo.passo(dt);
    for (const i of this.mundo.impactos) this.sentir(i);
    for (const e of this.mundo.espelhos) this.dobrar(e);
    if (this.dobrando.size > 0) this.moverEspelhos(dt);
    for (const c of acordados) {
      c.antes = c.agora;
      c.agora = c.carro.foto();
      [c.objeto.pos, c.objeto.rot] = [c.agora.pos, c.agora.rot];
      c.quieto = !c.carro.ocupado && c.carro.agito < CALMO ? c.quieto + dt : 0;
      if (!c.carro.ocupado && noLugar(c.ancora, c.agora, NO_LUGAR)) c.aqui += dt;
      else [c.ancora, c.aqui] = [c.agora, 0];
      if (!c.carro.ocupado) this.versao++;
    }
    this.adormecer(acordados);
  }

  private dobrar({ movel, ...e }: EspelhoTocado): void {
    const c = this.porObjeto.get(movel.objeto);
    if (c) this.empurrarEspelho(c, e);
  }

  private empurrarEspelho(c: NaRua, e: Dobrou): boolean {
    if (!c.carro.dobrarEspelho(e.lado, e.para)) return false;
    this.dobrando.add(c);
    this.versao++;
    this.aoDobrar(c, e);
    return true;
  }

  /** Abre os retrovisores deste carro. Devolve falso se já estavam abertos. */
  abrirEspelhos(c: CarroDaRua): boolean {
    const abriu = ([0, 1] as const).map((lado) => c.carro.dobrarEspelho(lado, 0)).some(Boolean);
    if (!abriu) return false;
    this.dobrando.add(this.numero(c));
    this.versao++;
    this.aoDobrar(c, null);
    return true;
  }

  /**
   * Alguém a pé passando em (x, z), com meio corpo de `raio` metros e andando a (vx, vz): dobra o retrovisor em que
   * encostar, de qualquer carro do mesmo andar. Devolve o carro, se encostou num aberto.
   */
  esbarrar(x: number, z: number, raio: number, vx: number, vz: number, y?: number): CarroDaRua | null {
    for (const c of this.lista) {
      const { pos, rot } = c.objeto;
      if (Math.hypot(pos[0] - x, pos[2] - z) > ALCANCE_DO_ESPELHO || (y !== undefined && Math.abs(pos[1] - y) > OUTRO_ANDAR)) continue;
      const rumo = rumoDe(rot);
      const [s, k] = [Math.sin(rumo), Math.cos(rumo)];
      const [dx, dz] = [x - pos[0], z - pos[2]];
      const [lado, longo] = [dx * k - dz * s, dx * s + dz * k];
      const i = c.carro.centros.findIndex(([ex, , ez]) => Math.hypot(Math.max(0, Math.abs(lado - ex) - MEIO_ESPELHO), longo - ez) < raio);
      if (i < 0) continue;
      const passa = vx * s + vz * k - c.carro.velocidade;
      if (this.empurrarEspelho(c, { lado: i as 0 | 1, para: passa > 0.03 ? -1 : 1, em: null, velocidade: Math.abs(passa) })) return c;
    }
    return null;
  }

  /** Vale também para quem dorme: o espelho mexe e o carro não. */
  private moverEspelhos(dt: number): void {
    for (const c of this.dobrando) {
      const indo = c.carro.moverEspelhos(dt);
      if (!indo) this.dobrando.delete(c);
      if (!c.carro.dormindo) continue;
      c.agora = { ...c.agora, espelhos: c.carro.foto().espelhos };
      c.antes = c.agora;
      this.versao++;
    }
  }

  /** Quem está encostado num carro acordado, ou debaixo de algo que ainda se mexe, não dorme: o outro o acordaria no passo seguinte. */
  private adormecer(acordados: readonly NaRua[]): void {
    const prontos = new Set(acordados.filter((c) => (c.quieto >= TEMPO_CALMO || c.aqui >= NO_LUGAR.tempo) && !this.mundo.inquietos.has(c.carro)));
    if (prontos.size === 0) return;
    const juntos = this.mundo.juntos.map((par) => par.map((m) => this.porObjeto.get(m.objeto)));
    for (let mudou = true; mudou; ) {
      mudou = false;
      for (const [a, b] of juntos) {
        if (a && b && prontos.has(a) !== prontos.has(b)) {
          prontos.delete(a);
          prontos.delete(b);
          mudou = true;
        }
      }
    }
    for (const c of prontos) {
      this.dormir(c);
      c.antes = c.agora;
    }
  }

  /** A conta do sossego recomeça: quem acorda só volta a dormir depois de ficar quieto de novo, e não no passo seguinte. */
  private dormir(c: NaRua): void {
    c.carro.dormir();
    c.quieto = c.aqui = 0;
  }

  /** Marca a lataria dos dois lados e vê se o tranco soltou o freio de mão. */
  private sentir(i: Impacto): void {
    for (const [o, direcao] of [[i.em, i.direcao], [i.quem, vezes(i.direcao, -1)]] as const) {
      const c = this.porObjeto.get(o);
      if (!c) continue;
      this.amassar(c, { ...i, direcao });
      const { pedais, ocupado, ficha } = c.carro;
      const tranco = i.impulso / ficha.massa;
      if (ocupado || tranco < c.cabo) continue;
      const solto = { ...pedais, freioMao: 0, marcha: tranco > c.cabo + ESCAPA_MARCHA && pedais.marcha !== 'P' ? 'N' : pedais.marcha } as const;
      if (solto.freioMao === pedais.freioMao && solto.marcha === pedais.marcha) continue;
      c.carro.pedais = solto;
      this.versao++;
      this.aoSoltarFreio(c);
    }
  }

  /**
   * O carro mais perto deste ponto, até `alcance` metros da lataria. Com `y`, só no mesmo andar. `estorvo` põe metros a
   * mais nos que interessam menos, para desempatar os que estão lado a lado.
   */
  perto(x: number, z: number, alcance: number, y?: number, estorvo: (c: CarroDaRua) => number = () => 0): CarroDaRua | null {
    let melhor: CarroDaRua | null = null;
    let menor = Infinity;
    for (const c of this.lista) {
      const { pos, rot } = c.objeto;
      if (y !== undefined && Math.abs(pos[1] - y) > OUTRO_ANDAR) continue;
      if (Math.hypot(x - pos[0], z - pos[2]) > alcance + c.carro.ficha.comprimento) continue;
      const d = daLataria(c.carro.ficha, x - pos[0], z - pos[2], rumoDe(rot));
      if (d >= alcance) continue;
      const nota = d + estorvo(c);
      if (nota < menor) [melhor, menor] = [c, nota];
    }
    return melhor;
  }

  /** Cor nova, para quem mostra os carros no mapa. */
  pintar(c: CarroDaRua, cor: string): void {
    if (c.identidade.cor === cor) return;
    c.identidade.cor = cor;
    c.objeto.forma = { ...c.objeto.forma, cor };
    this.versao++;
  }

  /**
   * Anota uma pancada na lataria deste carro. As dos carros entre si e nas coisas do mapa já entram sozinhas; esta
   * porta é para quem trata as suas batidas por fora, como o cenário que quebra.
   */
  amassar(c: CarroDaRua, p: Pancada): void {
    if (p.energia < DEIXA_MARCA) return;
    marcar(c, p);
    this.versaoDosAmassados++;
  }

  /** Estado para desenhar, `t` do caminho entre os dois últimos passos. */
  foto(c: CarroDaRua, t = 1): FotoCarro {
    const { antes, agora } = this.numero(c);
    return antes === agora || t >= 1 ? agora : misturarFotos(antes, agora, t);
  }

  /** O carro foi posto noutro lugar: o desenho não pode vir deslizando de onde ele estava. */
  saltar(c: CarroDaRua): void {
    const n = this.numero(c);
    n.antes = n.agora = n.carro.foto();
    [n.objeto.pos, n.objeto.rot] = [n.agora.pos, n.agora.rot];
    n.quieto = n.aqui = 0;
    n.posto = n.agora.pos;
    this.versao++;
  }

  /** Metros, em linha reta, desde onde o mapa ou a missão o pôs. */
  andou(c: CarroDaRua): number {
    const { posto, agora } = this.numero(c);
    return Math.hypot(agora.pos[0] - posto[0], agora.pos[2] - posto[2]);
  }

  /** Volta todos ao começo: lugar, freio de mão, marcha e lataria. */
  repor(): void {
    for (const c of this.lista) {
      c.carro.ocupado = false;
      c.carro.repor(c.origem);
      c.batidas.length = 0;
      this.saltar(c);
    }
    this.versaoDosAmassados++;
  }
}

/** Metros do ponto (a partir do meio do carro) até a lataria, vista de cima. */
function daLataria(f: FichaCarro, dx: number, dz: number, rumo: number): number {
  const [s, k] = [Math.sin(rumo), Math.cos(rumo)];
  return ateLataria(f, dx * k - dz * s, dx * s + dz * k);
}

function marcar(c: CarroDaRua, { onde: noMundo, direcao, velocidade, impulso, energia }: Pancada): void {
  const { pos, rot } = c.objeto;
  const inverso: Quat = [-rot[0], -rot[1], -rot[2], rot[3]];
  const onde = girar(inverso, sub(noMundo, pos));
  const perto = c.batidas.find((b) => Math.hypot(...sub(b.onde, onde)) < MESMO_LUGAR);
  if (perto) {
    perto.velocidade = Math.max(perto.velocidade, velocidade);
    perto.impulso += impulso;
    perto.energia += energia;
    perto.vezes++;
    return;
  }
  c.batidas.push({ onde, direcao: girar(inverso, direcao), velocidade, impulso, energia, vezes: 1 });
  if (c.batidas.length <= MAXIMO_DE_BATIDAS) return;
  // fica com as piores
  c.batidas.sort((a, b) => b.energia - a.energia).length = MAXIMO_DE_BATIDAS;
}
