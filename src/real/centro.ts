/** Até onde vai o centro da cidade, em metros a partir do meio do mapa. */
export const CENTRO = 700;

/** O miolo comercial, em volta da praça: ali quase não há terreno parado. */
export const MIOLO = 420;

/** Aqui a construção encosta na calçada e a rua é de comércio; daí para fora é bairro. */
export const noCentro = (x: number, z: number): boolean => Math.hypot(x, z) < CENTRO;
