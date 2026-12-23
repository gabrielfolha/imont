import type { FichaCarro } from '../carros';
import type { Dono } from './identidade';
import { type Quat, type V3, cruz, deEixos, soma, sub, unitario, vezes } from '../fisica/matematica';
import type { Reacao } from '../quebra/reacoes';
import type { Plantada } from './arvores';

export type NomeObjeto =
  | 'carro' | 'muro' | 'poste' | 'arvore' | 'placa' | 'pilar' | 'lixeira' | 'parede'
  | 'laje' | 'mureta' | 'cone' | 'cavalete' | 'saco' | 'orelhao' | 'banco' | 'propaganda' | 'banca' | 'ponto' | 'entulho' | 'cacamba' | 'balcao' | 'vaso' | 'moto' | 'caixote' | 'portao' | 'degrau' | 'corrimao' | 'tapume' | 'toldo' | 'guarita' | 'cancela' | 'extintor' | 'grade' | 'mesa' | 'cadeira' | 'bandeirola' | 'corrente';

export type FormaObjeto =
  | { tipo: 'caixa'; meia: V3 }
  | { tipo: 'cilindro'; raio: number; altura: number }
  | { tipo: 'carro'; ficha: FichaCarro; cor: string; placa?: string; dono?: Dono };

/** Coisa parada em que o carro pode bater. `pos` é o centro (caixa, cilindro) ou o chão (carro). */
export interface Objeto {
  nome: NomeObjeto;
  forma: FormaObjeto;
  pos: V3;
  rot: Quat;
  /** Cor do desenho, para o que pode vir em várias. */
  cor?: string;
  /** Que árvore é, quando é uma. */
  arvore?: Plantada;
  /** Como reage a uma batida, quando não é o que o nome dele já diz (ver `quebra/reacoes`). */
  reacao?: Reacao;
  /** Até que altura, a partir da base, o muro é de tijolo: dali para cima é grade. Sem isto, ele inteiro. */
  cheio?: number;
  /** O resto da frente de que este muro ou portão faz parte: o que cai leva junto o vizinho que estava preso nele. */
  linha?: readonly Objeto[];
}

export const SEM_GIRO: Quat = [0, 0, 0, 1];

/** Assenta um carro no chão pelas quatro rodas. `rumo` 0 olha para +Z, positivo vira para +X. */
export function assentar(f: FichaCarro, x: number, z: number, rumo: number, altura: (x: number, z: number) => number): { pos: V3; rot: Quat } {
  const s = Math.sin(rumo);
  const c = Math.cos(rumo);
  const chao = (lx: number, lz: number): V3 => {
    const px = x + lx * c + lz * s;
    const pz = z - lx * s + lz * c;
    return [px, altura(px, pz), pz];
  };
  const e = f.entreEixos / 2;
  const b = f.bitolaDianteira / 2;
  const [de, dd, te, td] = [chao(b, e), chao(-b, e), chao(b, -e), chao(-b, -e)];
  const media = (p: V3, q: V3) => vezes(soma(p, q), 0.5);
  const frente = unitario(sub(media(de, dd), media(te, td)));
  const lado = sub(media(de, te), media(dd, td));
  const cima = unitario(cruz(frente, lado));
  return { pos: media(media(de, dd), media(te, td)), rot: deEixos(cruz(cima, frente), cima, frente) };
}
