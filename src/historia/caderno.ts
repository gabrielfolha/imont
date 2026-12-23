import { gaveta } from '../jogo/gaveta';
import { COMECO, PARTE as POSSES, Posses } from '../jogo/posses';
import { type Dia, diaNovo, limparDia } from './dia';
import type { Animo } from './passageiro';
import type { Pose } from '../mapa/vaga';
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
  carro: Pose;
  pe: Pose | null;
}

export interface Caderno {
  v: 1;
  dinheiro: number;
  relacoes: Record<string, number>;
  feitas: Record<string, { final: string; nota: number; vezes: number }>;
  marcas: Record<string, number>;
  /** Onde mora. Escolha do jogador: fica só aqui, no navegador dele. */
  casa: Lugar | null;
  /** Escolheu outro portão. Sem isto ele mora no lote que o mapa reservou, e muda junto se o mapa mudar. */
  mudou: boolean;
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
  sujeira: number;
  aplicativo: { corridas: number; estrelas: number };
  /** Falas do banco já usadas, para não repetir. */
  usadas: Record<string, number[]>;
  /** Quantas missões do gerador já saíram. */
  geradas: number;
}

export const cadernoNovo = (): Caderno => ({
  v: 1, dinheiro: COMECO, relacoes: {}, feitas: {}, marcas: {}, casa: null, mudou: false, dia: diaNovo(), onde: null, ativa: null, paradas: [], convites: [], recados: [], naoLidos: 0, extrato: [],
  sujeira: 0.2, aplicativo: { corridas: 0, estrelas: 0 }, usadas: {}, geradas: 0,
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

const lerPose = (v: unknown): Pose | null => {
  const { x, z, rumo, y } = objeto<unknown>(v);
  return [x, z, rumo].every(Number.isFinite) ? { x: x as number, z: z as number, rumo: rumo as number, ...(Number.isFinite(y) && { y: y as number }) } : null;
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
  return {
    v: 1,
    dinheiro: Math.round(numero(b.dinheiro, novo.dinheiro, -1e6, 1e7) * 100) / 100,
    relacoes: Object.fromEntries(Object.entries(relacoes).map(([k, v]) => [k, numero(v, RELACAO_INICIAL, 0, 100)])),
    feitas: objeto(b.feitas), marcas: objeto(b.marcas),
    casa: typeof casa.x === 'number' && typeof casa.z === 'number' && casa.porta ? (b.casa as Lugar) : null, mudou: b.mudou === true,
    dia: limparDia(b.dia), onde: lerOnde(b.onde),
    ativa: inteiro(b.ativa) ? completar(b.ativa) : null,
    paradas: lista<Andamento>(b.paradas).filter(inteiro).map(completar),
    convites: lista<string>(b.convites).filter((c) => typeof c === 'string'),
    recados: lista<Recado>(b.recados).filter((r) => typeof r?.texto === 'string' && typeof r.de === 'string').slice(-RECADOS),
    naoLidos: numero(b.naoLidos, 0, 0, RECADOS), extrato: lista<Caderno['extrato'][number]>(b.extrato).slice(-EXTRATO),
    sujeira: numero(b.sujeira, 0, 0, 1),
    aplicativo: { corridas: numero(app.corridas, 0, 0), estrelas: numero(app.estrelas, 0, 0) },
    usadas: objeto(b.usadas), geradas: numero(b.geradas, 0, 0),
  };
}

/** A calçada em frente ao lote fica a menos disto dele; e a esta distância da casa ele ainda está em casa, em metros. */
const [NO_LOTE, EM_CASA] = [2, 90];

/** Este portão é o do lote que o mapa reservou para ele. */
export const eOLote = ({ porta }: Pick<Lugar, 'porta'>, lote: { x: number; z: number }): boolean => Math.hypot(porta.x - lote.x, porta.z - lote.z) < NO_LOTE;

/** O mapa pode ter reservado outro lote desde a última vez. Quem nunca escolheu portão muda junto, e quem parou de jogar em frente à casa velha acorda na nova, com o carro. */
export function naCasaDeHoje(c: Caderno, lote: { x: number; z: number }): Caderno {
  const { casa, onde } = c;
  if (!casa || c.mudou || eOLote(casa, lote)) return c;
  return { ...c, casa: null, onde: onde && Math.hypot(onde.carro.x - casa.x, onde.carro.z - casa.z) < EM_CASA ? null : onde };
}

const CHAVE = 'imont.historia';

/** A vida guardada. Na primeira vez ele traz o que já tinha no bolso; daí em diante o dinheiro é um só, o do caderno. */
export function lerCaderno(guarda: Pick<Storage, 'getItem'> = gaveta.comoArmazenamento): Caderno {
  try {
    const texto = guarda.getItem(CHAVE);
    if (texto === null) return { ...cadernoNovo(), dinheiro: new Posses(JSON.parse(guarda.getItem(POSSES) ?? 'null')).dinheiro };
    return limparCaderno(JSON.parse(texto));
  } catch {
    return cadernoNovo();
  }
}

export const salvarCaderno = (c: Caderno, guarda: Pick<Storage, 'setItem'> = gaveta.comoArmazenamento): void => guarda.setItem(CHAVE, JSON.stringify(c));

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
