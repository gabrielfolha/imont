/** Conjunto de malhas de um carro (uma por material) e ajudas para posicionar peças. */
import { Matrix4, Vector3 } from 'three';
import { faixa, Malha } from './malha';
import type { P3 } from './malha';
import { TOTAL_TINTAS } from './materiais';

export interface Pecas {
  pintura: Malha;
  paleta: Malha;
  vidro: Malha;
  placas: Malha;
  freio: Malha;
  re: Malha;
  farol: Malha;
  setaEsquerda: Malha;
  setaDireita: Malha;
}

export const criarPecas = (leve = false): Pecas => ({
  pintura: new Malha('pintura', 1, false, leve),
  paleta: new Malha('paleta', TOTAL_TINTAS, false, leve),
  vidro: new Malha('uv', 1, true, leve),
  placas: new Malha('uv', 1, false, leve),
  freio: new Malha('uv', 1, false, leve),
  re: new Malha('uv', 1, false, leve),
  farol: new Malha('uv', 1, false, leve),
  setaEsquerda: new Malha('uv', 1, false, leve),
  setaDireita: new Malha('uv', 1, false, leve),
});

/** Faz a peça nos dois lados do carro, em todas as malhas de uma vez. */
export function ambos(p: Pecas, fazer: (lado: 1 | -1) => void) {
  fazer(1);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  const malhas = Object.values(p) as Malha[];
  const entrar = (i: number): void => (i < malhas.length ? malhas[i]!.com(espelho, () => entrar(i + 1)) : fazer(-1));
  entrar(0);
}

/** Base com Z apontando para fora da chapa, Y para cima e X para o lado. */
export function base(p: P3, fora: P3): Matrix4 {
  const z = new Vector3(fora[0], fora[1], fora[2]).normalize();
  const x = new Vector3(0, 1, 0).cross(z).normalize();
  const y = z.clone().cross(x).normalize();
  return new Matrix4().makeBasis(x, y, z).setPosition(p[0], p[1], p[2]);
}

export const circulo = (r: number, z: number, n: number): P3[] =>
  faixa(0, 1, n).slice(0, n).map((k) => [r * Math.cos(k * 2 * Math.PI), r * Math.sin(k * 2 * Math.PI), z]);
