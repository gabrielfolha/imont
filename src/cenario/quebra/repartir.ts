import { BufferAttribute, BufferGeometry } from 'three';
import type { V3 } from '../../fisica/matematica';
import { type Buraco, FIADA, divisaEm } from '../../quebra/buraco';

/*
 * O muro desenhado, cortado pelo plano do buraco: cada triângulo vai para o que fica em pé ou para o pedaço que cai, com
 * a mesma tinta e a mesma sujeira, e o corte ganha o tijolo que estava dentro.
 */

/** Um vértice com todos os atributos em fila, e na frente deles onde ele está no muro: ao longo e para cima. */
type Canto = number[];

/** Triângulos soltos com os atributos da peça de onde vieram. */
class Pilha {
  private readonly dados: number[] = [];
  constructor(private readonly nomes: readonly string[], private readonly de: readonly BufferAttribute[]) {}

  por(p: readonly Canto[]): void {
    for (let i = 1; i + 1 < p.length; i++) for (const c of [p[0]!, p[i]!, p[i + 1]!]) for (let k = 2; k < c.length; k++) this.dados.push(c[k]!);
  }

  fechar(): BufferGeometry | null {
    const salto = this.de.reduce((s, a) => s + a.itemSize, 0);
    const n = this.dados.length / salto;
    if (n === 0) return null;
    const g = new BufferGeometry();
    let em = 0;
    this.de.forEach((a, k) => {
      const novo = new BufferAttribute(new (a.array.constructor as new (n: number) => Float32Array)(n * a.itemSize), a.itemSize, a.normalized);
      for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) novo.setComponent(i, c, this.dados[i * salto + em + c]!);
      em += a.itemSize;
      g.setAttribute(this.nomes[k]!, novo);
    });
    return g;
  }
}

/** Parte um polígono convexo em dois na medida `onde` do eixo `k` (0 é ao longo do muro, 1 é a altura). */
function partir(p: readonly Canto[], k: 0 | 1, onde: number): [antes: Canto[], depois: Canto[]] {
  const [antes, depois]: [Canto[], Canto[]] = [[], []];
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i]!, p[(i + 1) % p.length]!];
    const [da, db] = [a[k]! - onde, b[k]! - onde];
    if (da <= 0) antes.push(a);
    if (da >= 0) depois.push(a);
    if (da * db >= 0) continue;
    const t = da / (da - db);
    const meio = a.map((v, c) => v + (b[c]! - v) * t);
    antes.push(meio);
    depois.push(meio);
  }
  return [antes, depois];
}

const naFiada = (h: number): number => Math.max(0, Math.floor(h / FIADA + 1e-6));

/** Em que painel do plano cai cada coluna e fiada; menos um é o que virou pó. */
export function painelEm(b: Buraco): (coluna: number, fiada: number) => number {
  const ultima = b.bandas.length - 2;
  return (coluna, fiada) => {
    const h = (fiada + 0.5) * FIADA;
    let banda = 0;
    while (banda < ultima && h > b.bandas[banda + 1]!) banda++;
    // o que passa do topo do plano, como a grade e a cerca elétrica, vai com o pedaço de cima
    for (; banda >= 0; banda--) {
      const i = b.paineis.findIndex((p) => p.coluna === coluna && p.banda === banda);
      if (i >= 0) return b.paineis[i]!.esfarela ? -1 : i;
    }
    return -1;
  };
}

/** Onde começa e acaba o miolo de tijolo do muro desenhado, na espessura, e até que altura ele vai. */
export interface Miolo {
  de: number;
  ate: number;
  topo: number;
}

export interface Repartido {
  fica: BufferGeometry | null;
  cai: Map<number, BufferGeometry>;
}

