import type { Group } from 'three';
import type { Piso } from '../fisica/pisos';
import { type Quat, type V3, emVolta } from '../fisica/matematica';
import type { MalhaFaixa } from '../mapa/malha';
import type { Objeto } from '../mapa/objetos';
import type { Area } from '../mapa/planta';
import type { Cidade } from './cidade';
import { ConsultaCidade } from './consulta';
import type { Predio } from './formato';
import { alturaPredio } from './predios';

/*
 * A cidade como lugar de jogar, no formato do palco (src/jogo/palco.ts, `Territorio`): responde altura, piso, o que
 * há de fixo por perto e o chão visto de cima, sempre só do que está perto de quem pergunta. O chão e os obstáculos
 * de verdade entram e saem da física pelos `blocos`. Os lotes assentados (restaurante, casa) entram em `pecas`.
 */
export class TerritorioCidade {
  readonly id = 'cidade';
  readonly nome = 'Pato Branco';
  /** Lotes assentados na cidade. Ainda nenhum. */
  readonly pecas: readonly never[] = [];
  /** A cidade não tem nada na física desde o começo: tudo chega pelos blocos. */
  readonly fixos: readonly Objeto[] = [];
  readonly lampadas: readonly V3[] = [];
  private readonly caixas = new Map<Predio, Objeto>();

  /** `blocos` é quem traz e leva o que está em volta; `cena` é o que ele desenha, para entrar na cena do jogo. */
  constructor(readonly consulta: ConsultaCidade, readonly blocos: Cidade) {}

  get cena(): Group {
    return this.blocos.grupo;
  }

  malhas(): readonly MalhaFaixa[] {
    return [];
  }

  altura = (x: number, z: number): number => this.consulta.altura(x, z);

  /** Onde o pneu pisa sem subir em guia: em cima do asfalto de uma rua. */
  rodavel = (x: number, z: number): boolean => this.consulta.ruaPerto(x, z)?.onde === 'pista';

  piso = (x: number, z: number): Piso => this.consulta.piso(x, z);

  /** A cidade é a céu aberto; teto só dentro de lote. */
  teto(): number {
    return Infinity;
  }

  /** Os prédios por perto como caixas giradas (a caixa que envolve o contorno, alinhada à frente): para sensor, câmera e gente. */
  fixosPerto(x: number, z: number, raio: number): readonly Objeto[] {
    return this.consulta.prediosPerto(x, z, raio + 20).filter((p) => p.uso !== 'terreno').map((p) => this.caixaDe(p));
  }

  private caixaDe(p: Predio): Objeto {
    let o = this.caixas.get(p);
    if (o) return o;
    const c = p.contorno;
    const [a, b] = [c[p.frente]!, c[(p.frente + 1) % c.length]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    // ao longo da frente (u) e para dentro do lote (v)
    const us = c.map((q) => (q[0] - a[0]) * ux + (q[1] - a[1]) * uz);
    const vs = c.map((q) => -(q[0] - a[0]) * uz + (q[1] - a[1]) * ux);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
    const alto = alturaPredio(p);
    // o x da caixa acompanha a frente: girar em volta de Y leva (1, 0, 0) para (cos, 0, -sin)
    const rot: Quat = emVolta([0, 1, 0], Math.atan2(-uz, ux));
    o = { nome: 'parede', forma: { tipo: 'caixa', meia: [(u1 - u0) / 2, alto / 2 + 0.5, (v1 - v0) / 2] }, pos: [a[0] + ux * mu - uz * mv, p.yFrente + alto / 2 - 0.5, a[1] + uz * mu + ux * mv], rot };
    this.caixas.set(p, o);
    return o;
  }

  /** O chão visto de cima em volta do ponto: calçadas, asfalto e o miolo dos cruzamentos, em polígonos. */
  plantaPerto(x: number, z: number, raio: number): readonly Area[] {
    const calcadas: Area[] = [];
    const ruas: Area[] = [];
    const perto = (px: number, pz: number) => Math.abs(px - x) < raio && Math.abs(pz - z) < raio;
    const faixa = (ax: number, az: number, bx: number, bz: number, meia: number): [number, number][] => {
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const [nx, nz] = [((bz - az) / l) * meia, (-(bx - ax) / l) * meia];
      return [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]];
    };
    for (const v of this.consulta.vias) {
      const e = v.estacoes;
      if (!perto(e[0]!.x, e[0]!.z) && !perto(e.at(-1)!.x, e.at(-1)!.z)) continue;
      for (let k = 1; k < e.length; k++) {
        const [p, q] = [e[k - 1]!, e[k]!];
        if (Math.max(...v.calcada) > 0) calcadas.push({ tipo: 'calcada', pontos: faixa(p.x, p.z, q.x, q.z, v.g + Math.max(...v.calcada)) });
        ruas.push({ tipo: 'rua', pontos: faixa(p.x, p.z, q.x, q.z, v.g) });
      }
    }
    for (const c of this.consulta.cruzamentos) {
      if (!perto(c.x, c.z)) continue;
      for (const b of c.bracos) {
        if (Math.max(...b.calcada) > 0) calcadas.push({ tipo: 'calcada', pontos: faixa(c.x, c.z, b.estacao.x, b.estacao.z, b.g + Math.max(...b.calcada)) });
        ruas.push({ tipo: 'rua', pontos: faixa(c.x, c.z, b.estacao.x, b.estacao.z, b.g) });
      }
    }
    return [...calcadas, ...ruas];
  }
}
