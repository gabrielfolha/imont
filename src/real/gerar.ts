import type { PecaCrua } from '../marcos/bloco';
import type { PontoDeGente } from '../marcos/conhecidos/marco';
import type { Parada } from '../marcos/tipos';
import { type PlanoCalcadas, desenharCalcadas, planejarCalcadas, semRua, tecerCalcadas } from './calcadas';
import { plantarCampo } from './campo';
import { LOTES_DOS_MARCOS, comercioDeLonge, comercioDePerto } from './comercio';
import { type Bloco, type LoteReservado, chaveBloco } from './formato';
import { type Malha, Tecelao } from './malha';
import { tecerCruzamento } from './cruzamentos';
import { tecerPlacas } from './mobiliario';
import { type PecasCruas, type PlacaNaMalha, type Soltas, soltasDe } from './soltas';
import { type MalhaCrua, construirPredios } from './fachadas';
import { Vizinhanca, carrosGuardados, obraDe, tecerObra } from './moradas';
import { COLADOS, type Parado, carrosParados } from './parados';
import type { Porta } from './portas';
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
  /** O que um carro derruba neste bloco, em coordenadas da cidade, e que trecho dos prédios de longe é de cada coisa. */
  soltas: Soltas;
  pecas: PecasCruas;
  /** Comércios e pontos conhecidos, também na versão de longe. */
  comercio: PecaCrua[];
  /** Bombas e calibradores, nas coordenadas da cidade. */
  paradas: Parada[];
  /** Carros estacionados nas ruas do bloco, em coordenadas da cidade. */
  parados: Parado[];
  /** Por onde se entra em cada prédio. */
  portas: Porta[];
  /** Bancos e cantos dos pontos conhecidos em que cabe gente. */
  gente: PontoDeGente[];
}

/** O terreno desta vizinhança: é uma função só das ruas em volta e do morro, então emenda de bloco a bloco. */
export function chaoDe(vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): Chao {
  return new Chao(morro, eixosDe(vizinhos), lotes);
}

/** O que fica em pé nas calçadas e fecha os vazios, com as árvores que o mapa tem e as do campo em volta. */
function calcadasDe(i: number, j: number, bloco: Bloco | undefined, vizinhos: readonly Bloco[], chao: Chao, lado: number): PlanoCalcadas {
  const plano = bloco ? planejarCalcadas(bloco, [...vizinhos, LOTES_DOS_MARCOS], chao, lado) : semRua();
  plano.quintal.push(...plantarCampo(i, j, lado, vizinhos.flatMap((b) => b.predios), chao));
  bloco?.arvores.forEach(([x, z], k) => plano.quintal.push({ x, y: chao.altura(x, z), z, especie: ESPECIES[k % ESPECIES.length]!, porte: 0.9 + (k % 5) * 0.08, cheia: true }));
  return plano;
}
const ESPECIES = ['sibipiruna', 'ligustro', 'ipe', 'extremosa'] as const;

/**
 * Gera o bloco (i, j). `vizinhos` são os blocos em volta que existem (o próprio incluído): as ruas deles puxam o terreno
 * perto da divisa. Um bloco sem arquivo sai só com o terreno: é o campo em volta da cidade.
 */
export function gerarBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): BlocoGerado {
  const [x0, z0] = [i * lado, j * lado];
  const t = new Tecelao(x0, z0);
  const chao = chaoDe(vizinhos, morro, lotes);
  // a rua da beira do bloco tem calçada de quem mora no vizinho, e a cidade não acaba na divisa
  const donos = vizinhos.flatMap((b) => b.predios);
  tecerTerreno(t, chao, x0, z0, lado, PASSO_TERRENO, donos);
  const bloco = vizinhos.find((b) => chaveBloco(b.i, b.j) === chaveBloco(i, j));
  const comercio = comercioDeLonge(t, i, j, lado, bloco, chao);
  const calcadas = calcadasDe(i, j, bloco, vizinhos, chao, lado);
  tecerCalcadas(t, calcadas, 'colisao', 'canteiro');
  const placas: PlacaNaMalha[] = [];
  const viz = new Vizinhanca(vizinhos);
  const guardados: Parado[] = [];
  if (bloco) {
    for (const v of bloco.vias) tecerVia(t, v, donos);
    for (const c of bloco.cruzamentos) {
      tecerCruzamento(t, c);
      placas.push(...tecerPlacas(t, c));
    }
    for (const p of comercio.fechados) {
      const obra = obraDe(p, chao, viz);
      if (obra) {
        tecerObra(t, obra);
        guardados.push(...carrosGuardados(obra, p));
      } else tecerColisao(t, p, chao.altura);
    }
  }
  // a entrada dos lotes abertos tem 4,4 m: carro parado a menos de 6 m do meio dela, do lado da rua em que ela fica, sai
  // e na esquina torta a fila de uma rua não entra na da outra
  const parados: Parado[] = [];
  for (const c of [...(bloco?.vias.flatMap(carrosParados) ?? []), ...guardados]) {
    if (comercio.portas.some((q) => q.aberto && Math.hypot(q.x - c.x, q.z - c.z) < 6) || parados.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < COLADOS)) continue;
    parados.push(c);
  }
  const casas = construirPredios(comercio.resto, chao, x0, z0, lado, true, viz, (m) => desenharCalcadas(m, calcadas));
  const soltas = { ...soltasDe(calcadas), placas };
  return { i, j, x0, z0, malhas: t.malhas(), predios: casas.malhas, soltas, pecas: casas.pecas, comercio: comercio.pecas, parados, portas: [...comercio.portas, ...casas.portas], paradas: comercio.paradas, gente: comercio.gente };
}

/** Os prédios do bloco com tudo: janelas, grades, muros e quintais. É pesado, então só se pede para o que está perto. */
export function detalharBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): { malhas: MalhaCrua[]; pecas: PecasCruas; comercio: PecaCrua[]; falhas: number } {
  const chao = chaoDe(vizinhos, morro, lotes);
  const bloco = vizinhos.find((b) => b.i === i && b.j === j);
  const { pecas, resto } = comercioDePerto(i, j, lado, bloco, chao);
  const calcadas = calcadasDe(i, j, bloco, vizinhos, chao, lado);
  return { ...construirPredios(resto, chao, i * lado, j * lado, lado, false, new Vizinhanca(vizinhos), (m) => desenharCalcadas(m, calcadas)), comercio: pecas };
}
