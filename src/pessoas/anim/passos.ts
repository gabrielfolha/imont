import type { V3 } from '../../fisica/matematica';
import { degrau, mistura } from '../corpo/tecelao';
import type { Medidas } from '../esqueleto';

export type Chao = (x: number, z: number) => number;

interface Pe {
  /** Ponto do chão debaixo do tornozelo com o pé chapado. */
  x: number;
  y: number;
  z: number;
  rumo: number;
  noAr: boolean;
  /** Andamento do passo, de 0 a 1. */
  u: number;
  de: { x: number; y: number; z: number; rumo: number };
}

/** Onde o tornozelo tem de estar e como o pé está virado. */
export interface AlvoPe {
  tornozelo: V3;
  rumo: number;
  /** Inclinação do pé: positiva com a ponta para baixo. */
  inclina: number;
  /** Dobra da ponta do pé, para os dedos ficarem no chão quando o calcanhar sobe. */
  ponta: number;
  /** Quanto do peso está neste pé, de 0 a 1. */
  apoio: number;
  noAr: boolean;
}

/** Jeito de andar de cada um. */
export interface Jeito {
  passada: number;
  /** Distância entre os pés em relação ao quadril, parado. Andando eles quase se alinham. */
  base: number;
  /** Ponta do pé para fora, em radianos. */
  aberto: number;
}

/** O corpo neste quadro, do ponto de vista dos pés. */
interface Marcha {
  x: number;
  z: number;
  rumo: number;
  vx: number;
  vz: number;
  v: number;
  ciclo: number;
  /** Fração do ciclo em que o pé fica no chão. */
  apoio: number;
  /** Quanto à frente do corpo o pé pousa. */
  frente: number;
}

export const menorAngulo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Passos plantados no mundo: o pé de apoio fica parado no chão até a hora de sair, e o outro voa para onde
 * o corpo vai estar. Andar, correr, frear, virar no lugar e ficar parado usam o mesmo sistema, sem escorregar.
 */
export class Passos {
  readonly pes: [Pe, Pe];
  readonly alvos: [AlvoPe, AlvoPe];
  /** Ciclo de dois passos, de 0 a 1. O pé esquerdo encosta o calcanhar em 0. */
  fase = 0;
  /** 0 parado, 1 andando ou correndo. */
  andar = 0;
  corrida = 0;
  /** Parado, em que perna está o peso: 1 na esquerda, -1 na direita. A outra descansa um pouco à frente. */
  peso = 0;
  private emMarcha = false;

  constructor(private readonly m: Medidas, private readonly jeito: Jeito, private readonly chao: Chao) {
    const pe = (): Pe => ({ x: 0, y: 0, z: 0, rumo: 0, noAr: false, u: 0, de: { x: 0, y: 0, z: 0, rumo: 0 } });
    const alvo = (): AlvoPe => ({ tornozelo: [0, 0, 0], rumo: 0, inclina: 0, ponta: 0, apoio: 0.5, noAr: false });
    this.pes = [pe(), pe()];
    this.alvos = [alvo(), alvo()];
  }

  /** Planta os dois pés debaixo do corpo. */
  plantar(x: number, z: number, rumo: number): void {
    this.pes.forEach((p, i) => {
      const c = this.casa(i, x, z, rumo);
      Object.assign(p, { ...c, y: this.chao(c.x, c.z), noAr: false, u: 0 });
      this.mirar(i, p, 0, 0, 0);
    });
    this.emMarcha = false;
    this.andar = this.corrida = 0;
  }

  private casa(i: number, x: number, z: number, rumo: number): { x: number; z: number; rumo: number } {
    const s = i === 0 ? 1 : -1;
    const { bacia, k } = this.m;
    const folga = (1 - this.andar) * degrau(0.35, 0.9, -s * this.peso);
    const l = s * (bacia * this.jeito.base * mistura(1, 0.5, this.andar) + 0.022 * k * folga);
    const f = 0.075 * k * folga;
    return { x: x + Math.cos(rumo) * l + Math.sin(rumo) * f, z: z - Math.sin(rumo) * l + Math.cos(rumo) * f, rumo: rumo + s * (this.jeito.aberto * mistura(1, 0.7, this.andar) + 0.14 * folga) };
  }

