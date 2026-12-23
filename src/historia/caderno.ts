import { type Dia, diaNovo, limparDia } from './dia';
import type { Animo } from './passageiro';
import type { Lugar } from './tipos';

/** Mensagem no celular. `minha` é a resposta do jogador. */
export interface Recado {
  de: string;
  texto: string;
  minha?: true;
  missao?: string;
}

/** Alguém da missão que está na calçada, vindo para o carro, dentro dele ou já foi. */
export interface Presenca {
  onde: 'espera' | 'vindo' | 'abordo' | 'saindo' | 'foi';
  x: number;
  z: number;
  lugar: string;
  /** Coisas que vão com ela. */
  com: string[];
  /** Metros que já andou até o carro. */
  andou: number;
  /** Segundos do carro parado longe dela, para ela chamar. */
  esperando: number;
  /** Onde quer descer. */
  para: string | null;
  animo: Animo;
}

export interface PerguntaAberta {
  /** Qual das perguntas da missão, na ordem em que aparecem nos dados. */
  n: number;
  de: string;
  texto: string;
  opcoes: { id: string; texto: string }[];
  falta: number | null;
  senao: string | null;
}

/** Uma missão começada: tudo que precisa para continuar depois, em dados simples. */
export interface Andamento {
  missao: string;
  cena: string;
  /** Segundos na missão e na cena. */
  durou: number;
  passou: number;
  /** Índice do acontecimento para o instante em que vale de novo; 1e9 é nunca mais. */
  feitos: Record<string, number>;
  marcas: Record<string, number>;
  lugares: Record<string, Lugar>;
  destinos: string[];
  /** Segundos que a viagem até o destino devia levar e quantos já se passaram desde que ele foi marcado. */
  previsto: number;
  desde: number;
  coisas: Record<string, { vale: number; abordo: boolean }>;
  pessoas: Record<string, Presenca>;
  carros: Record<string, { x: number; z: number; rumo: number }>;
  pergunta: PerguntaAberta | null;
  batidas: number;
  /** Dinheiro que entrou e saiu desde que ela começou. */
  saldo: number;
  recuo: number;
  maiorRecuo: number;
  metros: number;
  pico: number;
  sujeira: number;
}

/** O carro dele e, se está a pé, ele. */
export interface Onde {
  carro: { x: number; z: number; rumo: number };
  pe: { x: number; z: number; rumo: number } | null;
}

export interface Caderno {
  v: 1;
  dinheiro: number;
  relacoes: Record<string, number>;
  feitas: Record<string, { final: string; nota: number; vezes: number }>;
  marcas: Record<string, number>;
  /** Onde mora. Escolha do jogador: fica só aqui, no navegador dele. */
  casa: Lugar | null;
  dia: Dia;
  /** Onde ele parou de jogar; nulo é acordando em casa. */
  onde: Onde | null;
  ativa: Andamento | null;
  paradas: Andamento[];
  /** Missões que já mandaram o convite. */
  convites: string[];
  recados: Recado[];
  naoLidos: number;
  extrato: { valor: number; por: string }[];
  /** Litros no carro do jogador e pressão de cada pneu em relação à recomendada. */
  tanque: number;
  pressao: [number, number, number, number];
  sujeira: number;
  aplicativo: { corridas: number; estrelas: number };
  /** Falas do banco já usadas, para não repetir. */
  usadas: Record<string, number[]>;
  /** Quantas missões do gerador já saíram. */
  geradas: number;
}

export const cadernoNovo = (): Caderno => ({
  v: 1, dinheiro: 60, relacoes: {}, feitas: {}, marcas: {}, casa: null, dia: diaNovo(), onde: null, ativa: null, paradas: [], convites: [], recados: [], naoLidos: 0, extrato: [], tanque: 14,
  pressao: [1, 1, 1, 1], sujeira: 0.2, aplicativo: { corridas: 0, estrelas: 0 }, usadas: {}, geradas: 0,
});

/** Relação com cada personagem, de 0 a 100. Todo mundo começa no meio. */
export const RELACAO_INICIAL = 50;
const RECADOS = 80;
const EXTRATO = 40;

const numero = (v: unknown, padrao: number, min = -Infinity, max = Infinity): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao);
const objeto = <T>(v: unknown): Record<string, T> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, T>) : {});
const lista = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

const inteiro = (a: unknown): a is Andamento => {
  const o = objeto<unknown>(a);
  return typeof o.missao === 'string' && typeof o.cena === 'string' && ['feitos', 'marcas', 'lugares', 'coisas', 'pessoas', 'carros', 'destinos'].every((k) => typeof o[k] === 'object' && o[k] !== null);
};

