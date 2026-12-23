import type { V3 } from '../fisica/matematica';
import type { Objeto } from '../mapa/objetos';
import { RUA } from '../mapa/rua';
import { alturaChao } from '../mapa/terreno';
import { type Aparencia, UNIFORMES, sortearAparencia } from './aparencia';
import { Multidao } from './mente/multidao';
import { Estorvos, vistoDeCima } from './mente/plano';
import type { Passeio, RedeAPe } from './mente/rede';

/** Meio da faixa de pedestre pintada na rua. */
const FAIXA_Z = 29.9;
const X = 6.12;
const [Z0, Z1] = [RUA.zInicio + 3.4, RUA.zFim - 4.2];

const no = (x: number, z: number): V3 => [x, alturaChao(x, z), z];
/** De metro em metro na ladeira não precisa: o pé acha o chão sozinho. */
const passeio = (id: string, x: number, z0: number, z1: number, ligaInicio: string[], ligaFim: string[]): Passeio => ({ id, pontos: [no(x, z0), no(x, z1)], largura: 2.1, ligaInicio, ligaFim });

/** As duas calçadas da rua e a faixa que as liga. */
export const REDE_DA_RUA: RedeAPe = {
  passeios: [
    passeio('direita-1', -X, Z0, FAIXA_Z, [], ['direita-2', 'faixa']),
    passeio('direita-2', -X, FAIXA_Z, Z1, ['direita-1', 'faixa'], []),
    passeio('esquerda-1', X, Z0, FAIXA_Z, [], ['esquerda-2', 'faixa']),
    passeio('esquerda-2', X, FAIXA_Z, Z1, ['esquerda-1', 'faixa'], []),
  ],
  travessias: [{ id: 'faixa', pontos: [no(-RUA.meiaLargura - 0.55, FAIXA_Z), no(RUA.meiaLargura + 0.55, FAIXA_Z)], largura: 3 }],
};

const andando = (x: number, z: number): { x: number; z: number; rumo: number } => ({ x, z, rumo: 0 });
/** Quem mora por ali. Começam onde o jogador logo vê alguém. */
const MORADORES: { quem: Aparencia; x: number; z: number; rumo: number; sacolas?: boolean }[] = [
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

export const estorvosDe = (objetos: readonly Objeto[]): Estorvos => new Estorvos(objetos.map(vistoDeCima));

/** A gente da rua, já com dois vizinhos de conversa na calçada da baliza. */
export function povoarRua(objetos: readonly Objeto[], semente = 11): Multidao {
  const m = new Multidao(REDE_DA_RUA, estorvosDe(objetos), semente);
  const gente = MORADORES.map((q) => {
    const p = m.por(q.quem, q.x, q.z, q.rumo);
    if (q.sacolas) p.sacolas = { E: 1, D: p.sorte() < 0.5 ? 1 : 0 };
    return p;
  });
  m.juntar(gente[0]!, gente[1]!, 26);
  return m;
}
