import type { FichaCarro } from '../carros';
import { mapaDe } from '../lugares/mapas';
import type { Dono } from '../mapa/identidade';
import type { Mapa } from '../mapa/mapa';
import { type Missao, criarMissoes } from '../mapa/missoes';
import type { Objeto } from '../mapa/objetos';
import { estacionados } from '../mapa/obstaculos';
import type { Pose } from '../mapa/vaga';

/** Onde se joga: o mapa, o que está parado nele e as missões que começam ali. */
export interface Palco {
  mapa: Mapa;
  missoes: readonly Missao[];
  /** Carros parados e o que mais a missão espalha pelo mapa. */
  soltos: readonly Objeto[];
  /** De quem é o carro da missão, com a cor e a placa dele. Sem isto, é o do jogador. */
  carro?: { cor: string; placa: string; dono: Dono };
  /** Onde o jogador começa a pé. Sem isto, começa ao volante. */
  aPe?: Pose;
}

/** A rua de bairro com as três missões de autoescola, na medida do carro. */
export function escola(f: FichaCarro): Palco {
  const mapa = mapaDe('jabuticabas');
  const missoes = criarMissoes(f);
  return { mapa, missoes, soltos: estacionados(missoes, mapa.altura) };
}
