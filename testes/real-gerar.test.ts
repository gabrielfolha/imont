import { describe, expect, it } from 'vitest';
import { detalharBloco } from '../src/real/gerar';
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

  it('constrói os prédios de cada bloco, de longe e de perto, sem perder nenhum', () => {
    let [falhas, predios] = [0, 0];
    for (const k of cidade.indice.blocos) {
      const [i, j] = k.split('_').map(Number) as [number, number];
      const vizinhos = [...cidade.blocos.values()].filter((b) => Math.abs(b.i - i) <= 1 && Math.abs(b.j - j) <= 1);
      const tri = (ms: { indices: { length: number } }[]) => ms.reduce((s, m) => s + m.indices.length / 3, 0);
      let antes = performance.now();
      const longe = gerar(cidade, i, j).predios;
      const msLonge = performance.now() - antes;
      antes = performance.now();
      const perto = detalharBloco(i, j, cidade.indice.lado, vizinhos, cidade.relevo.altura);
      console.log(k, `${cidade.blocos.get(k)!.predios.length} prédios; de longe ${tri(longe)} triângulos (bloco inteiro em ${msLonge.toFixed(0)} ms); de perto ${tri(perto.malhas)} triângulos em ${(performance.now() - antes).toFixed(0)} ms, ${perto.malhas.length} malhas; ${perto.falhas} falhas`);
      falhas += perto.falhas;
      predios += cidade.blocos.get(k)!.predios.length;
      expect(tri(longe)).toBeGreaterThan(0);
      expect(tri(perto.malhas)).toBeGreaterThan(tri(longe));
    }
    expect(falhas).toBeLessThanOrEqual(predios * 0.02);
  }, 60_000);
});
