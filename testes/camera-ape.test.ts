import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { V3 } from '../src/fisica/matematica';
import { sumico } from '../src/pessoas/sumir';
import { CameraAPe } from '../src/tela/camera-ape';

const ABERTO = (_de: V3, _d: V3, ate: number) => ate;
/** Quadros que demoram o que querem, como no jogo. */
const QUADROS = [0.008, 0.017, 0.033, 0.009, 0.025, 0.016];

/** Anda para a frente com a câmera atrás e devolve onde ela esteve a cada quadro. */
function seguir(v: number, segundos: number, alto: (z: number) => number = () => 0, livre = ABERTO) {
  const [c, lente] = [new CameraAPe(), new PerspectiveCamera()];
  c.comecar(0);
  const l: { t: number; dt: number; y: number; z: number; pe: number }[] = [];
  for (let [t, n, z] = [0, 0, 0]; t < segundos; n++) {
    const dt = QUADROS[n % QUADROS.length]!;
    t += dt;
    z += v * dt;
    c.atualizar(lente, [0, alto(z), z], { vx: 0, vz: v }, livre, dt);
    l.push({ t, dt, y: lente.position.y, z: lente.position.z, pe: z });
  }
  return l;
}

describe('câmera de quem está a pé', () => {
  it('não treme com quadro irregular: a distância até quem anda é sempre a mesma', () => {
    for (const v of [1.65, 4.5]) {
      const longe = seguir(v, 4).filter((q) => q.t > 2).map((q) => q.pe - q.z);
      expect(Math.max(...longe) - Math.min(...longe)).toBeLessThan(0.004);
      expect(longe[0]).toBeLessThan(3.3);
    }
  });
  it('subir a guia não dá solavanco', () => {
    const l = seguir(1.65, 4, (z) => (z > 3 ? 0.15 : 0));
    const pula = l.slice(1).map((q, i) => Math.abs(q.y - l[i]!.y) / q.dt);
    expect(Math.max(...pula)).toBeLessThan(1.2);
    expect(l.at(-1)!.y - l[10]!.y).toBeGreaterThan(0.13);
  });
  it('nunca entra no muro que aparece atrás', () => {
    let muro = 9;
    const livre = (_de: V3, d: V3, ate: number) => (Math.abs(d[2]) > 0.5 ? Math.min(ate, muro) : ate);
    const [c, lente] = [new CameraAPe(), new PerspectiveCamera()];
    c.comecar(0);
    for (let n = 0; n < 60; n++) {
      if (n === 30) muro = 1;
      c.atualizar(lente, [0, 0, 0], { vx: 0, vz: 0 }, livre, 1 / 60);
      expect(Math.hypot(lente.position.y - 1.5, lente.position.z)).toBeLessThan(muro);
    }
  });
});

/** Um cômodo: paredes a esta distância de quem está no meio, para a esquerda, a direita e atrás, e o teto. */
const comodo = (esquerda: number, direita: number, tras: number, teto = 2.6) => (de: V3, d: V3, ate: number): number => {
  // olhando para +Z, a direita é -X
  const planos: [number, number, number][] = [[0, 1, esquerda], [0, -1, direita], [2, -1, tras], [1, 1, teto], [1, -1, 0]];
  return planos.reduce((l, [eixo, s, onde]) => (d[eixo]! * s > 1e-6 ? Math.min(l, Math.max(0, (onde - de[eixo]! * s) / (d[eixo]! * s))) : l), ate);
};
/** Onde a câmera para, com ele quieto no meio do cômodo. */
function parada(livre: typeof ABERTO): V3 {
  const [c, lente] = [new CameraAPe(), new PerspectiveCamera()];
  c.comecar(0);
  for (let n = 0; n < 240; n++) c.atualizar(lente, [0, 0, 0], { vx: 0, vz: 0 }, livre, 1 / 60);
  return lente.position.toArray();
}

describe('câmera dentro de casa', () => {
  it('com parede perto das costas ela sobe para o ombro, e ele continua inteiro', () => {
    const [solta, perto] = [parada(ABERTO), parada(comodo(2, 2, 0.8))];
    expect(perto[1]).toBeGreaterThan(1.75);
    expect(perto[1]).toBeLessThan(2.45);
    expect(solta[1]).toBeGreaterThan(perto[1] - 0.1);
    expect(-perto[2]).toBeLessThan(0.8);
    expect(sumico({ x: perto[0], y: perto[1], z: perto[2] }, [0, 0, 0], true)).toBe(0);
  });
  it('com parede à direita ela passa para o ombro esquerdo', () => {
    expect(parada(comodo(2, 2, 1))[0]).toBeLessThan(-0.3);
    expect(parada(comodo(2, 0.3, 1))[0]).toBeGreaterThan(0.3);
  });
  it('no canto mais apertado ela não atravessa parede nem teto', () => {
    for (const [e, d, t, alto] of [[0.3, 0.3, 0.3, 2.2], [0.25, 1, 0.25, 1.9], [1, 0.25, 0.5, 2.6]] as const) {
      const [x, y, z] = parada(comodo(e, d, t, alto));
      expect(x).toBeLessThan(e);
      expect(-x).toBeLessThan(d);
      expect(-z).toBeLessThan(t);
      expect(y).toBeLessThan(alto);
    }
  });
});

describe('quem cola na câmera', () => {
  it('some aos poucos e volta inteiro a menos de um metro; o próprio personagem, só a menos de 42 cm', () => {
    const olho = { x: 0, y: 1.6, z: 0 };
    expect(sumico(olho, [0, 0, 0.3])).toBe(1);
    expect(sumico(olho, [0, 0, 0.9])).toBe(0);
    const meio = sumico(olho, [0, 0, 0.64]);
    expect(meio).toBeGreaterThan(0.2);
    expect(meio).toBeLessThan(0.8);
    expect(sumico(olho, [0, 0, 0.43], true)).toBe(0);
    expect(sumico(olho, [0, 0, 0.2], true)).toBe(1);
    // a pessoa do andar de baixo não some
    expect(sumico({ x: 0, y: 4.5, z: 0 }, [0, 0, 0])).toBe(0);
  });
});
