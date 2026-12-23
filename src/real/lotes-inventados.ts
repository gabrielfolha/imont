import type { Bloco, Predio } from './formato';
import { ESCOLHIDOS } from './lotes-escolhidos';

export interface Inventado {
  uso: 'posto' | 'mercado';
  /** O bloco e o meio da frente do lote. */
  i: number;
  j: number;
  x: number;
  z: number;
}

/*
 * O posto e o mercado da história são inventados, para não pôr ninguém de verdade no papel. Cada um ocupa um lote vago
 * que a cidade completou por regra, plano e de frente larga. Se um dia o mapa trouxer um lugar do mesmo tipo neste
 * bloco, vale o do mapa.
 */
export const INVENTADOS = ESCOLHIDOS;
const ATE = 45;
/** Menor que isto (m) não cabe a cobertura do posto com uma ilha, nem o mercado com as vagas. */
export const MINIMO = 14;
const ENTRADA = 9;

export const area = (c: Predio['contorno']): number => Math.abs(c.reduce((s, [x, z], i) => { const [a, b] = c[(i + 1) % c.length]!; return s + x * b - a * z; }, 0)) / 2;

export function frenteDe({ contorno, frente }: Predio): { x: number; z: number; largura: number } {
  const [a, b] = [contorno[frente]!, contorno[(frente + 1) % contorno.length]!];
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, largura: Math.hypot(b[0] - a[0], b[1] - a[1]) };
}

/** Rebaixa a guia em frente a (x, z), em todas as peças da rua em que a entrada cai. */
function rebaixar(b: Bloco, x: number, z: number, largura: number): void {
  let [menor, trecho, s, lado]: [number, number, number, 1 | -1] = [Infinity, -1, 0, 1];
  for (const v of b.vias) {
    for (let k = 1; k < v.estacoes.length; k++) {
      const [p, q] = [v.estacoes[k - 1]!, v.estacoes[k]!];
      const [dx, dz] = [q.x - p.x, q.z - p.z];
      const f = Math.min(1, Math.max(0, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1)));
      const [ex, ez] = [x - p.x - dx * f, z - p.z - dz * f];
      const d = Math.hypot(ex, ez);
      if (d < menor) [menor, trecho, s, lado] = [d, v.trecho, p.s + (q.s - p.s) * f, ex * dz - ez * dx >= 0 ? 1 : -1];
    }
  }
  for (const v of b.vias) {
    const longe = (de: number, meia: number) => de + meia < v.estacoes[0]!.s || de - meia > v.estacoes.at(-1)!.s;
    if (v.trecho !== trecho || longe(s, largura / 2 + 1)) continue;
    v.rebaixos = [...v.rebaixos.filter((r) => r.lado !== lado || Math.abs(r.s - s) > (r.largura + largura) / 2 + 1), { s, largura, lado }];
  }
}

/** O bloco com o lugar inventado no lote. Nos outros blocos não mexe em nada. */
export function comInventados(b: Bloco, inventados: readonly Inventado[] = INVENTADOS): Bloco {
  const novo = inventados.find((v) => v.i === b.i && v.j === b.j);
  if (!novo || b.predios.some((p) => p.uso === novo.uso)) return b;
  let [lote, menor]: [Predio | null, number] = [null, ATE];
  for (const p of b.predios) {
    if (!p.porRegra) continue;
    const { x, z, largura } = frenteDe(p);
    const d = Math.hypot(x - novo.x, z - novo.z);
    if (d < menor && largura >= MINIMO && area(p.contorno) / largura >= MINIMO) [lote, menor] = [p, d];
  }
  if (!lote) return b;
  Object.assign(lote, { uso: novo.uso, andares: 1 } satisfies Partial<Predio>);
  const { x, z, largura } = frenteDe(lote);
  rebaixar(b, x, z, Math.min(ENTRADA, largura - 3));
  return b;
}
