import { describe, expect, it } from 'vitest';
import type { Estacao, PecaVia, Predio } from '../src/real/formato';
import { Tecelao } from '../src/real/malha';
import { PISOS, donosDaCalcada } from '../src/real/pisos-calcada';
import { tecerVia } from '../src/real/vias';

/** Uma rua reta para +Z, com a esquerda em +X. */
function rua(comprimento: number, desde = 0): PecaVia {
  const estacoes: Estacao[] = [];
  for (let s = 0; s <= comprimento; s += 4) estacoes.push({ x: 0, y: 0, z: desde + s, rumo: 0, s: desde + s });
  return { tipo: 'rua', g: 3.6, calcada: [2, 2], maoUnica: false, faixas: 2, piso: 'asfalto', nome: 'Rua A', trecho: 5, estacoes, rebaixos: [], livres: [], defeitos: [], pontas: [{ cruzamento: false, faixaPedestre: false, linhaPare: false, cede: false }, { cruzamento: false, faixaPedestre: false, linhaPare: false, cede: false }] };
}
const casa = (z: number, semente: number, x = 8): Predio => ({ contorno: [[x, z + 10], [x, z], [x + 9, z], [x + 9, z + 10]], frente: 0, yFrente: 0, uso: 'casa', andares: 1, semente, porRegra: false });

describe('piso da calçada por lote', () => {
  const casas = [casa(0, 11), casa(11, 22), casa(23, 33), casa(11, 44, 18)];

  it('cobre a peça inteira, sem falha nem sobra, dos dois lados', () => {
    for (const lado of [1, -1] as const) {
      const d = donosDaCalcada(rua(48), lado, casas);
      expect(d[0]!.s0).toBe(0);
      expect(d.at(-1)!.s1).toBe(48);
      d.forEach((q, k) => {
        expect(q.s1).toBeGreaterThan(q.s0);
        if (k) expect(q.s0).toBe(d[k - 1]!.s1);
        expect(PISOS[q.piso]).toBeDefined();
      });
    }
  });

  it('troca na divisa entre duas casas, e quem está atrás de outra não conta', () => {
    const d = donosDaCalcada(rua(48), 1, casas);
    expect(d[0]!.s1).toBeCloseTo(10.5);
    expect(d[1]!.s1).toBeCloseTo(22);
  });

  it('o lote cortado pela ponta da peça tem o mesmo dono na peça seguinte', () => {
    const [a, b] = [donosDaCalcada(rua(28), 1, casas), donosDaCalcada(rua(28, 28), 1, casas)];
    expect(a.at(-1)!.semente).toBe(b[0]!.semente);
  });

  it('todo ponto da calçada leva o piso e a distância até o muro', () => {
    const t = new Tecelao();
    tecerVia(t, rua(48), casas);
    const m = t.malhas().find((q) => q.nome === 'calcada')!;
    expect(m.cores!.length).toBe(m.posicoes.length);
    for (let k = 0; k < m.posicoes.length; k += 3) expect(m.cores![k + 2]!).toBeCloseTo(3.6 + 2 - Math.abs(m.posicoes[k]!), 4);
  });
});
