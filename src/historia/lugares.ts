import { sorteio } from '../mapa/sorteio';
import type { Cruzamento, PecaVia, Predio, UsoPredio } from '../real/formato';
import { type Parado, carrosParados } from '../real/parados';
import { Enderecos } from './enderecos';
import { type NaRua, Ruas } from './ruas';
import type { Lugar, RegraLugar, TipoMarco } from './tipos';

/** Um comércio inventado, com o lugar dele na rua. Quem tem os de verdade (o ramo dos marcos) passa a lista pronta. */
export interface Marco {
  tipo: TipoMarco;
  nome: string;
  /** Meio da frente, na calçada. */
  x: number;
  z: number;
  /** A entrada é ali mesmo, e não ao lado de onde o carro para. */
  porta?: boolean;
}

/** Lotes inventados que o preparo da cidade reservou: o meio da frente, na divisa com a calçada, e o rumo de quem entra. */
export type Lotes = Partial<Record<'restaurante' | 'casa' | 'posto' | 'mercado', { x: number; z: number; rumo: number; /** Metros de frente. */ frente: number }>>;

/** A frente de um prédio que não é moradia: só o tipo, que é o que o dado aberto dá. */
export interface Comercio {
  uso: UsoPredio;
  /** Lote inventado, onde o mapa não tem prédio medido. */
  porRegra: boolean;
  /** Meio da frente. */
  x: number;
  z: number;
}

/** O que a história pergunta à cidade. As ruas são as da cidade toda; os prédios, só os que estão carregados em volta de um ponto. */
export interface MapaDaHistoria {
  readonly vias: readonly PecaVia[];
  readonly cruzamentos: readonly Cruzamento[];
  readonly lotes?: Lotes;
  /** Da cidade toda. Sem isto, valem os dos prédios que o mapa tem à mão. */
  readonly pontos?: readonly Comercio[];
  readonly predios?: readonly Predio[];
  prediosPerto(x: number, z: number, raio: number): readonly Predio[];
  /** Quem para numa rua já medida, a qualquer hora do dia. Sem isto, só os que a rua sozinha diz. */
  parados?(via: PecaVia): readonly Parado[];
}

const meioDaFrente = ({ contorno, frente }: Predio) => {
  const [a, b] = [contorno[frente]!, contorno[(frente + 1) % contorno.length]!];
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 };
};

/** Um passo para fora do lote. */
const naCalcada = ({ x, z, rumo }: { x: number; z: number; rumo: number }) => ({ x: x - Math.sin(rumo) * 0.6, z: z - Math.cos(rumo) * 0.6 });

/** Nomes inventados e os prédios da cidade em que cada comércio pode ficar. */
const COMERCIOS: Record<TipoMarco, { nome: string; usos: readonly UsoPredio[] }> = {
  mercado: { nome: 'Mercado Sacola Funda', usos: ['mercado', 'galpao', 'comercio'] },
  posto: { nome: 'Posto Último Gole', usos: ['posto', 'galpao', 'comercio'] },
  padaria: { nome: 'Padaria Miolo Mole', usos: ['comercio', 'loja'] },
  farmacia: { nome: 'Farmácia Já Vai Passar', usos: ['farmacia', 'comercio'] },
  lavagem: { nome: 'Lava-Carro Espuma Mansa', usos: ['galpao', 'comercio'] },
  borracharia: { nome: 'Borracharia Prego Torto', usos: ['galpao', 'comercio'] },
  confeitaria: { nome: 'Confeitaria Duas Camadas', usos: ['comercio', 'loja'] },
  restaurante: { nome: 'Restaurante Panela Torta', usos: ['restaurante', 'comercio'] },
  banco: { nome: 'Banco Cofrinho', usos: ['banco', 'comercio'] },
  escola: { nome: 'Escolinha Giz e Merenda', usos: ['escola', 'publico', 'comercio'] },
  hospital: { nome: 'Pronto-Socorro Boa Hora', usos: ['saude', 'predio', 'comercio'] },
  salao: { nome: 'Salão Pé de Valsa', usos: ['esporte', 'galpao', 'comercio'] },
};

/** Onde se mora. */
const MORADIAS: readonly UsoPredio[] = ['casa', 'sobrado', 'predio'];

