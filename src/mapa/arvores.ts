import type { Arvore, EspecieArvore } from './configRua';

/** As de rua e as que só nascem em praça e quintal. */
export type EspeciePlantada = EspecieArvore | 'araucaria' | 'bananeira';

/** O que o desenho, a física e o jeito de cair precisam saber de cada espécie, em metros, no porte 1. */
export interface MedidasEspecie {
  /** Altura da forquilha, altura total e raio da copa. */
  tronco: number;
  alto: number;
  copa: number;
  /** Raio do pé. */
  pe: number;
}

export const ESPECIES: Readonly<Record<EspeciePlantada, MedidasEspecie>> = {
  ligustro: { tronco: 2.15, alto: 5.2, copa: 1.95, pe: 0.13 },
  sibipiruna: { tronco: 2.7, alto: 7.4, copa: 3.1, pe: 0.14 },
  extremosa: { tronco: 1.75, alto: 4.4, copa: 1.6, pe: 0.09 },
  ipe: { tronco: 2.4, alto: 6.4, copa: 2.5, pe: 0.13 },
  jeriva: { tronco: 6.2, alto: 7.6, copa: 2.3, pe: 0.135 },
  araucaria: { tronco: 10.4, alto: 13, copa: 3.6, pe: 0.3 },
  bananeira: { tronco: 2.1, alto: 3, copa: 1.7, pe: 0.13 },
};

/** Quanto a madeira resiste, perto de um pinheiro da mesma grossura: ipê é das mais duras que existem, e a bananeira nem madeira tem. */
const DUREZA: Readonly<Record<EspeciePlantada, number>> = { ligustro: 1.6, sibipiruna: 1.7, extremosa: 1, ipe: 2.2, jeriva: 1.4, araucaria: 1.1, bananeira: 0.08 };
/** O tronco afina do pé até a altura do peito, que é onde se mede uma árvore. */
const NO_PEITO = 0.86;

/** Que árvore é esta no mapa. O porte vale para ela inteira. */
export interface Plantada {
  especie: EspeciePlantada;
  porte: number;
}

export interface MedidasArvore {
  /** Tronco fino ou mole: quebra com batida de carro e tomba leve. */
  fina: boolean;
  /** Raio do pé, raio à altura do peito e altura do tronco, em metros. */
  raio: number;
  peito: number;
  tronco: number;
  /** Altura do meio da copa e raio dela. */
  copa: number;
  raioCopa: number;
  dureza: number;
}

/** A espécie de uma árvore de rua; sem ela dita, sai da flor e de um rodízio. */
export const especieDe = (a: Arvore, i: number): EspecieArvore => a.especie ?? (a.flor === 'amarela' ? 'ipe' : (['ligustro', 'sibipiruna', 'ligustro', 'extremosa'] as const)[i % 4]!);

export const raioDoTronco = ({ especie, porte }: Plantada): number => ESPECIES[especie].pe * porte;

/** A árvore inteira, pronta para a física e para quem a derruba. */
export function medidasDaArvore(a: Plantada): MedidasArvore {
  const { tronco, alto, copa } = ESPECIES[a.especie];
  const raio = raioDoTronco(a);
  return {
    fina: raio < 0.11 || DUREZA[a.especie] < 0.5, raio, peito: raio * NO_PEITO, tronco: tronco * a.porte, copa: (a.especie === 'jeriva' ? alto - 0.9 : tronco + (alto - tronco) * 0.45) * a.porte,
    raioCopa: copa * a.porte, dureza: DUREZA[a.especie],
  };
}
