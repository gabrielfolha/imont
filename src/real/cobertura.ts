/*
 * O que cobre o chão fora das ruas e dos lotes: capão de mata, pasto, lavoura e terra vermelha, por regra e sempre igual
 * no mesmo ponto. O terreno de perto, o de longe e as árvores perguntam aqui, por isso o morro não muda quando se chega nele.
 * Este arquivo não importa nada: o preparo (ferramentas/cidade/horizonte.mjs) lê ele direto para pintar o mapa de longe.
 */

export type Cobertura = 'mata' | 'pasto' | 'verde' | 'palha' | 'terra';

/** De 0 a 1, sempre o mesmo para os mesmos inteiros. */
export function sorte(a: number, b: number, c = 0): number {
  let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const suave = (t: number) => t * t * (3 - 2 * t);

/** Ruído de valor, de 0 a 1. */
export function onda(x: number, z: number): number {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [suave(x - i), suave(z - j)];
  return (sorte(i, j) * (1 - fx) + sorte(i + 1, j) * fx) * (1 - fz) + (sorte(i, j + 1) * (1 - fx) + sorte(i + 1, j + 1) * fx) * fz;
}

/** Tamanho médio de um talhão, em metros. */
const [TALHAO_U, TALHAO_V] = [330, 210];

/** `inclinacao` é quanto o morro sobe por metro. */
export function cobertura(x: number, z: number, inclinacao: number): Cobertura {
  // capão de mata no que é fundo ou em pé demais para o trator
  const capao = onda(x / 330 + 50, z / 330 + 50) * 0.64 + onda(x / 90 + 7, z / 90 + 31) * 0.36;
  if (capao + Math.max(0, inclinacao - 0.12) * 1.5 > 0.6) return 'mata';
  const [tx, tz] = [x + 170 * onda(x / 380, z / 380 + 9), z + 170 * onda(x / 350 + 21, z / 350)];
  const [u, v] = [(tx * 0.94 + tz * 0.34) / TALHAO_U, (tz * 0.94 - tx * 0.34) / TALHAO_V];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  // fila de árvores na divisa de alguns talhões
  if (Math.min((u - i) * TALHAO_U, (v - j) * TALHAO_V) < 7 && sorte(i, j, 5) < 0.4) return 'mata';
  const s = sorte(i, j, 1);
  return s < 0.46 ? 'pasto' : s < 0.76 ? 'verde' : s < 0.89 ? 'palha' : 'terra';
}

/** A cor de cada cobertura vista de longe. */
export const COR_DA_COBERTURA: Record<Cobertura, readonly [number, number, number]> = {
  mata: [48, 68, 38], pasto: [122, 138, 76], verde: [92, 122, 56], palha: [162, 150, 100], terra: [132, 78, 52],
};

/**
 * Terra vermelha à mostra dentro da cidade, de 0 a 1: lote vazio, corte de terreno e beira de rua onde a grama não fechou.
 * Quanto mais novo o bairro, mais dela. A passagem leva uns metros: é a grama que vai rareando.
 */
export function terraVermelha(x: number, z: number): number {
  const novo = Math.min(1, Math.hypot(x, z) / 3200);
  const mancha = onda(x / 21 + 300, z / 21 + 300) * 0.66 + onda(x / 5.5, z / 5.5) * 0.34;
  return Math.min(1, Math.max(0, (mancha - 0.655 + novo * 0.15) / 0.14));
}
