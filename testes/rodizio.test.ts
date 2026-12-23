import { expect, it } from 'vitest';
import { Rodizio } from '../src/tela/rodizio';

it('manobrando, a sombra vai num quadro e no outro não; andando, em todos; nunca sombra com dois espelhos', () => {
  const r = new Rodizio();
  const devagar = [1, 2, 3, 4].map(() => r.vez(0.5));
  expect(devagar.map((v) => v.sombra)).toEqual([true, false, true, false]);
  expect(devagar.reduce((s, v) => s + v.espelhos, 0)).toBe(6);
  const depressa = [1, 2, 3, 4].map(() => r.vez(-5));
  expect(depressa.every((v) => v.sombra && v.espelhos === 1)).toBe(true);
});
