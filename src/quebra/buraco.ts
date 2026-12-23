import { type V3, girar, limitar, soma, vezes } from '../fisica/matematica';
import type { Objeto } from '../mapa/objetos';
import { sorteio } from '../mapa/sorteio';

/*
 * Onde um muro se abre quando um carro passa por ele: quanto cai, em que pedaços e o que continua em pé. É só conta,
 * sem física nem desenho: os dois leem daqui, e por isso o caco que cai é o pedaço que sumiu do muro.
 */

/** Altura de uma fiada de tijolo com a massa. */
export const FIADA = 0.2;
/** Folga de cada lado do carro, para ele não ficar preso no buraco que fez. */
const FOLGA = 0.22;
/** Sobra de muro mais curta que isto cai junto. */
const TOCO = 0.35;
/** Largura e altura de cada pedaço que cai inteiro. */
const PEDACO = 0.75;
/** Muro cheio mais baixo que isto cai com a grade que tem em cima. */
const MURETA = 1.2;
/** Até onde os dentes de tijolo entram no muro que fica, a partir da beira do buraco. */
export const DENTE = 0.1;

/** Um pedaço de muro que cai inteiro: em qual coluna e em qual faixa do buraco, e a caixa dele no mundo. */
export interface Painel {
  coluna: number;
  banda: number;
  /** Meio da base, meias medidas (ao longo do muro, altura e espessura) e que parte dele é de tijolo. */
  pe: V3;
  meia: V3;
  cheio: number;
  /** Na altura do para-choque e na frente do carro ele não cai inteiro: esfarela. */
  esfarela: boolean;
  /** Quantos tijolos inteiros saltam dele. */
  tijolos: number;
}

export interface Buraco {
  /** Onde a linha do meio do carro cruza o muro, no chão. */
  pe: V3;
  /** Ao longo do muro e para dentro dele, no lado em que o carro ia: eixos do mapa, de tamanho 1. */
  ao: readonly [x: number, z: number];
  para: readonly [x: number, z: number];
  /** As divisões em pé, ao longo do muro e a partir de `pe`, e as deitadas, a partir do chão. A primeira e a última são as beiradas. */
  colunas: readonly number[];
  bandas: readonly number[];
  /** A beirada da esquerda e a da direita cortam o muro ao meio, ou ele já acabava ali. */
  corta: readonly [boolean, boolean];
  /** Metade da espessura, para os dois lados de `pe`. */
  espessura: number;
  paineis: readonly Painel[];
  semente: number;
}

/** De onde vem quem abre o buraco. */
export interface Passagem {
  /** Meio do carro e o ponto em que ele encostou. */
  de: V3;
  onde: V3;
  /** Para onde vai e a face em que bateu, no plano. */
  rumo: V3;
  normal: V3;
  largura: number;
}

const noPlano = ([x, , z]: V3): readonly [number, number] => {
  const t = Math.hypot(x, z) || 1;
  return [x / t, z / t];
};

/** Um muro visto por um eixo: o meio, as pontas, a espessura e as alturas dele. */
function naReta(o: Objeto, em: V3, [ax, az]: readonly [number, number]): { a: number; b: number; longe: number; grosso: number; base: number; topo: number } | null {
  if (o.forma.tipo !== 'caixa') return null;
  const [mx, my, mz] = o.forma.meia;
  const [ex, ez] = [girar(o.rot, [1, 0, 0]), girar(o.rot, [0, 0, 1])];
  const meio = (o.pos[0] - em[0]) * ax + (o.pos[2] - em[2]) * az;
  const meia = Math.abs(ex[0] * ax + ex[2] * az) * mx + Math.abs(ez[0] * ax + ez[2] * az) * mz;
  const grosso = Math.abs(ex[0] * -az + ex[2] * ax) * mx + Math.abs(ez[0] * -az + ez[2] * ax) * mz;
  return { a: meio - meia, b: meio + meia, longe: (o.pos[0] - em[0]) * -az + (o.pos[2] - em[2]) * ax, grosso, base: o.pos[1] - my, topo: o.pos[1] + my };
}

/** O comprido do muro. Um pilar não tem: vale o lado em que não bateram. */
function compridoDe(o: Objeto, normal: V3): readonly [number, number] {
  const [ex, ez] = [noPlano(girar(o.rot, [1, 0, 0])), noPlano(girar(o.rot, [0, 0, 1]))];
  const [mx, , mz] = o.forma.tipo === 'caixa' ? o.forma.meia : [1, 1, 1];
  if (Math.max(mx, mz) / Math.min(mx, mz) > 1.3) return mx > mz ? ex : ez;
  const [nx, nz] = noPlano(normal);
  return Math.abs(ex[0] * nx + ex[1] * nz) < Math.abs(ez[0] * nx + ez[1] * nz) ? ex : ez;
}

