/** Ponto na frente da câmera: x para a direita dela, y para cima, z para longe. */
type NaCamera = readonly [x: number, y: number, z: number];

/**
 * A lente da câmera de ré: grande-angular que entorta as beiradas, como nos carros (projeção estereográfica). A placa
 * desenha a rua com a perspectiva comum, bem aberta, e uma malha põe cada pedaço no lugar que esta lente daria a ele.
 * Na imagem, x e y vão de -1 a 1, com o lado esquerdo do carro à esquerda, como num espelho.
 */
export const LENTE = {
  /** Do meio à beira da imagem, na lente: 62 graus para cada lado e 46 para cima e para baixo. */
  x: 2 * Math.tan((62 * Math.PI) / 360),
  /** Largura por altura. */
  proporcao: 1.4,
} as const;

const [MX, MY] = [LENTE.x, LENTE.x / LENTE.proporcao];

/** Quanto a perspectiva comum precisa abrir para chegar aos cantos da imagem: tangentes da metade do ângulo. */
export const ABERTURA = (() => {
  const canto = 1 - (MX * MX + MY * MY) / 4;
  return { x: MX / canto, y: MY / canto };
})();

/** Onde este ponto aparece na imagem. */
export function naImagem([x, y, z]: NaCamera): [x: number, y: number] {
  const k = 2 / (Math.hypot(x, y, z) + z);
  return [(-x * k) / MX, (y * k) / MY];
}

/** De onde tirar, no desenho de perspectiva comum (0 a 1), a cor deste ponto da imagem. */
export function noDesenho(x: number, y: number): [u: number, v: number] {
  const [a, b] = [-x * MX, y * MY];
  const c = 1 - (a * a + b * b) / 4;
  return [(a / c / ABERTURA.x + 1) / 2, (b / c / ABERTURA.y + 1) / 2];
}

/** Ângulo (radianos) abaixo do eixo da câmera de um ponto a esta altura da imagem, no meio dela. */
export const anguloEm = (y: number): number => 2 * Math.atan((y * MY) / 2);