const ZERADO = { durou: 0, passou: 0, previsto: 0, desde: 0, batidas: 0, saldo: 0, recuo: 0, maiorRecuo: 0, metros: 0, pico: 0, sujeira: 0, pergunta: null };
/** Missão guardada por uma versão mais velha: o que ela não tinha começa do zero. */
const completar = (a: Andamento): Andamento => ({ ...ZERADO, ...a });

const lerPose = (v: unknown): Onde['carro'] | null => {
  const { x, z, rumo } = objeto<unknown>(v);
  return [x, z, rumo].every(Number.isFinite) ? { x: x as number, z: z as number, rumo: rumo as number } : null;
};
function lerOnde(v: unknown): Onde | null {
  const o = objeto<unknown>(v);
  const carro = lerPose(o.carro);
  return carro && { carro, pe: lerPose(o.pe) };
}

/** Aceita só o que faz sentido: um progresso velho ou estragado não quebra o jogo, no pior caso começa do zero. */
export function limparCaderno(bruto: unknown): Caderno {
  const b = objeto<unknown>(bruto);
  const novo = cadernoNovo();
  if (b.v !== 1) return novo;
  const casa = objeto<unknown>(b.casa);
  const relacoes = objeto<number>(b.relacoes);
  const app = objeto<number>(b.aplicativo);
  const pressao = lista<number>(b.pressao);
  return {
    v: 1,
    dinheiro: Math.round(numero(b.dinheiro, novo.dinheiro, -1e6, 1e7)),
    relacoes: Object.fromEntries(Object.entries(relacoes).map(([k, v]) => [k, numero(v, RELACAO_INICIAL, 0, 100)])),
    feitas: objeto(b.feitas), marcas: objeto(b.marcas),
    casa: typeof casa.x === 'number' && typeof casa.z === 'number' && casa.porta ? (b.casa as Lugar) : null,
    dia: limparDia(b.dia), onde: lerOnde(b.onde),
    ativa: inteiro(b.ativa) ? completar(b.ativa) : null,
    paradas: lista<Andamento>(b.paradas).filter(inteiro).map(completar),
    convites: lista<string>(b.convites).filter((c) => typeof c === 'string'),
    recados: lista<Recado>(b.recados).filter((r) => typeof r?.texto === 'string' && typeof r.de === 'string').slice(-RECADOS),
    naoLidos: numero(b.naoLidos, 0, 0, RECADOS), extrato: lista<Caderno['extrato'][number]>(b.extrato).slice(-EXTRATO),
    tanque: numero(b.tanque, novo.tanque, 0, 60),
    pressao: [0, 1, 2, 3].map((i) => numero(pressao[i], 1, 0.05, 2)) as Caderno['pressao'],
    sujeira: numero(b.sujeira, 0, 0, 1),
    aplicativo: { corridas: numero(app.corridas, 0, 0), estrelas: numero(app.estrelas, 0, 0) },
    usadas: objeto(b.usadas), geradas: numero(b.geradas, 0, 0),
  };
}

const CHAVE = 'imont.historia';

export function lerCaderno(guarda: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null): Caderno {
  try {
    return limparCaderno(JSON.parse(guarda?.getItem(CHAVE) ?? 'null'));
  } catch {
    return cadernoNovo();
  }
}

export function salvarCaderno(c: Caderno, guarda: Pick<Storage, 'setItem'> | null = globalThis.localStorage ?? null): void {
  try {
    guarda?.setItem(CHAVE, JSON.stringify(c));
  } catch {
    // navegação privada ou armazenamento cheio: a história segue, só não lembra
  }
}

export function anotarRecado(c: Caderno, r: Recado): void {
  c.recados.push(r);
  if (c.recados.length > RECADOS) c.recados.splice(0, c.recados.length - RECADOS);
  if (!r.minha) c.naoLidos++;
}

export function mexerDinheiro(c: Caderno, valor: number, por: string): void {
  if (!valor) return;
  c.dinheiro += valor;
  c.extrato.push({ valor, por });
  if (c.extrato.length > EXTRATO) c.extrato.shift();
}

export const relacao = (c: Caderno, quem: string): number => c.relacoes[quem] ?? RELACAO_INICIAL;
export function mexerRelacao(c: Caderno, quem: string, soma: number): void {
  c.relacoes[quem] = Math.min(100, Math.max(0, relacao(c, quem) + soma));
}
