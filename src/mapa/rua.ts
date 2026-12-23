import type { ConfigRua } from './configRua';
import { fatiar } from './lotes';
import { cortar } from './malha';
import type { Relevo } from './relevo';

/**
 * Rua das Jabuticabas, a rua de bairro com a ladeira. Única fonte das medidas: a física e o desenho leem daqui,
 * então o que se vê é exatamente o que as rodas sentem.
 * A rua corre no eixo Z. Quem anda para +Z tem a mão direita em -X.
 */
export const RUA = {
  meiaLargura: 4.5,
  /** Do eixo da rua até a linha dos muros. */
  linhaMuro: 7.5,
  /** Até onde vai o piso por trás dos muros (chão da garagem). */
  fundo: 18,
  zInicio: -48,
  zFim: 104,
  ladeira: { inicio: 34, fim: 74, inclinacao: 0.2, curva: 7 },
} as const;

export const GARAGEM = {
  z: -14,
  /** Vão livre do portão. */
  abertura: 3.4,
  altura: 2.55,
} as const;

/** Prédio sobre pilotis: linhas de parede do térreo, em x negativo. */
export const PREDIO = { x0: -17.6, x1: -7.5, z0: -20.5, z1: -7.5, parede: 0.2, andar: 2.9, andares: 3 } as const;

/** Inclinação longitudinal da rua (subida por metro) na posição z. */
export function inclinacaoRua(z: number): number {
  const { inicio, fim, inclinacao, curva } = RUA.ladeira;
  const sobe = Math.min(1, Math.max(0, (z - inicio) / curva));
  const desce = Math.min(1, Math.max(0, (fim - z) / curva));
  return inclinacao * Math.min(sobe, desce);
}

/** Altura da rua em z, integral exata da inclinação. */
export function alturaRua(z: number): number {
  const { inicio, fim, inclinacao, curva } = RUA.ladeira;
  if (z <= inicio) return 0;
  const rampa = (d: number) => (inclinacao * d * d) / (2 * curva);
  if (z <= inicio + curva) return rampa(z - inicio);
  const meio = rampa(curva) + inclinacao * (Math.min(z, fim - curva) - inicio - curva);
  if (z <= fim - curva) return meio;
  return meio + rampa(curva) - rampa(Math.max(0, fim - z));
}

/** Altura da ponta de cima, onde a rua encontra a do alto. */
export const ALTO_DA_LADEIRA = alturaRua(RUA.zFim);

const { inicio, fim, curva } = RUA.ladeira;

/** Valas atravessadas, tapa-buraco e a faixa da obra do cano: x, z, largura e comprimento. */
const REMENDOS: [number, number, number, number][] = [
  [-1.4, -3.5, 1.6, 2.6], [1.2, 21.5, 2.3, 1.2], [0, 17, 8.0, 0.9], [2.4, -18, 1.3, 3.4], [-2.6, -26, 1.8, 1.5],
  [-1.9, 41, 1.7, 2.4], [1.6, 57, 1.2, 3.8], [0, 69, 7.6, 0.8], [2.9, -33, 1.2, 1.2],
];

