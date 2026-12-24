import {
  AddEquation,
  CanvasTexture,
  Color,
  CustomBlending,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import type { Texture } from 'three';
import { acenderDeNoite } from '../../noite/acesos';
import type { Acabamento } from '../tipos';
import { porNaTextura } from './relogio-do-painel';

/**
 * Tudo que não é pintura, vidro ou luz usa UM material com paleta: a coluna da
 * textura escolhe cor, aspereza e metal; a linha é a oclusão. Assim borracha,
 * plástico, tecido, aço e cromado saem num desenho só.
 */
const TINTAS = {
  vazio: ['#050505', 1, 0],
  plastico: ['#1d1f21', 0.62, 0],
  plasticoGasto: ['#2a2c2e', 0.72, 0],
  borracha: ['#0e0f10', 0.82, 0],
  pneu: ['#17181a', 0.92, 0],
  pneuLateral: ['#1f2022', 0.8, 0],
  aco: ['#9a9da0', 0.42, 0.85],
  acoPreto: ['#1a1b1c', 0.55, 0.3],
  cromado: ['#e9ecee', 0.12, 1],
  calota: ['#b9bdc1', 0.38, 0.55],
  calotaEscura: ['#34373a', 0.6, 0.3],
  disco: ['#8b8782', 0.35, 0.9],
  liga: ['#b4b8bc', 0.34, 0.75],
  ligaSombra: ['#6f7377', 0.5, 0.6],
  ligaPreta: ['#17191b', 0.32, 0.45],
  ligaDiamante: ['#d3d7da', 0.2, 0.95],
  painel: ['#404346', 0.78, 0],
  painelClaro: ['#53565a', 0.8, 0],
  tecido: ['#5b5f66', 0.97, 0],
  tecidoListra: ['#7d828a', 0.97, 0],
  tecidoLado: ['#42454a', 0.95, 0],
  forro: ['#b9b5aa', 0.95, 0],
  carpete: ['#2b2c2e', 1, 0],
  metalEscapamento: ['#6e6a64', 0.6, 0.7],
  brancoFosco: ['#d8d8d4', 0.6, 0],
  vermelhoFosco: ['#a3201a', 0.5, 0],
  pretoBrilho: ['#090a0b', 0.16, 0],
  consolePrata: ['#75797c', 0.42, 0.45],
  tecidoEscuro: ['#4a4e54', 0.97, 0],
  tecidoEscuroLado: ['#383b40', 0.95, 0],
  painelEscuro: ['#424548', 0.8, 0],
  painelMedio: ['#36393c', 0.8, 0],
  pecaVermelha: ['#c3160f', 0.35, 0],
  carbono: ['#121417', 0.3, 0.1],
  carbonoClaro: ['#23262b', 0.44, 0.25],
  vidroTeto: ['#0a0b0d', 0.07, 0.1],
  couro: ['#6b4a33', 0.62, 0],
  couroLado: ['#1f2023', 0.6, 0],
  escama: ['#8d9194', 0.38, 0.75],
  forroEscuro: ['#625b54', 0.96, 0],
  metalEscovado: ['#c6c3be', 0.32, 0.82],
  metalFosco: ['#4a4540', 0.38, 0.55],
  plasticoFosco: ['#292725', 0.84, 0],
  caramelo: ['#704a30', 0.54, 0],
  carameloFundo: ['#24150c', 0.8, 0],
  cortina: ['#a9a296', 0.98, 0],
  painelGrafite: ['#2f2b28', 0.74, 0],
} as const satisfies Record<string, readonly [string, number, number]>;

export type Tinta = keyof typeof TINTAS;
const NOMES = Object.keys(TINTAS) as Tinta[];
export const TOTAL_TINTAS = NOMES.length;
export const T = Object.fromEntries(NOMES.map((n, i) => [n, i])) as Record<Tinta, number>;

const ALTURA_AO = 32;
const textura = (dados: Uint8Array, l: number, a: number, srgb = false) => {
  const t = new DataTexture(dados, l, a, RGBAFormat);
  t.magFilter = t.minFilter = LinearFilter;
  t.generateMipmaps = false;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

function texturasPaleta() {
  const px = 4;
  const l = TOTAL_TINTAS * px;
  const cor = new Uint8Array(l * ALTURA_AO * 4);
  const orm = new Uint8Array(l * ALTURA_AO * 4);
  const c = new Color();
  NOMES.forEach((n, i) => {
    const [hex, aspereza, metal] = TINTAS[n];
    c.set(hex);
    const [r, g, b] = c.getHex(SRGBColorSpace).toString(16).padStart(6, '0').match(/../g)!.map((h) => parseInt(h, 16)) as [number, number, number];
    for (let y = 0; y < ALTURA_AO; y++)
      for (let x = 0; x < px; x++) {
        const k = (y * l + i * px + x) * 4;
        cor.set([r, g, b, 255], k);
        orm.set([(255 * y) / (ALTURA_AO - 1), aspereza * 255, metal * 255, 255], k);
      }
  });
  return { cor: textura(cor, l, ALTURA_AO, true), orm: textura(orm, l, ALTURA_AO) };
}

/** Degradê de 0 a 1: a coordenada u de cada vértice é a oclusão dele. */
function texturaDegrade() {
  const l = 256;
  const d = new Uint8Array(l * 2 * 4);
  for (let y = 0; y < 2; y++) for (let x = 0; x < l; x++) d.set([x, x, x, 255], (y * l + x) * 4);
  return textura(d, l, 2);
}

/** Relevo de prismas da lente: canaletas verticais e um quadriculado fino. */
function texturaPrismas(nx: number, ny: number, forca: number) {
  const n = 64;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (((x + 0.5) / n) * nx) % 1;
      const v = (((y + 0.5) / n) * ny) % 1;
      const gx = nx ? (u * 2 - 1) * forca : 0;
      const gy = ny ? (v * 2 - 1) * forca : 0;
      const h = Math.hypot(gx, gy, 1);
      d.set([127.5 + (127.5 * gx) / h, 127.5 + (127.5 * gy) / h, 127.5 + 127.5 / h, 255], (y * n + x) * 4);
    }
  const t = new DataTexture(d, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------ placa e mostradores

/** Janelas do atlas, em UV [u0, v0, u1, v1]. */
export const JANELA = {
  placa: [0, 0.75, 0.5, 1],
  instrumentos: [0, 0.25, 0.75, 0.75],
  radio: [0.5, 0.75, 0.75, 0.875],
  clima: [0.5, 0.875, 0.75, 1],
  etiqueta: [0.75, 0.25, 1, 0.5],
} as const;

/** Placa de formato próprio, cinza com letras pretas e moldura, em 512 x 128. */
export function desenharPlaca(g: CanvasRenderingContext2D, texto: string) {
  g.fillStyle = '#c9ccc9';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#22252a';
  g.lineWidth = 5;
  g.strokeRect(9, 9, 494, 110);
  g.fillStyle = '#22252a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 82px "Helvetica Neue", Arial, sans-serif';
  g.fillText(texto, 256, 72, 440);
  for (const x of [34, 478]) {
    g.beginPath();
    g.arc(x, 64, 6, 0, 7);
    g.fill();
  }
}

/**
 * O que se pinta uma vez e vira textura é pintado pelo processador. Pela placa de vídeo, a primeira letra de cada tipo
 * faz o navegador montar os shaders dele: 60 ms de tela parada quando o carro entra na rua.
 */
const NO_PROCESSADOR: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/**
 * Placa de um carro só. A malha dela tem o UV da janela do atlas, e a textura se encaixa ali: o resto do atlas
 * continua sendo um só para todos os carros iguais.
 */
const daPlaca = new Map<string, MeshStandardMaterial>();
export function materialPlaca(texto: string): MeshStandardMaterial {
  let m = daPlaca.get(texto);
  if (m) return m;
  let t: Texture;
  if (typeof document === 'undefined') t = textura(new Uint8Array([201, 204, 201, 255]), 1, 1, true);
  else {
    const tela = document.createElement('canvas');
    tela.width = 256;
    tela.height = 64;
    const g = tela.getContext('2d', NO_PROCESSADOR)!;
    g.scale(0.5, 0.5);
    desenharPlaca(g, texto);
    t = new CanvasTexture(tela);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
  }
  const [u0, v0, u1, v1] = JANELA.placa;
  t.repeat.set(1 / (u1 - u0), 1 / (v1 - v0));
  t.offset.set(-u0 / (u1 - u0), -v0 / (v1 - v0));
  m = materialAtlas(t, false);
  m.name = `placa ${texto}`;
  daPlaca.set(texto, m);
  return m;
}

/** Atlas de 1024 x 512 pintado por `pintar`. Sem navegador (testes), um ponto cinza. */
export function criarAtlas(pintar: (g: CanvasRenderingContext2D) => void, altura = 512): Texture {
  if (typeof document === 'undefined') return textura(new Uint8Array([120, 120, 120, 255]), 1, 1, true);
  return folha(altura, 1, '#101112', true, pintar);
}

/** Folha de 1024 x `altura` guardada com a escala dada. */
function folha(altura: number, escala: number, fundo: string, srgb: boolean, pintar: (g: CanvasRenderingContext2D) => void): Texture {
  const tela = document.createElement('canvas');
  tela.width = 1024 * escala;
  tela.height = altura * escala;
  const g = tela.getContext('2d', NO_PROCESSADOR)!;
  g.scale(escala, escala);
  g.fillStyle = fundo;
  g.fillRect(0, 0, 1024, altura);
  pintar(g);
  const t = new CanvasTexture(tela);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  porNaTextura(g, t);
  return t;
}

/** Atlas com acabamento: além da cor, a aspereza com o metal e o que acende sozinho. */
export interface AtlasCompleto {
  cor: Texture;
  acabamento?: Texture;
  luz?: Texture;
}
type Pintor = (g: CanvasRenderingContext2D) => void;
export const criarAtlasCompleto = (altura: number, p: { cor: Pintor; acabamento: Pintor; luz: Pintor }): AtlasCompleto => {
  const cor = criarAtlas(p.cor, altura);
  if (typeof document === 'undefined') return { cor };
  return { cor, acabamento: folha(altura, 0.5, 'rgb(255,140,0)', false, p.acabamento), luz: folha(altura, 0.5, '#000000', true, p.luz) };
};

const atlas = (texto: string) => criarAtlas((g) => pintarAtlas(g, texto));

function pintarAtlas(g: CanvasRenderingContext2D, texto: string) {
  desenharPlaca(g, texto);

  // quadro de instrumentos: dois mostradores grandes (os ponteiros são malha, em comum/ponteiros.ts) e dois pequenos
  const oy = 128;
  g.fillStyle = '#0a0b0c';
  g.fillRect(0, oy, 768, 256);
  const mostrador = (x: number, y: number, r: number, n: number, rotulos: (string | number)[], ponteiro: number | null, vermelhoDe = 2) => {
    g.save();
    g.translate(x, y);
    g.fillStyle = '#141618';
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fill();
    g.strokeStyle = '#5a5f63';
    g.lineWidth = 2;
    g.stroke();
    const ang = (k: number) => Math.PI * 0.78 + k * Math.PI * 1.44;
    for (let i = 0; i <= n; i++) {
      const a = ang(i / n);
      const grande = i % 2 === 0;
      g.strokeStyle = i / n >= vermelhoDe ? '#e0402c' : '#e8ebe6';
      g.lineWidth = grande ? 3 : 1.6;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93);
      g.lineTo(Math.cos(a) * r * (grande ? 0.8 : 0.86), Math.sin(a) * r * (grande ? 0.8 : 0.86));
      g.stroke();
    }
    g.fillStyle = '#e8ebe6';
    g.font = `600 ${Math.round(r * 0.17)}px "Helvetica Neue", Arial, sans-serif`;
    rotulos.forEach((t, i) => {
      const a = ang(i / (rotulos.length - 1));
      g.fillText(String(t), Math.cos(a) * r * 0.63, Math.sin(a) * r * 0.63);
    });
    if (ponteiro !== null) {
      const a = ang(ponteiro);
      g.strokeStyle = '#f0582a';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-Math.cos(a) * r * 0.14, -Math.sin(a) * r * 0.14);
      g.lineTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
      g.stroke();
    }
    g.fillStyle = '#26292b';
    g.beginPath();
    g.arc(0, 0, r * 0.12, 0, 7);
    g.fill();
    g.restore();
  };
  mostrador(210, oy + 130, 112, 20, [0, 40, 80, 120, 160, 200], null);
  mostrador(558, oy + 130, 112, 14, [0, 1, 2, 3, 4, 5, 6, 7], null, 0.86);
  mostrador(384, oy + 74, 52, 8, ['F', 'Q'], 0.45, 0.86);
  mostrador(384, oy + 186, 52, 8, ['R', 'C'], null);
  g.font = '500 15px "Helvetica Neue", Arial, sans-serif';
  g.fillStyle = '#9aa09c';
  g.fillText('km/h', 210, oy + 196);
  g.fillText('rpm x1000', 558, oy + 196);
  g.fillStyle = '#1b1d1f';
  g.fillRect(172, oy + 156, 76, 20);
  g.fillStyle = '#e8ebe6';
  g.font = '600 15px Menlo, monospace';
  g.fillText('091 991', 210, oy + 167);
  const luzes = ['#2f7d3b', '#b3281e', '#c9801c', '#2f57a8'];
  luzes.forEach((c, i) => {
    g.fillStyle = c;
    g.globalAlpha = 0.45;
    g.fillRect(300 + i * 44, oy + 240, 26, 8);
  });
  g.globalAlpha = 1;

  // rádio toca-fitas (256 x 64)
  g.save();
  g.translate(512, 64);
  g.fillStyle = '#16181a';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#08130c';
  g.fillRect(62, 7, 112, 20);
  g.fillStyle = '#7fd08a';
  g.font = '600 15px Menlo, monospace';
  g.fillText('FM 91.1', 118, 18);
  g.fillStyle = '#030404';
  g.fillRect(56, 36, 124, 15);
  g.fillStyle = '#3d4246';
  for (let i = 0; i < 6; i++) g.fillRect(190 + (i % 3) * 20, 10 + Math.floor(i / 3) * 26, 16, 16);
  g.beginPath();
  g.arc(29, 32, 17, 0, 7);
  g.fill();
  g.fillStyle = '#c8ccca';
  g.fillRect(28, 17, 2.5, 9);
  g.restore();

  // comandos do ar (256 x 64)
  g.save();
  g.translate(512, 0);
  g.fillStyle = '#1a1c1e';
  g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 3; i++) {
    const y = 14 + i * 18;
    const gr = g.createLinearGradient(30, 0, 226, 0);
    gr.addColorStop(0, i === 0 ? '#2f57a8' : '#5a5f63');
    gr.addColorStop(1, i === 0 ? '#b3281e' : '#5a5f63');
    g.fillStyle = gr;
    g.fillRect(30, y, 196, 3);
    g.fillStyle = '#d6d9d6';
    g.fillRect(60 + i * 52, y - 6, 9, 15);
  }
  g.restore();
}

