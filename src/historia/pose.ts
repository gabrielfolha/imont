/** Um lugar no chão e para onde se olha. A altura só precisa vir onde há mais de um andar. */
export interface Pose {
  x: number;
  z: number;
  rumo: number;
  y?: number;
}

/** De que altura procurar o chão dali: logo acima dele ou, sem saber o andar, de cima de tudo. */
export const topo = (p: { y?: number }): number => (p.y === undefined ? 600 : p.y + 1);
