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

describe('quem cola na câmera', () => {
  it('some aos poucos e volta inteiro a pouco mais de um metro', () => {
    const olho = { x: 0, y: 1.6, z: 0 };
    expect(sumico(olho, [0, 0, 0.3])).toBe(1);
    expect(sumico(olho, [0, 0, 1.2])).toBe(0);
    const meio = sumico(olho, [0, 0, 0.8]);
    expect(meio).toBeGreaterThan(0.2);
    expect(meio).toBeLessThan(0.8);
    // a pessoa do andar de baixo não some
    expect(sumico({ x: 0, y: 4.5, z: 0 }, [0, 0, 0])).toBe(0);
  });
});