// ------------------------------------------------------------ materiais compartilhados

let comuns: ReturnType<typeof criarComuns> | null = null;

function criarComuns() {
  const p = texturasPaleta();
  const paleta = new MeshStandardMaterial({
    name: 'paleta',
    map: p.cor,
    roughnessMap: p.orm,
    metalnessMap: p.orm,
    aoMap: p.orm,
    roughness: 1,
    metalness: 1,
  });
  // Vidro sem transmission: a cor entra inteira (reflexo cheio) e o fundo passa atenuado pelo alfa.
  const vidro = new MeshPhysicalMaterial({
    name: 'vidro',
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.03,
    metalness: 0,
    ior: 1.52,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const degrade = texturaDegrade();
  const prismaFarol = texturaPrismas(4, 0, 0.34);
  const prismaLanterna = texturaPrismas(4, 4, 0.3);
  const mostradores = materialAtlas(atlas('IMT 1991'));
  return { paleta, vidro, degrade, prismaFarol, prismaLanterna, mostradores };
}

export const materiaisComuns = () => (comuns ??= criarComuns());

export function materialPintura() {
  const c = materiaisComuns();
  return new MeshPhysicalMaterial({
    name: 'pintura',
    color: '#9c1f1c',
    roughness: 0.5,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.045,
    aoMap: c.degrade,
  });
}

/** Sólido: verniz sobre cor lisa. Metálico: flocos sob o verniz. Fosco: sem verniz. */
export function aplicarAcabamento(m: MeshPhysicalMaterial, a: Acabamento) {
  const [aspereza, metal, verniz, asperezaVerniz] = { solido: [0.5, 0, 1, 0.045], metalico: [0.36, 0.55, 1, 0.035], fosco: [0.62, 0.15, 0, 0.3] }[a] as [number, number, number, number];
  m.roughness = aspereza;
  m.metalness = metal;
  m.clearcoat = verniz;
  m.clearcoatRoughness = asperezaVerniz;
}

/** Papel, plástico impresso e telas apagadas: tudo num atlas só. À noite os mostradores e os botões acendem: o que é claro neles brilha. */
export function materialAtlas(a: Texture | AtlasCompleto, acende = true) {
  if (!('cor' in a)) {
    const m = new MeshStandardMaterial({ name: 'placas', map: a, roughness: 0.55, metalness: 0 });
    return acende ? acenderDeNoite(Object.assign(m, { emissive: new Color('#ffd9a8'), emissiveMap: a }), 0.42) : m;
  }
  const m = new MeshStandardMaterial({ name: 'placas', map: a.cor, roughness: 0.55, metalness: 0 });
  if (a.acabamento) Object.assign(m, { roughnessMap: a.acabamento, metalnessMap: a.acabamento, roughness: 1, metalness: 1 });
  if (a.luz) {
    m.emissive.set('#ffffff');
    m.emissiveMap = a.luz;
    m.emissiveIntensity = 0.7;
  }
  return m;
}

export function materiaisLuz(corSeta = '#d9720f') {
  const c = materiaisComuns();
  const lente = (name: string, cor: string, emissive: string, normalMap: Texture) =>
    new MeshStandardMaterial({ name, color: cor, emissive, emissiveIntensity: 0, roughness: 0.16, metalness: 0, normalMap });
  const farol = lente('farol', '#a9b1b7', '#fff1cc', c.prismaFarol);
  farol.metalness = 0.92;
  farol.roughness = 0.2;
  return {
    freio: lente('freio', '#a80f0c', '#c80008', c.prismaLanterna),
    re: lente('re', '#d9dcdc', '#ffffff', c.prismaLanterna),
    farol,
    setaEsquerda: lente('setaEsquerda', corSeta, '#ff8a10', c.prismaLanterna),
    setaDireita: lente('setaDireita', corSeta, '#ff8a10', c.prismaLanterna),
  };
}

export function materialEspelho() {
  return new MeshStandardMaterial({ name: 'espelho', color: '#cfd6da', roughness: 0.04, metalness: 1 });
}
