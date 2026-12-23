import { MARCOS } from '../marcos';
import type { PontoDeGente } from '../marcos/conhecidos/marco';
import { type ChaoFisico, type PecaCrua, chaoDasPecas, erguerComercios, erguerMarcos, naVagaDeMarco } from '../marcos/bloco';
import type { CoisaLeve, Parada, Solido } from '../marcos/tipos';
import type { Bloco, Predio } from './formato';
import type { P3, Tecelao } from './malha';
import { type Vizinhanca, edificioDe } from './moradas';
import { type Porta, portasDoComercio } from './portas';
import type { Chao } from './terreno';

/*
 * Onde os comércios e os pontos conhecidos (src/marcos/bloco.ts) entram no bloco da cidade: quem vira loja, posto ou
 * prédio sai da lista das casas do cenário, e cada um entrega à física o que tem de sólido.
 */

/** Os pontos conhecidos como lotes ocupados, num bloco de mentira: quem fecha vazio com muro e planta quintal enxerga que ali já tem dono. */
export const LOTES_DOS_MARCOS: Bloco = {
  i: Infinity, j: Infinity, vias: [], cruzamentos: [], arvores: [],
  predios: MARCOS.flatMap((k) => [...k.ocupa, ...k.pisos, ...k.paredes]).map((c): Predio => ({ contorno: c.map(([x, z]): [number, number] => [x, z]), frente: 0, yFrente: 0, uso: 'publico', andares: 1, semente: 1, porRegra: false })),
};

/** Caixa girada em pé, como obstáculo que não se desenha. */
function tecerSolido(t: Tecelao, s: Solido): void {
  const [sen, cos] = [Math.sin(s.rumo), Math.cos(s.rumo)];
  const [mx, my, mz] = s.meia;
  const no = (a: number, b: number, c: number): P3 => [s.x + a * mx * cos + c * mz * sen, s.y + b * my, s.z - a * mx * sen + c * mz * cos];
  const face = (cantos: readonly [P3, P3, P3, P3], fora: P3) => {
    const [a, b, c, d] = cantos.map((p) => t.ponto('colisao', p)) as [number, number, number, number];
    t.tri('colisao', a, b, c, fora);
    t.tri('colisao', a, c, d, fora);
  };
  for (const k of [1, -1] as const) {
    face([no(k, -1, -1), no(k, -1, 1), no(k, 1, 1), no(k, 1, -1)], [k * cos, 0, -k * sen]);
    face([no(-1, -1, k), no(1, -1, k), no(1, 1, k), no(-1, 1, k)], [k * sen, 0, k * cos]);
  }
  face([no(-1, 1, -1), no(1, 1, -1), no(1, 1, 1), no(-1, 1, 1)], [0, 1, 0]);
}

/** Muro sem desenho em volta de um contorno, do chão ao topo. */
export function tecerMuro(t: Tecelao, c: readonly (readonly [number, number])[], base: number, topo: number): void {
  const giro = Math.sign(c.reduce((s, p, i) => s + p[0] * c[(i + 1) % c.length]![1] - c[(i + 1) % c.length]![0] * p[1], 0)) || 1;
  for (let i = 0; i < c.length; i++) {
    const [a, b] = [c[i]!, c[(i + 1) % c.length]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.05) continue;
    const fora: P3 = [(giro * (b[1] - a[1])) / l, 0, (-giro * (b[0] - a[0])) / l];
    const q = [t.ponto('colisao', [a[0], base, a[1]]), t.ponto('colisao', [b[0], base, b[1]]), t.ponto('colisao', [a[0], topo, a[1]]), t.ponto('colisao', [b[0], topo, b[1]])] as const;
    t.tri('colisao', q[0], q[1], q[2], fora);
    t.tri('colisao', q[1], q[3], q[2], fora);
  }
}

