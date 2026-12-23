import { BufferAttribute, BufferGeometry, Color, Uint8BufferAttribute } from 'three';
import type { V3 } from '../../fisica/matematica';
import { ESTAMPAS, type Estampa } from '../aparencia';
import { type Esqueleto, O, type Osso, voltarM } from '../esqueleto';
import { norma } from './contas';
import { PECAS, type Peca, TAMANHO, naFaixa } from './pregas';

export { degrau, mistura, norma } from './contas';

/** Quanto cada osso puxa um ponto da pele. Não precisa somar 1. */
export type Pesos = readonly (readonly [Osso, number])[];
export type Pesar = Pesos | ((p: V3) => Pesos);

/** Um corte do corpo: meia largura, fundo para a frente e para trás, em volta de um centro. */
export interface Anel {
  c: V3;
  rx: number;
  rf: number;
  rt: number;
}

export const anel = (y: number, rx: number, rf: number, rt = rf, x = 0, z = 0): Anel => ({ c: [x, y, z], rx, rf, rt });

interface OpcoesTubo {
  lados: number;
  /** Cortes a mais entre dois anéis, com curva suave. */
  meios?: number;
  /** 2 é elipse; maior fica mais quadrado. */
  quina?: number;
  fechaInicio?: boolean;
  fechaFim?: boolean;
  /** Anel deitado (padrão: o tubo sobe em Y) ou em pé (o tubo anda em Z). */
  eixo?: 'y' | 'z';
  /** Ajuste fino do ponto: busto, barriga, sola reta. `a` é o ângulo, 0 na frente e positivo para a esquerda. */
  moldar?: (p: V3, a: number) => V3;
}

export interface Pano {
  cor: string;
  cor2?: string;
  estampa?: Estampa;
  /** Qual dos desenhos da estampa, de 0 a 3. */
  desenho?: number;
  aspereza?: number;
}

/** Cinco quadros do xadrez, para ele fechar a volta no braço. */
const VOLTA_DA_MANGA = (5 * 1.04) / 14;

/** Sem prega nenhuma e longe de qualquer beirada. */
const LISO = [0, naFaixa('camiseta', 0), 0, 1] as const;

const suave = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Costura malhas com pele (pesos dos ossos), cor e estampa num só desenho por pessoa. */
export class Tecelao {
  private readonly pos: number[] = [];
  private readonly cor: number[] = [];
  private readonly cor2: number[] = [];
  private readonly pano: number[] = [];
  private readonly ossos: number[] = [];
  private readonly pesos: number[] = [];
  private readonly faces: number[] = [];
  private readonly dobra: number[] = [];
  /** Pontos que já trazem a normal; nos outros ela sai das faces. */
  private readonly normais = new Map<number, V3>();
  /** Pontos repetidos na emenda do pano: ficam com a mesma normal, para a emenda não aparecer. */
  private readonly emendas: [number, number][] = [];
  private tinta = new Color('#ffffff');
  private tinta2 = new Color('#ffffff');
  private estampa = 0;
  private aspereza = 0.85;
  private volta = 1;
  private longo = 0.55;
  /** Escurece onde o céu não chega: axila, entre as pernas, debaixo do queixo. */
  sombra: (p: V3) => number = () => 1;
  /** Ligado, os pontos são dados com braços e pernas caídos, no repouso, e vão para o lugar deles na pele aberta. */
  noRepouso: Esqueleto | null = null;

  /** `detalhe` 1 é de perto; menor tira lados e cortes. */
  constructor(readonly detalhe: number) {}

  vestir(p: Pano): this {
    this.tinta.set(p.cor);
    this.tinta2.set(p.cor2 ?? p.cor);
    this.estampa = ESTAMPAS.indexOf(p.estampa ?? 'lisa') + (p.desenho ?? 0) * 0.1;
    this.aspereza = p.aspereza ?? 0.88;
    return this;
  }

  /** Quantos índices de face já foram tecidos. */
  get indices(): number {
    return this.faces.length;
  }

  get pontos(): number {
    return this.pos.length / 3;
  }

