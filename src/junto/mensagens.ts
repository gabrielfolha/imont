/**
 * O que os jogadores mandam uns aos outros, e a conferência de tudo que chega. Nada daqui para dentro confia em quem
 * mandou: tipo, tamanho e faixa de cada número são vistos antes, e o que não passa é como se não tivesse vindo.
 */
import { type Quat, type V3, limitar } from '../fisica/matematica';
import { type Veste, lerVeste } from '../pessoas/eu';
import { MAIOR } from './transporte';

/** Muda quando uma mensagem muda de forma: versões diferentes do jogo não se misturam numa sala. */
export const VERSAO = 1;

/** O que está aceso ou ligado no carro, um bit para cada. */
export const LUZ = { dirigindo: 1, freio: 2, re: 4, acesaE: 8, acesaD: 16, ladoE: 32, ladoD: 64, farolAlto: 128, ligado: 256, preso: 512 } as const;

/** Um carro num instante. `t` é o relógio de quem mandou, em segundos. */
export interface EstadoDoCarro {
  tipo: 'carro';
  t: number;
  pos: V3;
  rot: Quat;
  /** Velocidade e giro, no mundo. */
  vel: V3;
  giro: V3;
  /** De -1 (batente à direita) a 1. */
  volante: number;
  /** Com que rapidez rodam as rodas da frente e as de trás, em rad/s. */
  rodas: readonly [number, number];
  /** Quanto cada roda subiu na suspensão, em metros. */
  subidas: readonly [number, number, number, number];
  luzes: number;
  rpm: number;
}

/** O que o corpo dele está fazendo. */
export const MODOS = ['dentro', 'saindo', 'aPe', 'entrando'] as const;
export type ModoDaPessoa = (typeof MODOS)[number];

/** Uma pessoa num instante. */
export interface EstadoDaPessoa {
  tipo: 'pessoa';
  t: number;
  pos: V3;
  rumo: number;
  vx: number;
  vz: number;
  modo: ModoDaPessoa;
  /** A porta do carro que está usando. */
  porta: 'E' | 'D';
  /** De quem é o carro em que está ou vai entrar, pelo número de chegada; nulo é o próprio. */
  carona: number | null;
  /** Para que lado a câmera dele aponta: ali nada pode surgir do nada. Nulo se ele não disse. */
  olhar: number | null;
  /** Passou por uma porta e está dentro de um prédio. */
  noPredio: boolean;
  /** Para que lado do próprio corpo vira a cabeça, em radianos; 0 é para a frente. */
  olha: number;
  /** Está com a mão numa porta. */
  abre: boolean;
}

export type Estado = EstadoDoCarro | EstadoDaPessoa;

/** Até onde cada número faz sentido: a cidade em metros, a velocidade em m/s e o giro em rad/s. */
const FAIXA = { chao: 30_000, alto: 2000, vel: 90, giro: 20, rodas: 320, subida: 0.6, olha: 1.3 } as const;
const [TIPO_CARRO, TIPO_PESSOA] = [0xc1, 0xa1];
export const TAMANHO = { carro: 50, pessoa: 30 } as const;
const MEU_CARRO = 0xffff;

const buffer = new ArrayBuffer(Math.max(TAMANHO.carro, TAMANHO.pessoa));
const saida = new DataView(buffer);
const i16 = (v: number, escala: number) => Math.round(limitar(v * escala, -32767, 32767));

/** Escreve um estado nos bytes que vão pela rede. O pedaço devolvido só vale até a próxima chamada. */
export function escrever(e: Estado): Uint8Array {
  const v = saida;
  let o = 0;
  const u8 = (n: number) => (v.setUint8(o, n), (o += 1));
  const s16 = (n: number, escala: number) => (v.setInt16(o, i16(n, escala)), (o += 2));
  const f32 = (n: number) => (v.setFloat32(o, n), (o += 4));
  u8(e.tipo === 'carro' ? TIPO_CARRO : TIPO_PESSOA);
  v.setUint32(o, Math.round(e.t * 1000) >>> 0);
  o += 4;
  e.pos.forEach(f32);
  if (e.tipo === 'carro') {
    e.rot.forEach((n) => s16(n, 32767));
    e.vel.forEach((n) => s16(n, 32767 / FAIXA.vel));
    e.giro.forEach((n) => s16(n, 32767 / FAIXA.giro));
    s16(e.volante, 32767);
    e.rodas.forEach((n) => s16(n, 32767 / FAIXA.rodas));
    e.subidas.forEach((n) => (v.setInt8(o, Math.round(limitar((n / FAIXA.subida) * 127, -127, 127))), (o += 1)));
    v.setUint16(o, e.luzes);
    o += 2;
    u8(limitar(Math.round(e.rpm / 50), 0, 255));
  } else {
    s16(e.rumo, 32767 / Math.PI);
    s16(e.vx, 32767 / FAIXA.vel);
    s16(e.vz, 32767 / FAIXA.vel);
    u8(MODOS.indexOf(e.modo) | (e.porta === 'D' ? 16 : 0) | (e.noPredio ? 32 : 0) | (e.abre ? 64 : 0));
    v.setUint16(o, e.carona ?? MEU_CARRO);
    o += 2;
    u8(e.olhar === null ? 0 : 128 + Math.round((e.olhar / Math.PI) * 127));
    v.setInt8(o, Math.round(limitar(e.olha / FAIXA.olha, -1, 1) * 127));
    o += 1;
    // reservado para o que a pessoa leva na mão
    for (let i = 0; i < 2; i++) u8(0);
  }
  return new Uint8Array(buffer, 0, o);
}

