import { type Quat, type V3, emVolta } from '../fisica/matematica';
import { type NomeObjeto, type Objeto, SEM_GIRO } from '../mapa/objetos';
import { FIRME } from '../quebra/reacoes';
import type { Andar, Comodo, Escada, Movel, Parede, Planta, Ret, Rumo, Vao } from './formato';
import { MOVEIS } from './moveis';

/** Tudo aqui está nas coordenadas do lote, com a planta já assentada por `assentar`. */

/** Um trecho cheio da parede: `s` corre ao longo dela. */
export interface Trecho {
  s0: number;
  s1: number;
  y0: number;
  y1: number;
}

/** Uma parede pronta para desenhar e para bater. */
export interface ParedePronta {
  parede: Parede;
  /** Anda em x; senão, em z. */
  emX: boolean;
  /** Onde fica a linha do meio, no outro eixo. */
  meio: number;
  s0: number;
  s1: number;
  y0: number;
  y1: number;
  /** A ponta não encosta em outra parede. */
  solta: readonly [boolean, boolean];
  trechos: readonly Trecho[];
}

/** Uma folha que abre com a tecla F. As medidas são da folha fechada. */
export interface Folha {
  tipo: 'porta' | 'correr' | 'portinha';
  emX: boolean;
  s0: number;
  s1: number;
  y: number;
  alto: number;
  /** Onde fica a linha da parede, no outro eixo. */
  meio: number;
  /** Com que lado ela se prende: a dobradiça, ou para onde corre. */
  presa: 0 | 1;
  tinta: string;
}

export interface Obra {
  planta: Planta;
  /** Paredes, blocos, muros, guardas, vidros e móveis: nada disto sai do lugar. */
  corpos: readonly Objeto[];
  /** Onde se pisa: pátio, pisos, lajes e escada. */
  chao: { posicoes: Float32Array; indices: Uint32Array };
  folhas: readonly Folha[];
  camas: readonly { x: number; y: number; z: number; /** Meia largura em x e em z. */ hx: number; hz: number; /** Onde se fica de pé ao lado dela, e para onde se olha. */ pe: { x: number; z: number; rumo: number } }[];
  /** O meio da frente de cada guarda-roupa, a meia largura dele e para onde a porta olha. */
  roupeiros: readonly { x: number; y: number; z: number; meia: number; olha: readonly [x: number, z: number] }[];
  /** Cada lâmpada do teto, com o nome do cômodo dela. */
  lampadas: readonly { nome: string; p: V3; aberto: boolean; /** O número do cômodo, como em `numerar`. */ sala: number }[];
}

/** Do pé dos muros para baixo, em metros: a calçada e o vizinho podem ser bem mais baixos que o pátio. */
export const ALICERCE = 2.6;
/** Espessura do corpo de um vidro. */
const VIDRO = 0.04;
/** Quanto a folha de madeira tem de grossura. */
export const FOLHA = 0.04;

const caixa = (nome: NomeObjeto, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, firme = false): Objeto => ({
  nome, forma: { tipo: 'caixa', meia: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] }, pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], rot: SEM_GIRO, ...(firme && { reacao: FIRME }),
});

/** Caixa ao longo de uma parede: `s` corre com ela e `t` a atravessa. */
export function aoLongo(nome: NomeObjeto, emX: boolean, s0: number, s1: number, y0: number, y1: number, t0: number, t1: number, firme = false): Objeto {
  return emX ? caixa(nome, s0, y0, t0, s1, y1, t1, firme) : caixa(nome, t0, y0, s0, t1, y1, s1, firme);
}

const PERTO = 1e-3;

