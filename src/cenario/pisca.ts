import { AdditiveBlending, Group, Sprite, SpriteMaterial } from 'three';
import type { FichaCarro } from '../carros';
import { pontas } from '../fisica/forma';
import type { CarroDaRua } from '../fisica/frota';
import type { Quat, V3 } from '../fisica/matematica';
import { manchaDeLuz } from '../tela/halos';

/** Meia piscada e quanto dura o alarme, em segundos: duas acendidas longas o bastante para achar com os olhos. */
const MEIA = 0.24;
const DURA = MEIA * 7;
/** Meia piscada da seta e do pisca-alerta, em segundos. */
const SETA = 0.36;

/** Uma luz de quem está ao volante e não é o jogador. */
export interface Sinal {
  carro: Pick<CarroDaRua, 'carro' | 'objeto'>;
  sinal: 'direita' | 'esquerda' | 'alerta';
}

/** As luzes âmbar dos carros de cliente, vistas de longe: o alarme de um carro parado, as setas e o pisca-alerta de quem está ao volante. */
export class Pisca {
  readonly grupo = new Group();
  private readonly material = new SpriteMaterial({ map: manchaDeLuz(), color: '#ff7a10', blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  private readonly alarme = this.cantos();
  private readonly setas: Group[] = [];
  private acesos = 0;
  private t = DURA;
  private relogio = 0;

  /** Os quatro cantos de um carro: os dois da frente e os dois de trás, primeiro o da esquerda. */
  private cantos(): Group {
    const g = new Group();
    for (let i = 0; i < 4; i++) g.add(new Sprite(this.material));
    g.visible = false;
    this.grupo.add(g);
    return g;
  }

  private por(g: Group, f: FichaCarro, pos: V3, rot: Quat, tamanho: number): void {
    const { frente, traseira } = pontas(f);
    g.position.set(...pos);
    g.quaternion.set(...rot);
    g.children.forEach((s, i) => {
      s.position.set((i % 2 ? -1 : 1) * (f.largura / 2 - 0.12), 0.72, i < 2 ? frente + 0.06 : traseira - 0.06);
      s.scale.setScalar(tamanho);
    });
  }

  /** `pos` e `rot` são os do corpo do carro: origem no meio do entre-eixos. */
  piscar(f: FichaCarro, pos: V3, rot: Quat): void {
    this.por(this.alarme, f, pos, rot, 1.15);
    this.t = 0;
  }

  /** Quem está de seta ou pisca-alerta ligado neste quadro. */
  sinalizar(quem: readonly Sinal[]): void {
    this.acesos = quem.length;
    quem.forEach(({ carro: { carro: { ficha }, objeto: { pos, rot } }, sinal }, i) => {
      const g = (this.setas[i] ??= this.cantos());
      this.por(g, ficha, pos, rot, 0.8);
      g.children.forEach((s, k) => (s.visible = sinal === 'alerta' || (sinal === 'direita') === (k % 2 === 1)));
    });
  }

  passo(dt: number): void {
    this.t += dt;
    this.alarme.visible = this.t < DURA && Math.floor(this.t / MEIA) % 2 === 0;
    this.relogio += dt;
    const acesa = Math.floor(this.relogio / SETA) % 2 === 0;
    this.setas.forEach((g, i) => (g.visible = acesa && i < this.acesos));
  }
}