const lugarCerto = ([x, y, z]: V3): boolean => Math.abs(x) <= FAIXA.chao && Math.abs(z) <= FAIXA.chao && Math.abs(y) <= FAIXA.alto;

/** Lê um estado que chegou. Nulo para qualquer coisa que não seja um estado inteiro e possível. */
export function ler(bruto: unknown): Estado | null {
  if (!(bruto instanceof ArrayBuffer) || (bruto.byteLength !== TAMANHO.carro && bruto.byteLength !== TAMANHO.pessoa)) return null;
  const v = new DataView(bruto);
  let o = 0;
  const u8 = () => v.getUint8(o++);
  const s16 = (escala: number) => {
    const n = v.getInt16(o) / escala;
    o += 2;
    return n;
  };
  const f32 = () => {
    const n = v.getFloat32(o);
    o += 4;
    return n;
  };
  const tipo = u8();
  const t = v.getUint32(o) / 1000;
  o += 4;
  const pos: V3 = [f32(), f32(), f32()];
  // um número que não é número falha em toda comparação
  if (!lugarCerto(pos)) return null;
  if (tipo === TIPO_CARRO && bruto.byteLength === TAMANHO.carro) {
    const q = [s16(32767), s16(32767), s16(32767), s16(32767)] as const;
    const n = Math.hypot(...q);
    if (Math.abs(n - 1) > 0.02) return null;
    const tres = (faixa: number): V3 => [s16(32767 / faixa), s16(32767 / faixa), s16(32767 / faixa)];
    const [vel, giro] = [tres(FAIXA.vel), tres(FAIXA.giro)];
    const volante = limitar(s16(32767), -1, 1);
    const rodas = [s16(32767 / FAIXA.rodas), s16(32767 / FAIXA.rodas)] as const;
    const sobe = () => (v.getInt8(o++) / 127) * FAIXA.subida;
    const subidas = [sobe(), sobe(), sobe(), sobe()] as const;
    const luzes = v.getUint16(o);
    o += 2;
    return { tipo: 'carro', t, pos, rot: [q[0] / n, q[1] / n, q[2] / n, q[3] / n], vel, giro, volante, rodas, subidas, luzes, rpm: u8() * 50 };
  }
  if (tipo === TIPO_PESSOA && bruto.byteLength === TAMANHO.pessoa) {
    const [rumo, vx, vz] = [s16(32767 / Math.PI), s16(32767 / FAIXA.vel), s16(32767 / FAIXA.vel)];
    const m = u8();
    const modo = MODOS[m & 15];
    const dono = v.getUint16(o);
    o += 2;
    const olhar = u8();
    const olha = limitar(v.getInt8(o) / 127, -1, 1) * FAIXA.olha;
    // ninguém corre a pé mais que isto
    if (!modo || Math.hypot(vx, vz) > 12) return null;
    return {
      tipo: 'pessoa', t, pos, rumo, vx, vz, modo, porta: m & 16 ? 'D' : 'E', carona: dono === MEU_CARRO ? null : dono,
      olhar: olhar === 0 ? null : ((olhar - 128) / 127) * Math.PI, noPredio: (m & 32) !== 0, olha, abre: (m & 64) !== 0,
    };
  }
  return null;
}

/** O carro dele como se vê de fora. */
export interface CarroNaRede {
  id: string;
  cor: string;
  acabamento: 'solido' | 'metalico' | 'fosco';
  roda: string | null;
  placa: string;
}

/** A hora da sala: `minuto` do dia valia em `t`, e dali em diante corre sozinha. `v` sobe a cada noite que passa. */
export interface HoraDaSala {
  v: number;
  t: number;
  minuto: number;
}

