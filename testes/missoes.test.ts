import { beforeAll, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import { contorno } from '../src/fisica/forma';
import { MISSOES, type Vaga } from '../src/mapa/missoes';
import { type Ensaio, dirigirMissao, jolt } from './apoio';
import { baliza, garagem } from './piloto';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

/** Folga do canto mais apertado do carro até a borda da vaga. */
function sobra(e: Ensaio, v: Vaga): number {
  const f = e.carro.foto();
  const a = rumoDe(f.rot);
  return Math.min(...contorno(hatch91).map(([lx, lz]) => {
    const x = f.pos[0] + lx * Math.cos(a) + lz * Math.sin(a);
    const z = f.pos[2] - lx * Math.sin(a) + lz * Math.cos(a);
    return Math.min(x - v.x0, v.x1 - x, z - v.z0, v.z1 - z);
  }));
}

it('piloto automático faz a baliza sem tocar em nada', () => {
  const m = MISSOES[0]!;
  expect(m.vaga.z1 - m.vaga.z0).toBeCloseTo(hatch91.comprimento + 1.5, 6);
  const e = dirigirMissao(J, 'baliza', (p, raio) => baliza(p, raio));
  console.log(`baliza: ${e.tempo.toFixed(1)} s, ${e.toques} toques, sobra ${(sobra(e, m.vaga) * 100).toFixed(0)} cm`);
  expect(e.toques).toBe(0);
  expect(sobra(e, m.vaga)).toBeGreaterThan(0);
  expect(Math.abs(rumoDe(e.carro.foto().rot))).toBeLessThan(0.03);
  e.fim();
});

it('piloto automático entra de ré na garagem sem tocar no pilar', () => {
  const m = MISSOES[1]!;
  const e = dirigirMissao(J, 'garagem', (p, raio) => garagem(p, raio, -14, -14.95));
  console.log(`garagem: ${e.tempo.toFixed(1)} s, ${e.toques} toques, sobra ${(sobra(e, m.vaga) * 100).toFixed(0)} cm`);
  expect(e.toques).toBe(0);
  expect(sobra(e, m.vaga)).toBeGreaterThan(0);
  e.fim();
});
