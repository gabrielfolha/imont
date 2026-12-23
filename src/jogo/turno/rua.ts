import type { FichaCarro } from '../../carros';
import type { Pose } from '../../mapa/vaga';
import { type Ponto, curva, direita, reta } from './caminho';
import { FIM_DA_FAIXA, RUMO_DA_FAIXA, naFaixaEm } from './faixa';
import type { Sitio } from './sitio';

/** De quanto em quanto se olha a rua, e a meia largura do que precisa estar livre, em metros. */
const PASSO = 0.5;
const MEIA = 0.95;
/** De quão longe do portão de saída ele vem, e até onde vai. */
const VEM = 34;
const VAI = 60;
/**
 * A quantos metros da guia anda quem chega, na ordem em que se tenta: longe o bastante para entrar no portão de uma vez só
 * e, com carro parado na guia, o que precisar para passar ao lado dele.
 */
const PISTAS = [2.2, 2.6, 3, 3.4, 3.8, 4.2] as const;
/** Raio com que entra no portão. */
const RAIO = 5.1;
/** Metros de rua para encostar na guia ou sair dela. */
const ENCOSTA = 9;
/** Entre a lataria e a guia. */
const DA_GUIA = 0.3;
/** Daqui para trás se procura de onde ele vem: antes do portão de saída. */
const ANTES_DA_SAIDA = -10;
/** Meio dos carros que esperam na guia, do primeiro ao último: fora da boca do portão de saída e da faixa de pedestres. */
const ESPERAS = [-17.6, -26.3, -32.2] as const;
/** Um carro parado mais perto que isto (m) da linha está nela. */
const NA_LINHA = 2.15;
/** Quem vem devagar passa a um palmo dos carros parados do outro lado. */
const RENTE = 1.95;
/** Onde começa a curva do portão. */
const NA_CURVA = naFaixaEm(0)[0] - RAIO * Math.cos(RUMO_DA_FAIXA);
const FILA = 5.4;
/** Atrás de um carro parado, do eixo de trás de quem aparece ao meio do outro; e do eixo ao meio dele mesmo. */
const [ATRAS, MEIO] = [7.5, 1.3];
/** De quanto em quanto da rua se procura de onde ele pode vir, em metros. */
const VAO = 1.5;
/** Ninguém aparece com um carro passando a menos disto (m), nem a menos disto na mesma linha. */
const [AO_LADO, NA_MESMA] = [7, 13];
/** Quem vai embora se afasta da guia até um destes (m): o primeiro em que a rua está livre ou, com carro parado em todos, o que vai mais longe. */
const NO_MEIO = [1.5, 2.6, 3.4] as const;
/** Mais torto que isto (rad), não sai de frente pela rua. */
const TORTO = 0.6;

const seguinte = (p: Pose, d: number): Pose => ({ ...p, x: p.x + Math.sin(p.rumo) * d, z: p.z + Math.cos(p.rumo) * d });

/** Quantos metros de rua lisa há a partir de `p`, no rumo dele ou de ré, até `maximo`. */
function lisa(s: Sitio, p: Pose, sentido: 1 | -1, maximo: number, para: (q: Pose) => boolean = () => false): number {
  const [cx, cz] = [Math.cos(p.rumo) * MEIA, -Math.sin(p.rumo) * MEIA];
  for (let d = PASSO; d <= maximo; d += PASSO) {
    // para-choque incluído
    const q = seguinte(p, sentido * (d + 2.4));
    if (!s.rodavel(q.x + cx, q.z + cz) || !s.rodavel(q.x - cx, q.z - cz) || para(seguinte(p, sentido * d))) return d - PASSO;
  }
  return maximo;
}

const noChao = (o: Pose): boolean => (o.y ?? 0) < 1.6;
const naFila = (outros: readonly Pose[], q: Pose): boolean => outros.some((o) => noChao(o) && Math.abs(o.z - q.z) < NA_LINHA && Math.abs(o.x - q.x) < FILA);

const NA_RUA = Math.PI / 2;

/** Uma linha da rua, ao longo da guia: de onde ela é lisa até a curva do portão. */
interface Linha {
  z: number;
  de: number;
}
const medidas = new WeakMap<Sitio, readonly Linha[]>();
/** As linhas por onde dá para vir. A rua não muda: mede-se uma vez só, que na cidade cada pergunta custa. */
function linhas(s: Sitio): readonly Linha[] {
  let l = medidas.get(s);
  if (!l) {
    const todas = PISTAS.map((m) => {
      const p: Pose = { x: ANTES_DA_SAIDA, z: -s.frente.guia - m, rumo: NA_RUA };
      const vai = NA_CURVA - p.x;
      return { z: p.z, de: p.x - lisa(s, p, -1, VEM), vai: lisa(s, p, 1, vai) === vai };
    });
    medidas.set(s, (l = todas.filter((t, i) => i === 0 || t.vai)));
  }
  return l;
}

const perto = (p: Pose, x: number, z: number): boolean => Math.hypot(p.x - x, p.z - z) < AO_LADO || (Math.abs(p.z - z) < RENTE && Math.abs(p.x - x) < NA_MESMA);

/** Onde estão, ao longo da rua, os carros que não deixam passar por esta linha. */
const naLinha = (outros: readonly Pose[], z: number): number[] => outros.filter((o) => noChao(o) && (o.z > z ? o.z - z < NA_LINHA : z - o.z < RENTE)).map((o) => o.x);

