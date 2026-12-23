/** De que altura procurar o chão de um lugar: logo acima dele ou, sem saber o andar, de cima de tudo. */
export const topo = (p: { y?: number }): number => (p.y === undefined ? 600 : p.y + 1);
