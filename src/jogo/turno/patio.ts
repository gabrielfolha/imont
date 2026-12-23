import type { FichaCarro } from '../../carros';
import type { VagaMarcada } from '../../lugares/restaurante/vagas';
import { CORES, type CorDeCarro } from './escala';

/** O que se vê num estacionamento de cidade do interior, em partes de cem: muito popular, algum sedã e SUV, pouca picape grande. */
const FROTA: Readonly<Record<string, number>> = {
  quadradinho: 18, picolo: 17, vertice: 12, hatch91: 11, lumiar4: 10, norte: 9, carreto: 8, cerrado: 6, tufao: 3, major: 2, 'lumiar-s5': 2, sterna: 2,
};
/** Carro antigo é gracioso quando é raro. */
const NO_MAXIMO: Readonly<Record<string, number>> = { hatch91: 0.15 };
/** Branco, prata, preto e cinza são quatro em cada cinco. */
const TINTAS: Readonly<Record<keyof typeof CORES, number>> = { branco: 26, prata: 22, preto: 17, cinza: 16, vermelho: 6, azul: 5, vinho: 3, verde: 2, bege: 2, amarelo: 1 };

/** Vagas do miolo, em que um sai por onde o outro está: só carro que passa com folga entre os pilares. */
const noMiolo = (v: VagaMarcada): boolean => Number(v.id) >= 11 && Number(v.id) <= 22;
/** Estas dão para o largo da chegada da rampa: um carro comprido com o bico para fora não atrapalha ninguém. */
const FUNDAS: readonly string[] = ['124', '125'];

/** Este carro para nesta vaga sem ficar com um pedaço no caminho dos outros nem apertar o vizinho. */
export function cabeNaVaga(f: FichaCarro, v: VagaMarcada): boolean {
  if (noMiolo(v)) return f.comprimento <= 4.6 && f.largura <= 1.83;
  return f.comprimento <= (FUNDAS.includes(v.id) ? 5.4 : v.vaga.comprimento - (v.paralela ? 0.8 : 0)) && f.largura <= v.vaga.largura - 0.3;
}

/** Estão lado a lado, ou um atrás do outro. */
export function encostadas(a: VagaMarcada, b: VagaMarcada): boolean {
  if (a === b || (a.vaga.y ?? 0) !== (b.vaga.y ?? 0)) return false;
  const [dx, dz] = [Math.abs(a.vaga.x - b.vaga.x), Math.abs(a.vaga.z - b.vaga.z)];
  return Math.min(dx, dz) < 0.4 && Math.max(dx, dz) < 5.7;
}

interface Tipo {
  ficha: FichaCarro;
  cor: CorDeCarro;
}

/** Um de cada vez, no peso de cada um: quanto mais longe um tipo está da parte dele, mais fácil sair. */
class Baralho<T> {
  private readonly usados = new Map<T, number>();
  private readonly alvo: Map<T, number>;

  constructor(itens: readonly (readonly [T, number])[], quantos: number, private readonly r: () => number) {
    const soma = itens.reduce((s, [, p]) => s + p, 0);
    this.alvo = new Map(itens.map(([t, p]) => [t, (p / soma) * quantos]));
  }

  anotar(t: T): void {
    this.usados.set(t, this.quantos(t) + 1);
  }

  quantos(t: T): number {
    return this.usados.get(t) ?? 0;
  }

  /** O primeiro dos critérios que alguém atende manda; se ninguém atende a nenhum, vale qualquer um. */
  tirar(...criterios: ((t: T) => boolean)[]): T {
    const todos = [...this.alvo.keys()];
    const podem = criterios.map((c) => todos.filter(c)).find((l) => l.length > 0) ?? todos;
    const pesos = podem.map((t) => Math.max(0.03 * this.alvo.get(t)!, this.alvo.get(t)! - this.quantos(t)));
    let resto = this.r() * pesos.reduce((s, p) => s + p, 0);
    const escolhido = podem.find((_, i) => (resto -= pesos[i]!) < 0) ?? podem.at(-1)!;
    this.anotar(escolhido);
    return escolhido;
  }
}

/** A conta certa de cada um, já separada: sai um qualquer dos que restam, e no fim a mistura é a que se pediu. */
class Sacola<T> {
  private readonly todos: readonly T[];
  private readonly restam: T[];

  constructor(itens: readonly (readonly [T, number])[], quantos: number, private readonly r: () => number) {
    const soma = itens.reduce((s, [, p]) => s + p, 0);
    const partes = itens.map(([t, p]) => ({ t, n: (p / soma) * quantos }));
    const inteiros = partes.reduce((s, { n }) => s + Math.floor(n), 0);
    // os que sobram do arredondamento vão para quem ficou mais longe da parte dele
    const maisUm = new Set([...partes].sort((a, b) => (b.n % 1) - (a.n % 1)).slice(0, quantos - inteiros).map(({ t }) => t));
    this.todos = itens.map(([t]) => t);
    this.restam = partes.flatMap(({ t, n }) => Array.from({ length: Math.floor(n) + Number(maisUm.has(t)) }, () => t));
  }

  anotar(t: T): void {
    const i = this.restam.indexOf(t);
    if (i >= 0) this.restam.splice(i, 1);
  }

  /** Um dos que restam e servem; se nenhum serve, o mais comum que sirva. */
  tirar(serve: (t: T) => boolean): T {
    const podem = this.restam.filter(serve);
    const t = podem[Math.floor(this.r() * podem.length)] ?? this.todos.find(serve) ?? this.todos[0]!;
    this.anotar(t);
    return t;
  }
}

/**
 * Sorteia os carros que ninguém pediu, um de cada vez: na medida de uma cidade do interior, nunca dois modelos iguais lado
 * a lado. `daHistoria` são os carros dos clientes: contam na mistura, e nenhum outro sai igual a um deles.
 */
export class Patio {
  private readonly modelos: Baralho<FichaCarro>;
  private readonly tintas: Sacola<CorDeCarro>;

  constructor(garagem: readonly FichaCarro[], private readonly quantos: number, r: () => number, private readonly daHistoria: readonly Tipo[] = []) {
    this.modelos = new Baralho(garagem.map((f) => [f, FROTA[f.id] ?? 2]), quantos, r);
    this.tintas = new Sacola(Object.entries(TINTAS).map(([nome, p]) => [CORES[nome as keyof typeof CORES], p]), quantos, r);
    for (const { ficha, cor } of daHistoria) {
      this.modelos.anotar(ficha);
      this.tintas.anotar(cor);
    }
  }

  /** O próximo carro, que precisa passar em `cabe`; `vizinhos` são os que já estão ao lado deste lugar. */
  tirar(cabe: (f: FichaCarro) => boolean, vizinhos: readonly FichaCarro[]): Tipo {
    const sobra = (f: FichaCarro) => this.modelos.quantos(f) + 1 <= (NO_MAXIMO[f.id] ?? 1) * this.quantos;
    const ficha = this.modelos.tirar((f) => cabe(f) && sobra(f) && !vizinhos.includes(f), cabe);
    const cor = this.tintas.tirar((c) => !this.daHistoria.some((h) => h.ficha === ficha && h.cor === c));
    return { ficha, cor };
  }
}
