import { describe, expect, it } from 'vitest';
import { gerar, lerCidade } from './apoio-real';

describe('cidade real: geração', () => {
  const cidade = lerCidade();
  it('gera todos os blocos gravados', () => {
    for (const k of cidade.indice.blocos) {
      const [i, j] = k.split('_').map(Number) as [number, number];
      const antes = performance.now();
      const b = gerar(cidade, i, j);
      const ms = performance.now() - antes;
      const tri = b.malhas.reduce((s, m) => s + m.indices.length / 3, 0);
      console.log(k, `${ms.toFixed(0)} ms`, `${tri} triângulos`, b.malhas.map((m) => `${m.nome}:${m.indices.length / 3}`).join(' '));
      for (const m of b.malhas) for (const v of m.posicoes) expect(Number.isFinite(v)).toBe(true);
      expect(tri).toBeGreaterThan(1000);
    }
  });
});
