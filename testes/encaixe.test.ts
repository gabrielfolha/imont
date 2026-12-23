import { describe, expect, it } from 'vitest';
import { encaixeDoRestaurante } from '../src/lugares/encaixeRestaurante';
import { type IdMapa, mapaDe } from '../src/lugares/mapas';
import { CORTE, PITANGUEIRA } from '../src/lugares/pitangueira';
import { LOTE } from '../src/lugares/restaurante/medidas';
import type { MalhaFaixa } from '../src/mapa/malha';

const MEIA = CORTE.meiaLargura + CORTE.calcada;

/** Alturas da malha neste ponto: uma por triângulo que passa por ele. */
function alturasDaMalha(malhas: readonly MalhaFaixa[], x: number, z: number): number[] {
  const ys: number[] = [];
  for (const { posicoes: p, indices } of malhas) {
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3];
      const [ax, az, bx, bz, cx, cz] = [p[a]!, p[a + 2]!, p[b]!, p[b + 2]!, p[c]!, p[c + 2]!];
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < 1e-9) continue;
      const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area;
      const v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      ys.push(u * p[a + 1]! + v * p[b + 1]! + (1 - u - v) * p[c + 1]!);
    }
  }
  return ys;
}

describe.each(['jabuticabas', 'restaurante'] as IdMapa[])('o chão de %s', (id) => {
  const mapa = mapaDe(id);
  it('é o mesmo na malha dos pneus e na conta de altura, sem buraco no meio', () => {
    const malhas = mapa.malhas();
    const { x0, x1, z0, z1 } = mapa.limites;
    const erros: string[] = [];
    for (let x = x0 + 0.37; x < x1; x += 1.13) for (let z = z0 + 0.29; z < z1; z += 1.07) {
      // os terrenos dos vizinhos do restaurante ficam atrás do muro: vale a rua e o lote
      if (id === 'restaurante' && (z < PITANGUEIRA.z - MEIA || (z > 0 && (x < LOTE.x0 || x > LOTE.x1)))) continue;
      const y = mapa.altura(x, z);
      const ys = alturasDaMalha(malhas, x, z);
      // 3 cm: onde a guia rebaixada encontra o degrau da calçada, a malha liga em reta o que a conta faz em curva
      if (!ys.some((v) => Math.abs(v - y) < 0.03)) erros.push(`${x.toFixed(2)}, ${z.toFixed(2)}: conta ${y.toFixed(3)}, malha ${ys.map((v) => v.toFixed(3)).join(' ') || 'nada'}`);
    }
    expect(erros).toEqual([]);
  });
});

describe('o restaurante como peça de encaixe', () => {
  const mapa = mapaDe('restaurante');
  const { bocas, borda, contorno } = encaixeDoRestaurante();

  it('a beirada que ele informa é a altura do chão de verdade', () => {
    const malhas = mapa.malhas();
    const dentro = (x: number, z: number) => contorno.reduce((d, [x0, z0], i) => {
      const [x1, z1] = contorno[(i + 1) % contorno.length]!;
      return z0 > z !== z1 > z && x < x0 + ((z - z0) * (x1 - x0)) / (z1 - z0) ? !d : d;
    }, false);
    const erros = borda.flatMap(([x, y, z]) => {
      const perto = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [x + a! * 0.02, z + b! * 0.02] as const).filter((p) => dentro(...p));
      const ys = perto.flatMap((p) => alturasDaMalha(malhas, ...p));
      return ys.some((v) => Math.abs(v - y) < 0.05) ? [] : [`${x.toFixed(2)}, ${z.toFixed(2)}: conta ${y.toFixed(3)}, malha ${ys.map((v) => v.toFixed(3)).join(' ') || 'nada'}`];
    });
    expect(erros).toEqual([]);
    expect(borda.length).toBeGreaterThan(200);
  });

  it('cada boca está no meio da rua, na altura dela, olhando para fora', () => {
    expect(bocas).toHaveLength(2);
    for (const b of bocas) {
      const dentro = [b.x - Math.sin(b.rumo) * 0.05, b.z - Math.cos(b.rumo) * 0.05] as const;
      expect(mapa.rodavel(...dentro)).toBe(true);
      // o meio da pista é uns centímetros mais alto que a beira, para a água correr
      expect(Math.abs(mapa.altura(...dentro) - b.y)).toBeLessThan(0.08);
      expect(b.larguraTotal).toBeGreaterThan(b.pista);
    }
  });
});
