import { type Cercado, type TrechoDeFecho, desenharTrecho } from '../cenario/construcao/frentes';
import type { Fatia, Malha, Peca, P3 } from '../cenario/malha';
import { type Especie, plantar } from '../cenario/plantas/arvores';
import { desenharCoisa } from '../cenario/rua/coisas';
import { type Pe, desenharPoste } from '../cenario/rua/postes';
import { type V3, emVolta, girar, soma } from '../fisica/matematica';
import { raioDoTronco } from '../mapa/arvores';
import { COISAS, type Feitio, type NomeCoisa, type ParteCoisa } from '../mapa/coisas';
import type { FormaObjeto, Objeto } from '../mapa/objetos';
import { sorteio } from '../mapa/sorteio';
import { CERCA, MURO } from '../quebra/reacoes';
import type { PlanoCalcadas, PosteDaRua } from './calcadas';
import { semente } from './trechos';
import { cercarVazio } from './vazios';

/*
 * O que um carro derruba nas ruas da cidade. O obreiro desenha tudo junto, em malhas grandes, e manda ao lado a lista
 * do que está solto ali e que trecho de cada malha é de quem. O corpo de cada coisa só existe perto de quem joga
 * (rua-que-quebra.ts), e a que o carro acerta é desenhada de novo, sozinha, com a mesma cara.
 */

/** Uma coisa em pé na rua, em coordenadas da cidade. (dx, dz) é para onde vai o x de quem a desenha. */
export type Solta = Pe & ({ nome: 'arvore'; especie: Especie; porte: number } | ({ nome: 'poste' } & PosteDaRua) | { nome: 'placa' } | ({ nome: NomeCoisa } & Feitio));

/** Fios que saem juntos de um poste: vão até outro ou descem para uma casa. */
export interface VaoNaRua {
  de: Pe;
  ate: Pe | null;
  casa: P3 | null;
}

/** Uma placa e o trecho dela na malha das placas do bloco. */
export type PlacaNaMalha = Pe & Pick<Fatia, 'inicio' | 'total'>;

export interface Soltas {
  coisas: Solta[];
  vaos: VaoNaRua[];
  /** Muros, grades e portões da frente dos terrenos. Cada pedaço deles se solta sozinho. */
  cercados: Cercado[];
  placas: PlacaNaMalha[];
}

/** Os trechos de malha de uma lista de coisas, na ordem dela: trios de malha, começo e total, e onde acabam os de cada uma. */
export interface Trechos {
  fatias: Uint32Array;
  ate: Uint32Array;
}

export interface PecasCruas {
  coisas: Trechos;
  vaos: Trechos;
  /** Um por pedaço, na ordem dos `cercados`. */
  muros: Trechos;
}

const PLACA = { raio: 0.035, alto: 2.3 };
/** Tronco e poste vão até onde o carro mais alto alcança. */
const [TRONCO, POSTE] = [2.6, 7.6];

/** O que há de solto num plano, na ordem em que `desenharCalcadas` desenha. */
export function soltasDe(plano: PlanoCalcadas): Omit<Soltas, 'placas'> {
  return {
    coisas: [
      ...plano.arvores.map(({ x, y, z, dx, dz, especie, porte }): Solta => ({ nome: 'arvore', x, y, z, dx, dz, especie, porte })),
      ...plano.postes.map((p): Solta => ({ nome: 'poste', ...p })),
      ...plano.quintal.filter((q) => q.cheia).map(({ x, y, z, especie, porte }): Solta => ({ nome: 'arvore', x, y, z, dx: 1, dz: 0, especie, porte })),
      ...plano.coisas.map(({ nome, lugar }): Solta => ({ nome, ...lugar })),
    ],
    vaos: [...plano.fios.map(([de, ate]): VaoNaRua => ({ de, ate, casa: null })), ...plano.ramais.map(([de, casa]): VaoNaRua => ({ de, ate: null, casa }))],
    cercados: plano.fechos.map((f) => {
      const { tipo, cores, trechos, x, z, dx, dz, semente: s } = cercarVazio(f);
      return { tipo, cores, trechos, x, z, dx, dz, semente: s };
    }),
  };
}

/** Desenha uma só, igual todas as vezes. A placa não: ela é da malha das ruas. */
export function desenharSolta(m: Malha, s: Solta): void {
  const { x, y, z, dx, dz } = s;
  if (s.nome === 'arvore') m.em({ x, y, z, dx, dz }, () => plantar(m, s.especie, 0, 0, 0, s.porte, sorteio(semente(x * 10, z * 10, 7))));
  else if (s.nome === 'poste') desenharPoste(m, s, s.ordem, sorteio(semente(x * 10, z * 10)));
  else if (s.nome !== 'placa') desenharCoisa(m, s.nome, s);
}

