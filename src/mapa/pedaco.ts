import type { Entrada, Passeio, PontoDoLugar } from '../cidade/tipos';
import { type Quat, type V3, emVolta, juntar } from '../fisica/matematica';
import type { MalhaFaixa } from './malha';
import type { Objeto } from './objetos';
import type { Piso } from './pisos';
import type { Area } from './planta';
import { type Pose, noMapa, visto } from './vaga';

export interface Retangulo {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/**
 * Uma peça do mundo (rua, cruzamento, lugar) nas coordenadas dela. Encaixadas, formam a cidade.
 * Onde há andares, `y` diz de qual se fala: vale o piso mais alto que não passe dele por mais de meio metro.
 */
export interface Pedaco {
  id: string;
  /** O que ela ocupa no chão. */
  area: Retangulo;
  altura(x: number, z: number, y?: number): number;
  /** Onde o pneu pode pisar sem subir em guia. */
  rodavel(x: number, z: number, y?: number): boolean;
  piso(x: number, z: number): Piso;
  malhas(): MalhaFaixa[];
  /** Tudo que nunca sai do lugar e em que se pode bater. */
  fixos: readonly Objeto[];
  /** O chão visto de cima, para o minimapa. */
  planta: readonly Area[];
  entradas: readonly Entrada[];
  pontos: readonly PontoDoLugar[];
  /** Por onde se anda a pé. */
  passeios: readonly Passeio[];
  /** Onde há lâmpada: as mais perto do carro viram luz de verdade. */
  lampadas: readonly V3[];
}

/** Onde a peça fica: gira em torno da origem dela, em qualquer rumo, e depois anda. */
export interface Lugar3D {
  x: number;
  y: number;
  z: number;
  rumo: number;
}

export interface Peca<P extends Pedaco = Pedaco> {
  pedaco: P;
  lugar: Lugar3D;
}

export const NO_LUGAR: Lugar3D = { x: 0, y: 0, z: 0, rumo: 0 };

/** Seno e cosseno exatos em quartos de volta: as emendas entre peças não abrem fresta. */
const exato = (v: number): number => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);

export function levar(e: Lugar3D, [x, y, z]: V3): V3 {
  const [s, c] = [exato(Math.sin(e.rumo)), exato(Math.cos(e.rumo))];
  return [e.x + x * c + z * s, e.y + y, e.z - x * s + z * c];
}

/** Da cidade para as coordenadas da peça. */
export const trazer = (e: Lugar3D, x: number, z: number): [x: number, z: number] => {
  if (e === NO_LUGAR) return [x, z];
  const v = visto(e, x, z);
  return [v.esquerda, v.frente];
};

export function levarPose<T extends Pose>(e: Lugar3D, p: T): T {
  if (e === NO_LUGAR) return p;
  const [x, z] = noMapa(e, p.z, p.x);
  return { ...p, x, z, rumo: p.rumo + e.rumo, ...('y' in p && typeof p.y === 'number' && { y: p.y + e.y }) };
}

export function levarObjeto(e: Lugar3D, o: Objeto): Objeto {
  if (e === NO_LUGAR) return o;
  const giro: Quat = emVolta([0, 1, 0], e.rumo);
  return { ...o, pos: levar(e, o.pos), rot: juntar(giro, o.rot) };
}

/** Vários de uma vez: a frente de um terreno continua sabendo quem é vizinho de quem. */
export function levarObjetos(e: Lugar3D, objetos: readonly Objeto[]): Objeto[] {
  const levados = new Map(objetos.map((o) => [o, levarObjeto(e, o)]));
  const linhas = new Map<readonly Objeto[], readonly Objeto[]>();
  for (const o of levados.values()) {
    if (!o.linha) continue;
    if (!linhas.has(o.linha)) linhas.set(o.linha, o.linha.flatMap((v) => levados.get(v) ?? []));
    o.linha = linhas.get(o.linha)!;
  }
  return [...levados.values()];
}

export function levarMalha(e: Lugar3D, m: MalhaFaixa): MalhaFaixa {
  if (e === NO_LUGAR) return m;
  const posicoes: number[] = [];
  for (let i = 0; i < m.posicoes.length; i += 3) posicoes.push(...levar(e, [m.posicoes[i]!, m.posicoes[i + 1]!, m.posicoes[i + 2]!]));
  return { ...m, posicoes };
}

/** A caixa alinhada ao mapa que envolve a área, em qualquer rumo. */
export function levarArea(e: Lugar3D, a: Retangulo): Retangulo {
  const p = [[a.x0, a.z0], [a.x1, a.z0], [a.x1, a.z1], [a.x0, a.z1]].map(([x, z]) => levar(e, [x!, 0, z!]));
  const [xs, zs] = [p.map((v) => v[0]), p.map((v) => v[2])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

export const contem = (a: Retangulo, x: number, z: number, folga = 0): boolean => x >= a.x0 - folga && x <= a.x1 + folga && z >= a.z0 - folga && z <= a.z1 + folga;
