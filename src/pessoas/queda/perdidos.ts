import { type Quat, type V3, girar, soma, vezes } from '../../fisica/matematica';
import type { Mundo } from '../../fisica/mundo';
import type { Armacao } from '../anim/pose';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { CorpoSolto, type Feitio } from './corpo-solto';

/** O que pode sair voando na batida. */
export type Coisa = 'chineloE' | 'chineloD' | 'sacolaE' | 'sacolaD' | 'celular';

interface Molde {
  feitio: (k: number) => Feitio;
  /** Do osso ao meio da coisa. */
  meio: V3;
}

const CHINELO: Molde = { feitio: (k) => ({ forma: { tipo: 'caixa', meia: [0.042 * k, 0.012, 0.125 * k] }, massa: 0.3, inercia: 3, quique: 0.35, amortece: 0.8 }), meio: [0, -0.078, 0.045] };
const SACOLA: Molde = { feitio: (k) => ({ forma: { tipo: 'caixa', meia: [0.055 * k, 0.12 * k, 0.09 * k] }, massa: 2, inercia: 2, quique: 0.1, amortece: 1.5 }), meio: [0, -0.235, 0] };
const CELULAR: Molde = { feitio: () => ({ forma: { tipo: 'caixa', meia: [0.012, 0.074, 0.038] }, massa: 0.25, inercia: 4, quique: 0.3 }), meio: [0, 0, 0] };
const MOLDES: Record<Coisa, Molde> = { chineloE: CHINELO, chineloD: CHINELO, sacolaE: SACOLA, sacolaD: SACOLA, celular: CELULAR };

interface Perdido {
  coisa: Coisa;
  /** Nulo depois de assentar no chão: o corpo do Jolt vai embora e a coisa fica onde parou. */
  corpo: CorpoSolto | null;
  p: V3;
  q: Quat;
  /** Ossos que vão junto, e onde ficam em relação ao meio da coisa. */
  ossos: { i: number; d: V3 }[];
  quieto: number;
}

/** As coisas que caíram da pessoa. Seguem desenhadas na malha dela, com o osso solto no lugar em que pararam. */
export class Perdidos {
  private readonly lista: Perdido[] = [];

  constructor(private readonly e: Esqueleto) {}

  get tem(): boolean {
    return this.lista.length > 0;
  }

  perdeu(c: Coisa): boolean {
    return this.lista.some((x) => x.coisa === c);
  }

  /** Solta a coisa de onde ela está na pose de agora. */
  soltar(mundo: Mundo, a: Armacao, coisa: Coisa, v: V3, w: V3): void {
    if (this.perdeu(coisa)) return;
    const { k } = this.e.medidas;
    const { feitio, meio: m } = MOLDES[coisa];
    const meio = vezes(m, k);
    const osso = coisa as Osso;
    const q = a.virado(osso);
    const p = soma(a.onde(osso), girar(q, meio));
    const corpo = new CorpoSolto(mundo, feitio(k), p, q);
    corpo.mover(v, w);
    const { lugar } = this.e;
    const [ox, oy, oz] = lugar[O[osso]]!;
    // a ponta do chinelo é outro osso: vai reta com o resto
    const ponta = coisa === 'chineloE' ? [O.chineloPontaE] : coisa === 'chineloD' ? [O.chineloPontaD] : [];
    const ossos = [O[osso], ...ponta].map((i): { i: number; d: V3 } => {
      const [x, y, z] = lugar[i]!;
      return { i, d: [x - ox - meio[0], y - oy - meio[1], z - oz - meio[2]] };
    });
    this.lista.push({ coisa, corpo, p, q, ossos, quieto: 0 });
  }

  passo(dt: number): void {
    for (const x of this.lista) {
      if (!x.corpo) continue;
      x.p = x.corpo.p;
      x.q = x.corpo.q;
      x.quieto = Math.hypot(...x.corpo.v) < 0.08 ? x.quieto + dt : 0;
      if (x.quieto < 0.6) continue;
      x.corpo.destruir();
      x.corpo = null;
    }
  }

  /** Põe os ossos perdidos no lugar deles, depois de o corpo estar resolvido. */
  aplicar(a: Armacao): void {
    for (const { p, q, ossos } of this.lista) {
      for (const { i, d } of ossos) {
        a.p.set(soma(p, girar(q, d)), i * 3);
        a.q.set(q, i * 4);
        a.s.fill(1, i * 3, i * 3 + 3);
      }
    }
  }

  /** Distância da coisa mais longe até o ponto. */
  alcance(c: V3): number {
    return Math.max(0, ...this.lista.map(({ p }) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
  }

  longeDe(c: V3): number {
    return Math.min(Infinity, ...this.lista.map(({ p }) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
  }

  /** Tudo volta para a pessoa (longe dos olhos, ou quando a rua muda). */
  devolver(): void {
    for (const x of this.lista) x.corpo?.destruir();
    this.lista.length = 0;
  }
}
