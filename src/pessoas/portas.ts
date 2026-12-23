/**
 * Portas da frente que abrem. A malha do carro vem inteira; aqui as peças soltas dela são agrupadas, a folha da porta é
 * achada pela emenda na lataria e tudo que está preso nela (vidro, forro, maçaneta, espelho) passa para um grupo que gira.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { espelhoDaPorta } from '../carros/comum/espelhos';
import { type Servico, ateOFim } from '../vida/servicos';

export type LadoCarro = 'E' | 'D';

/** Uma porta da frente. `eixo` é a dobradiça e `ponta` a beira de trás, na altura da maçaneta, no espaço do carro. */
export interface Porta {
  lado: LadoCarro;
  grupo: Group;
  eixo: { x: number; z: number };
  ponta: { x: number; z: number };
  /** Altura da maçaneta e do teto na porta. */
  macaneta: number;
  /** Ângulo de agora, em radianos: 0 fechada. */
  abertura: number;
}
export type Portas = Record<LadoCarro, Porta>;

/** Peças da malha que não têm ligação com as outras: cada uma com os seus triângulos e a caixa que ocupa. */
interface Peca {
  tris: number[];
  min: [number, number, number];
  max: [number, number, number];
}

function separar(g: BufferGeometry): Peca[] {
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
const deLado = (c: Peca, s: number) => ({ x0: s > 0 ? c.min[0] : -c.max[0], x1: s > 0 ? c.max[0] : -c.min[0], y0: c.min[1], y1: c.max[1], z0: c.min[2], z1: c.max[2] });

const FATIA = 0.03;
/** Contorno da folha por altura: de onde até onde ela vai e em que `x` está a lata. Entre uma altura medida e a outra, a beira é reta. */
class Contorno {
  private readonly niveis: { z0: number; z1: number; x: number }[] = [];
  private readonly passo: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;

  /** `peca` é a lata da porta e `folha`, até onde ela vai: sem moldura de janela, só o vidro passa daí. */
  constructor(pontos: readonly [x: number, y: number, z: number][], readonly peca: Peca, readonly folha: number) {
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
        const f = (this.niveis[k] ??= { z0: 9, z1: -9, x: 0 });
        f.z0 = Math.min(f.z0, z);
        f.z1 = Math.max(f.z1, z);
        f.x = Math.max(f.x, x);
      }
    }
  }

  private medido(k: number, para: 1 | -1): number | null {
    for (let i = k; i >= 0 && i < this.niveis.length; i += para) if (this.niveis[i]) return i;
    return null;
  }

  em(y: number): { z0: number; z1: number; x: number } {
    const k = Math.min(this.niveis.length - 1, Math.max(0, (y - this.y0) / this.passo));
    const de = this.medido(Math.floor(k), -1) ?? this.medido(Math.floor(k), 1);
    if (de === null) return { z0: 0, z1: 0, x: 0 };
    const ate = this.medido(Math.ceil(k), 1) ?? de;
    const [a, b, t] = [this.niveis[de]!, this.niveis[ate]!, ate > de ? Math.min(1, Math.max(0, (k - de) / (ate - de))) : 0];
    return { z0: a.z0 + (b.z0 - a.z0) * t, z1: a.z1 + (b.z1 - a.z1) * t, x: a.x + (b.x - a.x) * t };
  }

  /** Está na folha da porta (ou na moldura da janela, se ela faz parte da folha). */
  tem(x: number, y: number, z: number): boolean {
    const f = this.em(y);
    return y > this.y0 - 0.012 && y < this.folha + 0.012 && z > f.z0 - 0.006 && z < f.z1 + 0.006 && f.x - x < 0.135;
  }
}

function pontosDe(g: BufferGeometry, c: Peca, s: number): [number, number, number][] {
  const p = g.attributes.position!.array;
  const idx = g.index!.array;
  return c.tris.flatMap((t) => [0, 1, 2].map((k): [number, number, number] => [p[idx[t + k]! * 3]! * s, p[idx[t + k]! * 3 + 1]!, p[idx[t + k]! * 3 + 2]!]));
}

