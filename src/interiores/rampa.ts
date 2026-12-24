// O quintal costuma ficar mais baixo que a calçada bem na linha do portão, e quem entrou não subia mais.
// Com o portão aberto, uma rampa de concreto do lado de baixo vence o degrau.
import type { V3 } from '../fisica/matematica';

/** Linha do portão, vista de cima: o meio, para onde ela corre e metade da largura. */
export interface Linha {
  x: number;
  z: number;
  dx: number;
  dz: number;
  meio: number;
}

/** Degrau (m) que o pé vence sem ajuda, e até que distância da linha se procura um. */
const [DE_UM_PASSO, PROCURA] = [0.28, 0.6];
/** Quanto a rampa avança para cada metro de altura, e o menor e o maior comprimento dela, em metros. */
const [CAIMENTO, CURTA, COMPRIDA] = [3, 0.7, 1.6];
const FATIAS = 4;

export interface Rampa {
  /** Faixas de cima, da beira ao pé, e o que se vê dos dois lados. Cada face com a frente para fora. */
  faces: V3[][];
  altura: number;
}

/** Nulo quando dá para passar a pé. `altura` é o chão num ponto do mapa. */
export function rampaDoPortao(l: Linha, altura: (x: number, z: number) => number | null): Rampa | null {
  // `s` corre ao longo da linha; `t`, através dela
  const chao = (s: number, t: number): number | null => altura(l.x + l.dx * s + l.dz * t, l.z + l.dz * s - l.dx * t);
  let maior = { salto: 0, t: 0 };
  for (let t = -PROCURA; t < PROCURA; t += 0.05) {
    const [a, b] = [chao(0, t), chao(0, t + 0.05)];
    if (a !== null && b !== null && Math.abs(b - a) > Math.abs(maior.salto)) maior = { salto: b - a, t };
  }
  const altura0 = Math.abs(maior.salto);
  if (altura0 < DE_UM_PASSO) return null;
  // sobe com `t` crescendo: o lado de baixo é o de `t` menor
  const lado = maior.salto > 0 ? -1 : 1;
  const beira = maior.salto > 0 ? maior.t + 0.05 : maior.t;
  const fim = beira + lado * Math.min(COMPRIDA, Math.max(CURTA, altura0 * CAIMENTO));
  const larga = l.meio - 0.06;
  const noMapa = (s: number, t: number, y: number): V3 => [l.x + l.dx * s + l.dz * t, y, l.z + l.dz * s - l.dx * t];
  const topo = chao(0, beira)!;
  const perfis = Array.from({ length: FATIAS + 1 }, (_, k) => {
    const s = larga * ((2 * k) / FATIAS - 1);
    const alto = chao(s, beira) ?? topo;
    const pe = Math.min(alto, chao(s, fim) ?? topo - altura0);
    const meio = (alto + pe) / 2;
    return { s, alto, meio: Math.max(meio, Math.min(alto, (chao(s, (beira + fim) / 2) ?? meio) + 0.01)), pe: pe + 0.01 };
  });
  const faces: V3[][] = [];
  const virada = (f: V3[]): V3[] => (lado > 0 ? f : f.reverse());
  const centro = (beira + fim) / 2;
  for (let k = 0; k < FATIAS; k++) {
    const [p, q] = [perfis[k]!, perfis[k + 1]!];
    faces.push(virada([noMapa(p.s, beira, p.alto), noMapa(q.s, beira, q.alto), noMapa(q.s, centro, q.meio), noMapa(p.s, centro, p.meio)]));
    faces.push(virada([noMapa(p.s, centro, p.meio), noMapa(q.s, centro, q.meio), noMapa(q.s, fim, q.pe), noMapa(p.s, fim, p.pe)]));
  }
  for (const [p, sinal] of [[perfis[0]!, 1], [perfis[FATIAS]!, -1]] as const) {
    const f = [noMapa(p.s, beira, p.alto), noMapa(p.s, centro, p.meio), noMapa(p.s, fim, p.pe), noMapa(p.s, fim, p.pe - 0.3), noMapa(p.s, beira, p.pe - 0.3)];
    faces.push(sinal * lado > 0 ? f : f.reverse());
  }
  return { faces, altura: altura0 };
}

/** As faces em triângulos, para a física. */
export function deFaces(faces: readonly V3[][]): { posicoes: Float32Array; indices: Uint32Array } {
  const [p, i]: [number[], number[]] = [[], []];
  for (const f of faces) {
    const n = p.length / 3;
    p.push(...f.flat());
    for (let k = 1; k + 1 < f.length; k++) i.push(n, n + k, n + k + 1);
  }
  return { posicoes: Float32Array.from(p), indices: Uint32Array.from(i) };
}
