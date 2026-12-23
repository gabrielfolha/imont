import type { CarroDaRua, Frota } from '../fisica/frota';
import { contorno } from '../fisica/forma';
import { rumoDe } from '../fisica/matematica';
import type { Dono } from '../mapa/identidade';
import type { Vaga } from '../mapa/missoes';
import type { Objeto } from '../mapa/objetos';
import { contornoDe, naAltura, noMapa } from './arredores';
import { type Pisos, medirPassagem } from './passagem';
import { type Parado, consegueSair, rodasNoChao } from './sair';
import type { Ponto } from './via';

/** O que o carro parado está fazendo de errado, do que mais irrita ao que quase ninguém liga. */
export type Motivo = 'garagem' | 'prende' | 'rua' | 'calcada' | 'vaga';
/** Alguém olha, alguém buzina, o dono aparece, o dono reclama alto. */
export type Reacao = 'olha' | 'buzina' | 'aparece' | 'reclama';
const REACOES: readonly Reacao[] = ['olha', 'buzina', 'aparece', 'reclama'];

export interface Queixa {
  /** O carro que está atrapalhando. */
  carro: CarroDaRua;
  motivo: Motivo;
  /** De 1 a 4: a posição de `reacao`. Cada caso só sobe. */
  gravidade: 1 | 2 | 3 | 4;
  reacao: Reacao;
  /** Quem reclama: o dono da garagem, o do carro preso ou alguém que passava. */
  quem: Dono;
  /** Onde essa pessoa aparece. */
  onde: Ponto;
  /** O carro que ficou preso, se é esse o caso. */
  preso?: CarroDaRua;
  /** Há quantos segundos isso dura. */
  ha: number;
}

/** Entrada de garagem: o meio dela na linha do muro e o rumo de quem sai para a rua. */
export interface Boca {
  x: number;
  z: number;
  rumo: number;
  /** Largura do portão. */
  largura: number;
  /** Do muro até onde um carro parado ainda atrapalha a saída. */
  fundo: number;
  dono: Dono;
}

/** O que os vizinhos sabem do lugar. Cada mapa tem o seu. */
export interface Vizinhanca {
  pisos: Pisos;
  bocas: readonly Boca[];
  /** Onde é lugar de estacionar além do meio-fio. */
  vagas: readonly Vaga[];
  quemMora(x: number, z: number): Dono;
  /** Rua parada aceita duas rodas na calçada, se quem anda a pé ainda passa. */
  parada: boolean;
}

/** Segundos até cada reação. São palpites de convivência, não regra de trânsito. */
export const PACIENCIA: Readonly<Record<Motivo, readonly number[]>> = {
  garagem: [8, 25, 50, 80],
  prende: [15, 40, 75, 110],
  rua: [4, 10, 25, 45],
  calcada: [20, 60, 120, 180],
  // fora de vaga sem atrapalhar ninguém: no máximo uma buzinada
  vaga: [25, 90],
};

/** Largura que um carro precisa para entrar ou sair, em metros. */
const PASSA = 2.35;
/** Beira da lataria a até isto (m) do meio-fio ou da parede é carro encostado. */
const ENCOSTADO = 0.65;
/** Mais lento que isto (m/s) está parado, e só depois deste tempo (s) alguém repara. */
const PARADO = 0.15;
const TEMPO_PARADO = 1;
/** Carro que não andou isto (m) desde que o mapa o pôs ali está onde o dono quis. */
const SAIU_DO_LUGAR = 0.5;
/** De quanto em quanto tempo olha, e de quanto em quanto tempo refaz a conta de um caso aberto, em segundos. */
const OLHAR = 0.25;
const CONFERIR = 3;
/** Com o motorista dentro todo mundo tem mais paciência. */
const COM_MOTORISTA = 0.4;
/** Tirou o carro: a raiva passa nesta velocidade, então andar um palmo não zera a conta. */
const PASSAR = 2;
/** Outro carro a mais que isto (m) não pode estar preso por este, e o que está além de `EM_VOLTA` não muda a conta. */
const VIZINHO = 9;
const EM_VOLTA = 22;

interface Achado {
  motivo: Motivo;
  quem: Dono;
  onde: Ponto;
  preso?: CarroDaRua;
}

interface Caso extends Achado {
  carro: CarroDaRua;
  ha: number;
  gravidade: number;
  ativo: boolean;
}

interface Olhado {
  parado: number;
  visto: number;
  achados: Achado[] | null;
}

const PASSANTE: Dono = { tipo: 'pessoa', id: 'quem-passa' };

/**
 * O limite social: ninguém multa, mas os vizinhos reparam. Diz o que cada carro parado atrapalha, há quanto tempo e
 * quem reclama. Só avisa: quem encena é outro.
 */
