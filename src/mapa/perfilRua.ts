import type { V3 } from '../fisica/matematica';
import { type MalhaFaixa, type NomeFaixa, Tecido, cortar } from './malha';
import { type Relevo, alturaRelevo, cortesRelevo, extensaoRelevo } from './relevo';

export type LadoRua = 'esquerdo' | 'direito';

/** Trecho em que a guia é rebaixada para entrada de carro. */
export interface GuiaRebaixada {
  lado: LadoRua;
  z: number;
  largura: number;
  /** Altura do lote atrás dela, quando não é a da calçada: a calçada vira rampa, para cima ou para baixo. */
  nivel?: number;
}

/** Pedaço de um dos lados da rua. */
export interface TrechoLado {
  lado: LadoRua;
  z0: number;
  z1: number;
}

/** Tudo que define o corte e o comprimento de uma rua reta ao longo de Z. Quem anda para +Z tem a mão direita em -X. */
export interface FormaRua {
  /** Do eixo da rua até a face da guia. */
  meiaLargura: number;
  /** Da face da guia até a linha dos muros. */
  calcada: number;
  /** Do eixo até onde vai o piso por trás dos muros. */
  fundo: number;
  z0: number;
  z1: number;
  /** Altura do eixo ao longo da rua, sem o abaulado. */
  alturaEm(z: number): number;
  /** Onde a malha precisa de mais cortes: curvas de ladeira. */
  cortes: readonly number[];
  /** Inclinação para o lado, em metros de altura por metro para +X. */
  tombo?(z: number): number;
  /** Lombadas, valetas, buracos, remendos e bueiros da pista. */
  relevos: readonly Relevo[];
  /** Ladeira em que cada dono fez a sua calçada: patamares de `passo` metros, com degrau entre eles. */
  degraus?: { z0: number; z1: number; passo: number };
  rebaixos: readonly GuiaRebaixada[];
  /** Onde um lugar encosta na calçada: ali a rua não põe piso de lote nem muro. */
  encostos: readonly TrechoLado[];
}

export const SARJETA = 0.4;
export const LARGURA_GUIA = 0.14;
export const ALTURA_GUIA = 0.13;
/** Altura do meio da pista e de onde a calçada fica plana. */
export const ABAULADO = 0.065;
export const ALTURA_CALCADA = 0.147;
const TRANSICAO = 0.6;
/** Largura do espelho dos degraus da calçada. */
const ESPELHO = 0.02;

/** Altura da pista a `d` metros do eixo. */
export function alturaPista(d: number, meiaLargura: number): number {
  const beira = meiaLargura - SARJETA;
  if (d <= beira) return ABAULADO + (0.018 - ABAULADO) * (d / beira);
  return 0.018 * Math.max(0, (meiaLargura - d) / SARJETA);
}

/** Altura da calçada a `d` metros da face da guia. */
export function alturaCalcada(d: number): number {
  if (d <= 0) return 0;
  if (d < 0.012) return ((ALTURA_GUIA - 0.012) * d) / 0.012;
  if (d < 0.024) return ALTURA_GUIA - 0.012 + d - 0.012;
  if (d < LARGURA_GUIA) return ALTURA_GUIA + (0.002 * (d - 0.024)) / (LARGURA_GUIA - 0.024);
  return Math.min(ALTURA_CALCADA, 0.132 + (0.015 * (d - LARGURA_GUIA)) / (1.5 - LARGURA_GUIA));
}

/** Distâncias da face da guia em que a calçada muda de inclinação. */
const QUINAS = [0, 0.012, 0.024, LARGURA_GUIA, 1.5] as const;
const misturar = (a: number, b: number, t: number) => a + (b - a) * t;

/** O chão de uma rua: altura em qualquer ponto e a malha com guia, sarjeta e calçada. */
export class PerfilRua {
  /** Linha dos muros. */
  readonly muro: number;

  constructor(readonly f: FormaRua) {
    this.muro = f.meiaLargura + f.calcada;
  }

  private rebaixada(lado: LadoRua, z: number): { r: number; guia: GuiaRebaixada | null } {
    let r = 0;
    let guia: GuiaRebaixada | null = null;
    for (const c of this.f.rebaixos) {
      if (c.lado !== lado) continue;
      const fora = Math.abs(z - c.z) - c.largura / 2;
      const v = 1 - Math.min(1, Math.max(0, fora / TRANSICAO));
      if (v > r) [r, guia] = [v, c];
    }
    return { r, guia };
  }

  /** 0 = guia normal, 1 = guia rebaixada. */
  rebaixo(lado: LadoRua, z: number): number {
    return this.rebaixada(lado, z).r;
  }

