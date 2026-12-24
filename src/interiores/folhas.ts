import { type Folha, aoLongo } from '../casa/obra';
import { Porta } from '../casa/portas';
import type { Objeto } from '../mapa/objetos';

/** Quanto a porta de vidro leva para abrir, em segundos, e quanto recua para correr por dentro da parede, em metros. */
const [DESLIZA, RECUA] = [0.6, 0.05];
/** Quanto a porta de enrolar leva para subir, em segundos, e quanto dela sobra embaixo da caixa. */
const [LEVA, SOBRA] = [1.1, 0.07];

/** O que uma folha sabe fazer, gire, corra ou suba. */
export type Batente = Pick<Porta, 'folha' | 'a' | 'quer' | 'corpo' | 'meio' | 'aberta' | 'mexer' | 'passo' | 'fechar' | 'noVao' | 'pose'>;

/** A porta de aço da loja: sobe para dentro da caixa. */
export class PortaDeAco implements Batente {
  a = 0;
  quer: 0 | 1 = 0;
  readonly corpo: Objeto;

  constructor(readonly folha: Folha) {
    const { emX, s0, s1, y, alto, meio } = folha;
    this.corpo = aoLongo('parede', emX, s0, s1, y, y + alto, meio - 0.03, meio + 0.03, true);
  }

  get meio(): [x: number, y: number, z: number] {
    const { s0, s1, y, meio } = this.folha;
    return [(s0 + s1) / 2, y, meio];
  }

  get aberta(): boolean {
    return this.quer === 1;
  }

  mexer(): void {
    this.quer = this.quer ? 0 : 1;
  }

  passo(dt: number, gente: boolean): boolean {
    if (this.a === this.quer) return false;
    if (!this.quer && gente) this.quer = 1;
    this.a = this.quer ? Math.min(1, this.a + dt / LEVA) : Math.max(0, this.a - dt / LEVA);
    return this.a === 0;
  }

  fechar(): void {
    this.a = this.quer = 0;
  }

  noVao(x: number, z: number, y: number): boolean {
    const { s0, s1, y: piso, meio } = this.folha;
    return Math.abs(y - piso) < 1 && x > s0 - 0.3 && x < s1 + 0.3 && Math.abs(z - meio) < 0.45;
  }

  get pose(): { x: number; y: number; z: number; giro: number } {
    const [x, y, z] = this.meio;
    return { x, y, z, giro: 0 };
  }

  /** Quanto dela ainda se vê, de cima para baixo. */
  get estica(): number {
    const t = this.a * this.a * (3 - 2 * this.a);
    return 1 - t * (1 - SOBRA);
  }
}

/** Meia porta de vidro da loja ou do prédio: a outra metade é outra destas. */
export class PortaDeVidro implements Batente {
  a = 0;
  quer: 0 | 1 = 0;
  readonly corpo: Objeto;

  /** `corre` é quantos metros ela anda, e para que lado. */
  constructor(readonly folha: Folha, private readonly corre: number) {
    const { emX, s0, s1, y, alto, meio } = folha;
    this.corpo = aoLongo('parede', emX, s0, s1, y, y + alto, meio - 0.03, meio + 0.03, true);
  }

  get meio(): [x: number, y: number, z: number] {
    const { s0, s1, y, meio } = this.folha;
    return [(s0 + s1) / 2, y, meio];
  }

  get aberta(): boolean {
    return this.quer === 1;
  }

  mexer(): void {
    this.quer = this.quer ? 0 : 1;
  }

  passo(dt: number, gente: boolean): boolean {
    if (this.a === this.quer) return false;
    if (!this.quer && gente) this.quer = 1;
    this.a = this.quer ? Math.min(1, this.a + dt / DESLIZA) : Math.max(0, this.a - dt / DESLIZA);
    return this.a === 0;
  }

  fechar(): void {
    this.a = this.quer = 0;
  }

  noVao(x: number, z: number, y: number): boolean {
    const { s0, s1, y: piso, meio } = this.folha;
    return Math.abs(y - piso) < 1 && x > s0 - 0.3 && x < s1 + 0.3 && Math.abs(z - meio) < 0.45;
  }

  get pose(): { x: number; y: number; z: number; giro: number } {
    const { s0, s1, y, meio } = this.folha;
    const t = this.a * this.a * (3 - 2 * this.a);
    // a que vai mais longe passa por trás da outra
    const atras = Math.abs(this.corre) > s1 - s0 ? 2 : 1;
    return { x: s0 + t * this.corre, y, z: meio - RECUA * atras * Math.min(1, t * 6), giro: 0 };
  }
}