/**
 * De onde pode vir quem chega, o melhor primeiro: de onde a rua está livre até o portão e, em cada caso, o mais longe. Vazio, a
 * rua está tomada. `outros` são os carros parados e `andando`, os que passam. Meio do eixo de trás.
 */
export function nascentes(s: Sitio, outros: readonly Pose[] = [], andando: readonly Pose[] = []): Ponto[] {
  const passando = andando.filter(noChao);
  const lugares = linhas(s).flatMap(({ z, de }) => {
    const nela = naLinha(outros, z);
    const cabe = (x: number) => nela.every((o) => (o < x ? x - o >= FILA : o - x >= ATRAS)) && !passando.some((p) => perto(p, x + MEIO, z));
    const xs = Array.from({ length: Math.floor((ANTES_DA_SAIDA - de) / VAO) + 1 }, (_, i) => de + i * VAO);
    return xs.filter(cabe).map((x) => ({ x, z, livre: !nela.some((o) => o > x && o < NA_CURVA + FILA) }));
  });
  // na mesma distância, vale a ordem das linhas
  return lugares.sort((a, b) => Number(b.livre) - Number(a.livre) || (Math.abs(a.x - b.x) > 0.01 ? a.x - b.x : 0)).map(({ x, z }) => [x, z]);
}

/** Da rua, neste ponto e virado para a frente, até o fim da faixa de entrega: a rua, a curva do portão e a faixa. `outros` são os carros parados pelo caminho. */
export function ateAFaixa(s: Sitio, [x, z]: Ponto, outros: readonly Pose[] = []): Ponto[] {
  const serve = (l: number) => !naLinha(outros, l).some((o) => o > x && o < NA_CURVA + FILA);
  // quem já está no meio da rua segue por onde vem; quem sai da guia ou acha um carro na frente troca de linha
  const segue = -s.frente.guia - z > PISTAS[0] - 0.1 && serve(z);
  const pista = segue ? z : (linhas(s).find((l) => serve(l.z)) ?? linhas(s)[0]!).z;
  const meio = pista + RAIO;
  const fim = naFaixaEm(meio - RAIO * Math.sin(RUMO_DA_FAIXA));
  const cx = fim[0] - RAIO * Math.cos(RUMO_DA_FAIXA);
  const naPista: Ponto = Math.abs(z - pista) < 0.05 ? [x, z] : [Math.min(x + ENCOSTA + 3, cx - 0.4), pista];
  const sai = naPista[0] === x ? [] : curva({ x, z, rumo: NA_RUA }, { x: naPista[0], z: pista, rumo: NA_RUA });
  return [[x, z], ...sai, ...reta(naPista, [cx, pista]), ...direita([cx, meio], RAIO, NA_RUA, RUMO_DA_FAIXA), ...reta(fim, naFaixaEm(FIM_DA_FAIXA))];
}

export interface Encostado {
  /** O meio do carro, em X. */
  x: number;
  /** O caminho do meio do eixo de trás até lá. */
  caminho: Ponto[];
}

/** Os lugares na guia que dá para alcançar daqui, do primeiro da fila ao último. */
export function naGuia({ frente: { guia } }: Sitio, f: FichaCarro, [x, z]: Ponto): Encostado[] {
  const la = -guia - DA_GUIA - f.largura / 2;
  return ESPERAS.flatMap((meio) => {
    const fim = meio - f.entreEixos / 2;
    if (fim - ENCOSTA < x) return [];
    const vira: Ponto = [fim - ENCOSTA, z];
    return [{ x: meio, caminho: [[x, z], ...reta([x, z], vira), ...curva({ x: vira[0], z, rumo: NA_RUA }, { x: fim, z: la, rumo: NA_RUA })] }];
  });
}

/** Daqui até o fim da rua, no meio da pista; nulo se o carro está virado para outro lado. */
export function ruaAfora(s: Sitio, de: Pose, outros: readonly Pose[] = []): Pose | null {
  const torto = Math.atan2(Math.sin(de.rumo - Math.PI / 2), Math.cos(de.rumo - Math.PI / 2));
  if (Math.abs(torto) > TORTO) return null;
  const linhas = NO_MEIO.map((m) => {
    const pista: Pose = { x: de.x, z: Math.min(de.z, -s.frente.guia - m), rumo: Math.PI / 2 };
    // o que está do lado, ainda na vaga, ele contorna na saída
    return { pista, d: lisa(s, pista, 1, VAI, (q) => q.x > de.x + FILA && naFila(outros, q)) };
  });
  const maior = Math.max(...linhas.map((l) => l.d));
  if (maior < 8) return null;
  const { pista, d } = linhas.find((l) => l.d === maior)!;
  return seguinte(pista, d);
}

/** Como o dono sai da frente da porta: `de` é o meio do eixo de trás, e `fim` o de `ruaAfora`. */
export function saindo(de: Pose, fim: Pose): Ponto[] {
  const vira: Pose = { ...fim, x: Math.min(de.x + ENCOSTA, fim.x) };
  return [[de.x, de.z], ...curva(de, vira), ...(vira.x < fim.x - 0.5 ? reta([vira.x, vira.z], [fim.x, fim.z]) : [])];
}
