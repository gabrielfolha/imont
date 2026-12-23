import { Group, PointLight, type Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';

/** Quantas lâmpadas acesas por vez. O número é fixo: mudar obrigaria a placa a recompilar tudo. */
const ACESAS = 3;
const ALCANCE = 13;
const FORCA = 15;

/** Lâmpadas de garagem: só as mais perto do carro viram luz de verdade, e passam de uma para outra sem piscar. */
export class Lampadas {
  readonly grupo = new Group();
  private readonly luzes = Array.from({ length: ACESAS }, () => new PointLight('#ffe9c8', 0, ALCANCE, 1.6));
  private pontos: readonly V3[] = [];

  constructor() {
    this.grupo.add(...this.luzes);
  }

  usar(pontos: readonly V3[]): void {
    this.pontos = pontos;
  }

  seguir(carro: Vector3): void {
    const perto = this.pontos
      // poste de rua e lâmpada de outro andar não contam
      .filter(([, y]) => y > carro.y + 0.8 && y < carro.y + 3.3)
      .map((p) => ({ p, peso: Math.max(0, 1 - Math.hypot(p[0] - carro.x, p[2] - carro.z) / (ALCANCE + 4)) }))
      .sort((a, b) => b.peso - a.peso);
    const sobra = perto[ACESAS]?.peso ?? 0;
    this.luzes.forEach((l, i) => {
      const alvo = perto[i];
      l.intensity = alvo ? FORCA * Math.min(1, Math.max(0, alvo.peso - sobra) * 4) : 0;
      if (alvo) l.position.set(...alvo.p);
    });
  }
}