/** Mede a parede: até onde ela vai nas quinas e o que sobra dela em volta dos vãos. */
export function aprontar(w: Parede, andar: Andar): ParedePronta {
  const [x0, z0, x1, z1] = w.linha;
  const emX = Math.abs(z0 - z1) < PERTO;
  const meio = emX ? z0 : x0;
  const [a, b] = emX ? [x0, x1] : [z0, z1];
  // na quina, a face de fora vai até a face de fora da outra; de topo com uma parede na mesma linha, para ali
  const ponta = (s: number): number | null => {
    let mais: number | null = null;
    for (const o of andar.paredes) {
      if (o === w) continue;
      const [p0, q0, p1, q1] = o.linha;
      const outraEmX = Math.abs(q0 - q1) < PERTO;
      const g = o.grossura / 2 + PERTO;
      const [px, pz] = emX ? [s, meio] : [meio, s];
      if (px < Math.min(p0, p1) - g || px > Math.max(p0, p1) + g || pz < Math.min(q0, q1) - g || pz > Math.max(q0, q1) + g) continue;
      mais = Math.max(mais ?? 0, outraEmX === emX ? 0 : o.grossura / 2);
    }
    return mais;
  };
  const [pa, pb] = [ponta(a), ponta(b)];
  const [s0, s1] = [a - (pa ?? 0), b + (pb ?? 0)];
  const [y0, y1] = [andar.y, andar.y + (w.alto ?? andar.pe)];
  const trechos: Trecho[] = [];
  let s = s0;
  for (const v of [...(w.vaos ?? [])].sort((p, q) => p.de - q.de)) {
    if (v.de > s) trechos.push({ s0: s, s1: v.de, y0, y1 });
    if (v.base) trechos.push({ s0: v.de, s1: v.ate, y0, y1: y0 + v.base });
    if (y0 + v.topo < y1 - PERTO) trechos.push({ s0: v.de, s1: v.ate, y0: y0 + v.topo, y1 });
    s = v.ate;
  }
  if (s < s1) trechos.push({ s0: s, s1, y0, y1 });
  return { parede: w, emX, meio, s0, s1, y0, y1, solta: [pa === null, pb === null], trechos };
}

/** Para onde aponta cada rumo. */
export const DIRECAO: Record<Rumo, readonly [x: number, z: number]> = { 'x+': [1, 0], 'x-': [-1, 0], 'z+': [0, 1], 'z-': [0, -1] };
/** Para onde olha um móvel, por quarto de volta. */
export const OLHA: readonly Rumo[] = ['z-', 'x+', 'z+', 'x-'];

/** As medidas de um lance de escada: por onde começa, quanto anda e quanto sobe. */
export function lance(e: Escada) {
  const [x0, z0, x1, z1] = e.area;
  const [dx, dz] = DIRECAO[e.para];
  const corre = dx ? x1 - x0 : z1 - z0;
  const largura = dx ? z1 - z0 : x1 - x0;
  // o último espelho é o do andar de cima: há um piso a menos que espelhos
  const pisada = e.degraus > 1 ? corre / (e.degraus - 1) : corre;
  const espelho = e.degraus ? (e.y1 - e.y0) / e.degraus : 0;
  // meio da largura, no pé do lance
  const pe = [dx ? (dx > 0 ? x0 : x1) : (x0 + x1) / 2, dz ? (dz > 0 ? z0 : z1) : (z0 + z1) / 2] as const;
  return { dx, dz, corre, largura, pisada, espelho, pe };
}

/** Junta caixas e rampas numa malha só, com cada face virada para fora. */
class Chapa {
  private readonly p: number[] = [];
  private readonly i: number[] = [];

  /** Prisma de quatro cantos: `cima` em sentido anti-horário para quem olha de cima, e quanto ele desce em cada canto. */
  por(cima: readonly V3[], desce: number): void {
    const n = this.p.length / 3;
    for (const [x, y, z] of cima) this.p.push(x, y, z);
    for (const [x, y, z] of cima) this.p.push(x, y - desce, z);
    const quad = (a: number, b: number, c: number, d: number) => this.i.push(n + a, n + b, n + c, n + a, n + c, n + d);
    quad(0, 1, 2, 3);
    quad(7, 6, 5, 4);
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      quad(k, k + 4, m + 4, m);
    }
  }

  ret([x0, z0, x1, z1]: Ret, y: number, desce: number): void {
    this.por([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], desce);
  }

  get malha(): Obra['chao'] {
    return { posicoes: Float32Array.from(this.p), indices: Uint32Array.from(this.i) };
  }
}

