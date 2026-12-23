import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O } from '../esqueleto';
import type { Casca } from './casca';
import { degrau } from './contas';
import type { Molde } from './molde';
import { type Peca, naFaixa } from './pregas';
import { type Linha, type PontoDoMapa, type Recorte, dividir, recortar } from './recorte';
import type { Tecelao } from './tecelao';

/** Tudo que cada parte da pessoa precisa para se tecer. */
export interface Obra {
  t: Tecelao;
  a: Aparencia;
  e: Esqueleto;
  m: Molde;
  nivel: number;
}

/** Um recorte com o pano marcado nele: pontos repetidos onde a peça fecha a volta ou muda de tecido. */
export interface Corte {
  r: Recorte;
  /** Ponto do recorte de cada ponto costurado. */
  de: number[];
  u: number[];
  /** Já no lugar da textura inteira. */
  v: number[];
  faces: number[];
  /** Metros até a barra mais perto. */
  beira: number[];
  /** Quanto da prega vale ali. */
  forca: number[];
}

/** Lugar do pano: a peça, a volta (1 é a volta inteira), o comprimento de 0 a 1 e, se quiser, a força da prega. */
export type Pano = (q: PontoDoMapa, lado: number) => readonly [peca: Peca, u: number, v: number, forca?: number];

export interface Receita {
  cabe(parte: number): boolean;
  /** Linhas que tiram pedaço. */
  cortes: readonly Linha[];
  /** Quais delas têm barra costurada (padrão: todas). */
  barras?: readonly number[];
  /** Linhas que só mudam o pano: o lado da face em cada uma vira o `lado` do pano (bits). */
  partir?: readonly Linha[];
  pano: Pano;
  /** De quanto em quanto `u` se repete dando a volta (padrão 1). */
  periodo?: number;
  /** Pano que passa do quadril sem se dividir entre as coxas: no meio do corpo ele segue a bacia. */
  solto?: boolean;
  /** Quantas vezes dividir cada face em quatro, de perto: cabelo pede mais ponto que a pele. */
  fino?: number;
}

const feitos = new Map<string, Corte>();
let doMapa: object | null = null;

/** Corta e marca uma vez por nível; depois vale para qualquer pessoa. */
export function cortar(o: Obra, nome: string, receita: () => Receita): Corte {
  const { d, mapa, nivel } = o.m;
  if (doMapa !== mapa) {
    feitos.clear();
    doMapa = mapa;
  }
  const chave = `${nome}/${nivel}`;
  let c = feitos.get(chave);
  if (c) return c;
  const q = receita();
  const partir = q.partir ?? [];
  let r = recortar(d, mapa, nivel, q.cabe, q.cortes, partir);
  for (let i = 0; i < (q.fino ?? 0) - nivel; i++) r = dividir(r);
  if (q.solto) seguirBacia(r);
  const periodo = q.periodo ?? 1;
  c = { r, de: [], u: [], v: [], faces: [], beira: [], forca: [] };
  const ja = new Map<string, number>();
  const barras = q.barras ?? q.cortes.map((_, i) => i);
  for (let t = 0; t < r.faces.length; t += 3) {
    const tres = [r.faces[t]!, r.faces[t + 1]!, r.faces[t + 2]!];
    const [a, b, e] = tres.map((i) => r.mapa[i]!.p) as [V3, V3, V3];
    const meio: PontoDoMapa = { ...r.mapa[tres[0]!]!, p: [0, 1, 2].map((k) => (a[k]! + b[k]! + e[k]!) / 3) as unknown as V3 };
    const lado = partir.reduce((s, f, i) => s | (f(meio) > 0 ? 1 << i : 0), 0);
    const lugar = tres.map((i) => q.pano(r.mapa[i]!, lado));
    const maior = Math.max(...lugar.map((x) => x[1]));
    tres.forEach((i, k) => {
      const [peca, u0, v, forca = 1] = lugar[k]!;
      const u = maior - u0 > periodo / 2 ? u0 + periodo : u0;
      const nomeDoPonto = `${i}/${peca}/${u.toFixed(3)}`;
      let j = ja.get(nomeDoPonto);
      if (j === undefined) {
        j = c!.de.push(i) - 1;
        c!.u.push(u);
        c!.v.push(naFaixa(peca, v));
        c!.forca.push(forca);
        c!.beira.push(Math.min(1, ...barras.map((x) => Math.abs(r.ate[x]![i]!))));
        ja.set(nomeDoPonto, j);
      }
      c!.faces.push(j);
    });
  }
  feitos.set(chave, c);
  return c;
}

function seguirBacia(r: Recorte): void {
  for (let i = 0; i < r.n; i++) {
    const fica = degrau(0.015, 0.085, Math.abs(r.mapa[i]!.p[0]));
    const [ossos, pesos] = [r.ossos.subarray(i * 4, i * 4 + 4), r.pesos.subarray(i * 4, i * 4 + 4)];
    let sobra = 0;
    ossos.forEach((b, k) => {
      if (b !== O.coxaE && b !== O.coxaD) return;
      const w = Math.round(pesos[k]! * fica);
      sobra += pesos[k]! - w;
      pesos[k] = w;
    });
    if (sobra === 0) continue;
    let k = ossos.indexOf(O.quadril);
    if (k < 0) k = pesos.indexOf(Math.min(...pesos));
    if (ossos[k] !== O.quadril) {
      sobra += pesos[k]!;
      pesos[k] = 0;
      ossos[k] = O.quadril;
    }
    pesos[k]! += sobra;
  }
}

