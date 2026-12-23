import { CanvasTexture, Color, DoubleSide, type Material, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture, Vector2 } from 'three';
import { CAMADA, type Camada, LADRILHOS } from '../cenario/camadas';
import { trocar } from '../cenario/superficie';
import { PROVISORIO, imagem, pintada } from '../cenario/texturas';
import { sorteio } from '../mapa/sorteio';
import type { NomeMalha } from './malha';

/** A superfície fotografada que cada malha usa, das mesmas imagens da rua de bairro. */
const FOTO: Partial<Record<NomeMalha, Camada>> = {
  paralelepipedo: 'paralelepipedo', bloquete: 'bloquete', sarjeta: 'concreto', guia: 'concreto', saia: 'concreto', telhado: 'telha', laje: 'concreto',
};

/** Metros por repetição da textura de cada material; 0 é textura que já vem na medida (0 a 1). */
export const ladrilho = (n: NomeMalha): number => (FOTO[n] ? LADRILHOS[CAMADA[FOTO[n]]]! : n === 'tintaBranca' || n === 'tintaAmarela' ? 1.7 : 0);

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

/** Uma foto que se repete. Começa num tom liso e vira a imagem quando ela chega: a rua não espera por ela. */
function foto(nome: string, tom: string, cor: boolean): Texture {
  const t = new Texture(pintada(4, tom));
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  t.flipY = false;
  if (cor) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  imagem(nome).then((img) => {
    // a placa reserva o tamanho na primeira imagem: a de verdade é maior que a provisória
    t.dispose();
    t.image = img;
    t.needsUpdate = true;
  }, console.warn);
  return t;
}

/** Cor e relevo de uma superfície. Quem usa a mesma foto divide a mesma textura. */
function fotografar(c: Camada, prontas: Map<Camada, { map: Texture; normalMap: Texture }>, outras: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}): MeshStandardMaterial {
  let par = prontas.get(c);
  if (!par) prontas.set(c, (par = { map: foto(`c-${c}`, PROVISORIO[CAMADA[c]]!, true), normalMap: foto(`n-${c}`, 'rgb(128,128,225)', false) }));
  return new MeshStandardMaterial({ ...par, normalScale: new Vector2(0.8, 0.8), roughness: 0.92, ...outras });
}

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

/** O galho de folha larga de folhas.webp, que é o primeiro da imagem. Até ela chegar, a copa não aparece. */
function galho(): CanvasTexture {
  const t = pintar(512, () => undefined);
  t.flipY = false;
  imagem('folhas').then((img) => {
    (t.image as HTMLCanvasElement).getContext('2d')!.drawImage(img, 0, img.height - 512, 512, 512, 0, 0, 512, 512);
    img.close();
    t.needsUpdate = true;
  }, console.warn);
  return t;
}

/** Nuvens de 0 a 1 que se emendam nas beiradas: por onde a tinta do chão solta primeiro. */
const falhas = () => pintar(256, (c) => {
  const acaso = sorteio(4171);
  const oitavas = ([[6, 0.42], [21, 0.34], [85, 0.24]] as const).map(([n, peso]) => ({ n, peso, grade: Float32Array.from({ length: n * n }, acaso) }));
  const em = (x: number, y: number) => oitavas.reduce((soma, { n, peso, grade }) => {
    const [u, v] = [(x / 256) * n, (y / 256) * n];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [f, g] = [u - i, v - j];
    const no = (a: number, b: number) => grade[((j + b) % n) * n + ((i + a) % n)]!;
    return soma + peso * ((no(0, 0) * (1 - f) + no(1, 0) * f) * (1 - g) + (no(0, 1) * (1 - f) + no(1, 1) * f) * g);
  }, 0);
  const quadro = c.createImageData(256, 256);
  for (let k = 0; k < 256 * 256; k++) {
    // a soma das nuvens fica perto do meio: abre-se até encher de 0 a 1
    const tom = Math.min(255, Math.max(0, (0.5 + (em(k % 256, k >> 8) - 0.5) * 2.1) * 255));
    quadro.data.set([tom, tom, tom, 255], k * 4);
  }
  c.putImageData(quadro, 0, 0);
}, false);

