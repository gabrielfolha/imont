import type { FichaCarro } from '../carros';
import { sorteio } from '../cenario/ruido';
import type { Marcha } from '../fisica/trem';
import type { Objeto } from './objetos';
import { PREDIO } from './rua';

/** De quem é o carro ou quem mora ali. O `id` é o mesmo em qualquer lugar do jogo. */
export interface Dono {
  tipo: 'casa' | 'pessoa' | 'cliente';
  id: string;
}

/** Dono do carro que se escolhe na garagem. */
export const DO_JOGADOR: Dono = { tipo: 'pessoa', id: 'jogador' };
/** O carro dele leva sempre esta placa, seja qual for o da garagem. Com vogal e sem letra no fim, nenhuma outra do jogo é igual. */
export const PLACA_DO_JOGADOR = 'IMT 2011';

export interface Identidade {
  /** Única no mundo inteiro. */
  placa: string;
  cor: string;
  /** Id da ficha. */
  modelo: string;
  dono: Dono;
}

/** Como o dono deixou o carro. */
export interface Parada {
  freioMao: number;
  marcha: Marcha;
  /** Tranco, em m/s ganhos de uma vez, que solta o freio de mão deste carro: cabo novo segura mais. */
  cabo: number;
}

/** Sem vogais, para a placa nunca formar palavra. */
const LETRAS = 'BCDFGHJKLMNPRSTVXZ';
const TOTAL = LETRAS.length ** 4 * 1000;
/** Sem fator em comum com `TOTAL`: anda pela lista toda aos saltos e só repete depois de passar por todas. */
const SALTO = 60_000_011;

/**
 * Placa de número `n`. Números diferentes dão sempre placas diferentes. O formato (três letras, três números
 * e uma letra) é do jogo: nenhuma placa de verdade no Brasil é assim, então ela nunca é a de alguém.
 */
export function placaDe(n: number, semente = 0): string {
  let k = (n * SALTO + semente * 7_919 + 31_337) % TOTAL;
  const tirar = (base: number): number => {
    const resto = k % base;
    k = Math.floor(k / base);
    return resto;
  };
  const fim = LETRAS[tirar(18)]!;
  const numero = String(tirar(1000)).padStart(3, '0');
  return `${LETRAS[tirar(18)]!}${LETRAS[tirar(18)]!}${LETRAS[tirar(18)]!} ${numero}${fim}`;
}

/** Quem mora em frente a este ponto da rua do jogo: um terreno a cada 9 m, dos dois lados. */
export function casaEm(x: number, z: number): Dono {
  if (x < PREDIO.x1 && x > PREDIO.x0 && z > PREDIO.z0 && z < PREDIO.z1) return { tipo: 'casa', id: 'predio' };
  return { tipo: 'casa', id: `casa-${x > 0 ? 'e' : 'd'}${Math.floor((z + 100) / 9)}` };
}

/** Documento do carro número `n`: na mesma semente, o mesmo carro tem sempre a mesma placa e o mesmo dono. */
export function identificar(n: number, o: Objeto & { forma: { tipo: 'carro' } }, semente = 0, casa = casaEm): Identidade {
  const r = sorteio(semente * 7919 + n * 104_729 + 3);
  // a maioria para na porta de casa; o resto está de visita
  const dono: Dono = r() < 0.7 ? casa(o.pos[0], o.pos[2]) : { tipo: 'pessoa', id: `pessoa-${semente}-${n}` };
  return { placa: placaDe(n, semente), cor: o.forma.cor, modelo: o.forma.ficha.id, dono };
}

/** Quase todo mundo puxa o freio de mão e deixa engatado; alguns esquecem um dos dois no plano. */
export function comoParou(n: number, { transmissao }: FichaCarro, naLadeira: boolean, semente = 0): Parada {
  const r = sorteio(semente * 7919 + n * 104_729 + 11);
  const [esquece, cabo] = [r(), 3.1 + 1.7 * r()];
  const automatico = transmissao.tipo !== 'manual';
  const soltou = !naLadeira && esquece > 0.88;
  return { freioMao: soltou ? 0 : 1, marcha: automatico ? 'P' : !soltou && esquece < 0.3 ? 'N' : '1', cabo };
}
