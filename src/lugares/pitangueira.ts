import type { ConfigRua } from '../mapa/configRua';
import { sortearLotes } from '../mapa/lotes';
import type { Lugar3D } from '../mapa/pedaco';
import { MORRO } from './morro';
import { LOTE, PORTOES } from './restaurante/medidas';

/** Corte da rua, da guia ao eixo e da guia ao muro. */
export const CORTE = { meiaLargura: 2.75, calcada: 2.2 } as const;
/**
 * Rua Pitangueira, a do restaurante: mão única, estreita, com carro parado só do lado esquerdo.
 * Nas coordenadas dela, que são as de qualquer rua, corre em +Z e o restaurante fica à direita; encaixada, corre em +X.
 */
export const PITANGUEIRA: Lugar3D = { x: 0, y: 0, z: LOTE.z0 - CORTE.meiaLargura - CORTE.calcada, rumo: Math.PI / 2 };

const meioDo = (p: { x0: number; x1: number }) => (p.x0 + p.x1) / 2;
const [ENTRADA, SAIDA] = [meioDo(PORTOES.entrada), meioDo(PORTOES.saida)];

/** Guia gasta do lado esquerdo, na subida, onde dá para pôr duas rodas na calçada: a vaga do carro do manobrista. */
export const CANTINHO = { z: 32.9, largura: 5.9 } as const;

/** A rua cai para a calçada do restaurante no trecho íngreme. */
const tombo = (z: number): number => 0.022 * Math.min(1, Math.max(0, (z - 24) / 6)) * Math.min(1, Math.max(0, (54 - z) / 8));

export const RUA_PITANGUEIRA: ConfigRua = {
  ...CORTE,
  ...MORRO,
  id: 'pitangueira',
  nome: 'Rua Pitangueira',
  semente: 77,
  mao: 1,
  pista: 'asfaltoGasto',
  limite: 30,
  fundo: 16,
  larguraFaixa: 3.5,
  larguraVaga: 2,
  estaciona: ['esquerdo'],
  z0: -42,
  z1: 56,
  tombo,
  degraus: { z0: 25.5, z1: 46, passo: 3.4 },
  rebaixos: [
    { lado: 'direito', z: SAIDA, largura: 4.2, nivel: 0 },
    { lado: 'direito', z: ENTRADA, largura: 4.2, nivel: 0 },
    { lado: 'direito', z: 48.5, largura: 3 },
    { lado: 'esquerdo', z: CANTINHO.z, largura: CANTINHO.largura },
  ],
  encostos: [{ lado: 'direito', z0: LOTE.x0, z1: LOTE.x1 }],
  lotes: [
    ...sortearLotes(12, 'direito', -42, LOTE.x0),
    ...sortearLotes(23, 'direito', LOTE.x1, 56, [48.5]),
    ...sortearLotes(45, 'esquerdo', -42, 56),
  ],
  postes: [{ x: 3, z: -34 }, { x: 3, z: -8.5 }, { x: 3, z: 17 }, { x: 3, z: 40 }],
  arvores: [
    { x: -3.25, z: -31, porte: 0.85, flor: 'amarela' }, { x: -3.25, z: -20.2, porte: 0.8, flor: 'verde', especie: 'ligustro' },
    { x: -3.25, z: 25, porte: 0.8, flor: 'verde', especie: 'extremosa' }, { x: -3.25, z: 37.5, porte: 0.9, flor: 'amarela' }, { x: -3.25, z: 52, porte: 0.9, flor: 'verde', especie: 'sibipiruna' },
    // de frente para os portões não tem árvore: é onde o carro abre para entrar
    { x: 3.3, z: -30.6, porte: 0.8, flor: 'verde', especie: 'extremosa' }, { x: 3.3, z: 25.2, porte: 0.85, flor: 'verde', especie: 'ligustro' },
  ],
  placas: [{ x: -3.05, z: -24, texto: 'maoUnica' }, { x: 3.05, z: -27.5, texto: 'rua' }],
  lixeiras: [{ x: 3.3, z: -16 }, { x: 3.3, z: 21 }, { x: -3.35, z: 30 }],
  coisas: [
    { nome: 'propaganda', x: -3.25, z: -25.5 },
    { nome: 'saco', x: 3.25, z: -15.2 }, { nome: 'saco', x: 3.2, z: -14.6 },
    { nome: 'orelhao', x: 3.35, z: -3.8, aoLongo: true },
    { nome: 'saco', x: 3.25, z: 21.8 },
  ],
  pintura: [
    { tipo: 'pedestres', z0: -22.8, z1: -20.8, retencao: [{ z: -23.6, sentido: 1 }] },
    { tipo: 'seta', x: -0.95, z: -6.5, sentido: 1 }, { tipo: 'seta', x: -0.95, z: 23, sentido: 1 },
    { tipo: 'portao', lado: 'direito', z0: SAIDA - 1.9, z1: SAIDA + 1.9 },
    { tipo: 'portao', lado: 'direito', z0: ENTRADA - 1.9, z1: ENTRADA + 1.9 },
  ],
  relevos: [
    { tipo: 'remendo', x: -0.8, z: -36.5, largura: 1.4, comprimento: 2.2, altura: 0.02 },
    { tipo: 'valeta', z: -27, comprimento: 1.4, fundo: 0.07 },
    { tipo: 'lombada', z: -18, comprimento: 2.2, altura: 0.08 },
    { tipo: 'bueiro', x: -1.2, z: -9.8, raio: 0.31, fundo: 0.03 },
    { tipo: 'remendo', x: -0.7, z: 3.6, largura: 1.5, comprimento: 2.6, altura: 0.018 },
    { tipo: 'buraco', x: 0.3, z: 6.6, raio: 0.42, fundo: 0.06 },
    { tipo: 'remendo', x: 0.6, z: 13.6, largura: 1.8, comprimento: 1.4, altura: -0.022 },
    { tipo: 'bueiro', x: -0.9, z: 20, raio: 0.31, fundo: 0.035 },
    { tipo: 'remendo', x: -1, z: 34, largura: 1.2, comprimento: 3, altura: 0.02 },
    { tipo: 'buraco', x: -1.7, z: 41, raio: 0.38, fundo: 0.055 },
    { tipo: 'remendo', x: 0, z: 45, largura: 4.6, comprimento: 0.8, altura: 0.022 },
  ],
};
