import type { Malha } from '../../cenario/malha';
import type { Colados } from '../colados';
import type { Ponto, Solido } from '../tipos';

/** Altura do chão num ponto do mapa. */
export type Chao = (x: number, z: number) => number;

/** Onde alguém pode estar: sentado (y é o assento), parado em pé ou brincando (y é o chão). */
export interface PontoDeGente {
  tipo: 'sentar' | 'ficar' | 'brincar';
  x: number;
  y: number;
  z: number;
  /** Para onde a pessoa olha: 0 é +Z e cresce para +X, como no resto do jogo. */
  rumo: number;
}

export interface Obrado {
  m: Malha;
  x: Colados;
  chao: Chao;
  solidos: Solido[];
  /** Quem povoa a cidade usa estes lugares; só saem na versão de perto. */
  gente?: PontoDeGente[];
  /** Ali o terreno da cidade continua desenhado: o piso que encosta nele precisa seguir a malha dele de perto. */
  terra?(x: number, z: number): boolean;
}

/** Ponto conhecido da cidade, feito à mão no lugar dele. */
export interface Marco {
  id: string;
  nome: string;
  centro: Ponto;
  /** Distância do centro que contém tudo. */
  raio: number;
  /** Prédios do mapa aberto que o marco substitui: os que têm o meio dentro de algum destes contornos. */
  ocupa: readonly (readonly Ponto[])[];
  /** Onde o marco traz o próprio piso: ali a cidade não pinta grama nem calçada. */
  pisos: readonly (readonly Ponto[])[];
  /** Contornos em que não se entra, para a física subir as paredes. */
  paredes: readonly (readonly Ponto[])[];
  /** Acerta o terreno do mapa em volta do marco (margem de lago, por exemplo). Quem junta aplica antes de tudo. */
  relevo?(x: number, z: number, altura: number): number;
  erguer(o: Obrado): void;
}

/** Anota uma caixa sólida dada na base em que a malha está. */
export function solido(o: Obrado, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  const [x, z] = o.m.noMapa((x0 + x1) / 2, (z0 + z1) / 2);
  const [fx, fz] = o.m.noMapa((x0 + x1) / 2, (z0 + z1) / 2 + 1);
  o.solidos.push({ x, y: (y0 + y1) / 2, z, rumo: Math.atan2(fx - x, fz - z), meia: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] });
}

/** Anota um lugar de gente dado na base em que a malha está, olhando para +z dela ou `giro` radianos para a direita dela. */
export function lugarDeGente(o: Obrado, tipo: PontoDeGente['tipo'], x: number, y: number, z: number, giro = 0): void {
  if (o.m.simples || !o.gente) return;
  const [ax, az] = o.m.noMapa(x, z);
  const [fx, fz] = o.m.noMapa(x + Math.sin(giro), z + Math.cos(giro));
  o.gente.push({ tipo, x: ax, y, z: az, rumo: Math.atan2(fx - ax, fz - az) });
}
