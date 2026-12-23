import { describe, expect, it } from 'vitest';
import { MARCOS } from '../src/marcos';
import { emPisoDeMarco } from '../src/marcos/bloco';
import { detalharBloco } from '../src/real/gerar';
import { gerar, lerCidade } from './apoio-real';

describe('comércios e pontos conhecidos na cidade', () => {
  const cidade = lerCidade();
  const { lado } = cidade.indice;
  const praca = MARCOS.find((k) => k.id === 'praca')!;
  const [pi, pj] = [Math.floor(praca.centro[0] / lado), Math.floor(praca.centro[1] / lado)];
  const vizinhos = (i: number, j: number) => [...cidade.blocos.values()].filter((b) => Math.abs(b.i - i) <= 1 && Math.abs(b.j - j) <= 1);

  it('a praça tem piso para a roda e nenhum mato por cima', () => {
    const b = gerar(cidade, pi, pj);
    const chao = b.malhas.find((m) => m.nome === 'sobMarco')!;
    expect(chao.indices.length / 3).toBeGreaterThan(1000);
    const grama = b.malhas.find((m) => m.nome === 'grama')!;
    let cobertos = 0;
    for (let k = 0; k < grama.indices.length; k += 3) {
      if ([0, 1, 2].every((q) => emPisoDeMarco(grama.posicoes[grama.indices[k + q]! * 3]! + b.x0, grama.posicoes[grama.indices[k + q]! * 3 + 2]! + b.z0))) cobertos++;
    }
    expect(cobertos).toBe(0);
  });

  it('a matriz fica num bloco sem arquivo e mesmo assim aparece, de longe e de perto', () => {
    const [i, j] = [1, 0];
    expect(cidade.blocos.has(`${i}_${j}`)).toBe(false);
    expect(gerar(cidade, i, j).comercio.length).toBeGreaterThan(0);
    expect(detalharBloco(i, j, lado, vizinhos(i, j), cidade.relevo.altura).comercio.length).toBeGreaterThan(0);
  });

  it('o centro tem comércio, e a versão de perto tem mais do que a de longe', () => {
    const tri = (ps: { indices: { length: number } }[]) => ps.reduce((s, p) => s + p.indices.length / 3, 0);
    for (const k of cidade.indice.blocos) {
      const [i, j] = k.split('_').map(Number) as [number, number];
      let antes = performance.now();
      const longe = gerar(cidade, i, j);
      const ms = performance.now() - antes;
      antes = performance.now();
      const perto = detalharBloco(i, j, lado, vizinhos(i, j), cidade.relevo.altura);
      console.log(k, `longe ${ms.toFixed(0)} ms, ${tri(longe.comercio)} triângulos em ${longe.comercio.length} peças; perto ${(performance.now() - antes).toFixed(0)} ms, ${tri(perto.comercio)} triângulos em ${perto.comercio.length} peças; casas ${tri(perto.malhas)} em ${perto.malhas.length}`);
      expect(tri(longe.comercio)).toBeGreaterThan(0);
      expect(tri(perto.comercio)).toBeGreaterThan(tri(longe.comercio));
    }
  });

  it('calçada de rua não passa por cima do piso de um ponto conhecido', () => {
    let [dentro, total] = [0, 0];
    for (const b of cidade.blocos.values()) for (const v of b.vias) for (const e of v.estacoes) for (const lado of [1, -1]) {
      const largura = v.calcada[lado > 0 ? 0 : 1];
      if (largura <= 0) continue;
      total++;
      const d = lado * (v.g + largura / 2);
      if (emPisoDeMarco(e.x + Math.cos(e.rumo) * d, e.z - Math.sin(e.rumo) * d)) dentro++;
    }
    console.log(`calçada dentro de piso: ${dentro} de ${total} estações`);
    expect(dentro / total).toBeLessThan(0.05);
  });
});
