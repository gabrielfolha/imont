/*
 * Formato dos blocos da cidade real, gravados em public/cidade/ por ferramentas/cidade/preparar.mjs.
 *
 * Convenção: metros e radianos, Y para cima, LESTE = +X e NORTE = -Z. Rumo 0 olha para +Z (sul) e rumo positivo
 * vira para +X, a esquerda de quem dirige, como no resto do jogo. A origem é o meio do centro da cidade.
 * Cada bloco é um quadrado de `lado` metros: o bloco (i, j) cobre x de i*lado a (i+1)*lado e z de j*lado a (j+1)*lado.
 * Nos arquivos tudo é inteiro: centímetros a partir do canto do bloco, altura em centímetros acima da base do relevo
 * e rumo em décimos de milésimo de radiano. Aqui dentro tudo já está em metros e em coordenadas da cidade.
 *
 * Dos dados abertos chegam aqui forma, andares, nome de rua e, de cada comércio, o ramo e o que se lê na fachada, já filtrado por
 * ferramentas/cidade/letreiros.mjs. Nenhum dado de pessoa, número, CEP ou lugar de moradia.
 */

import type { TelhadoVisto } from '../cenario/construcao/telhados';
import { emPisoDeMarco, naVagaDeMarco } from '../marcos/bloco';
import { RAMOS, type TipoComercio } from '../marcos/nomes';
import type { LojaDoTerreo } from '../marcos/tipos';
import { telhadoCru } from './telhado-de-longe';

export type TipoVia = 'rodovia' | 'avenida' | 'coletora' | 'rua' | 'servico';
export type PisoVia = 'asfalto' | 'paralelepipedo' | 'bloquete' | 'terra';
export type UsoPredio =
  | 'casa' | 'sobrado' | 'edicula' | 'comercio' | 'predio' | 'galpao' | 'escola' | 'igreja' | 'posto' | 'mercado' | 'farmacia'
  | 'restaurante' | 'banco' | 'saude' | 'hotel' | 'loja' | 'escritorio' | 'esporte' | 'publico'
  /** Terreno sem prédio, fechado na calçada por muro, tapume ou grade: só no centro, por regra. O contorno é o do lote. */
  | 'terreno'
  /** Prédio que estava em obra quando o Censo passou. */
  | 'obra';

/** Corte transversal da via num ponto do eixo. Quem anda no sentido das estações tem a esquerda em (cos rumo, -sin rumo). */
export interface Estacao {
  x: number;
  y: number;
  z: number;
  rumo: number;
  /** Distância percorrida desde o começo do trecho inteiro (não da peça). */
  s: number;
}

export type TipoDefeito = 'buraco' | 'remendo' | 'tampa' | 'lombada' | 'valeta';
export const DEFEITOS: readonly TipoDefeito[] = ['buraco', 'remendo', 'tampa', 'lombada', 'valeta'];

/** Irregularidade da pista, com altura de verdade. Medidas em metros; `lado` é a distância do eixo, positiva para a esquerda. */
export interface Defeito {
  tipo: TipoDefeito;
  s: number;
  lado: number;
  /** Raio (buraco, tampa), largura (remendo) ou comprimento ao longo da rua (lombada, valeta). */
  a: number;
  /** Comprimento do remendo ao longo da rua. */
  b: number;
  /** Altura da lombada e do remendo (este pode ser negativo) ou fundura do buraco, da tampa e da valeta. */
  h: number;
}

export interface Rebaixo {
  s: number;
  largura: number;
  /** 1: calçada da esquerda de quem segue as estações; -1: da direita. */
  lado: 1 | -1;
  /** Altura a que a calçada chega na divisa do lote, onde o portão pede (lote reservado): o carro entra sem degrau. Sem ela, a calçada mantém a altura dela. */
  nivel?: number;
}

/** Medidas de uma via, iguais na peça e no braço do cruzamento em que ela chega. */
export interface MedidasVia {
  tipo: TipoVia;
  /** Do eixo até a face da guia. */
  g: number;
  /** Largura da calçada à esquerda e à direita de quem segue as estações; 0 é sem guia. */
  calcada: [esquerda: number, direita: number];
  /** Mão única, no sentido das estações. */
  maoUnica: boolean;
  faixas: number;
  piso: PisoVia;
  nome: string;
  /** Pista de rotatória: mão única, anti-horária, com a ilha à esquerda. */
  rotatoria?: true;
}

