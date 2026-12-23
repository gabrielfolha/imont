import type { Leitura } from './tipos';

/** O que quem está dentro do carro sente, em m/s² e já sem a tremida do motor. */
export interface Sentido {
  /** Positivo é o corpo indo para a frente (freada). */
  freada: number;
  curva: number;
  pulo: number;
  /** A maior das três, na medida em que incomodam. */
  tranco: number;
  andou: number;
}

const MACIO = 0.16;
/** Mais que isto num passo não é dirigir: é o carro levado para outro lugar. */
const SALTO = 6;

/** Aceleração sentida, tirada só da posição e da velocidade: serve para qualquer carro e para o piloto dos testes. */
export class Sentidos {
  private antes: { x: number; z: number; rumo: number; v: number } | null = null;
  agora: Sentido = { freada: 0, curva: 0, pulo: 0, tranco: 0, andou: 0 };

  passo(l: Leitura): Sentido {
    const a = this.antes;
    this.antes = { x: l.x, z: l.z, rumo: l.rumo, v: l.velocidade };
    if (!a || l.dt <= 0) return this.agora;
    const andou = Math.hypot(l.x - a.x, l.z - a.z);
    if (andou > SALTO) return (this.agora = { freada: 0, curva: 0, pulo: 0, tranco: 0, andou: 0 });
    const giro = Math.atan2(Math.sin(l.rumo - a.rumo), Math.cos(l.rumo - a.rumo)) / l.dt;
    const f = 1 - Math.exp(-l.dt / MACIO);
    const s = this.agora;
    const freada = s.freada + (-(l.velocidade - a.v) / l.dt - s.freada) * f;
    const curva = s.curva + (giro * l.velocidade - s.curva) * f;
    const pulo = s.pulo + (Math.abs(l.pulo) - s.pulo) * f;
    return (this.agora = { freada, curva, pulo, andou, tranco: Math.max(Math.abs(freada), Math.abs(curva), pulo * 0.6) });
  }
}
