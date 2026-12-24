/** Onde fica a porta da frente na malha do carro: a lata, o vidro e a moldura em volta dele. */
import type { BufferGeometry, Mesh } from 'three';
import type { ModeloCarro } from '../carros';

/** Peças da malha que não têm ligação com as outras: cada uma com os seus triângulos e a caixa que ocupa. */
export interface Peca {
  tris: number[];
  min: [number, number, number];
  max: [number, number, number];
}

export function separar(g: BufferGeometry): Peca[] {
  const p = g.attributes.position!.array;
  const idx = g.index!.array;
  const n = p.length / 3;
  const pai = Int32Array.from({ length: n }, (_, i) => i);
  const acha = (i: number): number => {
    while (pai[i] !== i) i = pai[i] = pai[pai[i]!]!;
    return i;
  };
  const unir = (a: number, b: number) => void (pai[acha(a)] = acha(b));
  // pontos no mesmo lugar são o mesmo canto, mesmo com normais diferentes
  const cantos = new Map<number, number>();
  const casa = (v: number) => Math.round((v + 8) * 10000);
  for (let i = 0; i < n; i++) {
    const k = (casa(p[i * 3]!) * 262144 + casa(p[i * 3 + 1]!)) * 262144 + casa(p[i * 3 + 2]!);
    const o = cantos.get(k);
    if (o === undefined) cantos.set(k, i);
    else unir(i, o);
  }
  for (let i = 0; i < idx.length; i += 3) {
    unir(idx[i]!, idx[i + 1]!);
    unir(idx[i]!, idx[i + 2]!);
  }
  const pecas = new Map<number, Peca>();
  for (let i = 0; i < idx.length; i += 3) {
    const r = acha(idx[i]!);
    let c = pecas.get(r);
    if (!c) pecas.set(r, (c = { tris: [], min: [9, 9, 9], max: [-9, -9, -9] }));
    c.tris.push(i);
    for (let k = 0; k < 3; k++) {
      for (let q = 0; q < 3; q++) {
        const v = p[idx[i + k]! * 3 + q]!;
        c.min[q] = Math.min(c.min[q]!, v);
        c.max[q] = Math.max(c.max[q]!, v);
      }
    }
  }
  return [...pecas.values()];
}

/** Uma peça vista de um lado do carro: `x` cresce para fora. */
export const deLado = (c: Peca, s: number) => ({ x0: s > 0 ? c.min[0] : -c.max[0], x1: s > 0 ? c.max[0] : -c.min[0], y0: c.min[1], y1: c.max[1], z0: c.min[2], z1: c.max[2] });

/** `x` é o mais para fora naquela altura; `x0` e `x1`, o da beira de trás e o da frente. */
type Faixa = Record<'z0' | 'z1' | 'x' | 'x0' | 'x1', number>;
const entre = (a: Faixa, b: Faixa, t: number): Faixa => ({ z0: a.z0 + (b.z0 - a.z0) * t, z1: a.z1 + (b.z1 - a.z1) * t, x: a.x + (b.x - a.x) * t, x0: a.x0 + (b.x0 - a.x0) * t, x1: a.x1 + (b.x1 - a.x1) * t });
const FATIA = 0.03;
/** Largura da moldura preta em volta do vidro, que abre com ele. */
const MOLDURA = 0.035;
/** O que está mais fundo que isto, atrás da lata, é do carro. */
const FUNDO = 0.135;

/** Contorno de lado, por altura: de onde até onde vai e em que `x` está o que há de mais para fora. Entre uma altura medida e a outra, a beira é reta. */
class Contorno {
  private readonly niveis: Faixa[] = [];
  private readonly passo: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;

  /** `pontos` vêm de três em três: um triângulo por vez. */
  constructor(pontos: readonly [x: number, y: number, z: number][]) {
    this.y0 = Math.min(...pontos.map((p) => p[1]));
    this.y1 = Math.max(...pontos.map((p) => p[1]));
    this.z0 = Math.min(...pontos.map((p) => p[2]));
    this.z1 = Math.max(...pontos.map((p) => p[2]));
    const n = Math.max(1, Math.ceil((this.y1 - this.y0) / FATIA));
    this.passo = (this.y1 - this.y0) / n;
    // onde cada aresta dos triângulos cruza cada altura
    for (let i = 0; i < pontos.length; i++) {
      const [a, b] = [pontos[i]!, pontos[i % 3 === 2 ? i - 2 : i + 1]!];
      const [baixo, alto] = a[1] < b[1] ? [a, b] : [b, a];
      for (let k = Math.max(0, Math.floor((baixo[1] - this.y0) / this.passo)); k <= n; k++) {
        const y = Math.min(this.y1 - 1e-4, Math.max(this.y0 + 1e-4, this.y0 + k * this.passo));
        if (y > alto[1]) break;
        if (y < baixo[1]) continue;
        const t = (y - baixo[1]) / (alto[1] - baixo[1] || 1);
        const [x, z] = [baixo[0] + (alto[0] - baixo[0]) * t, baixo[2] + (alto[2] - baixo[2]) * t];
        const f = (this.niveis[k] ??= { z0: 9, z1: -9, x: 0, x0: 0, x1: 0 });
        if (z < f.z0) [f.z0, f.x0] = [z, x];
        if (z > f.z1) [f.z1, f.x1] = [z, x];
        f.x = Math.max(f.x, x);
      }
    }
  }