  /**
   * Ponto da pele ou da roupa, com tudo já resolvido. `u` e `v` são o lugar na textura de pregas (ver pregas.ts), `luz` quanto de céu
   * ele vê, `forca` a da prega e `beira` os metros até a barra costurada.
   */
  pontoPronto(p: V3, n: V3, ossos: ArrayLike<number>, pesos: ArrayLike<number>, u: number, v: number, luz = 1, forca = 1, beira = 1): number {
    this.pos.push(p[0], p[1], p[2]);
    this.cor.push(this.tinta.r * luz, this.tinta.g * luz, this.tinta.b * luz);
    this.cor2.push(this.tinta2.r * luz, this.tinta2.g * luz, this.tinta2.b * luz);
    // a estampa anda em metros sobre o pano; a manga é bem mais estreita que o tronco
    const faixa = Math.floor(v * PECAS.length);
    this.pano.push(this.estampa, u * (faixa === 0 ? VOLTA_DA_MANGA : this.volta), (v * PECAS.length - faixa) * this.longo, this.aspereza);
    this.dobra.push(u, v, forca, beira);
    this.ossos.push(ossos[0] ?? 0, ossos[1] ?? 0, ossos[2] ?? 0, ossos[3] ?? 0);
    this.pesos.push(pesos[0] ?? 0, pesos[1] ?? 0, pesos[2] ?? 0, pesos[3] ?? 0);
    this.normais.set(this.pontos - 1, n);
    return this.pontos - 1;
  }

  /** Metros de pano numa volta e no comprimento da peça que vem a seguir, para a estampa. */
  medir(p: Peca): this {
    [this.volta, this.longo] = TAMANHO[p];
    return this;
  }

  /** Faces de uma peça pronta, contadas a partir de `base`. */
  facear(f: readonly number[], base: number): void {
    for (const i of f) this.faces.push(i + base);
  }

  /** Muda só a cor do próximo ponto. */
  tingir(c: Color, c2: Color = c): this {
    this.tinta.copy(c);
    this.tinta2.copy(c2);
    return this;
  }

  private abrir(p: V3, lista: readonly (readonly [Osso, number])[], total: number, e: Esqueleto): V3 {
    const r: [number, number, number] = [0, 0, 0];
    for (const [o, w] of lista) {
      const i = O[o];
      const g = e.aberto.giro[i];
      const [l, j] = [e.lugar[i]!, e.aberto.junta[i]!];
      const d: V3 = [p[0] - l[0], p[1] - l[1], p[2] - l[2]];
      const q = g ? voltarM(g, d) : d;
      for (let k = 0; k < 3; k++) r[k]! += (q[k]! + j[k]!) * (w / total);
    }
    return r;
  }

