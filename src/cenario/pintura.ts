import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

export interface Amostra {
  /** Cor em 0..1 (sRGB). */
  cor: [number, number, number];
  altura: number;
  /** Aspereza em 0..1. */
  aspereza: number;
}

export interface Trio {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
}

const preparar = (t: Texture, cor: boolean): Texture => {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 12;
  if (cor) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

/**
 * Pinta um ladrilho que se repete, ponto a ponto: cor, relevo (vira mapa de normais) e aspereza.
 * `relevo` é a altura máxima dividida pelo lado do ladrilho.
 */
export function pintarLadrilho(lado: number, relevo: number, amostra: (u: number, v: number) => Amostra): Trio {
  const cor = new Uint8Array(lado * lado * 4);
  const asp = new Uint8Array(lado * lado * 4);
  const nor = new Uint8Array(lado * lado * 4);
  const alt = new Float32Array(lado * lado);
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const i = y * lado + x;
      const a = amostra((x + 0.5) / lado, (y + 0.5) / lado);
      alt[i] = a.altura;
      for (let k = 0; k < 3; k++) cor[i * 4 + k] = Math.max(0, Math.min(255, a.cor[k]! * 255));
      asp[i * 4 + 1] = Math.max(0, Math.min(255, a.aspereza * 255));
      cor[i * 4 + 3] = asp[i * 4 + 3] = 255;
    }
  }
  const escala = relevo * lado * 0.5;
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const h = (dx: number, dy: number) => alt[((y + dy + lado) % lado) * lado + ((x + dx + lado) % lado)]!;
      const nx = (h(-1, 0) - h(1, 0)) * escala;
      const ny = (h(0, -1) - h(0, 1)) * escala;
      const n = Math.hypot(nx, ny, 1);
      const i = (y * lado + x) * 4;
      nor[i] = (nx / n) * 127 + 128;
      nor[i + 1] = (ny / n) * 127 + 128;
      nor[i + 2] = (1 / n) * 127 + 128;
      nor[i + 3] = 255;
    }
  }
  const tex = (d: Uint8Array<ArrayBuffer>, c: boolean) => preparar(new DataTexture(d, lado, lado, RGBAFormat), c);
  return { map: tex(cor, true), normalMap: tex(nor, false), roughnessMap: tex(asp, false) };
}

/** Textura desenhada com o canvas 2D (letras, folhas, janelas). */
export function desenhar(l: number, a: number, pintar: (c: CanvasRenderingContext2D) => void, repetir = false): Texture {
  const tela = document.createElement('canvas');
  tela.width = l;
  tela.height = a;
  pintar(tela.getContext('2d')!);
  const t = new CanvasTexture(tela);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repetir) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