export class Incomodo {
  /** Subiu a gravidade de um caso. */
  aoReclamar: (q: Queixa) => void = () => undefined;
  /** O carro saiu de onde atrapalhava, depois de alguém ter reparado. */
  aoSossegar: (q: Queixa) => void = () => undefined;
  private readonly casos = new Map<string, Caso>();
  private readonly olhados = new Map<number, Olhado>();
  private relogio = 0;
  private sobra = 0;

  /** `fixosPerto` é o que não sai do lugar em volta de um ponto. */
  constructor(private readonly frota: Frota, private readonly fixosPerto: (x: number, z: number, raio: number) => readonly Objeto[], readonly lugar: Vizinhanca) {}

  /** Os casos que ainda atrapalham alguém, do pior para o melhor. */
  get abertos(): Queixa[] {
    return [...this.casos.values()].filter((c) => c.ativo && c.gravidade > 0).sort((a, b) => b.gravidade - a.gravidade).map(queixa);
  }

  zerar(): void {
    this.casos.clear();
    this.olhados.clear();
    this.sobra = 0;
  }

  /** Este carro foi embora. */
  esquecer(c: CarroDaRua): void {
    this.olhados.delete(c.indice);
    for (const [k, caso] of this.casos) if (caso.carro === c || caso.preso === c) this.casos.delete(k);
  }

  passo(dt: number): void {
    this.sobra += dt;
    if (this.sobra < OLHAR) return;
    const passou = this.sobra;
    this.sobra = 0;
    this.relogio += passou;
    this.reparar(passou);
    for (const [chave, c] of this.casos) this.esperar(chave, c, passou);
  }

  /** Vê quem parou. A conta é pesada para um quadro só: faz no máximo uma por vez. */
  private reparar(dt: number): void {
    let conta: { c: CarroDaRua; o: Olhado } | null = null;
    for (const c of this.frota.carros) {
      let o = this.olhados.get(c.indice);
      const parado = Math.abs(c.carro.velocidade) < PARADO && this.frota.andou(c) > SAIU_DO_LUGAR;
      if (!parado) {
        if (o) this.olhados.delete(c.indice);
        if (o?.achados?.length) this.anotar(c, []);
        continue;
      }
      if (!o) this.olhados.set(c.indice, (o = { parado: 0, visto: -Infinity, achados: null }));
      o.parado += dt;
      const vencida = !o.achados || (o.achados.length > 0 && this.relogio - o.visto > CONFERIR);
      if (o.parado >= TEMPO_PARADO && vencida && (!conta || o.visto < conta.o.visto)) conta = { c, o };
    }
    if (!conta) return;
    conta.o.visto = this.relogio;
    this.anotar(conta.c, (conta.o.achados = this.olhar(conta.c)));
  }

  private anotar(carro: CarroDaRua, achados: readonly Achado[]): void {
    const agora = new Set(achados.map((a) => chaveDe(carro, a)));
    for (const a of achados) {
      const k = chaveDe(carro, a);
      const caso = this.casos.get(k);
      if (caso) Object.assign(caso, a, { ativo: true });
      else this.casos.set(k, { ...a, carro, ha: 0, gravidade: 0, ativo: true });
    }
    for (const [k, c] of this.casos) {
      if (c.carro !== carro || !c.ativo || agora.has(k)) continue;
      c.ativo = false;
      if (c.gravidade > 0) this.aoSossegar(queixa(c));
    }
  }

  private esperar(chave: string, c: Caso, dt: number): void {
    if (!c.ativo) {
      c.ha -= dt * PASSAR;
      if (c.ha <= 0) this.casos.delete(chave);
      return;
    }
    c.ha += dt * (c.carro.carro.ocupado ? COM_MOTORISTA : 1);
    const prazos = PACIENCIA[c.motivo];
    while (c.gravidade < prazos.length && c.ha >= prazos[c.gravidade]!) {
      c.gravidade++;
      this.aoReclamar(queixa(c));
    }
  }