/** Pedaço de rua de até ~50 m entre duas estações de ponta, que ele divide com o vizinho ou com um cruzamento. */
export interface PecaVia extends MedidasVia {
  /** Trecho a que pertence (de cruzamento a cruzamento). */
  trecho: number;
  estacoes: Estacao[];
  rebaixos: Rebaixo[];
  /** Trechos da guia que ficam livres de carro parado, poste e árvore: a frente de um lote reservado. */
  livres: { s0: number; s1: number; lado: 1 | -1 }[];
  defeitos: Defeito[];
  /** Rodovia e via lateral de rodovia: ninguém estaciona, não há vaga nem carro parado. */
  semVaga?: true;
  /** Pista de avenida de duas pistas: de que lado fica o canteiro central (1 esquerda, -1 direita). */
  canteiro?: 1 | -1;
  /** Número em comum com a outra pista da mesma avenida, quando as duas se casam. */
  par?: number;
  /** O que há pintado junto a cada ponta, quando ela dá num cruzamento. */
  pontas: [inicio: Ponta, fim: Ponta];
}

export interface Ponta {
  cruzamento: boolean;
  faixaPedestre: boolean;
  linhaPare: boolean;
  /** Entrada de rotatória: quem chega dá a preferência (linha tracejada e placa). */
  cede: boolean;
}

export interface Braco extends MedidasVia {
  /** A estação da ponta da peça, exatamente a mesma. */
  estacao: Estacao;
  /** A peça sai do cruzamento (as estações andam para longe dele). */
  sai: boolean;
  /** Quanto a rua sobe por metro para quem sai do cruzamento por este braço. */
  rampa: number;
  /** A via deste braço no grafo da cidade (public/cidade/ruas.json) e a ponta dela que chega aqui: 0 começo (a), 1 fim (b). */
  trecho: number;
  ponta: 0 | 1;
  /** Quem chega por aqui dá a preferência a quem já roda na rotatória. */
  cede?: true;
}

export interface Cruzamento {
  x: number;
  y: number;
  z: number;
  semaforo: boolean;
  /** O nó no grafo da cidade (public/cidade/ruas.json). */
  no: number;
  /** 0 comum, 1 semáforo, 2 rotatória pequena: praça redonda de asfalto de raio `raio`, com a ilha de raio `ilha` no meio (metros). */
  tipo: 0 | 1 | 2;
  ilha?: number;
  raio?: number;
  /** Cruzamento largo (nós do mapa colados num só): as ruas não apontam para o meio, e a ordem em volta é a do lugar de cada boca. */
  largo?: true;
  /** Em volta, em rumo crescente (para a esquerda). */
  bracos: Braco[];
}

/** Contorno de um prédio e o que se deduziu dele. É o que o gerador de fachadas recebe. */
export interface Predio {
  /** Sentido anti-horário visto de cima. */
  contorno: [x: number, z: number][];
  /** A frente vai de contorno[frente] a contorno[frente + 1]. */
  frente: number;
  /** Altura do chão na frente (a calçada). */
  yFrente: number;
  uso: UsoPredio;
  andares: number;
  semente: number;
  /** Lote completado por regra onde as fontes não têm contorno: não é um prédio medido. */
  porRegra: boolean;
  /** O ramo que o cadastro de endereços ou o mapa dá a este prédio. Sem isto, a cidade escolhe um pela semente e inventa o nome. */
  comercio?: TipoComercio | 'galpao';
  /** O que se lê na fachada quando `comercio` é conhecido: o nome do lugar ou, sem ele, a palavra do ramo. */
  nome?: string;
  /** Lojas embaixo de um prédio conhecido, na ordem da calçada. Vazio: o cadastro diz que não há. */
  terreo?: LojaDoTerreo[];
  /** Lados do contorno (o lado k vai de contorno[k] a contorno[k + 1]) que são parede de divisa, colada no vizinho: sem beiral nem janela. */
  divisas?: number[];
  /** Altura medida de cima, em metros. Só nos que não se contam em andares: barracão, igreja, ginásio. */
  altura?: number;
  /** O telhado como o satélite o vê. Sem isto ele é pequeno demais para se saber. */
  telhado?: TelhadoVisto;
  /** Casa geminada: `true` quando este contorno são duas, ou o ponto do mapa de onde saem a cor e o jeito de todas as coladas iguais a esta. */
  geminada?: true | readonly [x: number, z: number];
}

