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
  // A guia rebaixada tem de caber inteira nas peças desta rua que são DESTE bloco: a peça seguinte, quando é do bloco
  // vizinho, não fica sabendo dela, e na ponta entre as duas a guia de uma ficaria alta e a da outra baixa (um degrau
  // de 10 cm na emenda). Então a entrada escorrega ao longo da rua até caber, com a rampa e uma folga; onde a ponta dá
  // num cruzamento não há vizinha, e não precisa de folga.
  // A rua da frente do lote pode ser peça do bloco vizinho: daqui só se vê a rua mais perto DESTE bloco, que então é
  // outra, a dezenas de metros, e a entrada ia parar na ponta dela. Sem a rua da frente à mão, não se rebaixa nada.
  if (menor > 12) return;
  const minhas = b.vias.filter((v) => v.trecho === trecho);
  if (minhas.length === 0) return;
  const primeira = minhas.reduce((m, v) => (v.estacoes[0]!.s < m.estacoes[0]!.s ? v : m));
  const ultima = minhas.reduce((m, v) => (v.estacoes.at(-1)!.s > m.estacoes.at(-1)!.s ? v : m));
  const folga = largura / 2 + 1.5;
  const [de, ate] = [primeira.estacoes[0]!.s + (primeira.pontas[0].cruzamento ? 0 : folga), ultima.estacoes.at(-1)!.s - (ultima.pontas[1].cruzamento ? 0 : folga)];
  if (ate < de) return;
  s = Math.min(ate, Math.max(de, s));
  // (pela mesma razão, a guia rebaixada antiga que encosta numa ponta de bloco fica: a vizinha também a tem)
  const daPonta = (r: { s: number; largura: number }) => (!primeira.pontas[0].cruzamento && r.s - r.largura / 2 - 1.5 < primeira.estacoes[0]!.s) || (!ultima.pontas[1].cruzamento && r.s + r.largura / 2 + 1.5 > ultima.estacoes.at(-1)!.s);
  for (const v of minhas) {
    const longe = (meio: number, meia: number) => meio + meia < v.estacoes[0]!.s || meio - meia > v.estacoes.at(-1)!.s;
    if (longe(s, largura / 2 + 1)) continue;
    v.rebaixos = [...v.rebaixos.filter((r) => r.lado !== lado || daPonta(r) || Math.abs(r.s - s) > (r.largura + largura) / 2 + 1), { s, largura, lado }];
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