/** Meia largura de um carro mais a folga até a guia. */
const DA_GUIA = 1.18;
const MEIO_CARRO = 2.3;
/** Do meio de um carro ao meio do que a cidade deixou parado na mesma guia, para dar para encostar. */
const ATE_O_VIZINHO = 5.4;

const ladoDe = (fora: number): 1 | -1 => (fora >= 0 ? 1 : -1);

/** Até quantos metros do meio de uma fachada ainda se está na frente dela. */
const NA_FRENTE = 9;

/** Os lugares das missões ficam até esta distância do restaurante, em metros, e a ladeira mais forte se procura mais longe. */
const EM_VOLTA = 900;
const ATE_A_LADEIRA = 1700;

interface Ladeira {
  pe: Lugar;
  alto: Lugar;
  rampa: number;
  metros: number;
}

/** A cidade como a história a vê: ruas, comércios e lugares para parar, escolhidos por regra e com semente. */
export class CidadeDaHistoria {
  readonly ruas: Ruas;
  readonly enderecos: Enderecos;
  readonly marcos: readonly Marco[];
  /** Os prédios em volta de um ponto, entre os que estão carregados. */
  readonly prediosPerto: MapaDaHistoria['prediosPerto'];

  constructor(private readonly mapa: MapaDaHistoria, semente = 85) {
    this.prediosPerto = (x, z, raio) => mapa.prediosPerto(x, z, raio);
    const { vias, cruzamentos, lotes, pontos, predios = [] } = mapa;
    this.ruas = new Ruas(vias, cruzamentos);
    this.enderecos = new Enderecos(this.ruas);
    const comercios = pontos ?? predios.filter((p) => !MORADIAS.includes(p.uso)).map((p) => ({ uso: p.uso, porRegra: p.porRegra, ...meioDaFrente(p) }));
    const prontos = (['restaurante', 'posto', 'mercado'] as const).flatMap((tipo): Marco[] => {
      const l = lotes?.[tipo];
      return l ? [{ tipo, nome: COMERCIOS[tipo].nome, ...naCalcada(l), porta: true }] : [];
    });
    this.marcos = [...prontos, ...this.inventar(comercios, semente, prontos)];
  }

  /** Em volta de onde a vida dele acontece: o restaurante, se já tem lugar, ou o centro. */
  private get miolo(): { x: number; z: number } {
    return this.mapa.lotes?.restaurante ?? this.ruas.meio;
  }

  /** Em que comércio da cidade cada missão acontece: no inventado para isso ou num prédio desse tipo, longe um do outro. */
  private inventar(comercios: readonly Comercio[], semente: number, prontos: readonly Marco[]): Marco[] {
    const r = sorteio(semente);
    const { miolo } = this;
    const deLonge = (c: { x: number; z: number }) => Math.hypot(c.x - miolo.x, c.z - miolo.z);
    // lote murado não tem porta em que se entre
    const perto = comercios.filter((c) => c.uso !== 'terreno' && deLonge(c) < EM_VOLTA);
    const saida: Marco[] = [];
    for (const [tipo, { nome, usos }] of Object.entries(COMERCIOS) as [TipoMarco, (typeof COMERCIOS)[TipoMarco]][]) {
      if (prontos.some((m) => m.tipo === tipo)) continue;
      const outros = [...prontos, ...saida];
      const nota = (c: Comercio): number => {
        const vizinho = Math.min(400, ...outros.map((m) => Math.hypot(m.x - c.x, m.z - c.z)));
        const uso = usos.indexOf(c.uso);
        // o que se ergueu para a história ganha de todos. Dos outros só o TIPO vem do dado aberto, e o nome é inventado
        return (c.uso === tipo && c.porRegra ? 500 : 0) + (uso === 0 ? 60 : 0) + (uso < 0 ? -80 : 40 - uso * 10) + Math.min(vizinho, 160) * 0.6 - Math.max(0, deLonge(c) - 500) * 0.1 + r() * 60;
      };
      let achado: Lugar | null = null;
      for (const { c } of perto.map((c) => ({ c, n: nota(c) })).sort((a, b) => b.n - a.n)) {
        const l = this.junto(c.x, c.z, 18);
        if (!l) continue;
        achado ??= l;
        // a vaga pode cair na frente do vizinho, que às vezes é um muro
        if (Math.hypot(l.porta.x - c.x, l.porta.z - c.z) > NA_FRENTE) continue;
        achado = l;
        break;
      }
      if (achado) saida.push({ tipo, nome, x: achado.porta.x, z: achado.porta.z });
    }
    return saida;
  }

