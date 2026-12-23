// Onde fica a cidade e como o mapa vira metros do jogo.
// Convenção: metros, Y para cima, LESTE = +X e NORTE = -Z (visto de cima com o norte para o alto, +Z desce a tela).
// Bate com o resto do jogo: rumo 0 olha para +Z (sul) e rumo positivo vira para +X (leste), a esquerda de quem dirige.

/** Caixa das fontes, em graus. */
export const CAIXA = { sul: -26.275, oeste: -52.715, norte: -26.18, leste: -52.63 };
/** Origem do jogo: o meio do centro comercial, em número redondo. */
export const ORIGEM = { lat: -26.227, lon: -52.673 };
/** Lado de cada bloco gravado, em metros. */
export const LADO = 200;

const RAIO = 6371008.8;
const KZ = (RAIO * Math.PI) / 180;
const KX = KZ * Math.cos((ORIGEM.lat * Math.PI) / 180);

/** Graus para metros do jogo. Em 10 km o erro desta conta plana fica abaixo de 1 m. */
export const projetar = (lat, lon) => [(lon - ORIGEM.lon) * KX, -(lat - ORIGEM.lat) * KZ];
export const grausDe = (x, z) => [ORIGEM.lat - z / KZ, ORIGEM.lon + x / KX];