/** Reparte uma peça do muro, com a origem em `origem`. `miolo` cresce com as faces largas que forem encontradas. */
export function repartir(g: BufferGeometry, origem: V3, b: Buraco, painel: (coluna: number, fiada: number) => number, miolo: Miolo): Repartido {
  const nomes = Object.keys(g.attributes);
  const de = nomes.map((n) => g.attributes[n] as BufferAttribute);
  const fica = new Pilha(nomes, de);
  const cai = new Map<number, Pilha>();
  const n = b.colunas.length - 1;
  const p = g.attributes.position as BufferAttribute;
  const [ox, oy, oz] = [origem[0] - b.pe[0], origem[1] - b.pe[1], origem[2] - b.pe[2]];
  const longe = (i: number) => -(p.getX(i) + ox) * b.ao[1] + (p.getZ(i) + oz) * b.ao[0];
  // as beiradas entram no máximo isto no muro que fica
  const [s0, s1] = [b.colunas[0]! - 0.5, b.colunas[n]! + 0.5];
  for (let t = 0; t + 2 < p.count; t += 3) {
    const cantos = [t, t + 1, t + 2].map((i): Canto => {
      const c: Canto = [(p.getX(i) + ox) * b.ao[0] + (p.getZ(i) + oz) * b.ao[1], p.getY(i) + oy];
      for (const a of de) for (let k = 0; k < a.itemSize; k++) c.push(a.getComponent(i, k));
      return c;
    });
    const [sMin, sMax] = [Math.min(cantos[0]![0]!, cantos[1]![0]!, cantos[2]![0]!), Math.max(cantos[0]![0]!, cantos[1]![0]!, cantos[2]![0]!)];
    const [hMin, hMax] = [Math.min(cantos[0]![1]!, cantos[1]![1]!, cantos[2]![1]!), Math.max(cantos[0]![1]!, cantos[1]![1]!, cantos[2]![1]!)];
    const d = longe(t);
    if (sMax - sMin > 0.5 && hMax - hMin > 0.3 && Math.abs(d - longe(t + 1)) + Math.abs(d - longe(t + 2)) < 0.01) {
      miolo.de = Math.min(miolo.de, d);
      miolo.ate = Math.max(miolo.ate, d);
      miolo.topo = Math.max(miolo.topo, hMax);
    }
    if (sMax < s0 || sMin > s1) {
      fica.por(cantos);
      continue;
    }
    let resto: Canto[] = cantos;
    const [f0, f1] = [naFiada(hMin), naFiada(hMax - 1e-6)];
    for (let f = f0; f <= f1 && resto.length > 2; f++) {
      let fatia = resto;
      if (f < f1) [fatia, resto] = partir(resto, 1, (f + 1) * FIADA);
      for (let k = 0; k <= n && fatia.length > 2; k++) {
        const [antes, depois] = partir(fatia, 0, divisaEm(b, k, f));
        fatia = depois;
        if (antes.length < 3) continue;
        if (k === 0) fica.por(antes);
        else {
          const i = painel(k - 1, f);
          if (i < 0) continue;
          if (!cai.has(i)) cai.set(i, new Pilha(nomes, de));
          cai.get(i)!.por(antes);
        }
      }
      if (fatia.length > 2) fica.por(fatia);
    }
  }
  return { fica: fica.fechar(), cai: new Map([...cai].flatMap(([i, q]) => { const f = q.fechar(); return f ? [[i, f] as const] : []; })) };
}