/**
 * O lance de escada como o pé o sente: uma rampa pelo meio dos degraus, que não sacode nem quem sobe nem a câmera. Começa
 * meio degrau antes do primeiro, rente ao chão, e chega rente ao piso de cima.
 */
function rampa(e: Escada, chapa: Chapa): void {
  const { dx, dz, corre, largura, pisada, pe } = lance(e);
  const [lx, lz] = [-dz * (largura / 2), dx * (largura / 2)];
  const antes = pisada / 2;
  const em = (d: number, y: number, lado: number): V3 => [pe[0] + dx * d + lx * lado, y, pe[1] + dz * d + lz * lado];
  chapa.por([em(-antes, e.y0, 1), em(corre, e.y1, 1), em(corre, e.y1, -1), em(-antes, e.y0, -1)], 0.12);
}

const GIRO_X: V3 = [1, 0, 0];
const GIRO_Z: V3 = [0, 0, 1];

/** O guarda-corpo inclinado de um lance, do lado pedido. */
export function guardaDoLance(e: Escada): { meio: V3; meia: V3; rot: Quat } | null {
  if (!e.guarda || !e.degraus) return null;
  const { dx, dz, corre, largura, espelho, pe } = lance(e);
  const [gx, gz] = DIRECAO[e.guarda];
  const alto = 0.9;
  const sobe = e.y1 - e.y0;
  const meio: V3 = [pe[0] + (dx * corre) / 2 + gx * (largura / 2 + 0.02), e.y0 + sobe / 2 + espelho / 2 + alto / 2, pe[1] + (dz * corre) / 2 + gz * (largura / 2 + 0.02)];
  const comprido = Math.hypot(corre, sobe - espelho);
  const angulo = Math.atan2(sobe - espelho, corre);
  return dx
    ? { meio, meia: [comprido / 2, alto / 2, 0.02], rot: emVolta(GIRO_Z, dx * angulo) }
    : { meio, meia: [0.02, alto / 2, comprido / 2], rot: emVolta(GIRO_X, -dz * angulo) };
}

/** O canto de onde o móvel é medido, com o giro dele. */
export function dimensoes(m: Movel): { l: number; f: number; a: number; y: number } {
  const ficha = MOVEIS[m.tipo];
  if (!ficha) throw new Error(`móvel que não existe: ${m.tipo}`);
  return { l: m.l ?? ficha.l, f: m.f ?? ficha.f, a: m.a ?? ficha.a, y: m.y ?? ficha.y ?? 0 };
}

function corpoDoMovel(m: Movel, andar: Andar): Objeto[] {
  const { corpo } = MOVEIS[m.tipo]!;
  if (corpo === 'nada') return [];
  const { l, f, a, y } = dimensoes(m);
  const [hx, hz] = (m.giro ?? 0) % 2 ? [f / 2, l / 2] : [l / 2, f / 2];
  const base = andar.y + y;
  // por cima do que é baixo a câmera passa; o que é alto tapa de verdade
  return [caixa(corpo === 'alto' ? 'parede' : 'banco', m.x - hx, base, m.z - hz, m.x + hx, base + a, m.z + hz, true)];
}

/** O número de cada cômodo, na ordem da planta. */
export const numerar = (planta: Planta): Map<Comodo, number> => new Map(planta.andares.flatMap((a) => a.comodos).map((c, i) => [c, i]));

const ehPorta = (v: Vao): boolean => v.tipo === 'porta' || v.tipo === 'correr';