  /** Onde o carro encosta na frente de um prédio; nulo se a frente dele não dá para uma rua boa de parar. */
  frente(p: Predio): Lugar | null {
    const { x, z } = meioDaFrente(p);
    return this.junto(x, z, 18);
  }

  /** O lugar de encostar mais perto de um ponto, até `alcance` metros do asfalto. */
  junto(x: number, z: number, alcance = 40): Lugar | null {
    const r = this.ruas.perto(x, z, (i) => this.serve(i));
    if (!r || r.longe > alcance) return null;
    const s = this.livre(r.peca, r.s, ladoDe(r.fora));
    return s === null ? null : this.encostar({ peca: r.peca, s, fora: r.fora });
  }

  private serve(peca: number): boolean {
    const v = this.ruas.via(peca);
    return this.ruas.ligadas.has(peca) && v.tipo !== 'rodovia' && v.tipo !== 'servico' && !v.rotatoria && this.ruas.pecas[peca]!.tamanho > 16;
  }

  private readonly guias = new Map<number, readonly NaRua[]>();

  /** Chegou a forma medida de uma rua: daqui em diante é ela que vale. */
  afinar(peca: number, medida: readonly PecaVia[]): void {
    this.ruas.afinar(peca, medida);
    this.guias.delete(peca);
  }

  /** Os carros que a cidade deixa parados nesta peça. */
  private estacionados(peca: number): readonly NaRua[] {
    let g = this.guias.get(peca);
    const { via, medida } = this.ruas.pecas[peca]!;
    if (!g) this.guias.set(peca, (g = (medida ? medida.flatMap((v) => this.mapa.parados?.(v) ?? carrosParados(v)) : carrosParados(via)).filter((p) => !this.naReserva(p)).flatMap(({ x, z }) => this.ruas.perto(x, z, (i) => i === peca) ?? [])));
    return g;
  }

  /** Na frente de um lote reservado a guia fica livre, mesmo enquanto a forma medida da rua não chega para dizer isso. */
  private naReserva({ x, z }: { x: number; z: number }): boolean {
    return Object.values(this.mapa.lotes ?? {}).some((l) => l && Math.hypot(l.x - x, l.z - z) < l.frente / 2 + 4);
  }

  /** Do meio de um carro encostado aqui ao meio do carro parado mais perto nesta rua, em metros. */
  vizinho(l: { x: number; z: number }): number {
    const r = this.naRua(l);
    return Math.min(99, ...this.estacionados(r.peca).map((p) => Math.hypot(p.s - r.s, p.fora - r.fora)));
  }

  /** Perto de `s`, longe da esquina, da faixa de pedestre e de garagem, e entre um carro parado e outro, se a quadra tem vaga. */
  private livre(peca: number, s: number, lado: 1 | -1): number | null {
    const { via, tamanho, s0 } = this.ruas.pecas[peca]!;
    const [ini, fim] = via.pontas.map((p) => (p.cruzamento ? 8 : 1)) as [number, number];
    if (tamanho - ini - fim < 2) return null;
    const presa = (v: number) => via.rebaixos.some((g) => g.lado === lado && Math.abs(v + s0 - g.s) < g.largura / 2 + MEIO_CARRO + 0.4);
    const meio = Math.min(tamanho - fim, Math.max(ini, s));
    const vizinhos = this.estacionados(peca).filter((p) => ladoDe(p.fora) === lado);
    let cheia: number | null = null;
    for (let d = 0; d < tamanho; d += 0.5) {
      for (const v of [meio + d, meio - d]) {
        if (v < ini || v > tamanho - fim || presa(v)) continue;
        if (vizinhos.every((p) => Math.abs(p.s - v) > ATE_O_VIZINHO)) return v;
        cheia ??= v;
      }
    }
    return cheia;
  }

