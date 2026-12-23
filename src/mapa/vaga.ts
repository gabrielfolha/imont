/** Lugar e direção no chão. `rumo` 0 olha para +Z e positivo vira para +X, que é a esquerda de quem dirige. */
export interface Pose {
  x: number;
  z: number;
  rumo: number;
  /** Altura do piso, onde há mais de um andar; sem ela, vale o térreo. */
  y?: number;
}

/** Retângulo no chão, em qualquer ângulo. O centro é (x, z) e `rumo` é para onde o carro fica olhando. */
export interface Vaga extends Pose {
  largura: number;
  comprimento: number;
}

/** Um ponto do chão visto por quem está na pose: metros à frente e à esquerda. */
export function visto(p: Pose, x: number, z: number): { frente: number; esquerda: number } {
  const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
  const [dx, dz] = [x - p.x, z - p.z];
  return { frente: dx * s + dz * c, esquerda: dx * c - dz * s };
}

/** O inverso: de "tanto à frente e à esquerda" para o mapa. */
export function noMapa(p: Pose, frente: number, esquerda: number): [x: number, z: number] {
  const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
  return [p.x + frente * s + esquerda * c, p.z + frente * c - esquerda * s];
}

/** Cantos na ordem frente esquerda, frente direita, trás direita, trás esquerda. */
export function cantos(v: Vaga): [x: number, z: number][] {
  const [f, l] = [v.comprimento / 2, v.largura / 2];
  return [noMapa(v, f, l), noMapa(v, f, -l), noMapa(v, -f, -l), noMapa(v, -f, l)];
}

/** Caixa alinhada ao mapa que envolve a vaga. */
export function limites(v: Vaga): { x0: number; x1: number; z0: number; z1: number } {
  const c = cantos(v);
  const [xs, zs] = [c.map((p) => p[0]), c.map((p) => p[1])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** Vaga de lados alinhados ao mapa, dada pelas bordas. */
export function entreLinhas(x0: number, x1: number, z0: number, z1: number, rumo = 0): Vaga {
  const deitada = Math.abs(Math.sin(rumo)) > 0.7;
  const [dx, dz] = [x1 - x0, z1 - z0];
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, rumo, largura: deitada ? dz : dx, comprimento: deitada ? dx : dz };
}

/** Diferença entre dois rumos, de -180° a 180°, em radianos. */
export const difRumo = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