  /** O que este carro atrapalha parado onde está. */
  olhar(c: CarroDaRua): Achado[] {
    const { pisos, bocas, vagas, parada } = this.lugar;
    const eu = paradoDe(c);
    const corpo = noMapa(contorno(eu.ficha), eu.x, eu.z, eu.rumo);
    const saida: Achado[] = [];
    for (const b of bocas) {
      if (b.dono.id !== c.identidade.dono.id && tapa(b, corpo)) saida.push({ motivo: 'garagem', quem: b.dono, onde: [b.x, b.z] });
    }
    const noCaminho = (o: Objeto) => naAltura(o, c.objeto.pos[1], eu.ficha);
    const outros = this.frota.carros.filter((o) => o !== c && noCaminho(o.objeto) && Math.hypot(o.objeto.pos[0] - eu.x, o.objeto.pos[2] - eu.z) < EM_VOLTA);
    const fixos = this.fixosPerto(eu.x, eu.z, EM_VOLTA).filter(noCaminho).map(contornoDe);
    const contornos = new Map(outros.map((o) => [o, contornoDe(o.objeto)]));
    for (const o of outros) {
      if (o.carro.ocupado || o.identidade.dono.id === c.identidade.dono.id) continue;
      const ele = paradoDe(o);
      if (Math.hypot(ele.x - eu.x, ele.z - eu.z) > VIZINHO) continue;
      const semMim = [...fixos, ...outros.flatMap((x) => (x === o ? [] : [contornos.get(x)!]))];
      if (!consegueSair(ele, [...semMim, corpo], pisos) && consegueSair(ele, semMim, pisos)) saida.push({ motivo: 'prende', quem: o.identidade.dono, onde: aoLado(ele), preso: o });
    }
    if (vagas.some((v) => corpo.every(([x, z]) => x > v.x0 - 0.15 && x < v.x1 + 0.15 && z > v.z0 - 0.15 && z < v.z1 + 0.15))) return saida;
    const { carros, pedestres } = medirPassagem(corpo, [...fixos, ...contornos.values()], pisos);
    if (carros === 'fechada') saida.push({ motivo: 'rua', quem: PASSANTE, onde: noMapa([[0, -7]], eu.x, eu.z, eu.rumo)[0]! });
    const naCalcada = rodasNoChao(eu).filter(([x, z]) => pisos.calcada(x, z)).length;
    if (naCalcada > 2 || (naCalcada > 0 && !(parada && pedestres))) saida.push({ motivo: 'calcada', quem: naCalcada > 2 ? this.lugar.quemMora(eu.x, eu.z) : PASSANTE, onde: aoLado(eu) });
    if (saida.length === 0 && (carros === 'apertada' || !encostado(corpo, eu, pisos))) saida.push({ motivo: 'vaga', quem: PASSANTE, onde: aoLado(eu) });
    return saida;
  }
}

const chaveDe = (c: CarroDaRua, a: Achado) => `${c.indice} ${a.motivo} ${a.quem.id}`;
const paradoDe = ({ carro, objeto }: CarroDaRua): Parado => ({ ficha: carro.ficha, x: objeto.pos[0], z: objeto.pos[2], rumo: rumoDe(objeto.rot) });
/** Em pé ao lado da porta do motorista. */
const aoLado = ({ ficha, x, z, rumo }: Parado): Ponto => noMapa([[ficha.largura / 2 + 0.6, 0]], x, z, rumo)[0]!;

function queixa({ carro, motivo, gravidade, quem, onde, preso, ha }: Caso): Queixa {
  const g = Math.max(1, gravidade) as Queixa['gravidade'];
  return { carro, motivo, gravidade: g, reacao: REACOES[g - 1]!, quem, onde, ...(preso && { preso }), ha };
}

/** A lataria chega perto do meio-fio, da parede ou de onde a pista acaba. */
function encostado(corpo: readonly Ponto[], { x, z }: Parado, { pista }: Pisos): boolean {
  return corpo.some(([a, b]) => {
    const t = Math.hypot(a - x, b - z);
    return !pista(a + ((a - x) / t) * ENCOSTADO, b + ((b - z) / t) * ENCOSTADO);
  });
}

/** Sobrou menos que um carro de largura para sair por esta garagem? */
export function tapa(b: Boca, corpo: readonly Ponto[]): boolean {
  const [s, k] = [Math.sin(b.rumo), Math.cos(b.rumo)];
  // de lado a lado do portão e para fora dele
  let p = corpo.map(([x, z]): Ponto => [(x - b.x) * k - (z - b.z) * s, (x - b.x) * s + (z - b.z) * k]);
  p = cortar(cortar(p, (q) => q[1]), (q) => b.fundo - q[1]);
  if (p.length === 0) return false;
  const lados = p.map((q) => q[0]);
  const m = b.largura / 2;
  const [de, ate] = [Math.min(...lados), Math.max(...lados)];
  if (ate <= -m || de >= m) return false;
  return Math.max(de + m, m - ate) < Math.min(PASSA, b.largura - 0.05);
}

/** O pedaço de um contorno convexo em que `dentro` é positivo. */
function cortar(p: readonly Ponto[], dentro: (q: Ponto) => number): Ponto[] {
  const saida: Ponto[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]!;
    const [da, db] = [dentro(a), dentro(b)];
    if (da >= 0) saida.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      saida.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return saida;
}
