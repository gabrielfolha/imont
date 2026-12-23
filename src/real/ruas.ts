/*
 * O GRAFO DE RUAS DA CIDADE INTEIRA (public/cidade/ruas.json), num arquivo só: para o mapa, a rota, o trânsito de
 * longe e para escolher um lugar sem ter o bloco carregado.
 *
 *   const ruas = await carregarRuas(new URL('cidade/', document.baseURI).href);
 *
 *   ruas.nos[i]        { x, z, tipo: 0 comum | 1 semáforo | 2 rotatória pequena (com `ilha` e `raio`), vias: índices das vias que chegam ali }
 *                      rotatória pequena: uma praça redonda num nó só; roda-se em volta da ilha no sentido anti-horário
 *   ruas.vias[t]       o ÍNDICE é o `trecho` das peças (PecaVia.trecho) e dos braços (Braco.trecho) dos blocos
 *     a, b             nós das pontas: o sentido de a para b é o das estações dos blocos (e o da mão única)
 *     nome, tipo       'rodovia' | 'avenida' | 'coletora' | 'rua' | 'servico'; terra: piso de terra
 *     maoUnica, faixas (da via inteira: nos dois sentidos quando é mão dupla), g (do eixo à guia), calcada [esquerda, direita]
 *     rotatoria        pista de rotatória: mão única, anti-horária, quem entra dá a preferência
 *     canteiro         pista de avenida com canteiro central (a outra pista é outra via, de mão contrária)
 *     vagas            lados da guia em que se para: 1 esquerda, -1 direita (a mesma regra de `ladosComVaga`)
 *     cede [a, b]      quem CHEGA àquela ponta dá a preferência; faixa [a, b]: há faixa de pedestre ali
 *     boca [a, b]      distância do nó até a boca da rua (onde começa a peça do bloco)
 *     pontos           o eixo, de a até b, com as pontas: [x, z][]; comprimento em metros. Na ponta que toca uma rotatória
 *                      pequena o eixo acaba na beira da pista da praça, a alguns metros do centro do nó: `boca`, `entradas`
 *                      e o `s` das peças dos blocos contam a partir do primeiro ponto, sempre
 *     entradas         guias rebaixadas (entradas de lote): { s desde a, lado, largura }
 *   ruas.pontos        o meio da frente de cada prédio que não é moradia: { uso, porRegra, x, z } (só o TIPO, nunca o nome)
 *
 * Metros; leste = +X, norte = -Z. Não tem altura: use `ConsultaCidade.altura` ou o relevo. Não muda com a janela.
 */
import type { TipoVia, UsoPredio } from './formato';

export interface NoDaRua {
  x: number;
  z: number;
  tipo: 0 | 1 | 2;
  /** Cruzamento largo: como na rotatória pequena, as ruas acabam cada uma no seu lugar, a alguns metros do meio do nó. */
  largo?: true;
  /** Na rotatória pequena: raio da ilha e raio de fora do asfalto da praça, em metros. */
  ilha?: number;
  raio?: number;
  vias: number[];
}

export interface ViaDoGrafo {
  trecho: number;
  a: number;
  b: number;
  nome: string;
  tipo: TipoVia;
  terra: boolean;
  maoUnica: boolean;
  rotatoria: boolean;
  canteiro: boolean;
  faixas: number;
  g: number;
  calcada: [esquerda: number, direita: number];
  vagas: (1 | -1)[];
  cede: [a: boolean, b: boolean];
  faixa: [a: boolean, b: boolean];
  boca: [a: number, b: number];
  pontos: [x: number, z: number][];
  comprimento: number;
  entradas: { s: number; lado: 1 | -1; largura: number }[];
}

export interface PontoDaCidade {
  uso: UsoPredio;
  porRegra: boolean;
  x: number;
  z: number;
}

export interface Ruas {
  nos: NoDaRua[];
  vias: ViaDoGrafo[];
  /** Pares [via, nó, via] que não se pode fazer. */
  proibido: [number, number, number][];
  pontos: PontoDaCidade[];
}

