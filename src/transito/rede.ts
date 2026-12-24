import type { RedeAPe } from '../pessoas/mente/rede';
import type { Linha, P2 } from './linha';
import type { Retorno } from './manobra';
import type { Semaforo } from './semaforo';

/** Um pedaço de pista em que se anda numa direção só: um quarteirão ou o caminho de uma rua à outra dentro do cruzamento. */
export interface Via {
  id: string;
  linha: Linha;
  largura: number;
  /** Do meio dela até a guia da direita. */
  guia: number;
  /** Largura da calçada da direita. */
  calcada: number;
  /** Do meio dela até o carro parado ou a guia de cada lado; infinito onde há outra faixa no meio. */
  livre?: { esquerda: number; direita: number };
  /** As vias do lado, na mesma rua. */
  aoLado?: { esquerda: string | null; direita: string | null; mesmoSentido: boolean };
  /** Velocidade de quem tem a pista livre, m/s. */
  limite: number;
  /** Por onde se pode seguir no fim dela. */
  depois: readonly string[];
  /** Só as de rua sem saída: onde e como se dá a volta para sair pela outra faixa, que é a única de `depois`. */
  retorno?: Retorno;
  /** Só as de dentro de cruzamento. */
  passa?: Passagem;
  /** Faixas de pedestre que ela cruza: onde parar antes e onde a faixa acaba. */
  faixas: readonly { travessia: string; s: number; fim: number }[];
  /** Entradas de garagem, posto e estacionamento que dão nela: o meio e meia largura, em metros. Ninguém para na frente delas numa fila. */
  bocas?: readonly { s: number; meia: number }[];
  /** Lombadas e valetas que a atravessam: o meio e meio comprimento, em metros, e a quanto se passa por elas, m/s. */
  baques?: readonly { s: number; meia: number; v: number }[];
  /** A rua diz a mão dela, pela linha pintada ou por ser de mão única: quem vem ao contrário está errado. */
  diz?: true;
}

/** Metro da faixa além do qual ninguém entra nela nem sai de uma vaga: o fim, ou onde se dá a volta. */
export const ateOnde = (v: Via): number => (v.retorno ? v.retorno.s + 3 : v.linha.total);

export interface Passagem {
  cruzamento: string;
  /** Para que lado vira: 1 esquerda, 0 reto, -1 direita. */
  vira: -1 | 0 | 1;
  /** Farol que libera a entrada, se há. */
  grupo: string | null;
  /** Vias do mesmo cruzamento que passam por cima desta. `cede`: elas têm preferência sobre ela. */
  cruza: readonly { via: string; cede: boolean }[];
  /** Vias que saem da mesma faixa, e por quantos metros vão uma em cima da outra. */
  junto: readonly { via: string; ate: number }[];
  /** Só na rotatória: em que metro começa a dar seta para a direita, para sair. */
  saiEm?: number;
  /** Tem PARE no chão: para de verdade antes de entrar. */
  pare?: true;
  /** Sem farol, e alguém passa na frente dele: chega devagar, olhando. */
  olha?: true;
}

export interface RedeViaria {
  vias: ReadonlyMap<string, Via>;
  farois: ReadonlyMap<string, Semaforo>;
  /** Pontos de ônibus: em que metro de cada via para o para-choque da frente. */
  pontos?: ReadonlyMap<string, number>;
}

/** Os dois postes de uma faixa com farol, vistos por quem chega de carro. */
export interface PosteDeFarol {
  cruzamento: string;
  /** Farol dos carros que chegam por aqui; nulo onde só se sai do cruzamento. */
  grupo: string | null;
  /** Faixa de pedestre que atravessa a rua entre os dois. */
  faixa: string;
  direita: P2;
  esquerda: P2;
  /** Para onde andam os carros que chegam. */
  rumo: number;
}

/** Ruas, faixas e calçadas de um lugar. */
export interface Bairro extends RedeViaria {
  aPe: RedeAPe;
  postes: readonly PosteDeFarol[];
}