  private medido(k: number, para: 1 | -1): number | null {
    for (let i = k; i >= 0 && i < this.niveis.length; i += para) if (this.niveis[i]) return i;
    return null;
  }

  em(y: number): Faixa {
    const k = Math.min(this.niveis.length - 1, Math.max(0, (y - this.y0) / this.passo));
    const de = this.medido(Math.floor(k), -1) ?? this.medido(Math.floor(k), 1);
    if (de === null) return { z0: 0, z1: 0, x: 0, x0: 0, x1: 0 };
    const ate = this.medido(Math.ceil(k), 1) ?? de;
    return entre(this.niveis[de]!, this.niveis[ate]!, ate > de ? Math.min(1, Math.max(0, (k - de) / (ate - de))) : 0);
  }

  /** O ponto está dentro dele, ou a menos de `beira` da beirada? */
  tem(x: number, y: number, z: number, beira: number): boolean {
    const f = this.em(y);
    return z > f.z0 - beira && z < f.z1 + beira && f.x - x < FUNDO;
  }
}

/** Uma porta da frente vista de lado, com `x` crescendo para fora. */
export class Folha {
  readonly y0: number;
  /** Até onde a porta vai, com a moldura do vidro. */
  readonly topo: number;
  readonly z0: number;
  readonly z1: number;
  /** A lata contorna a janela: não há moldura preta para levar junto. */
  private readonly inteira: boolean;

  constructor(readonly peca: Peca, readonly vidro: Peca | null, readonly lata: Contorno, private readonly janela: Contorno | null, olho: number) {
    this.y0 = lata.y0;
    this.topo = Math.max(lata.y1, janela ? janela.y1 + MOLDURA : 0);
    this.z0 = Math.min(lata.z0, janela ? janela.z0 - MOLDURA : 9);
    this.z1 = Math.max(lata.z1, janela ? janela.z1 + MOLDURA : -9);
    this.inteira = lata.y1 >= olho;
  }

  /** A lata e o vidro nesta altura. */
  em(y: number): Faixa {
    const [a, b] = [this.lata, this.janela];
    if (!b || y < b.y0) return a.em(y);
    const v = b.em(y);
    if (y > a.y1) return v;
    const l = a.em(y);
    const [t, f] = [l.z0 < v.z0 ? l : v, l.z1 > v.z1 ? l : v];
    return { z0: t.z0, x0: t.x0, z1: f.z1, x1: f.x1, x: Math.max(l.x, v.x) };
  }

  /** O ponto abre com a porta? Da pintura só vai o que está atrás da lata: acima dela já é o teto. */
  tem(x: number, y: number, z: number, pintura: boolean): boolean {
    const { lata, janela } = this;
    if (y < lata.y0 - 0.012) return false;
    if (y < lata.y1 + 0.012 && lata.tem(x, y, z, 0.006)) return true;
    if (pintura) return false;
    // o friso corre por cima da lata, que não é reta
    if (!this.inteira && y < lata.y1 + FATIA && lata.tem(x, y - FATIA, z, 0.006)) return true;
    return !!janela && y > janela.y0 - MOLDURA && y < janela.y1 + MOLDURA && janela.tem(x, y, z, MOLDURA);
  }
}

function pontosDe(g: BufferGeometry, c: Peca, s: number): [number, number, number][] {
  const p = g.attributes.position!.array;
  const idx = g.index!.array;
  return c.tris.flatMap((t) => [0, 1, 2].map((k): [number, number, number] => [p[idx[t + k]! * 3]! * s, p[idx[t + k]! * 3 + 1]!, p[idx[t + k]! * 3 + 2]!]));
}

/** A porta da frente deste lado (`s` é 1 no do motorista): a peça da lataria da soleira para cima, e o vidro em cima dela. */
export function acharFolha(m: ModeloCarro, pecas: Map<Mesh, Peca[]>, s: number): Folha | null {
  const o = m.olhoMotorista;
  const lata = [...pecas.keys()].find((x) => x.name === 'pintura');
  const vidro = [...pecas.keys()].find((x) => x.name === 'vidro');
  if (!lata) return null;
  const peca = pecas.get(lata)!.filter((c) => {
    const l = deLado(c, s);
    return l.x0 > 0.3 && l.y0 < o.y - 0.55 && l.y1 > o.y - 0.45 && l.z1 - l.z0 > 0.75 && l.z1 - l.z0 < 1.5 && l.z0 < o.z + 0.15 && l.z1 > o.z + 0.45 && l.z1 < o.z + 1.35;
  }).sort((a, b) => b.tris.length - a.tris.length)[0];
  if (!peca) return null;
  const l = deLado(peca, s);
  // o maior que está em cima dela; o triângulo fixo da frente é do carro
  const comprido = (c: Peca) => c.max[2] - c.min[2];
  const desta = (vidro ? pecas.get(vidro)! : []).filter((c) => {
    const v = deLado(c, s);
    const meio = (v.z0 + v.z1) / 2;
    return v.x0 > 0.3 && v.y1 > o.y - 0.1 && v.y1 - v.y0 > 0.2 && meio > l.z0 && meio < l.z1;
  }).sort((a, b) => comprido(b) - comprido(a))[0] ?? null;
  return new Folha(peca, desta, new Contorno(pontosDe(lata.geometry, peca, s)), desta && new Contorno(pontosDe(vidro!.geometry, desta, s)), o.y);
}