/** A folha da porta da frente na lataria: a peça do lado do motorista, da soleira para cima. */
function acharContorno(m: ModeloCarro, pecas: Map<Mesh, Peca[]>, s: number): Contorno | null {
  const o = m.olhoMotorista;
  const lata = [...pecas.keys()].find((x) => x.name === 'pintura');
  const vidro = [...pecas.keys()].find((x) => x.name === 'vidro');
  if (!lata) return null;
  const folha = pecas.get(lata)!.filter((c) => {
    const l = deLado(c, s);
    return l.x0 > 0.3 && l.y0 < o.y - 0.55 && l.y1 > o.y - 0.45 && l.z1 - l.z0 > 0.75 && l.z1 - l.z0 < 1.5 && l.z0 < o.z + 0.15 && l.z1 > o.z + 0.45 && l.z1 < o.z + 1.35;
  }).sort((a, b) => b.tris.length - a.tris.length)[0];
  if (!folha) return null;
  const pontos = pontosDe(lata.geometry, folha, s);
  const l = deLado(folha, s);
  // porta sem moldura de janela: o vidro de cima vai junto
  if (vidro && l.y1 < o.y) {
    for (const c of pecas.get(vidro)!) {
      const v = deLado(c, s);
      const meio = (v.z0 + v.z1) / 2;
      if (v.x0 > 0.3 && v.y1 > o.y - 0.1 && meio > l.z0 && meio < l.z1) pontos.push(...pontosDe(vidro.geometry, c, s));
    }
  }
  return new Contorno(pontos, folha, l.y1);
}

/** Triângulos olhados, e pedaços cortados, entre uma pausa e outra. */
const [POR_VEZ, CORTES] = [24, 120];

/** Triângulos de uma malha divididos entre a porta e o carro. Os que cruzam a emenda são picados até caber de um lado. */
class Divisao {
  /** Índices dos pedaços novos, de três em três. */
  readonly pedacos: Record<LadoCarro | 'corpo', number[]> = { E: [], D: [], corpo: [] };
  readonly picados = new Set<number>();
  private readonly novos: Record<string, number[]> = {};
  private total: number;

  constructor(private readonly g: BufferGeometry) {
    this.total = g.attributes.position!.count;
    for (const n of Object.keys(g.attributes)) this.novos[n] = [];
  }

  private ler(n: string, i: number): number[] {
    const a = this.g.attributes[n]!;
    const de = i < a.count ? a.array : this.novos[n]!;
    const k = (i < a.count ? i : i - a.count) * a.itemSize;
    return Array.from({ length: a.itemSize }, (_, q) => de[k + q]!);
  }

  private meio(i: number, j: number): number {
    for (const n of Object.keys(this.novos)) {
      const b = this.ler(n, j);
      this.novos[n]!.push(...this.ler(n, i).map((v, q) => (v + b[q]!) / 2));
    }
    return this.total++;
  }

  /** Pica o triângulo e manda cada pedaço para o seu lado. */
  *picar(inteiro: [number, number, number], dentro: (p: number[]) => boolean, lado: LadoCarro): Generator<void> {
    const pilha: { t: [number, number, number]; fundo: number }[] = [{ t: inteiro, fundo: 0 }];
    for (let n = 1; pilha.length; n++) {
      if (n % CORTES === 0) yield;
      const { t, fundo } = pilha.pop()!;
      const p = t.map((i) => this.ler('position', i));
      const d = p.map(dentro);
      const lados = [0, 1, 2].map((i) => Math.hypot(...p[i]!.map((v, q) => v - p[(i + 1) % 3]![q]!)));
      const maior = Math.max(...lados);
      if (maior < 0.014 || fundo > 14 || (maior < 0.12 && d[0] === d[1] && d[1] === d[2])) {
        this.pedacos[dentro([0, 1, 2].map((q) => (p[0]![q]! + p[1]![q]! + p[2]![q]!) / 3)) ? lado : 'corpo'].push(...t);
        continue;
      }
      const i = lados.indexOf(maior);
      const [a, b, c] = [t[i]!, t[(i + 1) % 3]!, t[(i + 2) % 3]!];
      const m = this.meio(a, b);
      pilha.push({ t: [m, b, c], fundo: fundo + 1 }, { t: [a, m, c], fundo: fundo + 1 });
    }
  }

  /** Os pontos de antes com os que nasceram do corte. */
  atributos(): BufferGeometry {
    const g = new BufferGeometry();
    for (const [n, a] of Object.entries(this.g.attributes)) {
      const extra = this.novos[n]!;
      if (!extra.length) g.setAttribute(n, a);
      else {
        const tudo = new Float32Array(a.array.length + extra.length);
        tudo.set(a.array);
        tudo.set(extra, a.array.length);
        g.setAttribute(n, new BufferAttribute(tudo, a.itemSize));
      }
    }
    return g;
  }
}