  /** `dobra`: lugar na textura de pregas, força e metros até a costura. */
  ponto(p: V3, pesar: Pesar, u = 0, v = 0, dobra: readonly [number, number, number, number] = LISO): number {
    const s = this.sombra(p);
    this.cor.push(this.tinta.r * s, this.tinta.g * s, this.tinta.b * s);
    this.cor2.push(this.tinta2.r * s, this.tinta2.g * s, this.tinta2.b * s);
    this.pano.push(this.estampa, u, v, this.aspereza);
    const lista = [...(typeof pesar === 'function' ? pesar(p) : pesar)].filter((x) => x[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = lista.reduce((t, x) => t + x[1], 0) || 1;
    this.pos.push(...(this.noRepouso ? this.abrir(p, lista, total, this.noRepouso) : p));
    this.dobra.push(...dobra);
    let resto = 255;
    for (let i = 0; i < 4; i++) {
      const x = lista[i];
      const w = x ? (i === lista.length - 1 ? resto : Math.min(resto, Math.round((x[1] / total) * 255))) : 0;
      resto -= w;
      this.ossos.push(x ? O[x[0]] : 0);
      this.pesos.push(w);
    }
    return this.pontos - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.faces.push(a, b, c);
  }

  /** Liga duas fileiras de pontos. `volta` fecha a fileira em anel. */
  coser(a: readonly number[], b: readonly number[], volta: boolean): void {
    const n = a.length;
    for (let i = 0; i < (volta ? n : n - 1); i++) {
      const j = (i + 1) % n;
      this.faces.push(a[i]!, a[j]!, b[i]!, b[i]!, a[j]!, b[j]!);
    }
  }

  /** Dois pontos no mesmo lugar, um de cada lado da emenda do pano. */
  emendar(a: number, b: number): void {
    this.emendas.push([a, b]);
  }

  lados(n: number, minimo = 4): number {
    return Math.max(minimo, Math.round(n * this.detalhe));
  }

  /** Tubo por anéis, de baixo para cima (ou de trás para a frente, em pé). */
  tubo(aneis: readonly Anel[], pesar: Pesar, o: OpcoesTubo): number[][] {
    const n = this.lados(o.lados);
    const meios = Math.round((o.meios ?? 1) * this.detalhe);
    const todos: Anel[] = [];
    for (let i = 0; i < aneis.length; i++) {
      const [a, b, c, d] = [aneis[Math.max(0, i - 1)]!, aneis[i]!, aneis[Math.min(aneis.length - 1, i + 1)]!, aneis[Math.min(aneis.length - 1, i + 2)]!];
      todos.push(b);
      if (i === aneis.length - 1) break;
      for (let m = 1; m <= meios; m++) {
        const t = m / (meios + 1);
        const f = (pega: (x: Anel) => number) => suave(pega(a), pega(b), pega(c), pega(d), t);
        todos.push({ c: [f((x) => x.c[0]), f((x) => x.c[1]), f((x) => x.c[2])], rx: Math.max(0.001, f((x) => x.rx)), rf: Math.max(0.001, f((x) => x.rf)), rt: Math.max(0.001, f((x) => x.rt)) });
      }
    }
    const e = 2 / (o.quina ?? 2.2);
    const emPe = o.eixo === 'z';
    let volta = 0;
    const raio = todos.reduce((t, r) => t + r.rx + r.rf, 0) / todos.length / 2;
    const filas = todos.map((r, k) => {
      if (k > 0) volta += Math.hypot(r.c[0] - todos[k - 1]!.c[0], r.c[1] - todos[k - 1]!.c[1], r.c[2] - todos[k - 1]!.c[2]);
      const fila: number[] = [];
      // começa e acaba nas costas, com o ponto da emenda repetido
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI;
        const [s, c] = [i === n ? 0 : Math.sin(a), Math.cos(a)];
        const sx = Math.sign(s) * Math.abs(s) ** e * r.rx;
        const sz = Math.sign(c) * Math.abs(c) ** e * (c >= 0 ? r.rf : r.rt);
        // em pé, "frente" do corte é para cima
        let p: V3 = emPe ? [r.c[0] - sx, r.c[1] + sz, r.c[2]] : [r.c[0] + sx, r.c[1], r.c[2] + sz];
        if (o.moldar) p = o.moldar(p, a);
        fila.push(this.ponto(p, pesar, a * raio, volta));
      }
      this.emendar(fila[0]!, fila[n]!);
      return fila;
    });
    for (let k = 0; k + 1 < filas.length; k++) this.coser(filas[k]!, filas[k + 1]!, false);
    const tampa = (fila: number[], r: Anel, avesso: boolean) => {
      const p = o.moldar ? o.moldar(r.c, 0) : r.c;
      const m = this.ponto(p, pesar, 0, 0);
      for (let i = 0; i < n; i++) {
        const j = i + 1;
        if (avesso) this.tri(m, fila[j]!, fila[i]!);
        else this.tri(m, fila[i]!, fila[j]!);
      }
    };
    if (o.fechaInicio) tampa(filas[0]!, todos[0]!, true);
    if (o.fechaFim) tampa(filas.at(-1)!, todos.at(-1)!, false);
    return filas;
  }

  /** Bola achatada, com os polos em Y. `moldar` muda cada ponto. */
  bola(c: V3, r: V3, pesar: Pesar, lados: number, voltas: number, moldar?: (p: V3) => V3): void {
    const n = this.lados(lados);
    const m = Math.max(3, Math.round(voltas * Math.max(0.6, this.detalhe)));
    const filas: number[][] = [];
    for (let k = 0; k <= m; k++) {
      const f = (k / m) * Math.PI - Math.PI / 2;
      const fila: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const d: V3 = [Math.sin(a) * Math.cos(f), Math.sin(f), Math.cos(a) * Math.cos(f)];
        const p: V3 = [c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2]];
        fila.push(this.ponto(moldar ? moldar(p) : p, pesar, a * r[0], f * r[1]));
      }
      filas.push(fila);
    }
    for (let k = 0; k < m; k++) this.coser(filas[k]!, filas[k + 1]!, true);
  }

  /** Caixa de cantos vivos, com normais próprias por face. */
  caixa(c: V3, meia: V3, pesar: Pesar, moldar?: (p: V3) => V3): void {
    const q = (d: V3, u: V3, v: V3) => {
      const canto = (a: number, b: number): number => {
        const p: V3 = [0, 1, 2].map((i) => c[i]! + (d[i]! + u[i]! * a + v[i]! * b) * meia[i]!) as unknown as V3;
        return this.ponto(moldar ? moldar(p) : p, pesar, a * 0.1, b * 0.1);
      };
      const [a, b, e, f] = [canto(-1, -1), canto(1, -1), canto(1, 1), canto(-1, 1)];
      this.faces.push(a, b, e, a, e, f);
    };
    q([1, 0, 0], [0, 0, -1], [0, 1, 0]);
    q([-1, 0, 0], [0, 0, 1], [0, 1, 0]);
    q([0, 1, 0], [1, 0, 0], [0, 0, -1]);
    q([0, -1, 0], [1, 0, 0], [0, 0, 1]);
    q([0, 0, 1], [1, 0, 0], [0, 1, 0]);
    q([0, 0, -1], [-1, 0, 0], [0, 1, 0]);
  }

  /** Alça ou correia: caminho aberto com largura e espessura, encostado na superfície (`fora` diz para onde é o lado de fora). */
  correia(caminho: readonly V3[], largura: number, grossura: number, pesar: Pesar, fora: (p: V3) => V3): void {
    const filas = caminho.map((p, i) => {
      const [a, b] = [caminho[Math.max(0, i - 1)]!, caminho[Math.min(caminho.length - 1, i + 1)]!];
      const t: V3 = norma([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const n = norma(fora(p));
      const l = norma([t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]);
      const q = (s: number, h: number): V3 => [0, 1, 2].map((e) => p[e]! + l[e]! * s * largura * 0.5 + n[e]! * h * grossura) as unknown as V3;
      return [q(-1, 0), q(-1, 1), q(1, 1), q(1, 0)].map((x) => this.ponto(x, pesar));
    });
    for (let k = 0; k + 1 < filas.length; k++) this.coser(filas[k + 1]!, filas[k]!, true);
    for (const [f, inverso] of [[filas[0]!, false], [filas.at(-1)!, true]] as const) {
      const [a, b, c, d] = inverso ? [f[3]!, f[2]!, f[1]!, f[0]!] : [f[0]!, f[1]!, f[2]!, f[3]!];
      this.faces.push(a, b, c, a, c, d);
    }
  }

  geometria(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.cor), 3));
    g.setAttribute('cor2', new BufferAttribute(new Float32Array(this.cor2), 3));
    g.setAttribute('pano', new BufferAttribute(new Float32Array(this.pano), 4));
    g.setAttribute('dobra', new BufferAttribute(new Float32Array(this.dobra), 4));
    g.setAttribute('skinIndex', new Uint8BufferAttribute(new Uint8Array(this.ossos), 4));
    g.setAttribute('skinWeight', new Uint8BufferAttribute(new Uint8Array(this.pesos), 4, true));
    g.setIndex(this.pontos > 65535 ? this.faces : new BufferAttribute(new Uint16Array(this.faces), 1));
    g.computeVertexNormals();
    const n = g.attributes.normal!.array as Float32Array;
    for (const [a, b] of this.emendas) {
      const m = norma([n[a * 3]! + n[b * 3]!, n[a * 3 + 1]! + n[b * 3 + 1]!, n[a * 3 + 2]! + n[b * 3 + 2]!]);
      n.set(m, a * 3);
      n.set(m, b * 3);
    }
    for (const [i, v] of this.normais) n.set(v, i * 3);
    return g;
  }
}
