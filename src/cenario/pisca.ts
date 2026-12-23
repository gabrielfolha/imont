import { AdditiveBlending, Group, Sprite, SpriteMaterial } from 'three';
import type { FichaCarro } from '../carros';
import { pontas } from '../fisica/forma';
import type { Quat, V3 } from '../fisica/matematica';
import { manchaDeLuz } from '../tela/halos';

/** Meia piscada e quanto dura o alarme, em segundos: duas acendidas longas o bastante para achar com os olhos. */
const MEIA = 0.24;
const DURA = MEIA * 7;

/** O alarme de um carro parado: os quatro cantos piscam em âmbar, vistos de longe. */
export class Pisca {
  readonly grupo = new Group();
  private readonly material = new SpriteMaterial({ map: manchaDeLuz(), color: '#ff7a10', blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  private t = DURA;

  constructor() {
    for (let i = 0; i < 4; i++) this.grupo.add(new Sprite(this.material));
    this.grupo.visible = false;
  }

  /** `pos` e `rot` são os do corpo do carro: origem no meio do entre-eixos. */
  piscar(f: FichaCarro, pos: V3, rot: Quat): void {
    const { frente, traseira } = pontas(f);
    this.grupo.position.set(...pos);
    this.grupo.quaternion.set(...rot);
    this.grupo.children.forEach((s, i) => {
      s.position.set((i % 2 ? 1 : -1) * (f.largura / 2 - 0.12), 0.72, i < 2 ? frente + 0.06 : traseira - 0.06);
      s.scale.setScalar(1.15);
    });
    this.t = 0;
  }

  passo(dt: number): void {
    this.t += dt;
    this.grupo.visible = this.t < DURA && Math.floor(this.t / MEIA) % 2 === 0;
  }
}