  atualizar(dt: number, x: number, z: number, rumo: number, vx: number, vz: number): void {
    const v = Math.hypot(vx, vz);
    const { k } = this.m;
    if (this.pes.some((p) => Math.hypot(p.x - x, p.z - z) > 1.25 * k)) this.plantar(x, z, rumo);
    this.corrida += (degrau(1.95, 2.7, v) - this.corrida) * Math.min(1, dt * 7);
    const c = this.corrida;
    const passada = Math.min(mistura(0.4 + 0.2 * v, 0.42 + 0.215 * v, c) * k * this.jeito.passada, v * 0.66);
    const ciclo = v > 0.02 ? (2 * passada) / v : 1;
    const apoio = mistura(0.63 - 0.02 * v, 0.37, c);
    const quer = v > (this.emMarcha ? 0.07 : 0.14);
    if (quer && !this.emMarcha) this.partir(x, z, vx / v, vz / v, apoio);
    this.emMarcha = quer;
    this.andar += (degrau(0.05, 0.9, v) - this.andar) * Math.min(1, dt * 9);
    if (quer) this.fase = (this.fase + dt / ciclo) % 1;
    const m: Marcha = { x, z, rumo, vx, vz, v, ciclo, apoio, frente: passada * apoio * mistura(0.72, 0.62, c) };
    this.pes.forEach((p, i) => (quer ? this.marchar(i, p, m) : this.acomodar(i, p, dt, x, z, rumo)));
  }

  /** Sai andando com o pé que está mais atrás (ou com o que já estava no ar). */
  private partir(x: number, z: number, dx: number, dz: number, apoio: number): void {
    const [e, d] = this.pes;
    const adiante = (p: Pe) => (p.x - x) * dx + (p.z - z) * dz;
    const i = e.noAr ? 0 : d.noAr ? 1 : adiante(e) < adiante(d) - 0.01 ? 0 : 1;
    const u = this.pes[i]!.noAr ? this.pes[i]!.u : 0;
    this.fase = (apoio + u * (1 - apoio) + (i === 0 ? 0 : 0.5)) % 1;
  }

  private marchar(i: number, p: Pe, m: Marcha): void {
    const f = (this.fase + (i === 0 ? 0 : 0.5)) % 1;
    const voa = f >= m.apoio;
    const u = voa ? (f - m.apoio) / (1 - m.apoio) : 1;
    if (voa && !p.noAr) this.soltar(p);
    if (p.noAr) {
      const falta = (1 - u) * (1 - m.apoio) * m.ciclo;
      // pousa onde o corpo vai estar, meia passada à frente dele
      const c = this.casa(i, m.x + m.vx * falta, m.z + m.vz * falta, m.rumo);
      this.voar(p, Math.max(u, p.u), c.x + (m.vx / m.v) * m.frente, c.z + (m.vz / m.v) * m.frente, c.rumo);
      if (!voa) p.noAr = false;
    }
    const forca = degrau(0.1, 1.15, m.v);
    const s = Math.min(1, f / m.apoio);
    const { inclina, ponta } = this.rolar(voa, u, s, forca);
    // de ré o pé vai quase chapado
    const re = m.vx * Math.sin(m.rumo) + m.vz * Math.cos(m.rumo) < 0;
    this.mirar(i, p, re ? inclina * 0.25 : inclina, re ? 0 : ponta, voa ? this.arco(u) * forca : 0);
    this.alvos[i]!.apoio = voa ? 0 : degrau(0, 0.14, s) * degrau(1.02, 0.86, s);
  }

