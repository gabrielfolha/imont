import { sorteio } from '../mapa/sorteio';
import type { Predio, UsoPredio } from '../real/formato';
import type { ConsultaCidade } from '../real/consulta';
import { carrosParados } from '../real/parados';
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
export type Lotes = Partial<Record<'restaurante' | 'casa', { x: number; z: number; rumo: number }>>;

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
  salao: { nome: 'Salão Pé de Valsa', usos: ['igreja', 'esporte', 'galpao', 'comercio'] },
};

/** Onde se mora. */
const MORADIAS: readonly UsoPredio[] = ['casa', 'sobrado', 'predio'];

/** Meia largura de um carro mais a folga até a guia. */
const DA_GUIA = 1.18;
const MEIO_CARRO = 2.3;
/** Do meio de um carro ao meio do que a cidade deixou parado na mesma guia, para dar para encostar. */
const ATE_O_VIZINHO = 5.4;

const ladoDe = (fora: number): 1 | -1 => (fora >= 0 ? 1 : -1);

/** A cidade como a história a vê: ruas, comércios e lugares para parar, escolhidos por regra e com semente. */
export class CidadeDaHistoria {
  readonly marcos: readonly Marco[];

  /** A cidade da consulta, com a casa e o restaurante nos lotes reservados, se ela já os tem. */
  static da({ vias, cruzamentos, predios, lotes = {} }: Pick<ConsultaCidade, 'vias' | 'cruzamentos' | 'predios'> & { lotes?: Lotes }): CidadeDaHistoria {
    const { restaurante, casa } = lotes;
    const marcos: Marco[] = restaurante ? [{ tipo: 'restaurante', nome: COMERCIOS.restaurante.nome, ...naCalcada(restaurante), porta: true }] : [];
    return new CidadeDaHistoria(new Ruas(vias, cruzamentos), predios, marcos, casa);
  }

  constructor(readonly ruas: Ruas, private readonly predios: readonly Predio[], prontos: readonly Marco[] = [], private readonly lote?: Lotes['casa'], semente = 85) {
    this.marcos = [...prontos, ...this.inventar(semente, prontos)];
  }

  /** Comércios que ainda não existem no mapa: cada um num lote completado por regra, longe um do outro. */
  private inventar(semente: number, prontos: readonly Marco[]): Marco[] {
    const r = sorteio(semente);
    const saida: Marco[] = [];
    const frentes = this.predios.map((p) => ({ p, f: this.frente(p) })).filter((v) => v.f !== null) as { p: Predio; f: Lugar }[];
    for (const [tipo, { nome, usos }] of Object.entries(COMERCIOS) as [TipoMarco, (typeof COMERCIOS)[TipoMarco]][]) {
      if (prontos.some((m) => m.tipo === tipo)) continue;
      const outros = [...prontos, ...saida];
      const nota = ({ p, f }: (typeof frentes)[number]) => {
        const perto = Math.min(400, ...outros.map((m) => Math.hypot(m.x - f.porta.x, m.z - f.porta.z)));
        const uso = usos.indexOf(p.uso);
        // só o TIPO vem do dado aberto; o lote inventado ganha para não parecer que é o comércio de alguém
        // onde há bombas de verdade para abastecer, é ali
        return (tipo === 'posto' && p.uso === 'posto' ? 500 : 0) + (p.porRegra ? 60 : 0) + (uso < 0 ? -80 : 40 - uso * 10) + Math.min(perto, 160) * 0.6 + r() * 60;
      };
      const melhor = frentes.map((v) => ({ v, n: nota(v) })).sort((a, b) => b.n - a.n)[0];
      if (melhor) saida.push({ tipo, nome, x: melhor.v.f.porta.x, z: melhor.v.f.porta.z });
    }
    return saida;
  }