/** O que está na mesma linha do muro e é atravessado pelo buraco, ou fica até `folga` metros da beira dele. */
export function atravessa(b: Buraco, o: Objeto, folga = 0): { a: number; b: number } | null {
  const r = naReta(o, b.pe, b.ao);
  if (!r || Math.abs(r.longe) > r.grosso + b.espessura + 0.05) return null;
  const [de, ate] = [Math.max(r.a, b.colunas[0]! - folga), Math.min(r.b, b.colunas.at(-1)! + folga)];
  return ate - de > 0.02 ? { a: de, b: ate } : null;
}

/**
 * Planeja o buraco que um carro abre em `muro`. `linha` é o resto da frente, com o próprio muro. `chao` é a altura do
 * piso na frente dele e `cheioEm`, até que altura do mapa sobe o tijolo, onde o objeto não diz.
 */
export function planejarBuraco(muro: Objeto, linha: readonly Objeto[], p: Passagem, chao: number, cheioEm?: (x: number, z: number) => number | null): Buraco {
  const ao = compridoDe(muro, p.normal);
  const rumo = noPlano(Math.hypot(p.rumo[0], p.rumo[2]) > 0.5 ? p.rumo : p.normal);
  let para: readonly [number, number] = [-ao[1], ao[0]];
  const dela = para[0] * rumo[0] + para[1] * rumo[1];
  if (dela < 0) para = [-para[0], -para[1]];
  const frente = Math.abs(dela);
  const meu = naReta(muro, p.onde, ao)!;
  // o meio da espessura do muro, na altura do toque
  const eixo = { x: p.onde[0] - ao[1] * meu.longe, z: p.onde[2] + ao[0] * meu.longe };
  // onde a linha do meio do carro cruza o muro. Quem raspa por dentro do buraco pega só a beirada
  let [meio, meia] = [Math.sign(ao[0] * rumo[0] + ao[1] * rumo[1]) * 0.5, 0.6];
  if (frente > 0.35) {
    const t = ((eixo.x - p.de[0]) * para[0] + (eixo.z - p.de[2]) * para[1]) / frente;
    meia = (p.largura / 2 + FOLGA) / Math.max(0.5, frente);
    meio = limitar((p.de[0] + rumo[0] * t - eixo.x) * ao[0] + (p.de[2] + rumo[1] * t - eixo.z) * ao[1], -meia, meia);
  }
  const pe: V3 = [eixo.x + ao[0] * meio, chao, eixo.z + ao[1] * meio];

  const vizinhos = [...new Set([muro, ...linha])].flatMap((o) => {
    const r = naReta(o, pe, ao);
    return r && o.nome === muro.nome && Math.abs(r.longe) < r.grosso + meu.grosso + 0.05 ? [{ o, ...r }] : [];
  }).sort((q, r) => q.a - r.a);
  // vizinhos encostados são um muro só
  const corridas: { a: number; b: number }[] = [];
  for (const { a, b } of vizinhos) {
    const antes = corridas.at(-1);
    if (antes && a < antes.b + 0.05) antes.b = Math.max(antes.b, b);
    else corridas.push({ a, b });
  }
  const dentro = corridas.filter((c) => c.b > -meia && c.a < meia);
  let [de, ate] = [-meia, meia];
  let corta: [boolean, boolean] = [true, true];
  if (dentro.length > 0) {
    const [pri, ult] = [dentro[0]!, dentro.at(-1)!];
    if (pri.a > de - TOCO) [de, corta] = [pri.a, [false, corta[1]]];
    if (ult.b < ate + TOCO) [ate, corta] = [ult.b, [corta[0], false]];
  }

  /** O muro que passa por este ponto da linha: até onde sobe, e até onde é tijolo. */
  const alturaEm = (s: number): { topo: number; cheio: number; base: number } | null => {
    const v = vizinhos.find((q) => s >= q.a - 0.01 && s <= q.b + 0.01);
    if (!v) return null;
    const topo = v.topo - chao;
    if (v.o.cheio !== undefined) return { topo, cheio: Math.min(topo, v.base + v.o.cheio - chao), base: v.base - chao };
    const c = cheioEm?.(pe[0] + ao[0] * s, pe[2] + ao[1] * s) ?? null;
    if (c === null) return { topo, cheio: topo, base: v.base - chao };
    // sem tijolo é cerca ou portão; com pouco, tem grade em cima
    const cheio = c === -Infinity ? 0 : Math.min(topo, c - chao);
    return { topo: Math.min(topo, cheio < 0.1 ? 1.2 : cheio < MURETA ? cheio + 0.95 : cheio + 0.05), cheio, base: v.base - chao };
  };

  const n = Math.max(1, Math.round((ate - de) / PEDACO));
  const colunas = Array.from({ length: n + 1 }, (_, k) => de + ((ate - de) * k) / n);
  const alturas = Array.from({ length: n }, (_, k) => alturaEm((colunas[k]! + colunas[k + 1]!) / 2));
  const alto = Math.max(FIADA * 2, ...alturas.map((a) => a?.topo ?? 0));
  const cheio = Math.max(0, ...alturas.map((a) => a?.cheio ?? 0));
  const faixas = cheio < MURETA ? 1 : Math.max(2, Math.round(alto / PEDACO));
  const bandas = Array.from({ length: faixas + 1 }, (_, k) => (k === faixas ? alto : k * Math.round(alto / faixas / FIADA) * FIADA));

  const paineis: Painel[] = [];
  alturas.forEach((h, coluna) => {
    if (!h) return;
    for (let banda = 0; banda < faixas; banda++) {
      const [y0, y1] = [bandas[banda]!, Math.min(bandas[banda + 1]!, h.topo)];
      if (y1 - y0 < 0.15) continue;
      const s = (colunas[coluna]! + colunas[coluna + 1]!) / 2;
      const naFrente = banda === 0 && Math.abs(s) < meia * 0.7;
      paineis.push({
        coluna, banda, pe: [pe[0] + ao[0] * s, chao + y0, pe[2] + ao[1] * s],
        meia: [(colunas[coluna + 1]! - colunas[coluna]!) / 2, (y1 - y0) / 2, meu.grosso],
        cheio: limitar((h.cheio - y0) / (y1 - y0), 0, 1), esfarela: naFrente && faixas > 1, tijolos: h.cheio < 0.3 ? 0 : naFrente ? (faixas > 1 ? 7 : 4) : 1,
      });
    }
  });
  return { pe, ao, para, colunas, bandas, corta, espessura: meu.grosso, paineis, semente: Math.abs(Math.round(pe[0] * 131 + pe[2] * 977)) };
}