export type Evento =
  | { k: 'oi'; sessao: string; nome: string; ordem: number | null; carro: CarroNaRede; veste?: Veste }
  /** O carro ou a roupa mudaram. Sem `veste`, anda com o uniforme de sempre. */
  | { k: 'carro'; carro: CarroNaRede; veste?: Veste }
  | { k: 'ping'; t: number }
  /** `t` é o do ping, e `sala` o relógio da sala de quem responde. */
  | { k: 'pong'; t: number; sala: number }
  | { k: 'hora'; hora: HoraDaSala; acordou: boolean }
  | { k: 'buzina'; liga: boolean }
  | { k: 'fala'; texto: string }
  | { k: 'deitou'; sim: boolean };

export const LETRAS = { nome: 16, fala: 90 } as const;

/** Um texto de gente numa linha só: sem quebras, sem letras de comando e no tamanho. */
export const limpar = (v: string, letras: number): string => [...v.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, letras).join('').trim();

const numero = (v: unknown, de: number, ate: number): v is number => typeof v === 'number' && v >= de && v <= ate;
const texto = (v: unknown, ate: number): v is string => typeof v === 'string' && v.length <= ate;
const NOME_DE_COISA = /^[a-z0-9-]{1,40}$/;

function lerCarro(v: unknown): CarroNaRede | null {
  if (typeof v !== 'object' || v === null) return null;
  const { id, cor, acabamento, roda, placa } = v as Record<string, unknown>;
  if (!texto(id, 40) || !NOME_DE_COISA.test(id) || !texto(cor, 7) || !/^#[0-9a-f]{6}$/i.test(cor)) return null;
  if (acabamento !== 'solido' && acabamento !== 'metalico' && acabamento !== 'fosco') return null;
  if (roda !== null && (!texto(roda, 40) || !NOME_DE_COISA.test(roda))) return null;
  if (!texto(placa, 8) || !/^[A-Z0-9 -]{0,8}$/.test(placa)) return null;
  return { id, cor, acabamento, roda, placa };
}

/** O carro e a roupa, que vêm juntos. A roupa pode faltar; se veio, tem de ser possível. */
function lerDono({ carro: c, veste: v }: Record<string, unknown>): { carro: CarroNaRede; veste?: Veste } | null {
  const carro = lerCarro(c);
  if (!carro || v === undefined || v === null) return carro && { carro };
  const veste = lerVeste(v);
  return veste && { carro, veste };
}

/** Segundos do relógio de uma sala: dá para meses. */
const SEMPRE = 1e8;

/** Lê um evento que chegou. Nulo para o que não é um evento inteiro e possível. */
export function lerEvento(bruto: unknown): Evento | null {
  if (!texto(bruto, MAIOR.evento)) return null;
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(bruto) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof b !== 'object' || b === null) return null;
  switch (b.k) {
    case 'oi': {
      const dono = lerDono(b);
      const { sessao, ordem, nome } = b;
      if (b.v !== VERSAO || !dono || !texto(sessao, 32) || !/^[\w-]{8,32}$/.test(sessao) || !texto(nome, 200)) return null;
      if (ordem !== null && !(numero(ordem, 0, 60_000) && Number.isInteger(ordem))) return null;
      return { k: 'oi', sessao, nome: limpar(nome, LETRAS.nome) || 'Amigo', ordem, ...dono };
    }
    case 'carro': {
      const dono = lerDono(b);
      return dono && { k: 'carro', ...dono };
    }
    case 'ping':
      return numero(b.t, 0, SEMPRE) ? { k: 'ping', t: b.t } : null;
    case 'pong':
      return numero(b.t, 0, SEMPRE) && numero(b.sala, -SEMPRE, SEMPRE) ? { k: 'pong', t: b.t, sala: b.sala } : null;
    case 'hora': {
      const h = b.hora as Record<string, unknown> | null;
      if (typeof h !== 'object' || h === null) return null;
      const { v, t, minuto } = h;
      if (!numero(v, 0, 1e6) || !Number.isInteger(v) || !numero(t, -SEMPRE, SEMPRE) || !numero(minuto, 0, 1620)) return null;
      return { k: 'hora', hora: { v, t, minuto }, acordou: b.acordou === true };
    }
    case 'buzina':
      return { k: 'buzina', liga: b.liga === true };
    case 'fala': {
      const dito = texto(b.texto, 400) ? limpar(b.texto, LETRAS.fala) : '';
      return dito ? { k: 'fala', texto: dito } : null;
    }
    case 'deitou':
      return { k: 'deitou', sim: b.sim === true };
    default:
      return null;
  }
}

export const escreverEvento = (e: Evento): string => JSON.stringify(e.k === 'oi' ? { ...e, v: VERSAO } : e);