  /** Onde começa cada patamar da calçada em degraus, até o fim do último. */
  private espelhos({ z0, z1, passo }: NonNullable<FormaRua['degraus']>): number[] {
    const n = Math.max(1, Math.round((z1 - z0) / passo));
    return Array.from({ length: n + 1 }, (_, i) => z0 + ((z1 - z0) * i) / n);
  }

  /** Altura do patamar da calçada em z; sem degraus, é a da própria rua. */
  private patamar(z: number): number {
    const { degraus: d, alturaEm } = this.f;
    if (!d || z <= d.z0 || z >= d.z1) return alturaEm(z);
    const n = this.espelhos(d).length - 1;
    const passo = (d.z1 - d.z0) / n;
    const i = Math.min(n - 1, Math.floor((z - d.z0) / passo));
    const meio = (k: number) => alturaEm(d.z0 + (Math.min(n, Math.max(-1, k)) + 0.5) * passo);
    const nesta = i < 0 ? alturaEm(d.z0) : meio(i);
    // o espelho do degrau fica no começo de cada patamar
    const t = (z - d.z0 - i * passo) / ESPELHO;
    return t < 1 ? misturar(i === 0 ? alturaEm(d.z0) : meio(i - 1), nesta, t) : nesta;
  }

  altura(x: number, z: number): number {
    const { f } = this;
    const d = Math.abs(x) - f.meiaLargura;
    const tombo = f.tombo ? f.tombo(z) * Math.max(-this.muro, Math.min(this.muro, x)) : 0;
    const rua = f.alturaEm(z) + tombo;
    if (d <= 0) return rua + this.pista(x, z);
    const { r, guia } = this.rebaixada(x >= 0 ? 'esquerdo' : 'direito', z);
    const topo = (q: number) => {
      const normal = this.patamar(z) + tombo + alturaCalcada(q);
      if (!guia) return normal;
      return misturar(normal, this.rampa(rua, guia, q), r);
    };
    // da sarjeta à quina da guia é uma face só
    if (d < 0.012) return misturar(rua + this.pista(Math.sign(x) * f.meiaLargura, z), topo(0.012), d / 0.012);
    return topo(d);
  }

  /** A calçada onde a guia é rebaixada, até o nível do lote. */
  private rampa(rua: number, guia: GuiaRebaixada, d: number): number {
    // chanfrada: um degrau de 2 cm bastava para prender o pneu que entra enviesado
    if (d <= LARGURA_GUIA) return rua + (0.036 * d) / LARGURA_GUIA;
    const fim = guia.nivel === undefined ? 1.5 : this.f.calcada;
    return misturar(rua + 0.036, guia.nivel ?? rua + ALTURA_CALCADA, Math.min(1, (d - LARGURA_GUIA) / (fim - LARGURA_GUIA)));
  }

  private pista(x: number, z: number): number {
    const { meiaLargura: m, relevos } = this.f;
    const d = Math.abs(x);
    let y = alturaPista(d, m);
    for (const r of relevos) y += alturaRelevo(r, x, z, m - d);
    return y;
  }

  /** O pneu anda na pista e atravessa a calçada só onde a guia é rebaixada por inteiro: na subida dela ele raspa. */
  rodavel(x: number, z: number): boolean {
    return Math.abs(x) < this.f.meiaLargura - 0.005 || this.rebaixo(x >= 0 ? 'esquerdo' : 'direito', z) > 0.97;
  }

  encosta(lado: LadoRua, z: number): boolean {
    return this.f.encostos.some((e) => e.lado === lado && z > e.z0 && z < e.z1);
  }

  private cortesZ(): number[] {
    const { z0, z1, cortes, rebaixos, encostos, relevos, degraus } = this.f;
    const zs = new Set<number>();
    const por = (z: number) => z >= z0 && z <= z1 && zs.add(Math.round(z * 1000) / 1000);
    cortar(z0, z1, 4).forEach(por);
    cortes.forEach(por);
    for (const c of rebaixos) for (const s of [-1, 1]) [c.largura / 2, c.largura / 2 + TRANSICAO].forEach((d) => por(c.z + s * d));
    for (const e of encostos) [e.z0, e.z1].forEach(por);
    for (const r of relevos) cortesRelevo(r).zs.forEach(por);
    if (degraus) for (const z of this.espelhos(degraus)) [z, z + ESPELHO].forEach(por);
    return [...zs].sort((a, b) => a - b);
  }

