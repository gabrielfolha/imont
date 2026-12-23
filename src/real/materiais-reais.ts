import { CanvasTexture, Color, DoubleSide, ImageLoader, type Material, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2 } from 'three';
import { CAMADA, type Camada, LADRILHOS } from '../cenario/camadas';
import type { NomeMalha } from './malha';

/** A superfície fotografada que cada malha usa, das mesmas imagens da rua de bairro. */
const FOTO: Partial<Record<NomeMalha, Camada>> = {
  asfalto: 'asfalto', paralelepipedo: 'paralelepipedo', bloquete: 'bloquete', terra: 'terra', sarjeta: 'concreto', guia: 'concreto', calcada: 'cimentado', calcadaOndas: 'petitPave', calcadaLajota: 'lajota', canteiro: 'grama',
  saia: 'concreto', grama: 'grama', remendo: 'asfaltoVelho', telhado: 'telha', laje: 'concreto',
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

/** Cor e relevo de uma superfície, em texturas soltas: aqui cada malha tem um material só. */
async function fotografar(c: Camada, outras: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}): Promise<MeshStandardMaterial> {
  const carregar = new TextureLoader().setPath(`${import.meta.env.BASE_URL}texturas/`);
  const [map, normalMap] = await Promise.all([carregar.loadAsync(`c-${c}.webp`), carregar.loadAsync(`n-${c}.webp`)]);
  for (const t of [map, normalMap]) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
  }
  map.colorSpace = SRGBColorSpace;
  return new MeshStandardMaterial({ map, normalMap, normalScale: new Vector2(0.8, 0.8), roughness: 0.92, ...outras });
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

/** O galho de folha larga de folhas.webp, que é o primeiro da imagem. */
async function galho(): Promise<CanvasTexture> {
  const folhas = await new ImageLoader().loadAsync(`${import.meta.env.BASE_URL}texturas/folhas.webp`);
  return pintar(512, (c) => c.drawImage(folhas, 0, 0, 512, 512, 0, 0, 512, 512));
}

/** Liga cada nome de malha ao material que desenha. */
export async function criarMateriaisReais(): Promise<Record<NomeMalha, Material>> {
  const noChao = (nivel: number) => ({ polygonOffset: true, polygonOffsetFactor: -nivel, polygonOffsetUnits: -nivel });
  // a cor da árvore vem no vértice, já esverdeada: aqui ela só volta ao claro, porque a foto da folha também é verde
  const copa = new MeshStandardMaterial({ map: await galho(), color: new Color(1.6, 1.15, 1.8), vertexColors: true, side: DoubleSide, alphaTest: 0.42, roughness: 0.8 });
  const proprios: Partial<Record<NomeMalha, ConstructorParameters<typeof MeshStandardMaterial>[0]>> = {
    sarjeta: { color: '#a19c92' }, guia: { color: '#dedbd0' }, saia: { color: '#c9c6bd' }, grama: { vertexColors: true }, telhado: { vertexColors: true }, laje: { vertexColors: true }, remendo: noChao(1),
  };
  const fotos = Object.fromEntries(await Promise.all(Object.entries(FOTO).map(async ([n, c]) => [n, await fotografar(c, proprios[n as NomeMalha])]))) as Record<NomeMalha, Material>;
  return {
    ...fotos,
    tintaBranca: new MeshStandardMaterial({ color: '#f7f6f0', roughness: 0.8, ...noChao(2) }),
    tintaAmarela: new MeshStandardMaterial({ color: '#f0b429', roughness: 0.8, ...noChao(2) }),
    tampa: new MeshStandardMaterial({ color: '#2b2d2f', roughness: 0.6, metalness: 0.5, ...noChao(2) }),
    parede: new MeshStandardMaterial({ map: fachada(), vertexColors: true, roughness: 0.85 }),
    tronco: new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    copa,
    poste: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    // só existem na física
    colisao: new MeshStandardMaterial({ visible: false }),
    sobMarco: new MeshStandardMaterial({ visible: false }),
  };
}

/** Quem faz sombra e quem só recebe. */
export const FAZ_SOMBRA: ReadonlySet<NomeMalha> = new Set(['parede', 'telhado', 'laje', 'tronco', 'copa', 'poste']);