export interface Bloco {
  i: number;
  j: number;
  vias: PecaVia[];
  cruzamentos: Cruzamento[];
  predios: Predio[];
  arvores: [x: number, z: number][];
}

/** As geminadas são as duas casas coladas na do personagem, à esquerda e à direita de quem olha da rua. */
export type NomeDoLote = 'restaurante' | 'casa' | 'geminadaEsquerda' | 'geminadaDireita' | 'posto' | 'mercado';

export interface LoteReservado {
  x: number;
  y: number;
  z: number;
  rumo: number;
  frente: number;
  fundo: number;
  /** O carro que dorme na garagem deste lote, com a frente para a rua: onde fica o meio dele (u, v), a semente, e 1 se passa o dia fora. */
  carro?: [u: number, v: number, semente: number, sai: 0 | 1];
  /** Nome da rua da frente. A casa do personagem não traz: a rua de qualquer lugar se pergunta ao grafo ou à consulta. */
  rua?: string;
}

export interface Indice {
  v: number;
  lado: number;
  blocos: string[];
  relevo: { x0: number; z0: number; passo: number; nx: number; nz: number; base: number };
  partida: { x: number; z: number; rumo: number };
  /** Lotes inventados que o preparo reservou. Pose do meio da frente, na divisa com a calçada: +Z entra no lote e +X corre no sentido do trânsito; `y` é o piso. */
  lotes?: Partial<Record<NomeDoLote, LoteReservado>>;
  creditos: string[];
}

interface ViaCrua { t: number; k: TipoVia; g: number; c: [number, number]; m: number; f: number; p: PisoVia; n: number; s: number; e: number[]; d: number[]; r: number[]; q: number[]; x: [number, number]; z?: number[]; h?: number[]; ro?: number; ca?: number; pa?: number; sv?: number }
interface BracoCru { e: number[]; sai: number; i: number; k: TipoVia; g: number; c: [number, number]; m: number; f: number; p: PisoVia; n: number; t?: number; ro?: number; cd?: number }
interface BlocoCru {
  i: number; j: number; nomes: string[]; vias: ViaCrua[];
  cruzamentos: { x: number; z: number; y: number; s: number; no?: number; rt?: [number, number]; lg?: number; b: BracoCru[] }[];
  /** `h` é a altura medida, em decímetros, e `tl` o telhado visto de cima: c barro, n cinza, z pintado, e de 0 a 9 o claro. `c` é o ramo, `n` o letreiro (só quando não é a palavra do ramo) e `t` as lojas do térreo, cada uma "ramo" ou "ramo:letreiro". `gm` é a casa geminada: 1, ou o ponto da fileira em decímetros. */
  predios: { p: number[]; f: number; y: number; u: UsoPredio; a: number; s: number; r?: number; dv?: number[]; c?: NonNullable<Predio['comercio']>; n?: string; t?: string[]; h?: number; tl?: string; gm?: 1 | [number, number] }[];
  arvores: number[];
  /** Gravado com o cadastro de endereços: vazio sem endereço é vazio mesmo, e ali não se inventa loja. */
  cad?: 1;
}

const letreiroDoRamo = (c: NonNullable<Predio['comercio']>): string => (c === 'galpao' ? '' : RAMOS[c]);
const lojaCrua = (t: string): LojaDoTerreo => {
  const k = t.indexOf(':');
  const tipo = (k < 0 ? t : t.slice(0, k)) as TipoComercio;
  return { tipo, nome: k < 0 ? RAMOS[tipo] : t.slice(k + 1) };
};

/**
 * Do arquivo para metros da cidade. Estações iguais em dois lugares saem com exatamente os mesmos números.
 * O prédio e a árvore que ficam no lugar de um ponto conhecido (src/marcos) saem aqui, uma vez só para todo mundo.
 */
