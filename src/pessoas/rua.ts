import type { V3 } from '../fisica/matematica';
import { mapaDe } from '../lugares/mapas';
import { CORTE, PITANGUEIRA, RUA_PITANGUEIRA } from '../lugares/pitangueira';
import type { Mapa } from '../mapa/mapa';
import type { Objeto } from '../mapa/objetos';
import { passeioDe } from '../mapa/pedacoRua';
import { RUA } from '../mapa/rua';
import { type Aparencia, UNIFORMES, sortearAparencia } from './aparencia';
import { Multidao } from './mente/multidao';
import { Estorvos, vistoDeCima } from './mente/plano';
import type { Passeio, RedeAPe } from './mente/rede';

/** Meio da faixa de pedestre pintada na rua. */
const FAIXA_Z = 29.9;
const X = 6.12;
const [Z0, Z1] = [RUA.zInicio + 3.4, RUA.zFim - 4.2];

/** Calçada reta entre dois pontos. De metro em metro na ladeira não precisa: o pé acha o chão sozinho. */
const calcada = (mapa: Mapa, largura: number) => (id: string, a: [x: number, z: number], b: [x: number, z: number], ligaInicio: string[], ligaFim: string[]): Passeio =>
  ({ id, pontos: [a, b].map(([x, z]): V3 => [x, mapa.altura(x, z), z]), largura, ligaInicio, ligaFim });

/** Duas calçadas e a faixa que as liga. `em(lado, ao)` leva lado e distância ao longo da rua para o mapa. */
function duasCalcadas(mapa: Mapa, largura: number, x: number, [z0, faixa, z1]: [number, number, number], guia: number, larguraFaixa: number, em: (lado: number, ao: number) => [number, number]): RedeAPe {
  const p = calcada(mapa, largura);
  return {
    passeios: [
      p('direita-1', em(-x, z0), em(-x, faixa), [], ['direita-2', 'faixa']),
      p('direita-2', em(-x, faixa), em(-x, z1), ['direita-1', 'faixa'], []),
      p('esquerda-1', em(x, z0), em(x, faixa), [], ['esquerda-2', 'faixa']),
      p('esquerda-2', em(x, faixa), em(x, z1), ['esquerda-1', 'faixa'], []),
    ],
    travessias: [{ id: 'faixa', pontos: [-guia, guia].map((l): V3 => { const [a, b] = em(l, faixa); return [a, mapa.altura(a, b), b]; }) as [V3, V3], largura: larguraFaixa }],
  };
}

/** As duas calçadas da rua de bairro e a faixa que as liga. */
export const REDE_DA_RUA: RedeAPe = duasCalcadas(mapaDe('jabuticabas'), 2.1, X, [Z0, FAIXA_Z, Z1], RUA.meiaLargura + 0.55, 3, (l, ao) => [l, ao]);

/** A frente do restaurante, onde a rua corre em +X. */
function redeDoRestaurante(): RedeAPe {
  const { x, largura } = passeioDe(CORTE);
  return duasCalcadas(mapaDe('restaurante'), largura, x, [RUA_PITANGUEIRA.z0 + 3, -21.8, RUA_PITANGUEIRA.z1 - 3], CORTE.meiaLargura + 0.45, 2, (l, ao) => [ao, PITANGUEIRA.z - l]);
}

const andando = (x: number, z: number): { x: number; z: number; rumo: number } => ({ x, z, rumo: 0 });
interface Morador {
  quem: Aparencia;
  x: number;
  z: number;
  rumo: number;
  sacolas?: boolean;
}

/** Quem mora por ali. Começam onde o jogador logo vê alguém. */
const MORADORES: readonly Morador[] = [
  { quem: sortearAparencia(6), ...andando(-6.3, 14) },
  { quem: sortearAparencia(4), ...andando(-5.9, 13.1) },
  { quem: { ...sortearAparencia(12), idade: 'idoso' }, ...andando(6.4, 9), sacolas: true },
  { quem: UNIFORMES.carteiro, ...andando(6.2, -8) },
  { quem: sortearAparencia(21), ...andando(-6, 27) },
  { quem: sortearAparencia(33), ...andando(6.3, 26) },
  { quem: sortearAparencia(15), ...andando(-6.4, -30) },
  { quem: UNIFORMES.gari, ...andando(5.9, 40) },
  { quem: sortearAparencia(27), ...andando(-6.1, 48), sacolas: true },
];

/** O que está no caminho de quem anda; teto não está. */
export const estorvosDe = (objetos: readonly Objeto[]): Estorvos => new Estorvos(objetos.filter((o) => o.nome !== 'laje').map(vistoDeCima));

/** Quem passa na frente do restaurante. */
const VIZINHOS: readonly Morador[] = [
  { quem: sortearAparencia(8), ...andando(-7, -0.8) },
  { quem: sortearAparencia(19), ...andando(-6.1, -0.7) },
  { quem: { ...sortearAparencia(23), idade: 'idoso' }, ...andando(20, -0.7), sacolas: true },
  { quem: sortearAparencia(31), ...andando(12, -9.2) },
  { quem: UNIFORMES.carteiro, ...andando(-20, -9.2) },
  { quem: sortearAparencia(37), ...andando(33, -9.2), sacolas: true },
];

function povoar(rede: RedeAPe, moradores: readonly Morador[], objetos: readonly Objeto[], semente: number): Multidao {
  const m = new Multidao(rede, estorvosDe(objetos), semente);
  const gente = moradores.map((q) => {
    const p = m.por(q.quem, q.x, q.z, q.rumo);
    if (q.sacolas) p.sacolas = { E: 1, D: p.sorte() < 0.5 ? 1 : 0 };
    return p;
  });
  m.juntar(gente[0]!, gente[1]!, 26);
  return m;
}

/** A gente da rua, já com dois vizinhos de conversa na calçada da baliza. */
export const povoarRua = (objetos: readonly Objeto[], semente = 11): Multidao => povoar(REDE_DA_RUA, MORADORES, objetos, semente);

/** A gente de cada mapa. */
export const povoarMapa = (mapa: Mapa, objetos: readonly Objeto[]): Multidao =>
  mapa.id === 'restaurante' ? povoar(redeDoRestaurante(), VIZINHOS, objetos, 17) : povoarRua(objetos);
