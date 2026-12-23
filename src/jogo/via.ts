import type { Vaga } from '../mapa/missoes';

export type Ponto = [x: number, z: number];

/** Os quatro cantos da vaga no mapa. É o único lugar que conhece o formato de `Vaga`: guia, avaliação, minimapa e câmera leem daqui. */
export const cantosDaVaga = (v: Vaga): Ponto[] => [[v.x0, v.z0], [v.x1, v.z0], [v.x1, v.z1], [v.x0, v.z1]];

export const meioDaVaga = (v: Vaga): Ponto => {
  const c = cantosDaVaga(v);
  return [(c[0]![0] + c[2]![0]) / 2, (c[0]![1] + c[2]![1]) / 2];
};

export const menorAngulo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A rua pelos olhos de quem vai entrar na vaga, com a origem no meio dela: `z` cresce no sentido em que se anda,
 * `x` cresce para longe da vaga e `rumo` positivo é o bico abrindo para longe. Com isso a conta da manobra é uma só
 * para rua em qualquer direção e vaga dos dois lados.
 */
export class Via {
  constructor(private readonly origem: Ponto, readonly direcao: number, /** 1: a vaga fica à direita; -1: à esquerda. */ readonly lado: 1 | -1) {}

  ver(x: number, z: number, rumo = this.direcao): { x: number; z: number; rumo: number } {
    const [s, c] = [Math.sin(this.direcao), Math.cos(this.direcao)];
    const [dx, dz] = [x - this.origem[0], z - this.origem[1]];
    return { x: (dx * c - dz * s) * this.lado, z: dx * s + dz * c, rumo: menorAngulo(rumo - this.direcao) * this.lado };
  }

  noMapa(x: number, z: number): Ponto {
    const [s, c] = [Math.sin(this.direcao), Math.cos(this.direcao)];
    const e = x * this.lado;
    return [this.origem[0] + e * c + z * s, this.origem[1] - e * s + z * c];
  }

  /** Até onde a vaga vai em cada eixo da via. */
  extensao(v: Vaga): { x0: number; x1: number; z0: number; z1: number } {
    const p = cantosDaVaga(v).map(([x, z]) => this.ver(x, z));
    const [xs, zs] = [p.map((q) => q.x), p.map((q) => q.z)];
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  }
}
