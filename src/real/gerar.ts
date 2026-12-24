import type { Cercado } from '../cenario/construcao/frentes';
import { raioDaCopa } from '../cenario/plantas/arvores';
import type { PecaCrua } from '../marcos/bloco';
import type { PontoDeGente } from '../marcos/conhecidos/marco';
import type { CoisaLeve, Parada } from '../marcos/tipos';
import { type PlanoCalcadas, desenharCalcadas, planejarCalcadas, semRua, tecerCalcadas } from './calcadas';
import { plantarCampo } from './campo';
import { semearCapim } from './capim';
import { LOTES_DOS_MARCOS, comercioDeLonge, comercioDePerto } from './comercio';
import { type Bloco, type LoteReservado, chaveBloco } from './formato';
import { type Malha, Tecelao } from './malha';
import { tecerCruzamento } from './cruzamentos';
import { tecerPlacas } from './mobiliario';
import { esquinasDe, pintar } from './pintura';
import { tecerSinais } from './sinalizacao';
import { type PecasCruas, type PlacaNaMalha, type Soltas, recolher, soltasDe } from './soltas';
import { type MalhaCrua, construirPredios } from './fachadas';
import { Vizinhanca, carroDoLote, carrosGuardados, obraDe, tecerObra } from './moradas';
import { HoraDaGuia } from './hora-da-guia';
import { marcaDaRua } from './idade-asfalto';
import { COLADOS, type Parado, ruaDe } from './parados';
import type { Porta } from './portas';
import { tecerColisao } from './predios';
import { Chao, eixosDe, tecerTerreno } from './terreno';
import type { ArvoreDeQuintal } from './vazios';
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
  /** O que falhou ao gerar: o bloco sai sem aquela parte, nunca sem a rua. Vazio quando tudo deu certo. */
  avisos: string[];
  /** Bombas e calibradores, nas coordenadas da cidade. */
  paradas: Parada[];
  /** Carros estacionados nas ruas do bloco, em coordenadas da cidade: os do dia inteiro, cada um com as horas em que está ali (`estaNaHora`). */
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
function calcadasDe(i: number, j: number, bloco: Bloco | undefined, vizinhos: readonly Bloco[], chao: Chao, lado: number, leves: readonly CoisaLeve[]): PlanoCalcadas {
  const plano = bloco ? planejarCalcadas(bloco, [...vizinhos, LOTES_DOS_MARCOS], chao, lado) : semRua();
  plano.quintal.push(...plantarCampo(i, j, lado, vizinhos.flatMap((b) => b.predios), chao));
  bloco?.arvores.forEach(([x, z], k) => plano.quintal.push({ x, y: chao.altura(x, z), z, especie: ESPECIES[k % ESPECIES.length]!, porte: 0.9 + (k % 5) * 0.08, cheia: true }));
  // o que a loja põe na calçada cai como o resto do que há nela
  for (const { nome, ...lugar } of leves) plano.coisas.push({ nome, lugar });
  // num lote reservado pode haver casa em que se entra: copa nenhuma chega perto dele, nem a da calçada, que taparia a fachada
  const longe = (a: Pick<ArvoreDeQuintal, 'x' | 'z' | 'especie' | 'porte'>): boolean => chao.ateLote(a.x, a.z) > raioDaCopa(a.especie) * a.porte + 1;
  return { ...plano, arvores: plano.arvores.filter(longe), quintal: plano.quintal.filter(longe) };
}
const ESPECIES = ['sibipiruna', 'ligustro', 'ipe', 'extremosa'] as const;

/**
 * Gera o bloco (i, j). `vizinhos` são os blocos em volta que existem (o próprio incluído): as ruas deles puxam o terreno
 * perto da divisa. Um bloco sem arquivo sai só com o terreno: é o campo em volta da cidade.
 */
