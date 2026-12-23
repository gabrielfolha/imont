/** Confere a forma da física de um carro com a malha dele. */
import type { FichaCarro } from '../../src/carros';
import { cascos } from '../../src/fisica/forma';
import { type P2, type P3, ateContorno, casco, fatia } from './geometria';
import { Vistas } from './malha';

export type Regiao = 'frente' | 'traseira' | 'lados' | 'cantos';
export interface Desvio {
  /** Metros: positivo é forma que passa do que se vê, negativo é lataria para fora da forma. */
  quanto: number;
  onde: P2;
}

/** A quantos metros da ponta e do lado ainda é canto. */
const CANTO = 0.45;

function regiaoDe(f: FichaCarro, [x, z]: P2): Regiao {
  const naPonta = Math.abs(z) > Math.min(f.entreEixos / 2 + f.balancoDianteiro, f.comprimento - f.entreEixos / 2 - f.balancoDianteiro) - CANTO;
  if (!naPonta) return 'lados';
  return Math.abs(x) > f.largura / 2 - CANTO ? 'cantos' : z > 0 ? 'frente' : 'traseira';
}

/**
 * O pior de cada região, entre duas alturas, visto de cima: é o que encosta numa parede ou noutro carro.
 * Fresta de menos de 10 cm conta como cheia para saber se a forma passa do que se vê, e não para saber se falta forma.
 */
export function desvios(vistas: Vistas, f: FichaCarro, y0 = 0.2, y1 = 1): Record<Regiao, Desvio> {
  const forma = cascos(f).map((c) => fatia(casco(c as P3[]), y0, y1)).filter((c) => c.length > 2);
  const pior = Object.fromEntries((['frente', 'traseira', 'lados', 'cantos'] as const).map((r) => [r, { quanto: 0, onde: [0, 0] }])) as unknown as Record<Regiao, Desvio>;
  const ver = (pontos: readonly P2[], lado: 1 | -1) => {
    for (const onde of pontos) {
      const quanto = -Math.min(...forma.map((c) => ateContorno(c, ...onde)));
      const r = regiaoDe(f, onde);
      if (quanto * lado > Math.abs(pior[r].quanto)) pior[r] = { quanto, onde };
    }
  };
  ver(vistas.silhueta(y0, y1), 1);
  ver(vistas.vistas.flatMap((_, k) => Array.from(vistas.coluna(k, y0, y1), (a, i): P2 | null => (a > -Infinity ? Vistas.ponto(k, i, a) : null)).filter((p) => p !== null)), -1);
  return pior;
}
