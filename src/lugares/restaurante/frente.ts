import type { Pedaco } from '../../mapa/pedaco';
import { calcadaDoRestaurante } from '../morro';
import { CORTE } from '../pitangueira';

/** O que há entre a porta do restaurante e a rua, onde quer que ele esteja. */
export interface Frente {
  /** Da fachada à guia, em metros. */
  guia: number;
  /** Altura da calçada encostada na fachada, contada do piso do lote. */
  calcada(x: number): number;
}

/** O lote do restaurante, com a frente que ele tem naquele lugar. */
export interface Restaurante extends Pedaco {
  readonly frente: Frente;
}

export const NA_PITANGUEIRA: Frente = { guia: CORTE.calcada, calcada: calcadaDoRestaurante };

export const ehRestaurante = (p: Pedaco): p is Restaurante => 'frente' in p;