export function construir(planta: Planta): Obra {
  const corpos: Objeto[] = [];
  const folhas: Folha[] = [];
  const camas: Obra['camas'][number][] = [];
  const roupeiros: Obra['roupeiros'][number][] = [];
  const lampadas: Obra['lampadas'][number][] = [];
  const numeros = numerar(planta);
  const chapa = new Chapa();
  const { frente, fundo } = planta.lote;
  // o pátio inteiro é um plano só: o pneu e o pé não acham emenda
  chapa.ret([-frente / 2, 0, frente / 2, fundo], 0, 0.5);
  for (const andar of planta.andares) {
    for (const w of andar.paredes) {
      const p = aprontar(w, andar);
      const g = w.grossura / 2;
      for (const t of p.trechos) corpos.push(aoLongo('parede', p.emX, t.s0, t.s1, t.y0, t.y1, p.meio - g, p.meio + g));
      for (const v of w.vaos ?? []) {
        const [y0, y1] = [andar.y + (v.base ?? 0), andar.y + v.topo];
        if (v.tipo === 'janela' || v.tipo === 'basculante') corpos.push(aoLongo('parede', p.emX, v.de, v.ate, y0, y1, p.meio - VIDRO / 2, p.meio + VIDRO / 2, true));
        // da porta de correr, uma folha é fixa e a outra corre para trás dela
        const m = (v.de + v.ate) / 2;
        if (v.tipo === 'correr') corpos.push(aoLongo('parede', p.emX, v.de, m, y0, y1, p.meio - VIDRO / 2, p.meio + VIDRO / 2, true));
        if (ehPorta(v)) folhas.push({ tipo: v.tipo as 'porta' | 'correr', emX: p.emX, s0: v.tipo === 'correr' ? m : v.de, s1: v.ate, y: y0, alto: y1 - y0, meio: p.meio, presa: 0, tinta: v.tinta ?? (v.tipo === 'porta' ? 'cedro' : 'esquadria') });
      }
    }
    for (const r of andar.lajes ?? []) chapa.ret(r, andar.y, andar.laje ?? 0.15);
    for (const m of andar.moveis) {
      corpos.push(...corpoDoMovel(m, andar));
      if (m.tipo.startsWith('cama')) {
        const { l, f } = dimensoes(m);
        const [hx, hz] = (m.giro ?? 0) % 2 ? [f / 2, l / 2] : [l / 2, f / 2];
        camas.push({ x: m.x, y: andar.y, z: m.z, hx, hz, pe: aoLadoDaCama(m, andar) });
      }
    }
    for (const m of andar.moveis) {
      if (m.tipo !== 'guardaRoupa') continue;
      const [{ l, f }, olha] = [dimensoes(m), DIRECAO[OLHA[m.giro ?? 0]!]];
      roupeiros.push({ x: m.x + (olha[0] * f) / 2, y: andar.y, z: m.z + (olha[1] * f) / 2, meia: l / 2, olha });
    }
    for (const c of andar.comodos) if (c.lampada) lampadas.push({ nome: c.nome, p: [c.lampada[0], andar.y + andar.pe - 0.16, c.lampada[1]], aberto: !!c.aberto, sala: numeros.get(c)! });
  }
  for (const e of planta.escadas) {
    if (!e.degraus) {
      chapa.ret(e.area, e.y1, 0.12);
      continue;
    }
    rampa(e, chapa);
    if (e.y0 === 0) corpos.push(...degrausCheios(e));
    const g = guardaDoLance(e);
    if (g) corpos.push({ nome: 'grade', forma: { tipo: 'caixa', meia: g.meia }, pos: g.meio, rot: g.rot, reacao: FIRME });
  }
  for (const { caixa: c, nome } of planta.blocos) corpos.push(caixa(nome ?? 'parede', ...c));
  for (const g of planta.guardas) {
    const emX = Math.abs(g.linha[1] - g.linha[3]) < PERTO;
    const [s0, s1, t] = emX ? [g.linha[0], g.linha[2], g.linha[1]] : [g.linha[1], g.linha[3], g.linha[0]];
    corpos.push(aoLongo('grade', emX, s0, s1, g.y, g.y + g.alto, t - 0.03, t + 0.03, true));
  }
  for (const m of planta.muros) {
    const emX = Math.abs(m.linha[1] - m.linha[3]) < PERTO;
    const [s0, s1, t] = emX ? [m.linha[0], m.linha[2], m.linha[1]] : [m.linha[1], m.linha[3], m.linha[0]];
    const { portinha, gradil } = m;
    const partes = portinha ? [[s0, portinha.de], [portinha.ate, s1]] : [[s0, s1]];
    for (const [a, b] of partes as [number, number][]) {
      corpos.push(aoLongo('muro', emX, a, b, -ALICERCE, m.alto, t - MURO / 2, t + MURO / 2));
      if (gradil) corpos.push(aoLongo('grade', emX, a, b, m.alto, gradil.ate, t - 0.025, t + 0.025, true));
    }
    if (portinha) {
      corpos.push(aoLongo('muro', emX, portinha.de, portinha.ate, -ALICERCE, 0, t - MURO / 2, t + MURO / 2));
      folhas.push({ tipo: 'portinha', emX, s0: portinha.de, s1: portinha.ate, y: 0.02, alto: portinha.alto - 0.02, meio: t, presa: 0, tinta: portinha.tinta });
    }
  }
  const { x0, x1, z0, z1, alto } = motorDoPortao(planta.portao);
  corpos.push(caixa('banco', x0, 0, z0, x1, alto, z1, true));
  return { planta, corpos, chao: chapa.malha, folhas, camas, roupeiros, lampadas };
}

