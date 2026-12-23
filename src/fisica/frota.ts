import type { FichaCarro } from '../carros';
import { type Dono, type Identidade, type Parada, comoParou, identificar } from '../mapa/identidade';
import type { Objeto } from '../mapa/objetos';
import { AMORTECE_GIRO, Carro, type EstadoCarro, type FotoCarro, misturarFotos } from './carro';
import type { Impacto } from './impacto';
import { type Quat, type V3, girar, sub, vezes } from './matematica';
import type { Mundo } from './mundo';

export type ObjetoCarro = Objeto & { forma: { tipo: 'carro'; ficha: FichaCarro; cor: string } };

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

/** Um carro do mundo. Dirigido ou parado, é sempre o mesmo: só muda quem está dentro. */
export interface CarroDaRua {
  /** Posição na frota. Não muda nunca. */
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
  antes: FotoCarro;
  agora: FotoCarro;
  /** Como estava no começo. */
  origem: EstadoCarro;
}

export interface NovoCarro extends Partial<Parada> {
  dono?: Dono;
  retrovisores?: V3[];
}

/** Abaixo disto (m/s ou rad/s) por este tempo, o carro dorme. */
const CALMO = 0.001;
const TEMPO_CALMO = 0.4;
/** Pancada que além do freio de mão faz a marcha escapar, em m/s a mais. */
const ESCAPA_MARCHA = 1.2;
/** Batida mais leve que isto (J) não deixa marca, e duas a menos disto (m) são o mesmo amassado. */
const DEIXA_MARCA = 40;
const MESMO_LUGAR = 0.25;
const MAXIMO_DE_BATIDAS = 24;

/**
 * Todos os carros do mundo. Os que se mexem têm a física completa; os parados dormem e quase não custam: o
 * Jolt os acorda quando alguma coisa encosta, e eles voltam a dormir quando sossegam.
 */
export class Frota {
  private readonly lista: NaRua[] = [];
  /** Sobe cada vez que algum carro parado se mexe ou muda de estado, para quem desenha saber que mudou. */
  versao = 0;
  /** O tranco soltou o freio de mão de um carro parado. */
  aoSoltarFreio: (c: CarroDaRua) => void = () => undefined;
  private readonly porObjeto = new Map<Objeto, NaRua>();

  constructor(readonly mundo: Mundo, parados: readonly Objeto[], private readonly semente = 1) {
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
    const indice = this.lista.length;
    const { ficha } = o.forma;
    const objeto: ObjetoCarro = { ...o };
    const carro = new Carro(this.mundo, ficha, o.pos, o.rot, novo.retrovisores, objeto);
    const naLadeira = Math.abs(girar(o.rot, [0, 0, 1])[1]) > 0.04;
    const parou = { ...comoParou(indice, ficha, naLadeira, this.semente), ...novo };
    const identidade = identificar(indice, o, this.semente);
    carro.ocupado = false;
    carro.pedais = { marcha: parou.marcha, acelerador: 0, freio: 0, freioMao: parou.freioMao, volante: 0 };
    const foto = carro.foto();
    const c: NaRua = {
      indice, carro, objeto, cabo: parou.cabo, batidas: [], quieto: 0, antes: foto, agora: foto, origem: carro.guardar(),
      identidade: novo.dono ? { ...identidade, dono: novo.dono } : identidade,
    };
    this.lista.push(c);
    this.porObjeto.set(objeto, c);
    this.versao++;
    return c;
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
      c.carro.dormir();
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
    for (const c of acordados) {
      c.antes = c.agora;
      c.agora = c.carro.foto();
      [c.objeto.pos, c.objeto.rot] = [c.agora.pos, c.agora.rot];
      c.quieto = !c.carro.ocupado && c.carro.agito < CALMO ? c.quieto + dt : 0;
      if (!c.carro.ocupado) this.versao++;
    }
    this.adormecer(acordados);
  }

  /** Quem está encostado num carro acordado não dorme: o outro o acordaria no passo seguinte. */
  private adormecer(acordados: readonly NaRua[]): void {
    const prontos = new Set(acordados.filter((c) => c.quieto >= TEMPO_CALMO));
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
      c.carro.dormir();
      c.antes = c.agora;
    }
  }

  /** Marca a lataria dos dois lados e vê se o tranco soltou o freio de mão. */
  private sentir(i: Impacto): void {
    for (const [o, direcao] of [[i.em, i.direcao], [i.quem, vezes(i.direcao, -1)]] as const) {
      const c = this.porObjeto.get(o);
      if (!c) continue;
      if (i.energia >= DEIXA_MARCA) marcar(c, i, direcao);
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

  /** Estado para desenhar, `t` do caminho entre os dois últimos passos. */
  foto(c: CarroDaRua, t = 1): FotoCarro {
    const { antes, agora } = this.lista[c.indice]!;
    return antes === agora || t >= 1 ? agora : misturarFotos(antes, agora, t);
  }

  /** O carro foi posto noutro lugar: o desenho não pode vir deslizando de onde ele estava. */
  saltar(c: CarroDaRua): void {
    const n = this.lista[c.indice]!;
    n.antes = n.agora = n.carro.foto();
    [n.objeto.pos, n.objeto.rot] = [n.agora.pos, n.agora.rot];
    n.quieto = 0;
    this.versao++;
  }

  /** Volta todos ao começo: lugar, freio de mão, marcha e lataria. */
  repor(): void {
    for (const c of this.lista) {
      c.carro.ocupado = false;
      c.carro.repor(c.origem);
      c.batidas.length = 0;
      this.saltar(c);
    }
  }
}

function marcar(c: CarroDaRua, i: Impacto, direcao: V3): void {
  const { pos, rot } = c.objeto;
  const inverso: Quat = [-rot[0], -rot[1], -rot[2], rot[3]];
  const onde = girar(inverso, sub(i.onde, pos));
  const perto = c.batidas.find((b) => Math.hypot(...sub(b.onde, onde)) < MESMO_LUGAR);
  if (perto) {
    perto.velocidade = Math.max(perto.velocidade, i.velocidade);
    perto.impulso += i.impulso;
    perto.energia += i.energia;
    perto.vezes++;
    return;
  }
  c.batidas.push({ onde, direcao: girar(inverso, direcao), velocidade: i.velocidade, impulso: i.impulso, energia: i.energia, vezes: 1 });
  if (c.batidas.length <= MAXIMO_DE_BATIDAS) return;
  // fica com as piores
  c.batidas.sort((a, b) => b.energia - a.energia).length = MAXIMO_DE_BATIDAS;
}