/** A tampa de ferro vem na mesma malha, escura e com a textura de 0 a 1: aro, xadrez de relevo gasto no meio e ferrugem. */
const TAMPA = /* glsl */ `
if (vColor.r < 0.035 && resta > 0.99) {
  vec2 q = vAlphaMapUv / 0.4 - 0.5;
  float r = length(q) * 2.0;
  vec2 x = abs(fract(vec2(q.x + q.y, q.x - q.y) * 9.0) - 0.5);
  float alto = r > 0.94 ? 0.9 : r > 0.86 ? 0.15 : step(0.16, min(x.x, x.y));
  float gasto = texture2D(alphaMap, vAlphaMapUv * 1.7).g;
  diffuseColor.rgb = mix(mix(vec3(0.055, 0.050, 0.047), vec3(0.15, 0.14, 0.135), alto), vec3(0.13, 0.075, 0.045), 0.55 * gasto) * (0.8 + 0.4 * gasto);
}`;

/** A tinta do chão. A quarta conta da cor do vértice é quanto resta dela: de perto ela falha em placas; de longe, desbota. */
function tintaDoChao(chao: ConstructorParameters<typeof MeshStandardMaterial>[0]): MeshStandardMaterial {
  const alphaMap = falhas();
  alphaMap.repeat.set(0.4, 0.4);
  const m = new MeshStandardMaterial({ color: '#f7f6f0', roughness: 0.8, alphaMap, transparent: true, depthWrite: false, ...chao });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = trocar(s.fragmentShader, { '#include <alphamap_fragment>': /* glsl */ `
float resta = diffuseColor.a;
vec2 passo = fwidth(vAlphaMapUv);
float emPlacas = clamp((texture2D(alphaMap, vAlphaMapUv).g - 1.0 + resta * 1.1) * 5.0 + 0.5, 0.0, 1.0);
diffuseColor.a = mix(emPlacas, resta, clamp(max(passo.x, passo.y) * 24.0, 0.0, 1.0));
${TAMPA}` });
  };
  m.customProgramCacheKey = () => 'tinta do chão';
  return m;
}

/**
 * Liga cada nome de malha ao material que desenha. As fotos começam a baixar aqui e entram conforme chegam.
 * Asfalto, calçada, terra e grama saem lisos: quem tem as texturas em camadas troca pelos materiais delas (chao-vestido.ts).
 */
export function criarMateriaisReais(): Record<NomeMalha, Material> {
  const noChao = (nivel: number) => ({ polygonOffset: true, polygonOffsetFactor: -nivel, polygonOffsetUnits: -nivel });
  // a cor da árvore vem no vértice, já esverdeada: aqui ela só volta ao claro, porque a foto da folha também é verde
  const copa = new MeshStandardMaterial({ map: galho(), color: new Color(1.6, 1.15, 1.8), vertexColors: true, side: DoubleSide, alphaTest: 0.42, roughness: 0.8 });
  const proprios: Partial<Record<NomeMalha, ConstructorParameters<typeof MeshStandardMaterial>[0]>> = {
    sarjeta: { color: '#b0aea8' }, guia: { color: '#dedbd0' }, saia: { color: '#c9c6bd' }, telhado: { vertexColors: true }, laje: { vertexColors: true },
  };
  const prontas = new Map<Camada, { map: Texture; normalMap: Texture }>();
  const fotos = Object.fromEntries(Object.entries(FOTO).map(([n, c]) => [n, fotografar(c, prontas, proprios[n as NomeMalha])])) as unknown as Record<NomeMalha, Material>;
  return {
    ...fotos,
    asfalto: new MeshStandardMaterial({ color: '#6d6b69', roughness: 0.93 }),
    remendo: new MeshStandardMaterial({ color: '#58585b', roughness: 0.93, ...noChao(1) }),
    terra: new MeshStandardMaterial({ color: '#764831', roughness: 0.96 }),
    calcada: new MeshStandardMaterial({ color: '#8b8880', roughness: 0.95 }),
    grama: new MeshStandardMaterial({ color: '#5e7147', roughness: 0.96 }),
    canteiro: new MeshStandardMaterial({ color: '#5e7147', roughness: 0.96 }),
    tintaBranca: tintaDoChao(noChao(2)),
    tintaAmarela: new MeshStandardMaterial({ color: '#f0b429', roughness: 0.8, ...noChao(2) }),
    tampa: new MeshStandardMaterial({ color: '#2b2d2f', roughness: 0.6, metalness: 0.5, ...noChao(2) }),
    parede: new MeshStandardMaterial({ map: fachada(), vertexColors: true, roughness: 0.85 }),
    tronco: new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    copa,
    poste: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    placa: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    // só existem na física
    colisao: new MeshStandardMaterial({ visible: false }),
    sobMarco: new MeshStandardMaterial({ visible: false }),
  };
}

/** Quem faz sombra e quem só recebe. */
export const FAZ_SOMBRA: ReadonlySet<NomeMalha> = new Set(['parede', 'telhado', 'laje', 'tronco', 'copa', 'poste', 'placa']);