export function gerarBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): BlocoGerado {
  const [x0, z0] = [i * lado, j * lado];
  const t = new Tecelao(x0, z0);
  // cada parte por sua conta: a que falha fica de fora e deixa um aviso; rua, cruzamento e terreno saem sempre
  const avisos: string[] = [];
  const tentar = <T>(parte: string, fazer: () => T, senao: T): T => {
    try {
      return fazer();
    } catch (e) {
      avisos.push(`bloco ${i}_${j}, ${parte}: ${e instanceof Error ? e.message : String(e)}`);
      return senao;
    }
  };
  const chao = chaoDe(vizinhos, morro, lotes);
  // a rua da beira do bloco tem calçada de quem mora no vizinho, e a cidade não acaba na divisa
  const donos = vizinhos.flatMap((b) => b.predios);
  tentar('terreno', () => tecerTerreno(t, chao, x0, z0, lado, PASSO_TERRENO, donos), undefined);
  const bloco = vizinhos.find((b) => chaveBloco(b.i, b.j) === chaveBloco(i, j));
  const viz = new Vizinhanca(vizinhos);
  const comercio = tentar('comércios', () => comercioDeLonge(t, i, j, lado, bloco, chao, viz), { pecas: [], resto: bloco?.predios ?? [], leves: [], portas: [], paradas: [], gente: [] });
  const calcadas = tentar('calçadas', () => calcadasDe(i, j, bloco, vizinhos, chao, lado, comercio.leves), semRua());
  tentar('calçadas (malha)', () => tecerCalcadas(t, calcadas, 'canteiro'), undefined);
  const placas: PlacaNaMalha[] = [];
  const guardados: Parado[] = [];
  // na ordem em que `construirPredios` os desenha
  const cercados: Cercado[] = [];
  if (bloco) {
    const esquinas = esquinasDe(vizinhos);
    for (const v of bloco.vias) {
      const fileiras = tentar(`rua ${v.nome || v.trecho}`, () => tecerVia(t, v, donos, marcaDaRua(v)), null);
      if (fileiras) tentar(`pintura de ${v.nome || v.trecho}`, () => pintar(t, v, fileiras, esquinas), undefined);
    }
    for (const c of bloco.cruzamentos) {
      tentar(`cruzamento ${c.no}`, () => tecerCruzamento(t, c), undefined);
      placas.push(...tentar(`placas ${c.no}`, () => tecerPlacas(t, c), []));
      placas.push(...tentar(`sinais ${c.no}`, () => tecerSinais(t, c, esquinas), []));
    }
    for (const p of comercio.resto) {
      tentar('parede de prédio', () => {
        const obra = obraDe(p, chao, viz);
        if (obra) {
          cercados.push(...(obra.cercados ?? []));
          tecerObra(t, obra);
          guardados.push(...carrosGuardados(obra, p));
        } else tecerColisao(t, p, chao.altura);
      }, undefined);
    }
  }
  guardados.push(...lotes.filter((l) => Math.floor(l.x / lado) === i && Math.floor(l.z / lado) === j).flatMap(carroDoLote));
  // a entrada dos lotes abertos tem 4,4 m: carro parado a menos de 6 m do meio dela, do lado da rua em que ela fica, sai
  // e na esquina torta a fila de uma rua não entra na da outra
  const parados: Parado[] = [];
  const guia = new HoraDaGuia(donos, calcadas);
  for (const c of [...(bloco?.vias.flatMap((v) => tentar(`carros parados ${v.trecho}`, () => guia.parados(v), [])) ?? []), ...guardados]) {
    if (comercio.portas.some((q) => q.aberto && Math.hypot(q.x - c.x, q.z - c.z) < 6) || parados.some((o) => ruaDe(o) !== ruaDe(c) && Math.hypot(o.x - c.x, o.z - c.z) < COLADOS)) continue;
    parados.push(c);
  }
  const casas = tentar('prédios', () => construirPredios(comercio.resto, chao, x0, z0, lado, true, viz, (m) => desenharCalcadas(m, calcadas)), { malhas: [], falhas: 0, portas: [], pecas: { coisas: recolher([], []), vaos: recolher([], []), muros: recolher([], []) } });
  const dasCalcadas = tentar('soltas', () => soltasDe(calcadas), { coisas: [], vaos: [], cercados: [] });
  const soltas: Soltas = { ...dasCalcadas, cercados: [...cercados, ...dasCalcadas.cercados], placas };
  return { i, j, x0, z0, avisos, malhas: t.malhas(), predios: casas.malhas, soltas, pecas: casas.pecas, comercio: comercio.pecas, parados, portas: [...comercio.portas, ...casas.portas], paradas: comercio.paradas, gente: comercio.gente };
}

/** Os prédios do bloco com tudo: janelas, grades, muros e quintais. É pesado, então só se pede para o que está perto. */
export function detalharBloco(i: number, j: number, lado: number, vizinhos: readonly Bloco[], morro: (x: number, z: number) => number, lotes: readonly LoteReservado[] = []): { malhas: MalhaCrua[]; pecas: PecasCruas; comercio: PecaCrua[]; falhas: number } {
  const chao = chaoDe(vizinhos, morro, lotes);
  const bloco = vizinhos.find((b) => b.i === i && b.j === j);
  const viz = new Vizinhanca(vizinhos);
  const { pecas, resto, leves } = comercioDePerto(i, j, lado, bloco, chao, viz);
  const calcadas = calcadasDe(i, j, bloco, vizinhos, chao, lado, leves);
  const verde = (m: Parameters<typeof semearCapim>[0]) => {
    desenharCalcadas(m, calcadas);
    semearCapim(m, i, j, lado, vizinhos.flatMap((b) => b.predios), chao, lotes);
  };
  return { ...construirPredios(resto, chao, i * lado, j * lado, lado, false, viz, verde), comercio: pecas };
}
