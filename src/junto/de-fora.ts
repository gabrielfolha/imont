import type { CarroContado, PessoaContada, Remessa } from './remessa';
import type { Relogios } from './rastro';

/** Quanto se adivinha à frente da última notícia, em segundos: os carros vêm umas quatro vezes por segundo, e uma remessa pode se perder. */
const ADIVINHA = { carro: 0.75, pessoa: 0.7 } as const;
/** Em quantos segundos o erro da conta some aos poucos. */
const ACERTA = { carro: 0.22, pessoa: 0.3 } as const;
/** Pulou mais que isto, em metros: está noutro lugar, e não escorrega até lá. */
const SALTO = 5;
/** Sem notícia por mais que isto, em segundos, para onde estiver; e por mais que isto não está mais na rua dele. */
const CALADO = { para: 1.3, some: 3.4 } as const;

/** Quantos carros, ou pessoas, se guarda de cada amigo. */
const MUITOS = 90;

const menor = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface PoseNoChao {
  /** O eixo de trás, no carro; o meio do corpo, na pessoa. */
  x: number;
  z: number;
  rumo: number;
}

/** Alguém ou alguma coisa da rua de outro jogador, entre uma notícia e outra. */
abstract class DeFora<T extends PoseNoChao> {
  protected falta = { x: 0, z: 0, rumo: 0, desde: 0 };
  /** Relógio daqui na última notícia. */
  visto = 0;
  t = 0;
  /** Quem o simulava não o tem mais: quem o mostra decide se ele vira daqui ou some. */
  acabou = false;
  /** Quantas vezes mudou de lugar sem andar até lá. */
  saltos = 0;

  constructor(protected readonly relogios: Relogios, public ultimo: T, protected readonly acerta: number) {}

  chegou(e: T, t: number, agora: number): void {
    // fora de ordem: a mais nova já veio
    if (this.visto > 0 && t <= this.t && this.t - t < 4) return;
    const antes = this.visto > 0 ? this.em(agora) : null;
    Object.assign(this, { ultimo: e, t, visto: agora, acabou: false });
    if (!antes) return;
    const certo = this.conta(agora);
    const [x, z] = [antes.x - certo.x, antes.z - certo.z];
    if (Math.hypot(x, z) > SALTO) {
      this.saltos++;
      this.falta = { x: 0, z: 0, rumo: 0, desde: agora };
    } else this.falta = { x, z, rumo: menor(antes.rumo - certo.rumo), desde: agora };
  }

  protected idade(agora: number): number {
    return this.relogios.idade(this.t, agora);
  }

  /** Há tempo demais sem notícia. */
  calado(agora: number): boolean {
    return agora - this.visto > CALADO.para;
  }

  protected abstract conta(agora: number): PoseNoChao;

  /** Onde está agora, até onde dá para saber. */
  em(agora: number): PoseNoChao {
    const c = this.conta(agora);
    const u = Math.exp(-Math.max(0, agora - this.falta.desde) / this.acerta);
    return u < 0.01 ? c : { x: c.x + this.falta.x * u, z: c.z + this.falta.z * u, rumo: c.rumo + this.falta.rumo * u };
  }
}

/** Um carro da rua de outro: segue pela curva em que ia. */
export class CarroDeFora extends DeFora<CarroContado> {
  constructor(relogios: Relogios, c: CarroContado) {
    super(relogios, c, ACERTA.carro);
  }

  /** Metros andados e a velocidade, `t` segundos depois da notícia: quem freia para, e não anda de ré. */
  private andou(t: number): [metros: number, v: number] {
    const { v, a } = this.ultimo;
    const ate = v * a < 0 ? Math.min(t, -v / a) : t;
    return [v * ate + (a * ate * ate) / 2, v + a * ate];
  }

  protected conta(agora: number): PoseNoChao {
    const { x, z, rumo, curva } = this.ultimo;
    const [s] = this.andou(Math.min(ADIVINHA.carro, this.idade(agora)));
    const meio = rumo + (curva * s) / 2;
    return { x: x + Math.sin(meio) * s, z: z + Math.cos(meio) * s, rumo: rumo + curva * s };
  }

  /** A velocidade agora; de ré é negativa. */
  v(agora: number): number {
    return this.calado(agora) || this.acabou ? 0 : this.andou(Math.min(ADIVINHA.carro, this.idade(agora)))[1];
  }
}

export class PessoaDeFora extends DeFora<PessoaContada> {
  constructor(relogios: Relogios, p: PessoaContada) {
    super(relogios, p, ACERTA.pessoa);
  }

  protected conta(agora: number): PoseNoChao {
    const { x, z, rumo, vx, vz } = this.ultimo;
    const t = Math.min(ADIVINHA.pessoa, this.idade(agora));
    return { x: x + vx * t, z: z + vz * t, rumo };
  }
}

/** Tudo que um amigo contou da rua que ele simula, conferido e em dia. Só contas: nada aqui sabe de tela nem de física. */
export class RuaDeFora {
  readonly carros = new Map<number, CarroDeFora>();
  readonly gente = new Map<number, PessoaDeFora>();
  readonly vagas = new Set<number>();
  private chegouEm = -1e3;
  /** Quando cada um saiu da rua dele: uma notícia mais velha que chegue atrasada não o traz de volta. */
  private readonly idos = new Map<object, Map<number, number>>([[this.carros, new Map()], [this.gente, new Map()]]);

  constructor(private readonly relogios: Relogios) {}

  /** Ele está simulando a rua agora: deu notícia dela há pouco. */
  simula(agora: number): boolean {
    return agora - this.chegouEm < 2.6;
  }

  chegou(r: Remessa, agora: number): void {
    if (r.tipo === 'vagas') {
      this.vagas.clear();
      for (const v of r.vagas) this.vagas.add(v);
      return;
    }
    this.chegouEm = agora;
    this.relogios.chegou(r.t, agora);
    if (r.tipo === 'carros') this.anotar(this.carros, r.itens, r, agora, (c) => new CarroDeFora(this.relogios, c));
    else this.anotar(this.gente, r.itens, r, agora, (p) => new PessoaDeFora(this.relogios, p));
  }

  private anotar<T extends PoseNoChao & { id: number }, D extends DeFora<T>>(todos: Map<number, D>, itens: readonly T[], { t, foram }: { t: number; foram: readonly number[] }, agora: number, novo: (i: T) => D): void {
    const idos = this.idos.get(todos)!;
    if (idos.size > 4 * MUITOS) idos.clear();
    for (const i of itens) {
      if (t <= (idos.get(i.id) ?? -1)) continue;
      let d = todos.get(i.id);
      // ninguém tem tanta coisa na rua: quem conta mais que isso não é ouvido
      if (!d && todos.size >= MUITOS) continue;
      if (!d) todos.set(i.id, (d = novo(i)));
      d.chegou(i, t, agora);
    }
    for (const id of foram) {
      const d = todos.get(id);
      if (d && t < d.t) continue;
      idos.set(id, t);
      if (d) d.acabou = true;
    }
  }

  /** De quem não se tem notícia há tempo demais, acabou. */
  passo(agora: number): void {
    for (const todos of [this.carros, this.gente]) for (const d of todos.values()) if (agora - d.visto > CALADO.some) d.acabou = true;
  }

  /** Ele saiu da sala, ou parou de responder: nada mais é dele. */
  acabar(): void {
    this.chegouEm = -1e3;
    this.vagas.clear();
    for (const todos of [this.carros, this.gente]) for (const d of todos.values()) d.acabou = true;
  }
}