  /** Onde o carro encosta na frente de um prédio; nulo se a frente dele não dá para uma rua boa de parar. */
  frente(p: Predio): Lugar | null {
    const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
    return this.junto((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 18);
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
    return this.ruas.ligadas.has(peca) && v.tipo !== 'rodovia' && v.tipo !== 'servico' && this.ruas.pecas[peca]!.tamanho > 16;
  }

  private readonly guias = new Map<number, readonly NaRua[]>();

  /** Os carros que a cidade deixa parados nesta peça. */
  private estacionados(peca: number): readonly NaRua[] {
    let g = this.guias.get(peca);
    if (!g) this.guias.set(peca, (g = carrosParados(this.ruas.via(peca)).flatMap(({ x, z }) => this.ruas.perto(x, z, (i) => i === peca) ?? [])));
    return g;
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
    const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
    const r = this.ruas.perto((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (i) => this.serve(i));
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

  private todas: Lugar[] | null = null;
  /** Todos os portões em que se pode morar. */
  get moradias(): readonly Lugar[] {
    return (this.todas ??= this.predios.filter((p) => MORADIAS.includes(p.uso)).map((p) => this.moradia(p)).filter((l): l is Lugar => l !== null));
  }

  /**
   * A casa em que o personagem começa. É inventada: sai por sorteio de semente fixa entre os lotes que o preparo da cidade
   * completou por regra, onde não há prédio medido, ou é o lote que ele reservou. Não depende de nada de quem joga: é a mesma para todo mundo.
   */
  casa(semente = 1907): Lugar {
    const porta = this.lote && naCalcada(this.lote);
    const emFrente = porta && this.junto(porta.x, porta.z);
    if (emFrente) return { ...emFrente, porta, nome: 'Casa' };
    const r = sorteio(semente);
    const longe = (l: Lugar) => this.marcos.every((m) => Math.hypot(m.x - l.porta.x, m.z - l.porta.z) > 25);
    const entre = (serve: (p: Predio) => boolean) => this.predios.filter(serve).map((p) => this.moradia(p)).filter((l): l is Lugar => l !== null && longe(l));
    const lista = [(p: Predio) => p.porRegra && (p.uso === 'casa' || p.uso === 'sobrado'), (p: Predio) => p.porRegra, () => true].map(entre).find((l) => l.length > 0);
    if (!lista) throw new Error('Não há onde morar neste mapa');
    return lista[Math.floor(r() * lista.length)]!;
  }

  /** Um ponto junto à guia a tantos metros de rua de outro; se não houver, o que mais se aproxima. */
  aMetros(de: Lugar, [m0, m1]: readonly [number, number], r: () => number, usos?: readonly UsoPredio[]): Lugar {
    const candidatos: Lugar[] = [];
    const reta = (l: Lugar) => Math.hypot(l.x - de.x, l.z - de.z);
    const pode = (l: Lugar | null): l is Lugar => l !== null && reta(l) <= m1 && reta(l) >= m0 * 0.35 && reta(l) > 30;
    const doUso = usos ? this.predios.filter((p) => usos.includes(p.uso)).map((p) => this.frente(p)).filter(pode) : [];
    if (doUso.length) candidatos.push(...doUso);
    else {
      this.ruas.pecas.forEach((p, i) => {
        if (!this.serve(i)) return;
        const lado = r() < 0.5 ? 1 : -1;
        const s = this.livre(i, r() * p.tamanho, lado);
        const l = s === null ? null : this.encostar({ peca: i, s, fora: lado });
        if (pode(l)) candidatos.push(l);
      });
    }
    let melhor: { l: Lugar; erro: number } | null = null;
    // sorteia a ordem e fica com o primeiro na faixa; cada um custa um caminho, então há um teto
    const ordem = candidatos.map((l) => ({ l, k: r() })).sort((a, b) => a.k - b.k).slice(0, 48);
    for (const { l } of ordem) {
      const m = this.metros(de, l);
      const erro = m < m0 ? m0 - m : m > m1 ? m - m1 : 0;
      if (!melhor || erro < melhor.erro) melhor = { l, erro };
      if (erro === 0) break;
    }
    if (!melhor || melhor.erro === Infinity) throw new Error('Nenhum lugar a essa distância');
    return melhor.l;
  }

  /** O pé e o alto da rua mais íngreme que se sobe de carro, respeitando a mão. */
  ladeira(): { pe: Lugar; alto: Lugar; rampa: number; metros: number } {
    let melhor: { pe: Lugar; alto: Lugar; rampa: number; metros: number } | null = null;
    this.ruas.pecas.forEach((p, i) => {
      if (!this.serve(i) || p.tamanho < 30) return;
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
    return melhor;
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
      else if (saida[regra.de] ?? regra.de === 'casa') saida[id] = this.aMetros(saida[regra.de] ?? casa, regra.metros, r, regra.uso);
      else fila.push([id, regra]);
    }
    if (fila.length) throw new Error(`Lugar sem ponto de partida: ${fila.map((f) => f[0]).join(', ')}`);
    return saida;
  }
}
