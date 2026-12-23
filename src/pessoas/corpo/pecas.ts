/** As peças abertas do mapa de pregas: uma faixa da textura para cada uma. */
export const PECAS = ['manga', 'camisa', 'camiseta', 'calca', 'jeans', 'colete', 'saia', 'pele', 'fios', 'cachos', 'moletom'] as const;
export type Peca = (typeof PECAS)[number];

export const LARGO = 512;
export const ALTO = 256;

/** Tamanho de cada peça aberta, em metros: volta e comprimento. */
export const TAMANHO: Record<Peca, readonly [number, number]> = {
  manga: [0.36, 0.545], camisa: [1.04, 0.55], camiseta: [1.06, 0.55], calca: [0.47, 0.93], jeans: [0.45, 0.93], colete: [1.04, 0.55], saia: [1.15, 0.5],
  pele: [0.52, 0.27], fios: [0.16, 0.35], cachos: [0.2, 0.1], moletom: [1.1, 0.55],
};

/** Lugar de `v` (0 a 1 na peça) na textura inteira, longe da faixa vizinha. */
export const naFaixa = (p: Peca, v: number): number => (PECAS.indexOf(p) + Math.min(0.99, Math.max(0.01, v))) / PECAS.length;

/** Uma peça em construção: relevo em metros, tom (1 é o da cor) e a máscara da segunda cor. */
export interface Folha {
  h: Float32Array;
  tom: Float32Array;
  mascara: Float32Array;
}
