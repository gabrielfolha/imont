import type { FichaCarro } from '../../carros';
import { retrovisoresPadrao } from '../../fisica/forma';
import { VAGAS, type VagaMarcada, centrado, vagaDe } from '../../lugares/restaurante/vagas';
import { PITANGUEIRA } from '../../lugares/pitangueira';
import type { ObjetoCarro } from '../../fisica/frota';
import { type Dono, placaDe } from '../../mapa/identidade';
import { type Objeto, assentar } from '../../mapa/objetos';
import { type Pose, visto } from '../../mapa/vaga';
import { type CorDeCarro, DONOS, type TurnoEscalado } from './escala';
import { FREGUESES } from './fregueses';
import { Patio, cabeNaVaga, encostadas } from './patio';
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
  /** Litros no tanque quando o manobrista sentou nele pela primeira vez. */
  recebido?: number;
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

/** O carro que a história pede ou, se ele não está na garagem, o primeiro dela. */
const daGaragem = (garagem: readonly FichaCarro[], id: string): FichaCarro => garagem.find((f) => f.id === id) ?? garagem[0]!;

/** Entre o carro parado e a parede do fundo, ou a do lado nas balizas, em metros: menos que isto ninguém sai sem raspar. */
const DA_PAREDE = 0.15;
/** Ninguém estaciona igualzinho: uns centímetros e um ou dois graus, sem encostar na parede. */
function maisOuMenos({ vaga, paralela }: VagaMarcada, f: FichaCarro, r: () => number): Pose {
  const p = centrado(vaga, f);
  const espelho = Math.max(...retrovisoresPadrao(f).map(([x]) => Math.abs(x))) + 0.07;
  // nas balizas a parede é a da esquerda
  const lado = Math.min((r() - 0.5) * 0.12, paralela ? vaga.largura / 2 - espelho - DA_PAREDE : Infinity);
  const frente = Math.max((r() - 0.5) * 0.12, (f.comprimento - vaga.comprimento) / 2 + DA_PAREDE);
  const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
  return { ...p, x: p.x + s * frente + c * lado, z: p.z + c * frente - s * lado, rumo: p.rumo + (r() - 0.5) * 0.035 };
}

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
    const ficha = daGaragem(garagem, c.modelo);
    const vaga = lugares[i];
    return { id: c.id, ficha, cor: c.cor, dono: c.dono, placa: placaDoFregues(c.id) ?? placa(t.semente * 100 + i), pose: vaga ? centrado(vagaDe(vaga).vaga, ficha) : null };
  });
  const tomadas = new Set([...t.vazias, ...t.carros.flatMap((c) => c.vaga ?? []), ...VAGAS.filter((v) => !cabe(v.id)).map((v) => v.id)]);
  const r = sorteio(t.semente);
  const donos = [...DONOS].map((d) => ({ d, k: r() })).sort((a, b) => a.k - b.k).map(({ d }) => d);
  const cheias = VAGAS.filter((v) => !tomadas.has(v.id));
  // cópia: a frota cresce aqui embaixo, e só o carro de cliente é que ninguém pode repetir
  const patio = new Patio(garagem, frota.length + cheias.length, r, [...frota]);
  /** Quem está em cada vaga, para o vizinho ser outro. */
  const naVaga = new Map(frota.flatMap(({ ficha }, i) => (lugares[i] ? [[lugares[i], ficha] as const] : [])));
  cheias.forEach((v, i) => {
    const { ficha, cor } = patio.tirar((f) => cabeNaVaga(f, v), VAGAS.filter((o) => encostadas(v, o)).flatMap((o) => naVaga.get(o.id) ?? []));
    naVaga.set(v.id, ficha);
    frota.push({ id: `vaga-${v.id}`, ficha, cor, dono: dar(donos, i), placa: placa(t.semente * 100 + 20 + i), pose: maisOuMenos(v, ficha, r) });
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
  const patio = new Patio(garagem, NA_RUA.length, sorteio(5));
  let anterior: FichaCarro | null = null;
  return NA_RUA.map((x, i) => {
    /** Até o carro mais perto, de meio a meio. */
    const vao = Math.min(x - (NA_RUA[i - 1] ?? -Infinity), (NA_RUA[i + 1] ?? Infinity) - x);
    const { ficha, cor } = patio.tirar((f) => f.comprimento <= vao - 0.7, anterior ? [anterior] : []);
    anterior = ficha;
    const z = PITANGUEIRA.z - (2.75 - 0.2 - (ficha.bitolaTraseira + ficha.larguraPneu) / 2);
    return comoObjeto({ id: `rua-${i}`, ficha, cor, dono: 'Vizinho', placa: placa(i), pose: { x, z, rumo: PITANGUEIRA.rumo } }, sitio, { tipo: 'casa', id: `pitangueira-${i}` });
  });
}