  /** O pé rola: bate o calcanhar, chapa, levanta o calcanhar, dobra os dedos e volta no ar com a ponta erguida. */
  private rolar(voa: boolean, u: number, s: number, forca: number): { inclina: number; ponta: number } {
    const c = this.corrida;
    const bate = mistura(-0.34, -0.1, c) * forca;
    const sai = mistura(0.95, 1.05, c) * forca;
    if (!voa) {
      const sobe = degrau(mistura(0.52, 0.42, c), 1.06, s) ** 1.15;
      const inclina = s < 0.17 ? bate * (1 - s / 0.17) : sai * sobe;
      return { inclina, ponta: -Math.max(0, inclina) * 0.92 };
    }
    const meio = mistura(0.12, 0.75, c) * forca;
    const fim = sai * degrau(mistura(0.52, 0.42, c), 1.06, 1) ** 1.15;
    const inclina = u < 0.42 ? mistura(fim, meio, degrau(0, 0.42, u)) : mistura(meio, bate, degrau(0.42, 0.92, u));
    return { inclina, ponta: -fim * 0.92 * degrau(0.22, 0, u) };
  }

  /** Altura do pé no ar: rasteiro ao andar, calcanhar lá atrás ao correr. */
  private arco(u: number): number {
    const anda = Math.sin(Math.PI * Math.min(1, u ** 0.8)) * 0.045;
    const corre = Math.max(0, Math.sin(Math.PI * u ** 0.72)) ** 1.4 * 0.24;
    return mistura(anda, corre, this.corrida) * this.m.k;
  }

  private soltar(p: Pe): void {
    p.noAr = true;
    p.u = 0;
    p.de = { x: p.x, y: p.y, z: p.z, rumo: p.rumo };
  }

  private voar(p: Pe, u: number, x: number, z: number, rumo: number): void {
    p.u = u;
    const s = u * u * (3 - 2 * u);
    p.x = mistura(p.de.x, x, s);
    p.z = mistura(p.de.z, z, s);
    p.rumo = p.de.rumo + menorAngulo(rumo - p.de.rumo) * s;
    // para subir guia ou degrau o pé ganha altura cedo; para descer, só no fim
    const y = this.chao(x, z);
    p.y = y > p.de.y ? mistura(p.de.y, y, degrau(0, 0.45, u)) : mistura(p.de.y, y, degrau(0.55, 1, u));
  }

  /** Parado: termina o passo que estava no ar e dá um passinho se o corpo girou ou se afastou dos pés. */
  private acomodar(i: number, p: Pe, dt: number, x: number, z: number, rumo: number): void {
    const c = this.casa(i, x, z, rumo);
    const outro = this.pes[1 - i]!;
    const torto = Math.abs(menorAngulo(c.rumo - p.rumo));
    // a perna sem peso se ajeita com qualquer passinho
    const leve = (i === 0 ? -1 : 1) * this.peso > 0.8;
    const fora = Math.hypot(c.x - p.x, c.z - p.z);
    if (!p.noAr && !outro.noAr && (fora > (leve ? 0.045 : 0.085) * this.m.k || torto > 0.42)) this.soltar(p);
    let altura = 0;
    if (p.noAr) {
      const u = Math.min(1, p.u + dt / 0.34);
      this.voar(p, u, c.x, c.z, c.rumo);
      altura = Math.sin(Math.PI * u) * 0.045 * this.m.k;
      if (u >= 1) p.noAr = false;
    }
    const a = this.alvos[i]!;
    const some = Math.exp(-dt * 12);
    this.mirar(i, p, a.inclina * some, a.ponta * some, altura);
    a.apoio = p.noAr ? 0 : outro.noAr ? 1 : 0.5;
  }

  /** Gira o pé em volta da ponta (calcanhar no ar) ou do calcanhar (ponta no ar). */
  private mirar(i: number, p: Pe, inclina: number, ponta: number, altura: number): void {
    const { k, tornozelo } = this.m;
    const eixo = (inclina > 0 ? 0.118 : -0.07) * k;
    const [s, c] = [Math.sin(inclina), Math.cos(inclina)];
    const z = eixo + tornozelo * s - eixo * c;
    const y = tornozelo * c + eixo * s;
    Object.assign(this.alvos[i]!, {
      tornozelo: [p.x + Math.sin(p.rumo) * z, p.y + y + altura, p.z + Math.cos(p.rumo) * z], rumo: p.rumo, inclina, ponta, noAr: p.noAr,
    });
  }

  /** Balanço do ciclo, de -1 a 1. `atraso` em voltas. */
  onda(atraso = 0): number {
    return Math.cos(Math.PI * 2 * (this.fase - atraso));
  }
}