export const JABUTICABAS: ConfigRua = {
  id: 'jabuticabas',
  nome: 'Rua das Jabuticabas',
  semente: 1234,
  mao: 0,
  limite: 30,
  meiaLargura: RUA.meiaLargura,
  calcada: RUA.linhaMuro - RUA.meiaLargura,
  fundo: RUA.fundo,
  larguraFaixa: 2.6,
  larguraVaga: 1.9,
  estaciona: ['direito', 'esquerdo'],
  z0: RUA.zInicio,
  z1: RUA.zFim,
  alturaEm: alturaRua,
  cortes: [...cortar(inicio, inicio + curva, 0.35), ...cortar(fim - curva, fim, 0.35)],
  rebaixos: [
    { lado: 'direito', z: GARAGEM.z, largura: 4.2 },
    { lado: 'esquerdo', z: -27, largura: 3.2 },
    { lado: 'esquerdo', z: 21, largura: 3.2 },
  ],
  encostos: [],
  lotes: [
    ...fatiar('esquerdo', RUA.zInicio, inicio, 9.2, 'ccccclccc', [-27, 21]),
    ...fatiar('direito', RUA.zInicio, PREDIO.z0, 9.2),
    ...fatiar('direito', PREDIO.z1, inicio, 8.6, 'clccl'),
    ...fatiar('esquerdo', inicio, RUA.zFim, 10, 'cmccccc'),
    ...fatiar('direito', inicio, RUA.zFim, 10, 'cccmccc'),
  ],
  postes: [-36, -10, 15, 39, 63, 87].map((z) => ({ x: 5.05, z })),
  arvores: [
    { x: -5.35, z: -41.3, porte: 0.9, flor: 'verde', especie: 'ligustro' },
    { x: -5.35, z: -36.6, porte: 0.95, flor: 'verde', especie: 'extremosa' },
    { x: -5.35, z: -30, porte: 1.05, flor: 'verde', especie: 'sibipiruna' },
    { x: -5.35, z: -23, porte: 1, flor: 'verde', especie: 'ligustro' },
    { x: -5.35, z: 1.6, porte: 1, flor: 'verde', especie: 'ligustro' },
    { x: -5.35, z: 17.6, porte: 1.12, flor: 'amarela', especie: 'ipe' },
    { x: -5.35, z: 26.4, porte: 0.9, flor: 'verde', especie: 'ligustro' },
    { x: -5.35, z: 40.6, porte: 0.9, flor: 'verde', especie: 'sibipiruna' },
    { x: -5.35, z: 47, porte: 1, flor: 'verde', especie: 'extremosa' },
    { x: -5.35, z: 54.4, porte: 0.95, flor: 'verde', especie: 'ligustro' },
    { x: -5.35, z: 67, porte: 1, flor: 'verde', especie: 'sibipiruna' },
    { x: -5.35, z: 77, porte: 0.9, flor: 'verde', especie: 'jeriva' },
    { x: -5.35, z: 91, porte: 1, flor: 'verde', especie: 'ligustro' },
    { x: 5.4, z: -46, porte: 1, flor: 'verde', especie: 'sibipiruna' },
    { x: 5.4, z: -32, porte: 0.95, flor: 'verde', especie: 'extremosa' },
    { x: 5.4, z: -20, porte: 1.05, flor: 'amarela', especie: 'ipe' },
    { x: 5.4, z: -5, porte: 0.9, flor: 'verde', especie: 'ligustro' },
    { x: 5.4, z: 4.5, porte: 0.95, flor: 'verde', especie: 'ligustro' },
    { x: 5.4, z: 13.2, porte: 0.9, flor: 'verde', especie: 'extremosa' },
    { x: 5.4, z: 33, porte: 0.9, flor: 'verde', especie: 'ligustro' },
    { x: 5.4, z: 42, porte: 1, flor: 'amarela', especie: 'ipe' },
    { x: 5.4, z: 49, porte: 1.05, flor: 'verde', especie: 'jeriva' },
    { x: 5.4, z: 57, porte: 0.95, flor: 'verde', especie: 'ligustro' },
    { x: 5.4, z: 67, porte: 0.9, flor: 'verde', especie: 'extremosa' },
    { x: 5.4, z: 75.3, porte: 1.1, flor: 'amarela', especie: 'ipe' },
    { x: 5.4, z: 91.5, porte: 1, flor: 'verde', especie: 'sibipiruna' },
  ],
  placas: [
    { x: -4.95, z: 12.4, texto: 'vaga' },
    { x: -4.95, z: 59.2, texto: 'vaga' },
    { x: 4.95, z: 31.5, texto: 'rua' },
  ],
  lixeiras: [{ x: -5.2, z: -5.6 }, { x: 5.2, z: 11.5 }, { x: 5.2, z: 35 }, { x: -5.2, z: 44 }],
  coisas: [
    { nome: 'banco', x: -5.2, z: -39.7, aoLongo: true },
    { nome: 'saco', x: 5.2, z: -36.8 }, { nome: 'saco', x: 5.3, z: -37.4 },
    { nome: 'banca', x: -5.2, z: -19, aoLongo: true },
    { nome: 'saco', x: -5.2, z: -4.9 }, { nome: 'saco', x: -5.35, z: -4.3 },
    { nome: 'ponto', x: 5.2, z: -0.3, aoLongo: true },
    { nome: 'propaganda', x: 5.3, z: 2.7 },
    { nome: 'orelhao', x: -5.25, z: 3.9, aoLongo: true },
    { nome: 'saco', x: 5.25, z: 12.2 },
    // a obra do cano, isolada na outra mão
    { nome: 'grade', x: 3.35, z: -24.6 }, { nome: 'grade', x: 3.35, z: -20.4 },
    { nome: 'cone', x: 2.7, z: -23.9 }, { nome: 'cone', x: 2.65, z: -22.5 }, { nome: 'cone', x: 2.7, z: -21.1 }, { nome: 'cavalete', x: 3.6, z: -22.5, aoLongo: true },
    { nome: 'entulho', x: -5.25, z: 19.7, aoLongo: true },
    { nome: 'propaganda', x: -5.25, z: 33 },
    { nome: 'saco', x: 5.2, z: 35.7 },
    { nome: 'cacamba', x: 3.5, z: 75.7, aoLongo: true },
    { nome: 'cone', x: 2.8, z: 73.9 }, { nome: 'cavalete', x: 3.5, z: 77.7 }, { nome: 'cone', x: 2.7, z: 77.4 },
    { nome: 'banca', x: -5.2, z: 95.7, aoLongo: true },
  ],
  pintura: [
    { tipo: 'eixo', pula: [[24, 32]] },
    { tipo: 'pedestres', z0: 28.4, z1: 31.4, retencao: [{ z: 27.5, sentido: 1 }] },
    { tipo: 'portao', lado: 'direito', z0: GARAGEM.z - 1.9, z1: GARAGEM.z + 1.9 },
  ],
  relevos: [
    ...REMENDOS.map(([x, z, largura, comprimento], i): Relevo => ({ tipo: 'remendo', x, z, largura, comprimento, altura: [0.014, -0.012, 0.018, 0.01][i % 4]! })),
    { tipo: 'bueiro', x: 1.35, z: 8.9, raio: 0.31, fundo: 0.028 },
    { tipo: 'bueiro', x: -1.1, z: -32.4, raio: 0.31, fundo: 0.035 },
    { tipo: 'buraco', x: 1.7, z: -9.6, raio: 0.42, fundo: 0.055 },
    { tipo: 'buraco', x: -2.3, z: 38.2, raio: 0.36, fundo: 0.045 },
    { tipo: 'valeta', z: -44.6, comprimento: 1.3, fundo: 0.06 },
    { tipo: 'lombada', z: 24.6, comprimento: 2.4, altura: 0.07 },
  ],
};