  malhas(): MalhaFaixa[] {
    const zs = this.cortesZ();
    const t = new Tecido();
    this.asfaltar(t, zs);
    const { meiaLargura: m, fundo } = this.f;
    const y = (x: number, z: number): V3 => [x, this.altura(x, z), z];
    const ds = [...QUINAS.filter((d) => d < this.f.calcada - 0.05), this.f.calcada].map((d) => m + d);
    const linhas: [NomeFaixa, number, number][] = [['sarjeta', m - SARJETA, m]];
    for (let i = 0; i + 1 < ds.length; i++) linhas.push([i < 3 ? 'guia' : 'calcada', ds[i]!, ds[i + 1]!]);
    for (const lado of ['esquerdo', 'direito'] as const) {
      const s = lado === 'esquerdo' ? 1 : -1;
      for (const [nome, a, b] of [...linhas, ['piso', this.muro, fundo] as const]) {
        // comprimento ao longo do corte, para a textura não esticar na face da guia
        const largura = nome === 'guia' ? Math.hypot(b - a, alturaCalcada(b - m) - alturaCalcada(a - m)) : b - a;
        for (const trecho of nome === 'piso' ? this.semEncostos(lado, zs) : [zs]) {
          const [perto, longe] = [trecho.map((z) => y(s * a, z)), trecho.map((z) => y(s * b, z))];
          const uv = (p: V3): [number, number] => [s * (a + (Math.abs(p[0]) > (a + b) / 2 ? largura : 0)), p[2]];
          if (s > 0) t.fita(nome, longe, perto, uv);
          else t.fita(nome, perto, longe, uv);
        }
      }
    }
    return t.malhas;
  }

  /** A pista em lençóis inteiros de uma sarjeta à outra; os que têm defeito ganham as linhas dele. */
  private asfaltar(t: Tecido, zs: number[]): void {
    const { meiaLargura, relevos } = this.f;
    const beira = meiaLargura - SARJETA;
    const grupos: { z0: number; z1: number; relevos: Relevo[] }[] = [];
    for (const r of [...relevos].sort((a, b) => extensaoRelevo(a)[0] - extensaoRelevo(b)[0])) {
      const [z0, z1] = extensaoRelevo(r);
      const g = grupos.at(-1);
      if (g && z0 < g.z1 + 0.01) {
        g.z1 = Math.max(g.z1, z1);
        g.relevos.push(r);
      } else grupos.push({ z0, z1, relevos: [r] });
    }
    const pano = (faixa: number[], xs: number[]) => faixa.length > 1 && t.lencol('asfalto', faixa.map((z) => xs.map((x): V3 => [x, this.altura(x, z), z])));
    let de = zs[0]!;
    for (const g of grupos) {
      const [a, b] = [zs.reduce((q, z) => (z <= g.z0 + 1e-3 && z > q ? z : q), -Infinity), zs.reduce((q, z) => (z >= g.z1 - 1e-3 && z < q ? z : q), Infinity)];
      const xs = new Set([-beira, 0, beira]);
      for (const r of g.relevos) for (const x of cortesRelevo(r).xs) if (Math.abs(x) < beira - 0.01) xs.add(Math.round(x * 1000) / 1000);
      pano(zs.filter((z) => z >= de && z <= a), [-beira, 0, beira]);
      pano(zs.filter((z) => z >= Math.max(de, a) && z <= b), [...xs].sort((p, q) => p - q));
      de = Math.max(de, b);
    }
    pano(zs.filter((z) => z >= de), [-beira, 0, beira]);
  }

  /** Os cortes separados em trechos contínuos onde há lote de verdade. */
  private semEncostos(lado: LadoRua, zs: number[]): number[][] {
    const saida: number[][] = [];
    let atual: number[] = [];
    for (let i = 0; i + 1 < zs.length; i++) {
      if (this.encosta(lado, (zs[i]! + zs[i + 1]!) / 2)) {
        if (atual.length) saida.push(atual);
        atual = [];
      } else {
        if (!atual.length) atual.push(zs[i]!);
        atual.push(zs[i + 1]!);
      }
    }
    if (atual.length) saida.push(atual);
    return saida;
  }
}

/** Subida constante entre duas alturas, com entrada e saída arredondadas de `curva` metros. */
export function subidaSuave(z0: number, z1: number, y0: number, y1: number, curva: number): { alturaEm(z: number): number; cortes: number[] } {
  const inclinacao = (y1 - y0) / (z1 - z0 - curva);
  const rampa = (d: number) => (inclinacao * d * d) / (2 * curva);
  const alturaEm = (z: number) => {
    if (z <= z0) return y0;
    if (z >= z1) return y1;
    if (z <= z0 + curva) return y0 + rampa(z - z0);
    if (z <= z1 - curva) return y0 + rampa(curva) + inclinacao * (z - z0 - curva);
    return y1 - rampa(z1 - z);
  };
  const cortes: number[] = [];
  for (let d = 0; d <= curva; d += 0.35) cortes.push(z0 + d, z1 - curva + d);
  return { alturaEm, cortes };
}
