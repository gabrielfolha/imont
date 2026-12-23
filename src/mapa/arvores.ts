/** Tronco com até este raio, em metros, é de árvore nova: quebra com batida de carro. */
const RAIO_DE_NOVA = 0.09;

export interface MedidasArvore {
  nova: boolean;
  /** Raio e altura do tronco, em metros. */
  raio: number;
  tronco: number;
  /** Altura do meio da copa e raio dela. */
  copa: number;
  raioCopa: number;
}

/** Raio do tronco na altura do para-choque. `porte` 1 é o tamanho comum da idade. */
export const raioDoTronco = (porte: number, nova = false): number => (nova ? 0.055 : 0.14) * porte;

/** A árvore inteira a partir do tronco: o desenho, a física e o jeito de cair leem daqui. */
export function medidasDaArvore(raio: number): MedidasArvore {
  const nova = raio <= RAIO_DE_NOVA;
  const e = raio / raioDoTronco(1, nova);
  return nova ? { nova, raio, tronco: 2.3 * e, copa: 2.75 * e, raioCopa: 0.95 * e } : { nova, raio, tronco: 2.7 * e, copa: 4.15 * e, raioCopa: 1.75 * e };
}
