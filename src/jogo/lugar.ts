import type { FichaCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import { contorno } from '../fisica/forma';
import { rumoDe } from '../fisica/matematica';
import type { Missao } from '../mapa/missoes';
import type { Objeto } from '../mapa/objetos';
import { PREDIO } from '../mapa/obstaculos';
import { GARAGEM, RUA } from '../mapa/rua';
import { type Sonda, contornoDe, noMapa } from './arredores';
import type { Encaixe } from './avaliacao';
import { type Passagem, type Pisos, medirPassagem } from './passagem';
import { meioDaVaga } from './via';

/** Até onde (m) outra vaga ainda serve para a missão. */
const PERTO = 30;
/** Pneu a até isto (m) do meio-fio conta como carro encostado. */
const ENCOSTADO = 0.65;

/** Onde e como o carro ficou. */
export interface Lugar {
  /** Dá para deixar o carro ali. */
  vale: boolean;
  onde: 'marcada' | 'outra' | 'longe';
  /** Metros do meio da vaga marcada. */
  distancia: number;
  /** O que sobrou para os outros carros. */
  passagem: Passagem;
  /** Quem anda na calçada passa. */
  calcada: boolean;
}

/** Os pisos deste mapa. Com outros mapas, é o próprio mapa que responde. */
export const PISOS: Pisos = {
  pista: (x, z) => Math.abs(x) < RUA.meiaLargura || (x < 0 && x > PREDIO.x0 && Math.abs(z - GARAGEM.z) < GARAGEM.abertura / 2) || naGaragem(x, z),
  calcada: (x, z) => Math.abs(x) > RUA.meiaLargura && Math.abs(x) < RUA.linhaMuro && z > RUA.zInicio && z < RUA.zFim,
};
const naGaragem = (x: number, z: number) => x > PREDIO.x0 && x < PREDIO.x1 && z > PREDIO.z0 && z < PREDIO.z1;

/**
 * O jogador estaciona onde e como quiser: de frente, de ré, na vaga marcada ou em outra. Vale se o carro está
 * encostado, e não largado no meio da rua, e se os outros ainda passam.
 */
export function avaliarLugar(foto: FotoCarro, ficha: FichaCarro, m: Missao, e: Encaixe, obstaculos: readonly Objeto[], sonda: Sonda, pisos: Pisos = PISOS): Lugar {
  const [x, , z] = foto.pos;
  const [mx, mz] = meioDaVaga(m.vaga);
  const distancia = Math.hypot(x - mx, z - mz);
  if (e.dentro) return { vale: true, onde: 'marcada', distancia, passagem: 'livre', calcada: true };
  if (distancia > PERTO) return { vale: false, onde: 'longe', distancia, passagem: 'livre', calcada: true };
  const carro = noMapa(contorno(ficha), x, z, rumoDe(foto.rot));
  const { esquerda, direita } = sonda.medir(foto).guia;
  const encostado = Math.min(esquerda ?? 9, direita ?? 9) < ENCOSTADO || carro.some(([a, b]) => pisos.calcada(a, b)) || Math.abs(x) > RUA.meiaLargura;
  const { carros, pedestres } = medirPassagem(carro, obstaculos.map(contornoDe), pisos);
  return { vale: encostado && carros !== 'fechada', onde: 'outra', distancia, passagem: carros, calcada: pedestres };
}