  /** Junto à guia do lado de `fora`, virado para a mão. Em mão única vale parar dos dois lados. */
  encostar({ peca, s, fora }: NaRua): Lugar {
    const via = this.ruas.via(peca);
    const lado = ladoDe(fora);
    const e = this.ruas.eixo(peca, s);
    const de = this.ruas.ponto({ peca, s, fora: lado * (via.g - DA_GUIA) });
    const porta = this.ruas.ponto({ peca, s, fora: lado * (via.g + Math.max(0.6, via.calcada[lado > 0 ? 0 : 1] * 0.6)) });
    return { x: de.x, z: de.z, rumo: via.maoUnica || lado < 0 ? e.rumo : e.rumo + Math.PI, porta: { x: porta.x, z: porta.z }, rua: this.ruas.nome(peca) };
  }

  /** Um lugar resolvido de volta para a malha. */
  naRua(l: { x: number; z: number }): NaRua {
    const r = this.ruas.perto(l.x, l.z, (i) => this.ruas.ligadas.has(i)) ?? this.ruas.perto(l.x, l.z);
    if (!r) throw new Error('Lugar fora da cidade');
    return r;
  }

  metros(de: { x: number; z: number }, ate: { x: number; z: number }): number {
    return this.ruas.rota(this.naRua(de), this.naRua(ate))?.metros ?? Infinity;
  }

  marco(tipo: TipoMarco): Lugar {
    const m = this.marcos.find((v) => v.tipo === tipo);
    // na falta de um pedaço de guia livre, para em frente assim mesmo
    const l = m && (this.junto(m.x, m.z) ?? this.encostar(this.naRua(m)));
    if (!l) throw new Error(`Não há ${tipo} neste mapa`);
    return { ...l, nome: m.nome, ...(m.porta && { porta: { x: m.x, z: m.z } }) };
  }

  /** O portão: na calçada, em frente ao meio da fachada. */
  private portao(p: Predio): { x: number; z: number } | null {
    const meio = meioDaFrente(p);
    const r = this.ruas.perto(meio.x, meio.z, (i) => this.serve(i));
    if (!r || r.longe > 18) return null;
    const via = this.ruas.via(r.peca);
    const lado = ladoDe(r.fora);
    const { x, z } = this.ruas.ponto({ peca: r.peca, s: r.s, fora: lado * (via.g + via.calcada[lado > 0 ? 0 : 1] * 0.72) });
    return { x, z };
  }

  /** Morar neste prédio: o carro na rua em frente e a porta no portão. */
  private moradia(p: Predio): Lugar | null {
    const [l, porta] = [this.frente(p), this.portao(p)];
    return l && porta && { ...l, porta, nome: 'Casa' };
  }

  private readonly lares = new WeakMap<Predio, Lugar | null>();

  /** Os portões a menos de `raio` metros deste ponto em que se pode morar. Só dos prédios que estão carregados. */
  moradiasPerto(x: number, z: number, raio: number): Lugar[] {
    return this.prediosPerto(x, z, raio + 20).flatMap((p) => {
      if (!MORADIAS.includes(p.uso)) return [];
      let l = this.lares.get(p);
      if (l === undefined) this.lares.set(p, (l = this.moradia(p)));
      return l && Math.hypot(l.porta.x - x, l.porta.z - z) < raio ? [l] : [];
    });
  }

  /**
   * A casa em que o personagem começa: um lote inventado, que o preparo da cidade reservou longe de qualquer prédio medido.
   * Não depende de nada de quem joga: é a mesma para todo mundo.
   */
  casa(): Lugar {
    const { casa } = this.mapa.lotes ?? {};
    const porta = casa && naCalcada(casa);
    const emFrente = porta ? this.junto(porta.x, porta.z) : null;
    if (!porta || !emFrente) throw new Error('Este mapa não reservou o lote da casa');
    return { ...emFrente, porta, nome: 'Casa' };
  }