export function lerBloco(cru: unknown, lado: number): Bloco {
  const b = cru as BlocoCru;
  const [ox, oz] = [b.i * lado * 100, b.j * lado * 100];
  const estacao = (e: number[], k: number, s: number): Estacao => ({ x: (e[k]! + ox) / 100, z: (e[k + 1]! + oz) / 100, y: e[k + 2]! / 100, rumo: e[k + 3]! / 1e4, s });
  const medidas = (v: ViaCrua | BracoCru): MedidasVia => ({ tipo: v.k, g: v.g / 100, calcada: [v.c[0] / 100, v.c[1] / 100], maoUnica: v.m === 1, faixas: v.f, piso: v.p, nome: b.nomes[v.n] ?? '', ...(v.ro === 1 && { rotatoria: true as const }) });
  const ponta = (bits: number): Ponta => ({ cruzamento: (bits & 1) !== 0, faixaPedestre: (bits & 2) !== 0, linhaPare: (bits & 4) !== 0, cede: (bits & 8) !== 0 });
  return {
    i: b.i,
    j: b.j,
    vias: b.vias.map((v) => {
      let s = v.s;
      const estacoes: Estacao[] = [];
      for (let k = 0; k < v.e.length; k += 4) {
        if (k > 0) s += v.d[k / 4 - 1]!;
        estacoes.push(estacao(v.e, k, s / 100));
      }
      const rebaixos: Rebaixo[] = [];
      for (let k = 0; k < v.r.length; k += 3) rebaixos.push({ s: v.r[k]! / 100, largura: v.r[k + 1]! / 100, lado: v.r[k + 2]! > 0 ? 1 : -1, ...((v.h?.[k / 3] ?? -32768) > -32768 && { nivel: v.h![k / 3]! / 100 }) });
      const defeitos: Defeito[] = [];
      for (let k = 0; k < v.q.length; k += 6) defeitos.push({ tipo: DEFEITOS[v.q[k]!]!, s: v.q[k + 1]! / 100, lado: v.q[k + 2]! / 100, a: v.q[k + 3]! / 100, b: v.q[k + 4]! / 100, h: v.q[k + 5]! / 1000 });
      const livres: PecaVia['livres'] = [];
      for (let k = 0; k < (v.z?.length ?? 0); k += 3) livres.push({ s0: v.z![k]! / 100, s1: v.z![k + 1]! / 100, lado: v.z![k + 2]! > 0 ? 1 : -1 });
      return { ...medidas(v), ...(v.sv === 1 && { semVaga: true as const }), trecho: v.t, ...(v.ca && { canteiro: v.ca > 0 ? (1 as const) : (-1 as const), par: v.pa! }), estacoes, rebaixos, livres, defeitos, pontas: [ponta(v.x[0]), ponta(v.x[1])] };
    }),
    cruzamentos: b.cruzamentos.map((c) => ({
      x: (c.x + ox) / 100, y: c.y / 100, z: (c.z + oz) / 100, semaforo: c.s === 1, no: c.no ?? -1, tipo: c.s === 1 ? (1 as const) : c.rt ? (2 as const) : (0 as const), ...(c.rt && { raio: c.rt[0] / 100, ilha: c.rt[1] / 100 }), ...(c.lg === 1 && { largo: true as const }),
      bracos: c.b.map((q) => ({ ...medidas(q), estacao: estacao(q.e, 0, 0), sai: q.sai === 1, rampa: q.i / 1e4, trecho: q.t ?? -1, ponta: q.sai === 1 ? (0 as const) : (1 as const), ...(q.cd === 1 && { cede: true as const }) })),
    })),
    predios: b.predios.map((p) => {
      const contorno: [number, number][] = [];
      for (let k = 0; k < p.p.length; k += 2) contorno.push([(p.p[k]! + ox) / 100, (p.p[k + 1]! + oz) / 100]);
      return {
        contorno, frente: p.f, yFrente: p.y / 100, uso: p.u, andares: p.a, semente: p.s, porRegra: p.r === 1, ...(p.dv && { divisas: p.dv }), ...(p.h && { altura: p.h / 10 }), ...(p.tl && { telhado: telhadoCru(p.tl) }), ...(p.gm && { geminada: p.gm === 1 ? (true as const) : ([p.gm[0] / 10, p.gm[1] / 10] as const) }),
        // prédio de verdade de que não se sabe o ramo fica sem letreiro: nome inventado é só dos lotes por regra
        ...(p.c ? { comercio: p.c, nome: p.n ?? letreiroDoRamo(p.c), terreo: (p.t ?? []).map(lojaCrua) } : b.cad && p.r !== 1 && { nome: '' }),
      };
    }).filter((p) => !naVagaDeMarco(p)),
    arvores: Array.from({ length: b.arvores.length / 2 }, (_, k): [number, number] => [(b.arvores[k * 2]! + ox) / 100, (b.arvores[k * 2 + 1]! + oz) / 100]).filter(([x, z]) => !emPisoDeMarco(x, z)),
  };
}

export const chaveBloco = (i: number, j: number): string => `${i}_${j}`;