/** Que trecho de que malha é de cada peça. `malhas` são as da montagem, na ordem em que atravessam. */
export function recolher(pecas: readonly Pick<Peca, 'fatias'>[], malhas: readonly unknown[]): Trechos {
  const numero = new Map(malhas.map((m, i) => [m, i]));
  const fatias: number[] = [];
  const ate = pecas.map((p) => {
    for (const f of p.fatias) fatias.push(numero.get(f.malha)!, f.inicio, f.total);
    return fatias.length / 3;
  });
  return { fatias: Uint32Array.from(fatias), ate: Uint32Array.from(ate) };
}

/** O contrário de `recolher`: as fatias da coisa número `n`, com as malhas já montadas. De longe nem todas são desenhadas. */
export function fatiasDe({ fatias, ate }: Trechos, n: number, malhas: readonly Fatia['malha'][]): Fatia[] {
  if (n >= ate.length) return [];
  const saida: Fatia[] = [];
  for (let k = n ? ate[n - 1]! : 0; k < ate[n]!; k++) saida.push({ malha: malhas[fatias[k * 3]!]!, inicio: fatias[k * 3 + 1]!, total: fatias[k * 3 + 2]! });
  return saida;
}

/** Que malhas têm alguma peça: o índice destas não pode sair da memória, porque é por ele que a peça some do meio das outras. */
export const comPecas = ({ coisas, vaos, muros }: PecasCruas): ReadonlySet<number> => new Set([coisas, vaos, muros].flatMap(({ fatias }) => Array.from({ length: fatias.length / 3 }, (_, k) => fatias[k * 3]!)));

/** Os corpos de uma coisa em pé: quase sempre um só. */
export function objetosDe(s: Solta): Objeto[] {
  const rot = emVolta([0, 1, 0], Math.atan2(-s.dz, s.dx));
  const pe: V3 = [s.x, s.y, s.z];
  const por = (forma: FormaObjeto, em: V3): Objeto => ({ nome: s.nome, forma, pos: soma(pe, girar(rot, em)), rot });
  const cilindro = (raio: number, altura: number, x = 0, z = 0) => por({ tipo: 'cilindro', raio, altura }, [x, altura / 2, z]);
  if (s.nome === 'arvore') {
    const qual = { especie: s.especie, porte: s.porte };
    return [{ ...cilindro(raioDoTronco(qual), TRONCO), arvore: qual }];
  }
  if (s.nome === 'poste') return [cilindro(0.15, POSTE)];
  if (s.nome === 'placa') return [cilindro(PLACA.raio, PLACA.alto)];
  return (COISAS[s.nome] as readonly ParteCoisa[]).map((p) => {
    if ('raio' in p) return cilindro(p.raio, p.alto, p.x, p.z);
    const de = p.de ?? 0;
    return por({ tipo: 'caixa', meia: [(p.x1 - p.x0) / 2, (p.alto - de) / 2, (p.z1 - p.z0) / 2] }, [(p.x0 + p.x1) / 2, (p.alto + de) / 2, (p.z0 + p.z1) / 2]);
  });
}

/** Desenha um pedaço do fecho, igual todas as vezes. */
export function desenharDoCercado(m: Malha, c: Cercado, t: TrechoDeFecho): void {
  m.em({ x: c.x, z: c.z, dx: c.dx, dz: c.dz }, () => m.com({ semente: c.semente }, () => m.peca(t.nome, (t.x0 + t.x1) / 2, 0, () => desenharTrecho(m, c, t), (t.x1 - t.x0) / 2)));
}

/** O corpo de cada pedaço do fecho, na ordem deles. Cada um sabe quem são os vizinhos: o carro que abre o muro pode levar o portão. */
export function objetosDoCercado(c: Cercado): Objeto[] {
  const rot = emVolta([0, 1, 0], Math.atan2(-c.dz, c.dx));
  const linha: Objeto[] = [];
  for (const t of c.trechos) {
    linha.push({
      nome: t.nome, forma: { tipo: 'caixa', meia: [(t.x1 - t.x0) / 2, (t.y1 - t.y0) / 2, (t.z1 - t.z0) / 2] }, rot, linha,
      pos: soma([c.x, 0, c.z], girar(rot, [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, (t.z0 + t.z1) / 2])),
      ...(t.nome === 'muro' && { reacao: c.tipo === 'cerca' ? CERCA : MURO, cheio: (t.cheio ?? t.y0) - t.y0 }),
    });
  }
  return linha;
}