/** Manda para a porta deste lado o que é dela. */
function* daPorta(g: BufferGeometry, pecas: Peca[], k: Contorno, s: number, d: Divisao, quais: Set<number>): Generator<void> {
  const p = g.attributes.position!.array;
  const idx = g.index!.array;
  const dentro = (v: number[]) => k.tem(v[0]! * s, v[1]!, v[2]!);
  const noFriso = (v: number[]) => k.tem(v[0]! * s, k.folha - 0.02, v[2]!);
  for (const c of pecas) {
    const l = deLado(c, s);
    if (l.x1 < 0.3 || l.y1 < k.y0 || l.y0 > k.y1 + 0.03) continue;
    const y = (l.y0 + l.y1) / 2;
    const f = k.em(y);
    const meio = (l.z0 + l.z1) / 2;
    const inteira = () => c.tris.forEach((t) => quais.add(t));
    // a própria lata, por mais que a moldura da janela tombe para dentro do carro
    if (c === k.peca) {
      inteira();
      continue;
    }
    // o que sai para fora da lata naquele trecho é o espelho e a maçaneta
    if (l.x1 > f.x + 0.012 && l.x0 > f.x - 0.09 && y > k.y0 + 0.2 && l.z0 > f.z0 && meio < f.z1 + 0.28 && l.z1 - l.z0 < 0.4) {
      inteira();
      continue;
    }
    // painel, bancos e assoalho entram fundo no carro; o fundo escuro atrás da lata vai de ponta a ponta
    if (l.x0 < 0.3 || (f.x - l.x0 > 0.24 && l.z1 - l.z0 < 2.2)) continue;
    const cabe = l.z0 > f.z0 - 0.05 && l.z1 < f.z1 + 0.05;
    const friso = l.y0 > k.folha - 0.03 && l.y1 < k.folha + 0.06;
    if (l.y0 > k.folha - 0.03 && !friso) {
      // acima da folha só o vidro da porta vai junto
      if (cabe && l.y1 - l.y0 > 0.2 && l.z1 - l.z0 > 0.6 && f.x - l.x0 < 0.2) inteira();
      continue;
    }
    // alça do teto fica no teto
    if (y > k.y1 - 0.12 && l.z1 - l.z0 < 0.3) continue;
    for (const [n, t] of c.tris.entries()) {
      if (n % POR_VEZ === 0) yield;
      const v = [0, 1, 2].map((q) => [0, 1, 2].map((e) => p[idx[t + q]! * 3 + e]!));
      const [z0, z1] = [Math.min(...v.map((q) => q[2]!)), Math.max(...v.map((q) => q[2]!))];
      const [y0, y1] = [Math.min(...v.map((q) => q[1]!)), Math.max(...v.map((q) => q[1]!))];
      if (y1 < k.y0 - 0.012 || (!friso && y0 > k.folha + 0.012) || z1 < k.z0 || z0 > k.z1) continue;
      d.picados.add(t);
      yield* d.picar([idx[t]!, idx[t + 1]!, idx[t + 2]!], friso ? noFriso : dentro, s > 0 ? 'E' : 'D');
    }
  }
}

function comIndice(g: BufferGeometry, idx: ArrayLike<number>, quais: (t: number) => boolean, mais: number[]): BufferGeometry {
  const novo = new BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) novo.setAttribute(n, a);
  const lista: number[] = [];
  for (let i = 0; i < idx.length; i += 3) if (quais(i)) lista.push(idx[i]!, idx[i + 1]!, idx[i + 2]!);
  for (const i of mais) lista.push(i);
  novo.setIndex(new BufferAttribute(new Uint32Array(lista), 1));
  return novo;
}

let batente: MeshStandardMaterial | null = null;

