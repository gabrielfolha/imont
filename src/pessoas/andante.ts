import type { Caminhante } from '../fisica/caminhante';
import { limitar } from '../fisica/matematica';
import type { Corpo } from './anim/animador';
import { menorAngulo } from './anim/passos';
import { degrau, mistura } from './corpo/tecelao';
import type { Vizinho } from './mente/desvio';

export interface ComandoAPe {
  /** De -1 a 1; `lado` positivo é a esquerda. */
  frente: number;
  lado: number;
  correr: boolean;
}

export const PARADO: ComandoAPe = { frente: 0, lado: 0, correr: false };
/** Passo de quem está trabalhando e corrida de quem está atrasado, em m/s. */
export const RITMO = { andar: 1.65, correr: 4.5 } as const;
/** Quanto a perna de gente aguenta: arrancar, frear (m/s²) e girar (rad/s), andando e correndo. */
const PERNA = { arranca: [6, 7.5], freia: [8, 9], gira: [6.5, 5] } as const;

/** Quem o jogador leva a pé: transforma a vontade em velocidade e rumo, e deixa a física dizer onde cabe. */
export class Andante implements Vizinho {
  rumo = 0;
  readonly raio = 0.25;
  private v = { vx: 0, vz: 0 };
  private visto = { vx: 0, vz: 0 };
  /** Velocidade do giro do corpo, em rad/s. */
  private giro = 0;

  constructor(readonly caminhante: Caminhante) {}

  get x(): number {
    return this.caminhante.pos[0];
  }

  get z(): number {
    return this.caminhante.pos[2];
  }

  get vx(): number {
    return this.visto.vx;
  }

  get vz(): number {
    return this.visto.vz;
  }

  get rapidez(): number {
    return Math.hypot(this.visto.vx, this.visto.vz);
  }

  get corpo(): Corpo {
    const [x, y, z] = this.caminhante.pos;
    return { x, y, z, rumo: this.rumo, vx: this.visto.vx, vz: this.visto.vz };
  }

  parar(rumo: number): void {
    this.rumo = rumo;
    this.v = { vx: 0, vz: 0 };
    this.visto = { vx: 0, vz: 0 };
    this.giro = 0;
  }

  /** As teclas valem em relação a para onde a câmera olha. */
  mandar(dt: number, c: ComandoAPe, camera: number, gente: readonly Vizinho[]): void {
    const t = Math.hypot(c.frente, c.lado);
    const v = t > 0.05 ? (Math.min(1, t) / t) * (c.correr ? RITMO.correr : RITMO.andar) : 0;
    const [s, k] = [Math.sin(camera), Math.cos(camera)];
    this.andar(dt, (s * c.frente + k * c.lado) * v, (k * c.frente - s * c.lado) * v, gente);
  }

  /** Vai sozinho até um ponto. Devolve se chegou. */
  irAte(dt: number, x: number, z: number, passando: boolean, gente: readonly Vizinho[], correr = false): boolean {
    const [dx, dz] = [x - this.x, z - this.z];
    const d = Math.hypot(dx, dz);
    if (d < (passando ? 0.35 : 0.06)) return true;
    const v = passando ? RITMO.andar * (correr ? 1.9 : 1.15) : Math.min(RITMO.andar * (correr ? 1.9 : 1.15), 0.25 + d * 3.2);
    this.andar(dt, (dx / d) * v, (dz / d) * v, gente);
    return false;
  }

  private andar(dt: number, vx: number, vz: number, gente: readonly Vizinho[]): void {
    // ninguém atravessa gente: escorrega de lado
    for (const p of gente) {
      const [dx, dz] = [p.x - this.x, p.z - this.z];
      const d = Math.hypot(dx, dz) || 1e-4;
      const contra = (vx * dx + vz * dz) / d;
      if (d < this.raio + p.raio + 0.1 && contra > 0) {
        vx -= (dx / d) * contra;
        vz -= (dz / d) * contra;
      }
    }
    const quer = Math.hypot(vx, vz);
    const corre = degrau(2, 3, Math.max(quer, Math.hypot(this.v.vx, this.v.vz)));
    // quem vai a algum lugar vira o corpo e anda para onde ele aponta; só o passinho de ajeitar vai de lado ou de costas
    const conduz = degrau(0.45, 1, quer);
    let gira = 0;
    if (quer > 0.1 && (conduz > 0 || this.rapidez > 0.25)) {
      const falta = menorAngulo(Math.atan2(vx, vz) - this.rumo);
      const max = mistura(PERNA.gira[0], PERNA.gira[1], corre);
      gira = limitar(falta * 8, -max, max);
      const vai = this.rumo + falta * mistura(1, 0.4, conduz);
      const v = quer * mistura(1, degrau(-0.35, 0.75, Math.cos(falta)), conduz);
      [vx, vz] = [Math.sin(vai) * v, Math.cos(vai) * v];
    }
    this.giro += (gira - this.giro) * (1 - Math.exp(-dt * 24));
    this.rumo = menorAngulo(this.rumo + this.giro * dt);
    const [ax, az] = [vx - this.v.vx, vz - this.v.vz];
    const falta = Math.hypot(ax, az);
    const forca = ax * this.v.vx + az * this.v.vz < 0 ? PERNA.freia : PERNA.arranca;
    const muda = Math.min(1, (mistura(forca[0], forca[1], corre) * dt) / (falta || 1));
    this.v.vx += ax * muda;
    this.v.vz += az * muda;
    const { caminhante: c } = this;
    c.quer = this.v;
    c.avancar(dt);
    // a animação segue o que o corpo andou de verdade: contra a parede ele não marcha
    const u = 1 - Math.exp(-dt * 22);
    this.visto.vx += (c.anda.vx - this.visto.vx) * u;
    this.visto.vz += (c.anda.vz - this.visto.vz) * u;
  }

  /** Já está virado para lá. */
  deFrente(rumo: number, folga = 0.15): boolean {
    return Math.abs(menorAngulo(rumo - this.rumo)) < folga;
  }

  /** Fica no lugar, com o corpo sujeito ao chão e a quem encosta nele. */
  esperar(dt: number, gente: readonly Vizinho[]): void {
    this.andar(dt, 0, 0, gente);
  }

  virar(dt: number, rumo: number, rapidez = 6): void {
    const falta = menorAngulo(rumo - this.rumo);
    this.rumo = menorAngulo(this.rumo + limitar(falta * Math.min(1, dt * 12), -rapidez * dt, rapidez * dt));
  }
}
