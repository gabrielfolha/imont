import { modeloEm } from './modelo';

/** Como é a frente dos andares: sacadas soltas, sacadas de vidro, só janelas, listras deitadas ou sacada de fora a fora. */
export type JeitoDeFachada = 'sacadas' | 'vidro' | 'lisa' | 'listras' | 'corrida';

export interface PinturaDePredio {
  parede: string;
  /** Guarda de sacada, pilastra, listra e faixa: a segunda cor. */
  detalhe: string;
  /** Sem isto o jeito é sorteado. */
  jeito?: JeitoDeFachada;
  /** Cor da caixa do elevador, quando ela é pintada de outra cor. */
  topo?: string;
}

/**
 * Parede e segunda cor dos prédios altos, na proporção dos 43 que se reconhecem em fotos abertas da cidade (src/real/vistos.ts): metade
 * é branca, gelo ou creme com um detalhe escuro, um terço é bege, e um ou outro é cinza-azulado ou ocre.
 */
export const CORES: readonly (readonly [parede: string, detalhe: string])[] = [
  ['#f0eee8', '#4a4d54'], ['#e8dcc0', '#5f8fa5'], ['#eceae4', '#6b5f58'], ['#cfc3b0', '#f0ece2'], ['#f2f0ea', '#8f3f34'], ['#ddd3c4', '#7d5a46'],
  ['#e9e7e0', '#5f7f8f'], ['#efe6d2', '#a5603f'], ['#f0eee8', '#2f5a52'], ['#b9aa9a', '#ece6da'], ['#ebe9e3', '#b08a5e'], ['#d8cdb8', '#6d3a3a'],
  ['#a9b4bb', '#eceae4'], ['#f1efe9', '#7f8b90'], ['#cf9a45', '#8a4a34'], ['#e6e3da', '#3f5a66'], ['#e3d2c2', '#7b5348'], ['#e8e0cf', '#9a8f7c'],
];

/** A pintura de um prédio alto de que não se tem foto: sai do lugar no mapa, para vizinhos não saírem iguais e o de longe ser o mesmo de perto. */
export function pinturaEm(x: number, z: number): PinturaDePredio {
  const [parede, detalhe] = CORES[modeloEm(x, z).parede]!;
  return { parede, detalhe };
}
