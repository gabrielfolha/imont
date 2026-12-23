import { type Quat, type V3, girar, juntar, sub } from '../../fisica/matematica';
import { inverso } from '../anim/ik';
import { type Armacao, Pose, deRumo } from '../anim/pose';
import { O } from '../esqueleto';

/** Uma pose guardada com o lugar da bacia no mundo, para outra animação sair dela sem pulo. */
export class Retrato {
  private readonly pose = new Pose();
  private p: V3 = [0, 0, 0];
  private q: Quat = [0, 0, 0, 1];

  tirar(pose: Pose, a: Armacao): this {
    this.pose.copiar(pose);
    this.p = a.onde('quadril');
    this.q = a.virado('quadril');
    return this;
  }

  /** Puxa a pose para a do retrato: `t` 1 é o retrato inteiro. `base` e `rumo` são de onde a pose conta. */
  puxar(pose: Pose, a: Armacao, base: V3, rumo: number, t: number): void {
    if (t <= 0) return;
    const vira = inverso(deRumo(rumo));
    const d = a.e.desvio[O.quadril]!;
    const p = girar(vira, sub(this.p, base));
    this.pose.mover('quadril', p[0] - d[0], p[1] - d[1], p[2] - d[2]);
    this.pose.por('quadril', juntar(vira, this.q));
    pose.rumo(this.pose, t);
    a.resolver(pose, base, deRumo(rumo));
  }
}
