import type { FichaCarro } from '../carros';
import { mapaDe } from '../lugares/mapas';
import type { Mapa } from '../mapa/mapa';
import { type Missao, criarMissoes } from '../mapa/missoes';
import type { Objeto } from '../mapa/objetos';
import { estacionados } from '../mapa/obstaculos';

/** Onde se joga: o mapa, o que está parado nele e as missões que começam ali. */
export interface Palco {
  mapa: Mapa;
  missoes: readonly Missao[];
  /** Carros parados e o que mais a missão espalha pelo mapa. */
  soltos: readonly Objeto[];
}

/** A rua de bairro com as três missões de autoescola, na medida do carro. */
export function escola(f: FichaCarro): Palco {
  const mapa = mapaDe('jabuticabas');
  const missoes = criarMissoes(f);
  return { mapa, missoes, soltos: estacionados(missoes, mapa.altura) };
}