/** Faces com o tijolo cortado: na metade esquerda da textura estão os furos, na direita a cama de massa. */
class Corte {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];

  constructor(private readonly b: Buraco, private readonly m: Miolo, private readonly origem: V3) {}

  private quadro(cantos: readonly (readonly [s: number, h: number, d: number])[], [ns, nh]: readonly [number, number], uvs: readonly (readonly [number, number])[]): void {
    const { ao, pe } = this.b;
    const { origem: o } = this;
    const no = cantos.map(([s, h, d]) => [pe[0] + ao[0] * s - ao[1] * d - o[0], pe[1] + h - o[1], pe[2] + ao[1] * s + ao[0] * d - o[2]]);
    const n = [ao[0] * ns, nh, ao[1] * ns];
    // o sentido sai da normal pedida, venha o muro virado para que lado vier
    const [a, b, c] = [no[0]!, no[1]!, no[2]!];
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const fora = (u[1]! * v[2]! - u[2]! * v[1]!) * n[0]! + (u[2]! * v[0]! - u[0]! * v[2]!) * n[1]! + (u[0]! * v[1]! - u[1]! * v[0]!) * n[2]! > 0;
    for (const i of fora ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      this.pos.push(...no[i]!);
      this.nor.push(...n);
      this.uv.push(...uvs[i]!);
    }
  }

  /** A ponta de uma fiada, virada para o lado `n` do muro. */
  ponta(s: number, h0: number, h1: number, n: 1 | -1): void {
    const { de, ate } = this.m;
    const v = (h1 - h0) / FIADA;
    this.quadro([[s, h0, de], [s, h0, ate], [s, h1, ate], [s, h1, de]], [n, 0], [[0, 0], [0.5, 0], [0.5, v], [0, v]]);
  }

  /** O que uma fiada deixa à mostra em cima ou embaixo, porque a vizinha dela não vai até ali. */
  cama(s0: number, s1: number, h: number, n: 1 | -1): void {
    if (s1 - s0 < 0.005) return;
    const { de, ate } = this.m;
    this.quadro([[s0, h, de], [s1, h, de], [s1, h, ate], [s0, h, ate]], [0, n], [[0.5, s0 / FIADA], [0.5, s1 / FIADA], [1, s1 / FIADA], [1, s0 / FIADA]]);
  }

  fechar(): BufferGeometry | null {
    if (this.pos.length === 0) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    return g;
  }
}

/** O tijolo à mostra em volta de um pedaço que caiu. */
export function mioloDoPainel(b: Buraco, i: number, painel: (coluna: number, fiada: number) => number, m: Miolo, origem: V3): BufferGeometry | null {
  const c = new Corte(b, m, origem);
  const { coluna } = b.paineis[i]!;
  const fiadas = Math.ceil(m.topo / FIADA - 1e-6);
  const [lado, lado2] = [(f: number) => divisaEm(b, coluna, f), (f: number) => divisaEm(b, coluna + 1, f)];
  const dele = (f: number) => f >= 0 && f < fiadas && painel(coluna, f) === i;
  for (let f = 0; f < fiadas; f++) {
    if (!dele(f)) continue;
    const [h0, h1] = [f * FIADA, Math.min((f + 1) * FIADA, m.topo)];
    const [a, z] = [lado(f), lado2(f)];
    c.ponta(a, h0, h1, -1);
    c.ponta(z, h0, h1, 1);
    for (const [g, h, n] of [[f + 1, h1, 1], [f - 1, h0, -1]] as const) {
      if (!dele(g)) {
        c.cama(a, z, h, n);
        continue;
      }
      c.cama(a, Math.min(z, lado(g)), h, n);
      c.cama(Math.max(a, lado2(g)), z, h, n);
    }
  }
  return c.fechar();
}

/** O tijolo à mostra nas duas beiradas do muro que ficou em pé. */
export function mioloDasBeiradas(b: Buraco, m: Miolo, origem: V3): BufferGeometry | null {
  const c = new Corte(b, m, origem);
  const fiadas = Math.ceil(m.topo / FIADA - 1e-6);
  for (const [ponta, k, n] of [[0, 0, 1], [1, b.colunas.length - 1, -1]] as const) {
    if (!b.corta[ponta]) continue;
    for (let f = 0; f < fiadas; f++) {
      const [h0, h1] = [f * FIADA, Math.min((f + 1) * FIADA, m.topo)];
      const s = divisaEm(b, k, f);
      c.ponta(s, h0, h1, n);
      for (const [g, h, lado] of [[f + 1, h1, 1], [f - 1, h0, -1]] as const) {
        if (g < 0 || g >= fiadas) continue;
        const o = divisaEm(b, k, g);
        // esta fiada passa da vizinha para dentro do buraco
        if (n * (s - o) > 0) c.cama(Math.min(s, o), Math.max(s, o), h, lado);
      }
    }
  }
  return c.fechar();
}