/** Piso que se pisa e já está desenhado noutra peça. */
function tecerPiso(t: Tecelao, { posicoes: p, indices }: ChaoFisico, x0: number, z0: number): void {
  const nos = Array.from({ length: p.length / 3 }, (_, k) => t.ponto('sobMarco', [p[k * 3]! + x0, p[k * 3 + 1]!, p[k * 3 + 2]! + z0]));
  for (let k = 0; k < indices.length; k += 3) t.tri('sobMarco', nos[indices[k]!]!, nos[indices[k + 1]!]!, nos[indices[k + 2]!]!);
}

/** O que os comércios e os pontos conhecidos põem num bloco, na versão de longe ou na de perto. */
export interface Comercio {
  pecas: PecaCrua[];
  /** Prédios que ficam para as casas do cenário. */
  resto: Predio[];
  /** Mesa, cadeira, bandeira: vão com as coisas da calçada, que o carro derruba. */
  leves: CoisaLeve[];
}

const bordaDe = (chao: Chao) => (x: number, z: number) => chao.medir(x, z).borda;

/** Separa os prédios de moradia e os galpões, que são do bairro, dos que viram comércio. */
function repartir(bloco: Bloco | undefined, chao: Chao, viz: Vizinhanca): { doBairro: Predio[]; daRua: Predio[] } {
  const [doBairro, daRua]: [Predio[], Predio[]] = [[], []];
  for (const p of bloco?.predios ?? []) (!naVagaDeMarco(p) && edificioDe(p, chao, viz) ? doBairro : daRua).push(p);
  return { doBairro, daRua };
}

/** Versão de ver de perto: só desenho. */
export function comercioDePerto(i: number, j: number, lado: number, bloco: Bloco | undefined, chao: Chao, viz: Vizinhanca): Comercio {
  const { doBairro, daRua } = repartir(bloco, chao, viz);
  const c = erguerComercios(daRua, i * lado, j * lado, chao.altura, bordaDe(chao), false, viz.andares);
  return { pecas: [...erguerMarcos(i, j, lado, chao.altura, false).pecas, ...c.pecas], resto: [...c.resto, ...doBairro], leves: c.feitos.flatMap((f) => f.leves) };
}

/** Versão de ver de longe, e tudo o que é sólido vai para `t`. Devolve também as portas, onde se abastece e calibra e onde cabe gente. */
export function comercioDeLonge(t: Tecelao, i: number, j: number, lado: number, bloco: Bloco | undefined, chao: Chao, viz: Vizinhanca): Comercio & { portas: Porta[]; paradas: Parada[]; gente: PontoDeGente[] } {
  const [x0, z0] = [i * lado, j * lado];
  // o chão e os sólidos dos pontos conhecidos saem da versão inteira, a mesma que se vê de perto
  const inteiro = erguerMarcos(i, j, lado, chao.altura, false);
  tecerPiso(t, inteiro.chao, x0, z0);
  const { doBairro, daRua } = repartir(bloco, chao, viz);
  const c = erguerComercios(daRua, x0, z0, chao.altura, bordaDe(chao), true, viz.andares);
  const resto = [...c.resto, ...doBairro];
  for (const q of [...inteiro.paredes, ...c.feitos.flatMap((f) => f.corpo)]) tecerMuro(t, q.contorno, q.base, q.topo);
  // na beira da calçada a terra mergulha, e só o piso do pátio segura as rodas
  tecerPiso(t, chaoDasPecas(c.pecas), x0, z0);
  for (const s of [...inteiro.solidos, ...c.feitos.flatMap((f) => f.solidos)]) tecerSolido(t, s);
  const pecas = inteiro.pecas.length ? erguerMarcos(i, j, lado, chao.altura, true).pecas : [];
  return { pecas: [...pecas, ...c.pecas], resto,
    leves: c.feitos.flatMap((f) => f.leves),
    portas: portasDoComercio(c.feitos),
    paradas: c.feitos.flatMap((f) => f.paradas),
    gente: inteiro.gente,
  };
}