  /** Um ponto junto à guia a tantos metros de rua de outro; se não houver, o que mais se aproxima. */
  aMetros(de: Lugar, [m0, m1]: readonly [number, number], r: () => number): Lugar {
    // a rua dá voltas: em linha reta fica mais perto do que pelo caminho, mas não muito
    const [d0, d1] = [Math.max(30, m0 * 0.35), m1];
    const ordem = this.ruas.pecas.flatMap((p, i) => {
      const e = p.via.estacoes[0]!;
      const d = Math.hypot(e.x - de.x, e.z - de.z);
      return d > d0 - p.tamanho && d < d1 + p.tamanho && this.serve(i) ? [{ i, k: r() }] : [];
    }).sort((a, b) => a.k - b.k);
    let melhor: { l: Lugar; erro: number } | null = null;
    // cada um custa um caminho, então há um teto
    let faltam = 48;
    for (const { i } of ordem) {
      const lado = r() < 0.5 ? 1 : -1;
      const s = this.livre(i, r() * this.ruas.pecas[i]!.tamanho, lado);
      if (s === null) continue;
      const l = this.encostar({ peca: i, s, fora: lado });
      const reta = Math.hypot(l.x - de.x, l.z - de.z);
      if (reta < d0 || reta > d1) continue;
      const m = this.metros(de, l);
      const erro = m < m0 ? m0 - m : m > m1 ? m - m1 : 0;
      if (!melhor || erro < melhor.erro) melhor = { l, erro };
      if (erro === 0 || --faltam === 0) break;
    }
    if (!melhor || melhor.erro === Infinity) throw new Error('Nenhum lugar a essa distância');
    return melhor.l;
  }

  private maisIngreme: Ladeira | null = null;

  /** O pé e o alto da rua mais íngreme que se sobe de carro perto do centro, respeitando a mão. */
  ladeira(): Ladeira {
    if (this.maisIngreme) return this.maisIngreme;
    const { miolo } = this;
    let melhor: Ladeira | null = null;
    this.ruas.pecas.forEach((p, i) => {
      const e = p.via.estacoes[0]!;
      if (p.tamanho < 30 || Math.hypot(e.x - miolo.x, e.z - miolo.z) > ATE_A_LADEIRA || !this.serve(i)) return;
      const sobe = this.ruas.rampa(i);
      const sentido = sobe > 0 ? 1 : -1;
      if (sentido < 0 && p.via.maoUnica) return;
      const [a, b] = sentido > 0 ? [9, p.tamanho - 9] : [p.tamanho - 9, 9];
      const lado = sentido > 0 ? -1 : 1;
      const rampa = Math.abs(sobe);
      if (melhor && rampa <= melhor.rampa) return;
      const [pe, alto] = [this.livre(i, a, lado), this.livre(i, b, lado)];
      // uma ladeira cheia de garagem não tem onde esperar nem onde descarregar
      if (pe === null || alto === null || (alto - pe) * sentido < 20) return;
      melhor = { pe: this.encostar({ peca: i, s: pe, fora: lado }), alto: this.encostar({ peca: i, s: alto, fora: lado }), rampa, metros: Math.abs(alto - pe) };
    });
    if (!melhor) throw new Error('Cidade plana demais');
    return (this.maisIngreme = melhor);
  }

  /** Resolve os lugares de uma missão, na ordem em que um depende do outro. */
  resolver(regras: Readonly<Record<string, RegraLugar>>, semente: number, casa: Lugar): Record<string, Lugar> {
    const r = sorteio(semente);
    const saida: Record<string, Lugar> = {};
    const fila = Object.entries(regras);
    for (let voltas = 0; fila.length && voltas < 40; voltas++) {
      const [id, regra] = fila.shift()!;
      if ('marco' in regra) saida[id] = this.marco(regra.marco);
      else if ('casa' in regra) saida[id] = casa;
      else if ('ladeira' in regra) saida[id] = this.ladeira()[regra.ladeira];
      else if ('centro' in regra) saida[id] = this.junto(this.ruas.meio.x, this.ruas.meio.z) ?? this.aMetros(casa, [150, 900], r);
      else if (saida[regra.de] ?? regra.de === 'casa') saida[id] = this.aMetros(saida[regra.de] ?? casa, regra.metros, r);
      else fila.push([id, regra]);
    }
    if (fila.length) throw new Error(`Lugar sem ponto de partida: ${fila.map((f) => f[0]).join(', ')}`);
    return saida;
  }
}
