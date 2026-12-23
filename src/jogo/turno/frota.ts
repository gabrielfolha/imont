import type { FichaCarro } from '../../carros';
import { VAGAS, type VagaMarcada, centrado, vagaDe } from '../../lugares/restaurante/vagas';
import { PITANGUEIRA } from '../../lugares/pitangueira';
import type { ObjetoCarro } from '../../fisica/frota';
import { type Dono, placaDe } from '../../mapa/identidade';
import { type Objeto, assentar } from '../../mapa/objetos';
import { type Pose, visto } from '../../mapa/vaga';
import { CORES, type CorDeCarro, DONOS, type TurnoEscalado } from './escala';
import { FREGUESES } from './fregueses';
import type { Sitio } from './sitio';

/** Um carro do turno, com a chave dele no quadro. */
export interface CarroDoTurno {
  id: string;
  ficha: FichaCarro;
  cor: CorDeCarro;
  dono: string;
  placa: string;
  /** Meio do entre-eixos, nas coordenadas do restaurante. Nulo: ainda não chegou ou já foi embora. */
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

/** A numeração é a mesma da rua de bairro, que usa os primeiros números: nenhuma placa se repete no jogo. */
const placa = (n: number): string => placaDe(1000 + n, 1);
/** Quem volta sempre vem com o mesmo carro. Os números de cada turno começam depois destes. */
const placaDoFregues = (id: string): string | null => {
  const i = FREGUESES.findIndex((f) => f.id === id);
  return i < 0 ? null : placa(500 + i);
};

/** Com um carro parado aqui, não cabe outro nesta vaga. */
const estorva = (v: VagaMarcada, p: Pose): boolean => {
  if (Math.abs((v.vaga.y ?? 0) - (p.y ?? 0)) > 1.6) return false;
  const { frente, esquerda } = visto(v.vaga, p.x, p.z);
  return Math.abs(frente) < v.vaga.comprimento / 2 + 2.1 && Math.abs(esquerda) < v.vaga.largura / 2 + 0.9;
};

/**
 * Os carros do turno: os da história e os que enchem o estacionamento. `jaLa` são os lugares, no restaurante, de carros que
 * já estavam ali e não são do turno, como o do manobrista: ninguém para em cima deles.
 */
export function montarFrota(t: TurnoEscalado, garagem: readonly FichaCarro[], jaLa: readonly Pose[] = []): CarroDoTurno[] {
  const cabe = (id: string) => !jaLa.some((p) => estorva(vagaDe(id), p));
  const sobram = t.vazias.filter(cabe);
  const lugares = t.carros.map(({ vaga }) => (vaga === null || cabe(vaga) ? vaga : sobram.shift() ?? null));
  const frota: CarroDoTurno[] = t.carros.map((c, i) => {
    const ficha = dar(garagem, c.modelo);
    const vaga = lugares[i];
    return { id: c.id, ficha, cor: c.cor, dono: c.dono, placa: placaDoFregues(c.id) ?? placa(t.semente * 100 + i), pose: vaga ? centrado(vagaDe(vaga).vaga, ficha) : null };
  });
  const tomadas = new Set([...t.vazias, ...t.carros.flatMap((c) => c.vaga ?? []), ...VAGAS.filter((v) => !cabe(v.id)).map((v) => v.id)]);
  const r = sorteio(t.semente);
  const cores = Object.values(CORES);
  const donos = [...DONOS].map((d) => ({ d, k: r() })).sort((a, b) => a.k - b.k).map(({ d }) => d);
  VAGAS.filter((v) => !tomadas.has(v.id)).forEach((v, i) => {
    const ficha = dar(garagem, Math.floor(r() * garagem.length));
    const p = centrado(v.vaga, ficha);
    // ninguém estaciona igualzinho: uns centímetros e um ou dois graus
    const pose = { ...p, x: p.x + (r() - 0.5) * 0.12, z: p.z + (r() - 0.5) * 0.12, rumo: p.rumo + (r() - 0.5) * 0.035 };
    frota.push({ id: `vaga-${v.id}`, ficha, cor: dar(cores, Math.floor(r() * cores.length)), dono: dar(donos, i), placa: placa(t.semente * 100 + 20 + i), pose });
  });
  return frota;
}

/** O carro no mundo, assentado no chão, com o restaurante onde ele estiver. */
export const comoObjeto = (c: CarroDoTurno, sitio: Sitio, dono: Dono = { tipo: 'cliente', id: c.id }): ObjetoCarro => {
  const { x, z, rumo, y } = sitio.levar(c.pose!);
  const { pos, rot } = assentar(c.ficha, x, z, rumo, (a, b) => sitio.mapa.altura(a, b, y));
  return { nome: 'carro', forma: { tipo: 'carro', ficha: c.ficha, cor: c.cor.cor, placa: c.placa, dono }, pos, rot };
};

/** Onde param os carros da rua: do lado esquerdo, longe da boca dos portões. */
const NA_RUA = [-37, -30.5, -14.4, -8.6, -2.9, 2.8, 17.6, 23.2, 28.4, 40.5, 46.2];

/** Carros de quem mora na Rua Pitangueira, parados do outro lado. Na cidade, a rua já tem os dela. */
export function carrosDaRua(garagem: readonly FichaCarro[], sitio: Sitio): Objeto[] {
  const r = sorteio(5);
  const cores = Object.values(CORES);
  return NA_RUA.map((x, i) => {
    const ficha = dar(garagem, Math.floor(r() * garagem.length));
    const z = PITANGUEIRA.z - (2.75 - 0.2 - (ficha.bitolaTraseira + ficha.larguraPneu) / 2);
    return comoObjeto({ id: `rua-${i}`, ficha, cor: dar(cores, Math.floor(r() * cores.length)), dono: 'Vizinho', placa: placa(i), pose: { x, z, rumo: PITANGUEIRA.rumo } }, sitio, { tipo: 'casa', id: `pitangueira-${i}` });
  });
}
