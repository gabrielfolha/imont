import { beforeAll, describe, expect, it } from 'vitest';
import { carros } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { dirigir, jolt, novaPartida } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('piloto automático com %s', (_id, ficha) => {
  it('a vaga da baliza é o carro mais 1,5 m', () => {
    const p = novaPartida(J, ficha);
    const { vaga } = p.missoes[0]!;
    expect(vaga.z1 - vaga.z0).toBeCloseTo(ficha.comprimento + 1.5, 6);
    p.destruir();
  });

  it.each([0, 1, 2])('faz a missão %i sem encostar em nada', (i) => {
    const p = novaPartida(J, ficha);
    dirigir(p, i);
    const { tempo, toques, encaixe: e } = p;
    console.log(`${ficha.id} ${p.missao.id}: ${tempo.toFixed(1)} s, ${toques} toques, ângulo ${e.angulo.toFixed(1)}°, guia ${e.guia?.toFixed(0) ?? '-'} cm, desvio ${e.desvio.toFixed(0)} cm, recuo ${p.recuo?.toFixed(1) ?? '-'}, ${p.resultado?.estrelas ?? 0} estrelas ${p.resultado?.dica ?? ''}`);
    expect(toques).toBe(0);
    expect(p.resultado).not.toBeNull();
    expect(e.angulo).toBeLessThan(2);
    p.destruir();
  });
});