/** O que sobra de um pedaço de muro depois do buraco: nada, uma ponta ou as duas. */
export function aparar(o: Objeto, b: Buraco): Objeto[] {
  const corte = atravessa(b, o);
  if (!corte || o.forma.tipo !== 'caixa') return [o];
  const r = naReta(o, b.pe, b.ao)!;
  const [de, ate] = [b.colunas[0]! - (b.corta[0] ? DENTE : 1e-3), b.colunas.at(-1)! + (b.corta[1] ? DENTE : 1e-3)];
  const ex = girar(o.rot, [1, 0, 0]);
  const noX = Math.abs(ex[0] * b.ao[0] + ex[2] * b.ao[1]) > 0.7;
  const { meia } = o.forma;
  return ([[r.a, de], [ate, r.b]] as const).filter(([p, q]) => q - p > 0.08).map(([p, q]): Objeto => {
    const anda = (p + q) / 2 - (r.a + r.b) / 2;
    const m = (q - p) / 2;
    return { ...o, forma: { tipo: 'caixa', meia: noX ? [m, meia[1], meia[2]] : [meia[0], meia[1], m] }, pos: soma(o.pos, vezes([b.ao[0], 0, b.ao[1]], anda)) };
  });
}

/**
 * Onde passa a divisão `k` na fiada `f`: tijolo não quebra em linha reta. Entre dois pedaços ela vai e volta; na
 * beirada os dentes só entram no muro que fica, e o buraco abre um pouco mais em cima.
 */
export function divisaEm(b: Buraco, k: number, f: number): number {
  const ultima = k === b.colunas.length - 1;
  const s = b.colunas[k]!;
  const r = sorteio(b.semente + k * 131 + f * 17)();
  if (k > 0 && !ultima) return s + (f % 2 ? 0.07 : -0.07) + (r - 0.5) * 0.08;
  const lado = ultima ? 1 : -1;
  if (!b.corta[ultima ? 1 : 0]) return s + lado * 0.12;
  return s + lado * ((f % 2 ? 0.15 : 0) + r * 0.07 + Math.min(0.16, f * 0.014));
}