export const MURO = 0.15;
/** A linha em que o portão corre, do lado de dentro do muro. */
export const TRILHO = MURO + 0.09;

/** A caixa do motor do portão, atrás do muro, ao lado do vão. */
export function motorDoPortao(p: Planta['portao']): { x0: number; x1: number; z0: number; z1: number; alto: number } {
  const x = p.abre === 'esquerda' ? p.de - 0.34 : p.ate + 0.34;
  return { x0: x - 0.13, x1: x + 0.13, z0: TRILHO + 0.07, z1: TRILHO + 0.4, alto: 0.36 };
}

/** Debaixo de um lance que sai do chão é tudo fechado: um degrau de cada vez, até o chão. */
function degrausCheios(e: Escada): Objeto[] {
  const { dx, dz, largura, pisada, espelho, pe } = lance(e);
  return Array.from({ length: e.degraus - 1 }, (_, k) => {
    const [d0, d1, y] = [k * pisada, (k + 1) * pisada, (k + 1) * espelho - 0.13];
    if (y < 0.05) return null;
    const xs = dx ? [pe[0] + dx * d0, pe[0] + dx * d1] : [pe[0] - largura / 2, pe[0] + largura / 2];
    const zs = dz ? [pe[1] + dz * d0, pe[1] + dz * d1] : [pe[1] - largura / 2, pe[1] + largura / 2];
    return caixa('parede', Math.min(...xs), e.y0, Math.min(...zs), Math.max(...xs), e.y0 + y, Math.max(...zs));
  }).filter((o) => o !== null);
}

/** De pé ao lado da cama, do lado que tem mais espaço até a parede, olhando para os pés dela. */
function aoLadoDaCama(m: Movel, andar: Andar): { x: number; z: number; rumo: number } {
  const { l } = dimensoes(m);
  const [fx, fz] = DIRECAO[OLHA[m.giro ?? 0]!];
  // o lado, em sentido transversal ao comprimento da cama
  const [lx, lz] = [fz, -fx];
  const quarto = andar.comodos.find(({ area: [x0, z0, x1, z1] }) => m.x > x0 && m.x < x1 && m.z > z0 && m.z < z1);
  const lados = [1, -1].map((s) => {
    const [x, z] = [m.x + lx * s * (l / 2 + 0.42), m.z + lz * s * (l / 2 + 0.42)];
    if (!quarto) return { x, z, sobra: 0 };
    const [x0, z0, x1, z1] = quarto.area;
    return { x, z, sobra: Math.min(x - x0, x1 - x, z - z0, z1 - z) };
  });
  const { x, z } = lados[0]!.sobra >= lados[1]!.sobra ? lados[0]! : lados[1]!;
  return { x, z, rumo: Math.atan2(fx, fz) };
}
