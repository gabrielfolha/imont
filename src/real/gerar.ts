import { type Bloco, type LoteReservado, chaveBloco } from './formato';
import { type Malha, Tecelao } from './malha';
import { tecerCruzamento } from './cruzamentos';
import { tecerArvore, tecerMobiliario, tecerSemaforos } from './mobiliario';
import { type MalhaCrua, construirPredios } from './fachadas';
import { type Parado, carrosParados } from './parados';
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
  /** Carros estacionados nas ruas do bloco, em coordenadas da cidade. */
  parados: Parado[];
}

/** O terreno desta vizinhança: é uma função só das ruas em volta e do morro, então emenda de bloco a bloco. */
export function chaoDe(vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): Chao {
  return new Chao(morro, eixosDe(vizinhos), lotes);
}

/**
 * Gera o bloco (i, j). `vizinhos` são os blocos em volta que existem (o próprio incluído): as ruas deles puxam o terreno
 * perto da divisa. Um bloco sem arquivo sai só com o terreno: é o campo em volta da cidade.
 */
export function gerarBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): BlocoGerado {
  const [x0, z0] = [i * lado, j * lado];
  const t = new Tecelao(x0, z0);
  const chao = chaoDe(vizinhos, morro, lotes);
  tecerTerreno(t, chao, x0, z0, lado, PASSO_TERRENO);
  const bloco = vizinhos.find((b) => chaveBloco(b.i, b.j) === chaveBloco(i, j));
  if (bloco) {
    for (const v of bloco.vias) {
      tecerVia(t, v);
      tecerMobiliario(t, v);
    }
    for (const c of bloco.cruzamentos) {
      tecerCruzamento(t, c);
      tecerSemaforos(t, c);
    }
    for (const p of bloco.predios) tecerColisao(t, p, chao.altura);
    bloco.arvores.forEach(([x, z], k) => tecerArvore(t, x, chao.altura(x, z), z, (i * 7717 + j * 911 + k) >>> 0));
  }
  return { i, j, x0, z0, malhas: t.malhas(), predios: bloco ? construirPredios(bloco.predios, chao, x0, z0, true).malhas : [], parados: bloco ? bloco.vias.flatMap(carrosParados) : [] };
}

/** Os prédios do bloco com tudo: janelas, grades, muros e quintais. É pesado, então só se pede para o que está perto. */
export function detalharBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): { malhas: MalhaCrua[]; falhas: number } {
  const bloco = vizinhos.find((b) => b.i === i && b.j === j);
  if (!bloco) return { malhas: [], falhas: 0 };
  return construirPredios(bloco.predios, chaoDe(vizinhos, morro, lotes), i * lado, j * lado, false);
}
