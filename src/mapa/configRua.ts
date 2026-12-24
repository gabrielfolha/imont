import type { Coisa } from './coisas';
import type { Piso } from './pisos';
import type { FormaRua, LadoRua } from './perfilRua';

/** O que se planta em calçada. Quintal e morro têm outras. */
export type EspecieArvore = 'ligustro' | 'sibipiruna' | 'extremosa' | 'ipe' | 'jeriva';

export interface Arvore {
  x: number;
  z: number;
  porte: number;
  flor: 'amarela' | 'verde';
  /** Sem isto, sai da flor e de um rodízio. */
  especie?: EspecieArvore;
}

export type TextoPlaca = 'vaga' | 'rua' | 'maoUnica';

/**
 * Um terreno de frente para a rua, entre z0 e z1, com a frente na linha dos muros. A cara sai por sorteio com semente.
 * A altura do chão na frente dele vem de `alturasDoLote` (pedacoRua.ts), que já conta ladeira, tombo e degraus.
 */
export interface Lote {
  lado: LadoRua;
  z0: number;
  z1: number;
  tipo: 'casa' | 'loja' | 'muro';
  /** Meio do portão de garagem, se tiver. */
  portao?: number;
  /** O mesmo, no lote em que nenhuma vaga nem guia rebaixada conta com ele: sorteado com o lote. */
  garagem?: number;
}

export type Pintura =
  /** Linha tracejada no eixo, com os trechos em que ela some. */
  | { tipo: 'eixo'; pula?: readonly [number, number][] }
  /** Faixa de pedestres atravessada, com linha de retenção para quem vem de cada lado. */
  | { tipo: 'pedestres'; z0: number; z1: number; retencao: readonly { z: number; sentido: 1 | -1 }[] }
  | { tipo: 'retencao'; z: number; sentido: 1 | -1 }
  /** Hachura de não estacionar em frente a portão. */
  | { tipo: 'portao'; lado: LadoRua; z0: number; z1: number }
  /** Seta de mão única no chão. */
  | { tipo: 'seta'; x: number; z: number; sentido: 1 | -1 };

/** Uma rua inteira em dados: corte, terrenos, mobiliário e pintura. */
export interface ConfigRua extends FormaRua {
  id: string;
  nome: string;
  semente: number;
  /** 0 é mão dupla; 1 e -1 é mão única para +Z ou -Z. */
  mao: 0 | 1 | -1;
  /** Piso da pista; sem isto, asfalto bom. */
  pista?: Piso;
  /** km/h. */
  limite: number;
  /** Largura de cada faixa de rolamento e de estacionar. */
  larguraFaixa: number;
  larguraVaga: number;
  estaciona: readonly LadoRua[];
  lotes: readonly Lote[];
  postes: readonly { x: number; z: number }[];
  arvores: readonly Arvore[];
  placas: readonly { x: number; z: number; texto: TextoPlaca }[];
  lixeiras: readonly { x: number; z: number }[];
  /** Banca, ponto, orelhão, caçamba, saco de lixo: o que mais ocupa a calçada e a beira da pista. */
  coisas?: readonly Coisa[];
  pintura: readonly Pintura[];
}
