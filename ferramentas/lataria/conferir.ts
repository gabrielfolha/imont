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

/** A direção do lado deste contorno mais perto do ponto. */
export function saida(c: readonly P2[], [x, z]: P2): number {
  let [m, rumo] = [-Infinity, 0];
  c.forEach(([ax, az], i) => {
    const [dx, dz] = [c[(i + 1) % c.length]![0] - ax, c[(i + 1) % c.length]![1] - az];
    const d = ((x - ax) * dz - (z - az) * dx) / (Math.hypot(dx, dz) || 1);
    if (d > m) [m, rumo] = [d, Math.atan2(dz, -dx)];
  });
  return rumo;
}

/**
 * O pior de cada região, entre duas alturas, visto de cima: é o que encosta numa parede ou noutro carro.
 * Fresta de menos de 12 cm conta como cheia para saber se a forma passa do que se vê, e não para saber se falta forma.
 * O que está atrás de outra peça, como o para-choque atrás da placa, não conta como forma que passa.
 */
export function desvios(vistas: Vistas, f: FichaCarro, y0 = 0.2, y1 = 1): Record<Regiao, Desvio> {
  const forma = cascos(f).map((c) => fatia(casco(c as P3[]), y0, y1)).filter((c) => c.length > 2);
  const pior = Object.fromEntries((['frente', 'traseira', 'lados', 'cantos'] as const).map((r) => [r, { quanto: 0, onde: [0, 0] }])) as unknown as Record<Regiao, Desvio>;
  const colunas = vistas.vistas.map((_, k) => vistas.coluna(k, y0, y1));
  const ver = (pontos: readonly P2[], lado: 1 | -1) => {
    for (const onde of pontos) {
      const ate = forma.map((c) => ateContorno(c, ...onde));
      const quanto = -Math.min(...ate);
      const r = regiaoDe(f, onde);
      if (quanto * lado <= Math.abs(pior[r].quanto)) continue;
      if (lado > 0) {
        const k = (Math.round(saida(forma[ate.indexOf(-quanto)]!, onde) / Vistas.rumo(1)) + colunas.length) % colunas.length;
        const [i, avanco] = Vistas.casa(k, onde);
        if (colunas[k]![i]! > avanco + quanto / 2) continue;
      }
      pior[r] = { quanto, onde };
    }
  };
  ver(vistas.silhueta(y0, y1), 1);
  ver(colunas.flatMap((c, k) => Array.from(c, (a, i): P2 | null => (a > -Infinity ? Vistas.ponto(k, i, a) : null)).filter((p) => p !== null)), -1);
  return pior;
}