/** O recorte no corpo desta pessoa: posição e normal de cada ponto dele. */
export function assentado(r: Recorte, c: Casca, extra: number | ((i: number) => number) = 0): { pos: V3[]; nor: V3[] } {
  const pos: V3[] = [];
  const nor: V3[] = [];
  for (let i = 0; i < r.n; i++) {
    const p: [number, number, number] = [0, 0, 0];
    const n: [number, number, number] = [0, 0, 0];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = r.peso[k]!;
      if (w === 0) continue;
      const q = r.de[k]! * 3;
      for (let x = 0; x < 3; x++) {
        p[x]! += c.pos[q + x]! * w;
        n[x]! += c.nor[q + x]! * w;
      }
    }
    const t = Math.hypot(n[0], n[1], n[2]) || 1;
    const f = typeof extra === 'number' ? extra : extra(i);
    for (let x = 0; x < 3; x++) {
      n[x]! /= t;
      p[x]! += n[x]! * f;
    }
    pos.push(p);
    nor.push(n);
  }
  return { pos, nor };
}

export interface Costura {
  /** Afasta o pano da casca, em metros. */
  extra?: number | ((i: number) => number);
  /** Multiplica as pregas. */
  forca?: number;
  /** Quanto a luz do céu conta. */
  luz?: (i: number, luz: number) => number;
  /** Chamado antes de cada ponto: hora de mudar a tinta. Recebe o ponto do recorte. */
  tinta?: (i: number) => void;
  /** Troca a força do ponto (pele: barba; cabelo: cobertura). */
  quanto?: (i: number) => number;
  /** Troca a distância até a barra. */
  beira?: number;
  /** Voltas de alisar a beirada: corte de tesoura é liso, a malha não. */
  alisar?: number;
}

function alisar(r: Recorte, pos: V3[], voltas: number): void {
  for (const b of r.beiras) {
    const l = b.pontos;
    const n = l.length;
    for (let v = 0; v < voltas; v++) {
      const antes = l.map((i) => pos[i]!);
      for (let k = b.fechada ? 0 : 1; k < (b.fechada ? n : n - 1); k++) {
        const [a, c, d] = [antes[(k + n - 1) % n]!, antes[k]!, antes[(k + 1) % n]!];
        pos[l[k]!] = [0, 1, 2].map((x) => c[x]! * 0.4 + (a[x]! + d[x]!) * 0.3) as unknown as V3;
      }
    }
  }
}

/** Põe o recorte na malha, com a tinta do momento. Devolve o que foi feito, para barras e enfeites. */
export function costurar(o: Obra, c: Corte, casca: Casca, op: Costura = {}): { pos: V3[]; nor: V3[] } {
  const { t } = o;
  const { r } = c;
  const { pos, nor } = assentado(r, casca, op.extra);
  if (op.alisar) alisar(r, pos, op.alisar);
  const base = t.pontos;
  for (let j = 0; j < c.de.length; j++) {
    const i = c.de[j]!;
    op.tinta?.(i);
    const luz = op.luz ? op.luz(i, r.luz[i]!) : 0.5 + 0.5 * r.luz[i]!;
    t.pontoPronto(pos[i]!, nor[i]!, r.ossos.subarray(i * 4, i * 4 + 4), r.pesos.subarray(i * 4, i * 4 + 4), c.u[j]!, c.v[j]!, luz, op.quanto ? op.quanto(i) : c.forca[j]! * (op.forca ?? 1), op.beira ?? c.beira[j]!);
  }
  t.facear(c.faces, base);
  return { pos, nor };
}

const mais = (p: V3, a: V3, x: number, b: V3 = a, y = 0): V3 => [p[0] + a[0] * x + b[0] * y, p[1] + a[1] * x + b[1] * y, p[2] + a[2] * x + b[2] * y];

/** Vira a barra para dentro: dá grossura à beirada cortada, que senão parece papel. */
export function virarBarra(o: Obra, c: Corte, g: { pos: V3[]; nor: V3[] }, corte: number, grossa: number, alto: number, para: (p: V3) => V3): void {
  if (o.nivel > 0) return;
  const { t } = o;
  const { r } = c;
  for (const b of r.beiras) {
    if (b.linha !== corte) continue;
    const fila = (dentro: boolean) => b.pontos.map((i) => {
      const [p, n] = [g.pos[i]!, g.nor[i]!];
      const d = para(p);
      const q = dentro ? mais(p, n, -grossa, d, alto) : p;
      const m: V3 = dentro ? [-n[0], -n[1], -n[2]] : [n[0] * 0.6 - d[0] * 0.8, n[1] * 0.6 - d[1] * 0.8, n[2] * 0.6 - d[2] * 0.8];
      return t.pontoPronto(q, m, r.ossos.subarray(i * 4, i * 4 + 4), r.pesos.subarray(i * 4, i * 4 + 4), 0, naFaixa('camiseta', 0), dentro ? 0.35 : 0.75, 0, 1);
    });
    const [a, e] = [fila(false), fila(true)];
    t.coser(e, a, b.fechada);
  }
}
