import { menorAngulo } from '../anim/passos';
import type { Animador } from '../anim/animador';
import { type NomeGesto, type Objeto, gesto } from '../anim/gestos';
import { degrau } from '../corpo/tecelao';

/** Quem está de pé e tem mãos: o manobrista ou alguém do elenco. */
export interface Maos {
  readonly x: number;
  readonly z: number;
  readonly rumo: number;
  readonly animador: Animador;
  virar(dt: number, rumo: number): void;
  fazer(nome: NomeGesto, objeto?: Objeto): void;
}

const { dura } = gesto('entregar');
/** A que distância os dois ficam para as mãos se encontrarem. */
export const DE_FRENTE = 1.02;

/** Duas mãos direitas que se encontram no meio: a chave ou a nota passa de uma para a outra. */
export class Troca {
  private t = -1;

  constructor(private readonly de: Maos, private readonly para: Maos, private readonly objeto: Objeto) {}

  /** Devolve se acabou. */
  passo(dt: number): boolean {
    const { de, para } = this;
    const rumo = Math.atan2(para.x - de.x, para.z - de.z);
    de.virar(dt, rumo);
    para.virar(dt, rumo + Math.PI);
    if (this.t < 0) {
      if (Math.abs(menorAngulo(rumo - de.rumo)) > 0.25 || Math.abs(menorAngulo(rumo + Math.PI - para.rumo)) > 0.25) return false;
      this.t = 0;
      de.fazer('entregar', this.objeto);
      para.fazer('receber', this.objeto);
    }
    this.t += dt;
    const u = this.t / dura;
    const forca = degrau(0.2, 0.44, u) * degrau(0.76, 0.6, u);
    // no meio do caminho, na altura da cintura do mais baixo
    const [a, b] = [de.animador, para.animador].map((q) => q.armacao.onde('peito')) as [[number, number, number], [number, number, number]];
    const p: [number, number, number] = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.14, (a[2] + b[2]) / 2];
    de.animador.mao = para.animador.mao = forca > 0.01 ? { p, forca: forca * 0.9 } : null;
    if (u < 1) return false;
    de.animador.mao = para.animador.mao = null;
    return true;
  }

  /** Alguém saiu no meio. */
  largar(): void {
    this.de.animador.mao = this.para.animador.mao = null;
  }
}
