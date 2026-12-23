type Ponto = readonly [x: number, y: number];

/** Grossura dos traços de pé e deitados, em partes da largura e da altura da letra. */
const [T, D] = [0.25, 0.14];
/** Largura de cada letra e vão entre elas, em partes da palavra. */
const [LETRA, VAO] = [0.2, 0.2 / 3];

/** Um traço reto: de x0 a x1 e de y0 a y1. */
const reto = (x0: number, x1: number, y0: number, y1: number): Ponto[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

const P = [reto(0, T, 0, 1), reto(T, 1, 1 - D, 1), reto(1 - T, 1, 0.42 + D, 1 - D), reto(T, 1, 0.42, 0.42 + D)];
const A = [reto(0, 1, 1 - D, 1), reto(0, T, 0, 1 - D), reto(1 - T, 1, 0, 1 - D), reto(T, 1 - T, 0.4, 0.4 + D)];
const R: Ponto[][] = [...P, [[1 - T * 1.2, 0], [1, 0], [0.36 + T * 1.2, 0.42], [0.36, 0.42]]];
const E = [reto(0, T, 0, 1), reto(T, 1, 1 - D, 1), reto(T, 0.86, 0.42, 0.42 + D), reto(T, 1, 0, D)];

/** PARE em traços de quatro pontas que não se cobrem. A palavra vai de -0,5 a 0,5 na largura e de 0 (o pé) a 1 na altura. */
export const PARE: readonly (readonly Ponto[])[] = [P, A, R, E].flatMap((letra, k) =>
  letra.map((traco) => traco.map(([x, y]): Ponto => [k * (LETRA + VAO) + x * LETRA - 0.5, y])));