/** Grossura da porta e do vão: fecha o espaço entre a lata e o forro, que só aparece com a porta aberta. */
function espessura(k: Contorno, s: number, folga: number, ate: number): Mesh {
  const v: number[] = [];
  const indices: number[] = [];
  const beirada = (pontos: [x: number, y: number, z: number][]) => {
    const n0 = v.length / 3;
    for (const [x, y, z] of pontos) v.push(s * (x - 0.004), y, z, s * (x - 0.062), y, z);
    for (let i = 0; i + 1 < pontos.length; i++) {
      const a = n0 + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  const altos: number[] = [];
  for (let y = k.y0 + 0.012; y < ate; y += 0.05) altos.push(y);
  altos.push(ate);
  const tras = altos.map((y): [number, number, number] => [k.em(y).x, y, k.em(y).z0 - folga]);
  const frente = altos.map((y): [number, number, number] => [k.em(y).x, y, k.em(y).z1 + folga]);
  beirada(tras);
  beirada(frente);
  const y = k.y0 + 0.006 - folga;
  beirada([[tras[0]![0], y, tras[0]![2]], [frente[0]![0], y, frente[0]![2]]]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  batente ??= new MeshStandardMaterial({ color: '#2b2c2f', roughness: 0.55, metalness: 0.2, side: DoubleSide });
  const m = new Mesh(g, batente);
  m.receiveShadow = true;
  return m;
}

const prontas = new WeakMap<ModeloCarro, Portas | null>();

/** Separa as duas portas da frente. Carro sem emenda de porta na lataria devolve nulo: entra-se nele sem abrir nada. */
export const portasDe = (m: ModeloCarro, f: FichaCarro): Portas | null => ateOFim(soltarPortas(m, f));

/** O mesmo que `portasDe`, aos pedaços: quem chama continua quando puder, e o quadro não engasga. */
export function* soltarPortas(m: ModeloCarro, f: FichaCarro): Servico<Portas | null> {
  const antes = prontas.get(m);
  if (antes !== undefined) return antes;
  const malhas = m.grupo.children.filter((o): o is Mesh => o instanceof Mesh && o.name in { pintura: 1, paleta: 1, vidro: 1, setaEsquerda: 1, setaDireita: 1 });
  const pecas = new Map<Mesh, Peca[]>();
  for (const x of malhas) {
    pecas.set(x, separar(x.geometry));
    yield;
  }
  const contornos = { E: acharContorno(m, pecas, 1), D: acharContorno(m, pecas, -1) };
  yield;
  if (!contornos.E || !contornos.D) {
    prontas.set(m, null);
    return null;
  }
  const inteiras = { E: new Map<Mesh, Set<number>>(), D: new Map<Mesh, Set<number>>() };
  const divisoes = new Map(malhas.map((x) => [x, new Divisao(x.geometry)]));
  for (const lado of ['E', 'D'] as const) {
    for (const x of malhas) {
      const quais = new Set<number>();
      yield* daPorta(x.geometry, pecas.get(x)!, contornos[lado]!, lado === 'E' ? 1 : -1, divisoes.get(x)!, quais);
      inteiras[lado].set(x, quais);
    }
  }
  const bases = new Map(malhas.map((x) => [x, divisoes.get(x)!.atributos()]));
  const criar = (lado: LadoCarro): Porta => {
    const s = lado === 'E' ? 1 : -1;
    const k = contornos[lado]!;
    const grupo = new Group();
    grupo.name = `porta${lado}`;
    for (const x of malhas) {
      const quais = inteiras[lado].get(x)!;
      const pedacos = divisoes.get(x)!.pedacos[lado];
      if (!quais.size && !pedacos.length) continue;
      const o = new Mesh(comIndice(bases.get(x)!, x.geometry.index!.array, (t) => quais.has(t), pedacos), x.material);
      Object.assign(o, { name: x.name, castShadow: x.castShadow, receiveShadow: x.receiveShadow, renderOrder: x.renderOrder });
      grupo.add(o);
    }
    const cinta = k.em(m.olhoMotorista.y - 0.3);
    const alto = Math.min(k.folha, m.olhoMotorista.y - 0.27);
    grupo.add(espessura(k, s, -0.004, alto));
    m.grupo.add(espessura(k, s, 0.006, alto));
    grupo.add(espelhoDaPorta(m, lado === 'E' ? 'esquerdo' : 'direito'));
    m.grupo.add(grupo);
    return {
      lado, grupo, abertura: 0, macaneta: Math.min(alto - 0.06, f.altura * 0.56),
      eixo: { x: s * (cinta.x - 0.03), z: cinta.z1 }, ponta: { x: s * cinta.x, z: cinta.z0 },
    };
  };
  yield;
  const portas = { E: criar('E'), D: criar('D') };
  for (const x of malhas) {
    const [a, b, d] = [inteiras.E.get(x)!, inteiras.D.get(x)!, divisoes.get(x)!];
    if (a.size + b.size + d.picados.size) x.geometry = comIndice(bases.get(x)!, x.geometry.index!.array, (t) => !a.has(t) && !b.has(t) && !d.picados.has(t), d.pedacos.corpo);
  }
  prontas.set(m, portas);
  return portas;
}

/** Gira a porta em volta da dobradiça. */
export function abrir(p: Porta, angulo: number): void {
  p.abertura = angulo;
  const r = p.lado === 'E' ? -angulo : angulo;
  const [s, c] = [Math.sin(r), Math.cos(r)];
  p.grupo.rotation.y = r;
  p.grupo.position.set(p.eixo.x - (p.eixo.x * c + p.eixo.z * s), 0, p.eixo.z - (-p.eixo.x * s + p.eixo.z * c));
}
