import type { PecaCrua } from '../marcos/bloco';
import { comercioDeLonge, comercioDePerto } from './comercio';
import { type Bloco, chaveBloco } from './formato';
import { type Malha, Tecelao } from './malha';
import { tecerCruzamento } from './cruzamentos';
import { tecerArvore, tecerMobiliario, tecerSemaforos } from './mobiliario';
import { type MalhaCrua, construirPredios } from './fachadas';
import { tecerColisao } from './predios';
import { Chao, eixosDe, tecerTerreno } from './terreno';
import { tecerVia } from './vias';

/** Passo da grade do terreno, em metros. */
export const PASSO_TERRENO = 2;

/** Tudo de um bloco pronto para desenhar e para a física. As posições são relativas ao canto (x0, z0) do bloco. */
export interface BlocoGerado {
  i: number;
  j: number;
  x0: number;
  z0: number;
  malhas: Malha[];
  /** Os prédios na versão de ver de longe, com as construções do cenário. */
  predios: MalhaCrua[];
  /** Comércios e pontos conhecidos, também na versão de longe. */
  comercio: PecaCrua[];
}

/** O terreno desta vizinhança: é uma função só das ruas em volta e do morro, então emenda de bloco a bloco. */
export function chaoDe(vizinhos: readonly Bloco[], morro: (x: number, z: number) => number): Chao {
  return new Chao(morro, eixosDe(vizinhos));
}

/**
 * Gera o bloco (i, j). `vizinhos` são os blocos em volta que existem (o próprio incluído): as ruas deles puxam o terreno
 * perto da divisa. Um bloco sem arquivo sai só com o terreno: é o campo em volta da cidade.
 */
export function gerarBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number): BlocoGerado {
  const [x0, z0] = [i * lado, j * lado];
  const t = new Tecelao(x0, z0);
  const chao = chaoDe(vizinhos, morro);
  tecerTerreno(t, chao, x0, z0, lado, PASSO_TERRENO);
  const bloco = vizinhos.find((b) => chaveBloco(b.i, b.j) === chaveBloco(i, j));
  const comercio = comercioDeLonge(t, i, j, lado, bloco, chao);
  if (bloco) {
    for (const v of bloco.vias) {
      tecerVia(t, v);
      tecerMobiliario(t, v);
    }
    for (const c of bloco.cruzamentos) {
      tecerCruzamento(t, c);
      tecerSemaforos(t, c);
    }
    for (const p of comercio.fechados) tecerColisao(t, p, chao.altura);
    bloco.arvores.forEach(([x, z], k) => tecerArvore(t, x, chao.altura(x, z), z, (i * 7717 + j * 911 + k) >>> 0));
  }
  return { i, j, x0, z0, malhas: t.malhas(), predios: construirPredios(comercio.resto, chao, x0, z0, true).malhas, comercio: comercio.pecas };
}

/** Os prédios do bloco com tudo: janelas, grades, muros e quintais. É pesado, então só se pede para o que está perto. */
export function detalharBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number): { malhas: MalhaCrua[]; comercio: PecaCrua[]; falhas: number } {
  const chao = chaoDe(vizinhos, morro);
  const { pecas, resto } = comercioDePerto(i, j, lado, vizinhos.find((b) => b.i === i && b.j === j), chao);
  return { ...construirPredios(resto, chao, i * lado, j * lado, false), comercio: pecas };
}
