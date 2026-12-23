import type { FichaCarro } from '../../carros';
import { VAGAS, centrado, vagaDe } from '../../lugares/restaurante/vagas';
import { PITANGUEIRA } from '../../lugares/pitangueira';
import { type Objeto, assentar } from '../../mapa/objetos';
import type { Mapa } from '../../mapa/mapa';
import type { Pose } from '../../mapa/vaga';
import { CORES, type CorDeCarro, DONOS, type TurnoEscalado } from './escala';

/** Um carro do turno, com a chave dele no quadro. */
export interface CarroDoTurno {
  id: string;
  ficha: FichaCarro;
  cor: CorDeCarro;
  dono: string;
  placa: string;
  /** Meio do entre-eixos. Nulo: ainda não chegou ou já foi embora. */
  pose: Pose | null;
}

/** Sorteio com semente: a mesma lista em qualquer computador. */
export function sorteio(semente: number): () => number {
  let s = semente;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dar = <T>(l: readonly T[], i: number): T => l[((i % l.length) + l.length) % l.length]!;

/** Sem vogais, para a placa nunca formar palavra. */
const LETRAS = 'BCDFGHJKLMNPRSTVXZ';

/**
 * Placa de número `n`, sempre a mesma. Três letras, três números e uma letra: nenhuma placa de verdade no Brasil é
 * assim, então ela nunca é a de alguém.
 */
export function placaDe(n: number): string {
  const r = sorteio(n * 104_729 + 31);
  const letra = () => dar([...LETRAS], Math.floor(r() * LETRAS.length));
  return `${letra()}${letra()}${letra()} ${String(Math.floor(r() * 1000)).padStart(3, '0')}${letra()}`;
}

/** Os carros do turno: os da história e os que enchem o estacionamento. */
export function montarFrota(t: TurnoEscalado, garagem: readonly FichaCarro[]): CarroDoTurno[] {
  const frota: CarroDoTurno[] = t.carros.map((c, i) => {
    const ficha = dar(garagem, c.modelo);
    return { id: c.id, ficha, cor: c.cor, dono: c.dono, placa: placaDe(t.semente * 100 + i), pose: c.vaga ? centrado(vagaDe(c.vaga).vaga, ficha) : null };
  });
  const tomadas = new Set([...t.vazias, ...t.carros.flatMap((c) => c.vaga ?? [])]);
  const r = sorteio(t.semente);
  const cores = Object.values(CORES);
  const donos = [...DONOS].map((d) => ({ d, k: r() })).sort((a, b) => a.k - b.k).map(({ d }) => d);
  VAGAS.filter((v) => !tomadas.has(v.id)).forEach((v, i) => {
    const ficha = dar(garagem, Math.floor(r() * garagem.length));
    const p = centrado(v.vaga, ficha);
    // ninguém estaciona igualzinho: uns centímetros e um ou dois graus
    const pose = { ...p, x: p.x + (r() - 0.5) * 0.12, z: p.z + (r() - 0.5) * 0.12, rumo: p.rumo + (r() - 0.5) * 0.035 };
    frota.push({ id: `vaga-${v.id}`, ficha, cor: dar(cores, Math.floor(r() * cores.length)), dono: dar(donos, i), placa: placaDe(t.semente * 100 + 20 + i), pose });
  });
  return frota;
}

export const comoObjeto = (c: CarroDoTurno, altura: Mapa['altura']): Objeto => {
  const { x, z, rumo, y } = c.pose!;
  const { pos, rot } = assentar(c.ficha, x, z, rumo, (a, b) => altura(a, b, y));
  return { nome: 'carro', forma: { tipo: 'carro', ficha: c.ficha, cor: c.cor.cor, placa: c.placa }, pos, rot };
};

/** Onde param os carros da rua: do lado esquerdo, longe da boca dos portões. */
const NA_RUA = [-37, -30.5, -14.4, -8.6, -2.9, 2.8, 17.6, 23.2, 28.4, 40.5, 46.2];

/** Carros de quem mora na rua, parados do outro lado. */
export function carrosDaRua(garagem: readonly FichaCarro[], altura: Mapa['altura']): Objeto[] {
  const r = sorteio(5);
  const cores = Object.values(CORES);
  return NA_RUA.map((x, i) => {
    const ficha = dar(garagem, Math.floor(r() * garagem.length));
    const z = PITANGUEIRA.z - (2.75 - 0.2 - (ficha.bitolaTraseira + ficha.larguraPneu) / 2);
    return comoObjeto({ id: `rua-${i}`, ficha, cor: dar(cores, Math.floor(r() * cores.length)), dono: '', placa: placaDe(i), pose: { x, z, rumo: PITANGUEIRA.rumo } }, altura);
  });
}
