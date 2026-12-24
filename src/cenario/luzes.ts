import { Group, PointLight, ShaderChunk, type Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';

/** Quantas lâmpadas acesas por vez. O número é fixo: mudar obrigaria a placa a recompilar tudo. */
const ACESAS = 3;
const ALCANCE = 13;
const FORCA = 15;

const APLICAR = /RE_Direct\( directLight,[^;]*;/;

/**
 * Lâmpada apagada ou longe demais não chega a ser calculada: sem isto, cada ponto de cada material paga a conta das três,
 * mesmo na rua de dia. Vale para tudo que o Three compilar daqui em diante.
 */
export function pouparLampadas(): void {
  const inicio = ShaderChunk.lights_fragment_begin.indexOf('NUM_POINT_LIGHTS');
  const [antes, depois] = [ShaderChunk.lights_fragment_begin.slice(0, inicio), ShaderChunk.lights_fragment_begin.slice(inicio)];
  if (/visible \) RE_Direct/.test(depois)) return;
  if (!APLICAR.test(depois)) throw new Error('shader das lâmpadas mudou');
  ShaderChunk.lights_fragment_begin = antes + depois.replace(APLICAR, (m) => `if ( directLight.visible ) ${m}`);
}

/** Uma lâmpada que acende e apaga, com a força e o alcance dela. */
export interface Acesa {
  p: V3;
  forca: number;
  alcance: number;
}

/** Lâmpadas de garagem: só as mais perto do carro viram luz de verdade, e passam de uma para outra sem piscar. */
export class Lampadas {
  readonly grupo = new Group();
  private readonly luzes = Array.from({ length: ACESAS }, () => new PointLight('#ffe9c8', 0, ALCANCE, 1.6));
  private pontos: readonly Acesa[] = [];
  /** As que cada casa acendeu agora, além das que ficam sempre acesas. */
  private readonly acesas = new Map<object, readonly Acesa[]>();

  constructor() {
    this.grupo.add(...this.luzes);
  }

  usar(pontos: readonly V3[]): void {
    this.pontos = pontos.map((p) => ({ p, forca: FORCA, alcance: ALCANCE }));
  }

  /** Troca as que são deste dono. */
  acender(dono: object, acesas: readonly Acesa[]): void {
    this.acesas.set(dono, acesas);
  }

  seguir(carro: Vector3): void {
    const perto = [...this.pontos, ...[...this.acesas.values()].flat()]
      // poste de rua e lâmpada de outro andar não contam
      .filter(({ p: [, y] }) => y > carro.y + 0.8 && y < carro.y + 3.3)
      .map((l) => ({ ...l, peso: Math.max(0, 1 - Math.hypot(l.p[0] - carro.x, l.p[2] - carro.z) / (ALCANCE + 4)) }))
      .sort((a, b) => b.peso - a.peso);
    const sobra = perto[ACESAS]?.peso ?? 0;
    this.luzes.forEach((l, i) => {
      const alvo = perto[i];
      l.intensity = alvo ? alvo.forca * Math.min(1, Math.max(0, alvo.peso - sobra) * 4) : 0;
      if (!alvo) return;
      l.position.set(...alvo.p);
      l.distance = alvo.alcance;
    });
  }
}