interface ViaCrua { a: number; b: number; n: number; k: number; f: number; g: number; cal: [number, number]; ba: number; bb: number; t?: 1; m?: 1; r?: 1; c?: 1; v?: number; pa?: 1; pb?: 1; fa?: 1; fb?: 1; p?: number[]; e?: number[] }
interface RuasCruas { v: number; nomes: string[]; nos: number[]; sinais: number[]; ilhas?: number[]; largos?: number[]; vias: ViaCrua[]; proibido: [number, number, number][]; usos: UsoPredio[]; pontos: number[] }

const TIPOS: readonly TipoVia[] = ['rodovia', 'avenida', 'coletora', 'rua', 'servico'];

/** Do arquivo para metros. */
export function lerRuas(cru: unknown): Ruas {
  const r = cru as RuasCruas;
  const nos: NoDaRua[] = [];
  for (let k = 0; k < r.nos.length; k += 2) nos.push({ x: r.nos[k]! / 10, z: r.nos[k + 1]! / 10, tipo: (r.sinais[k / 2] ?? 0) as 0 | 1 | 2, vias: [] });
  for (let k = 0; k < (r.ilhas?.length ?? 0); k += 3) Object.assign(nos[r.ilhas![k]!]!, { ilha: r.ilhas![k + 1]! / 10, raio: r.ilhas![k + 2]! / 10 });
  for (const k of r.largos ?? []) nos[k]!.largo = true;
  const vias = r.vias.map((v, trecho): ViaDoGrafo => {
    const [a, b] = [nos[v.a]!, nos[v.b]!];
    // na rotatória pequena a rua acaba na beira da praça (o primeiro ou o último ponto do arquivo), não no centro do nó
    const pontos: [number, number][] = a.tipo === 2 || a.largo ? [] : [[a.x, a.z]];
    for (let k = 0; k < (v.p?.length ?? 0); k += 2) pontos.push([v.p![k]! / 10, v.p![k + 1]! / 10]);
    if (b.tipo !== 2 && !b.largo) pontos.push([b.x, b.z]);
    let comprimento = 0;
    for (let k = 1; k < pontos.length; k++) comprimento += Math.hypot(pontos[k]![0] - pontos[k - 1]![0], pontos[k]![1] - pontos[k - 1]![1]);
    const entradas: ViaDoGrafo['entradas'] = [];
    for (let k = 0; k < (v.e?.length ?? 0); k += 3) entradas.push({ s: v.e![k]! / 10, lado: v.e![k + 1]! > 0 ? 1 : -1, largura: v.e![k + 2]! / 10 });
    a.vias.push(trecho);
    if (b !== a) b.vias.push(trecho);
    return {
      trecho, a: v.a, b: v.b, nome: r.nomes[v.n] ?? '', tipo: TIPOS[v.k] ?? 'rua', terra: v.t === 1, maoUnica: v.m === 1, rotatoria: v.r === 1, canteiro: v.c === 1,
      faixas: v.f, g: v.g / 10, calcada: [v.cal[0] / 10, v.cal[1] / 10],
      vagas: [...((v.v ?? 0) & 2 ? [-1 as const] : []), ...((v.v ?? 0) & 1 ? [1 as const] : [])],
      cede: [v.pa === 1, v.pb === 1], faixa: [v.fa === 1, v.fb === 1], boca: [v.ba / 10, v.bb / 10], pontos, comprimento, entradas,
    };
  });
  const pontos: PontoDaCidade[] = [];
  for (let k = 0; k < r.pontos.length; k += 4) pontos.push({ uso: r.usos[r.pontos[k]!]!, porRegra: r.pontos[k + 1] === 1, x: r.pontos[k + 2]! / 10, z: r.pontos[k + 3]! / 10 });
  return { nos, vias, proibido: r.proibido, pontos };
}

export async function carregarRuas(base: string): Promise<Ruas> {
  return lerRuas(await (await fetch(`${base}ruas.json`)).json());
}
