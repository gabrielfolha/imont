import { CanvasTexture, DoubleSide, type Material, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Materiais } from '../cenario/materiais';
import type { NomeMalha } from './malha';
import { sorteio } from './predios';

/** Metros por repetição da textura de cada material; 0 é textura que já vem na medida (0 a 1). */
export const LADRILHO: Record<NomeMalha, number> = {
  asfalto: 4, paralelepipedo: 2, bloquete: 1.6, terra: 3, sarjeta: 2, guia: 2, calcada: 2.4, saia: 2, grama: 6,
  tintaBranca: 1.7, tintaAmarela: 1.7, remendo: 4, tampa: 0, parede: 0, telhado: 3, laje: 3, tronco: 0, copa: 0, poste: 0,
};

function pintar(lado: number, desenho: (c: CanvasRenderingContext2D) => void, cor = true): CanvasTexture {
  const tela = document.createElement('canvas');
  tela.width = tela.height = lado;
  desenho(tela.getContext('2d')!);
  const t = new CanvasTexture(tela);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  if (cor) t.colorSpace = SRGBColorSpace;
  return t;
}

/** Grão claro e escuro para o terreno: a cor vem do vértice, a textura só quebra o chapado. */
const grao = (semente: number, claro: number, contraste: number) => pintar(256, (c) => {
  const r = sorteio(semente);
  const img = c.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.round((claro + (r() - 0.5) * contraste) * 255);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  // tufos e manchas maiores
  for (let k = 0; k < 260; k++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.06})`;
    c.beginPath();
    c.ellipse(r() * 256, r() * 256, 2 + r() * 9, 2 + r() * 6, r() * 3, 0, Math.PI * 2);
    c.fill();
  }
});

/** Pedras em fiadas desencontradas: paralelepípedo e bloquete. */
const pedras = (semente: number, colunas: number, linhas: number, tom: number) => pintar(512, (c) => {
  const r = sorteio(semente);
  c.fillStyle = '#3d3b38';
  c.fillRect(0, 0, 512, 512);
  const [l, a] = [512 / colunas, 512 / linhas];
  for (let j = 0; j < linhas; j++) {
    for (let i = -1; i < colunas; i++) {
      const v = tom + (r() - 0.5) * 40;
      c.fillStyle = `rgb(${v + 6},${v + 2},${v - 4})`;
      c.fillRect((i + (j % 2) * 0.5) * l + 2, j * a + 2, l - 4, a - 4);
    }
  }
});

/** Um módulo de fachada de 3 m por 3 m: parede clara com uma janela. A tinta vem da cor do vértice. */
const fachada = () => pintar(256, (c) => {
  c.fillStyle = '#f4f2ee';
  c.fillRect(0, 0, 256, 256);
  // faixa de laje entre andares e uma sujeira leve embaixo
  c.fillStyle = 'rgba(0,0,0,0.07)';
  c.fillRect(0, 0, 256, 10);
  // janela com esquadria e peitoril
  c.fillStyle = '#b9b6ae';
  c.fillRect(70, 66, 116, 112);
  c.fillStyle = '#27323a';
  c.fillRect(76, 72, 104, 100);
  c.fillStyle = '#3d4d58';
  c.fillRect(76, 72, 50, 100);
  c.fillStyle = '#b9b6ae';
  c.fillRect(126, 72, 4, 100);
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.fillRect(66, 178, 124, 7);
});

/** Liga cada nome de malha ao material que desenha. Reaproveita as texturas da rua de bairro e acrescenta as da cidade. */
export function criarMateriaisReais(m: Materiais): Record<NomeMalha, Material> {
  const telhado = m.telha.clone();
  telhado.vertexColors = true;
  const copa = m.folhaVerde.clone();
  copa.vertexColors = true;
  copa.side = DoubleSide;
  // asfalto mais novo por cima do velho: só um tom abaixo, para não parecer sombra solta
  const remendo = m.asfalto.clone();
  remendo.color.set('#cfccc8');
  remendo.polygonOffset = true;
  remendo.polygonOffsetFactor = remendo.polygonOffsetUnits = -1;
  return {
    asfalto: m.asfalto,
    paralelepipedo: new MeshStandardMaterial({ map: pedras(31, 8, 14, 118), roughness: 0.9 }),
    bloquete: new MeshStandardMaterial({ map: pedras(47, 8, 16, 150), roughness: 0.92 }),
    terra: new MeshStandardMaterial({ map: grao(5, 0.72, 0.3), color: '#9a7654', roughness: 1 }),
    sarjeta: m.sarjeta,
    guia: m.guia,
    calcada: m.calcada,
    saia: m.cimento,
    grama: new MeshStandardMaterial({ map: grao(9, 0.8, 0.36), vertexColors: true, roughness: 1 }),
    tintaBranca: m.tinta('#dcdcd6'),
    tintaAmarela: m.tinta('#d9a521'),
    remendo,
    tampa: new MeshStandardMaterial({ color: '#2b2d2f', roughness: 0.6, metalness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    parede: new MeshStandardMaterial({ map: fachada(), vertexColors: true, roughness: 0.85 }),
    telhado,
    laje: new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    tronco: new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    copa,
    poste: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  };
}

/** Quem faz sombra e quem só recebe. */
export const FAZ_SOMBRA: ReadonlySet<NomeMalha> = new Set(['parede', 'telhado', 'laje', 'tronco', 'copa', 'poste']);
