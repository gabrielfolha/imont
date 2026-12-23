import { BufferGeometry, Euler, Float32BufferAttribute, Matrix3, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/** Superfície paramétrica. `sinal` escolhe o lado de fora da normal du x dv. */
export interface Mapa {
  p(u: number, v: number): P3;
  sinal: 1 | -1;
}

export const limitar = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const misturar = (a: number, b: number, t: number) => a + (b - a) * t;
export const suave = (x: number) => {
  const t = limitar(x);
  return t * t * (3 - 2 * t);
};
export const soma = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cruz = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const ponto = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const normalizar = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const misturar3 = (a: P3, b: P3, t: number): P3 => [
  misturar(a[0], b[0], t),
  misturar(a[1], b[1], t),
  misturar(a[2], b[2], t),
];

/** Lista de n+1 valores igualmente espaçados. */
export const faixa = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Une listas de linhas de grade, ordena e tira as quase repetidas. */
export const linhas = (...listas: number[][]) => {
  const v = listas.flat().sort((a, b) => a - b);
  return v.filter((x, i) => i === 0 || x - v[i - 1]! > 1e-4);
};

export function normalDe(m: Mapa, u: number, v: number): P3 {
  const e = 8e-4;
  const du = sub(m.p(u + e, v), m.p(u - e, v));
  const dv = sub(m.p(u, v + e), m.p(u, v - e));
  const n = normalizar(cruz(du, dv));
  return m.sinal > 0 ? n : [-n[0], -n[1], -n[2]];
}

/** Ponto do mapa afundado `prof` metros para dentro da chapa (negativo = para fora). */
export function fundo(m: Mapa, u: number, v: number, prof: number): P3 {
  const p = m.p(u, v);
  return prof === 0 ? p : soma(p, normalDe(m, u, v), -prof);
}

/**
 * Curva feita de retas com os cantos arredondados por parábola: é assim que a
 * chapa dobra. Cada ponto é [t, valor, raio do canto].
 */
export class Perfil {
  constructor(private readonly pts: readonly (readonly [number, number, number])[]) {}

  em(t: number): number {
    const p = this.pts;
    let i = 0;
    while (i < p.length - 2 && t > p[i + 1]![0]) i++;
    const a = p[i]!;
    const b = p[i + 1]!;
    const incl = (b[1] - a[1]) / (b[0] - a[0]);
    let y = a[1] + incl * (t - a[0]);
    const canto = (k: number) => {
      const c = p[k];
      const antes = p[k - 1];
      const depois = p[k + 1];
      if (!c || !antes || !depois || c[2] <= 0 || Math.abs(t - c[0]) >= c[2]) return;
      const s1 = (c[1] - antes[1]) / (c[0] - antes[0]);
      const s2 = (depois[1] - c[1]) / (depois[0] - c[0]);
      const d = c[2] - Math.abs(t - c[0]);
      y += ((s2 - s1) * d * d) / (4 * c[2]);
    };
    canto(i);
    canto(i + 1);
    return y;
  }

  /** Alturas em que a malha precisa de uma linha para o vinco aparecer. */
  linhas(passo: number, de = -Infinity, ate = Infinity): number[] {
    const l = linhas(
      this.pts.flatMap(([t, , r]) => (r > 0.015 ? [t - r, t, t + r] : r > 0 ? [t - r, t - r / 3, t + r / 3, t + r] : [t])),
    );
    const r: number[] = [];
    for (let i = 0; i < l.length; i++) {
      r.push(l[i]!);
      const prox = l[i + 1];
      if (prox === undefined) break;
      const n = Math.ceil((prox - l[i]!) / passo);
      for (let k = 1; k < n; k++) r.push(misturar(l[i]!, prox, k / n));
    }
    return r.filter((t) => t >= de && t <= ate);
  }
}

// ---------------------------------------------------------------- polígonos 2D

export const area2 = (p: readonly P2[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const c = p[i]!;
    const d = p[(i + 1) % p.length]!;
    a += c[0] * d[1] - d[0] * c[1];
  }
  return a / 2;
};

/** Arredonda os cantos do polígono. O raio de cada canto vem no 3º valor (ou `padrao`). */
export function arredondar(p: readonly (readonly (number | undefined)[])[], padrao = 0, seg = 4): P2[] {
  const r: P2[] = [];
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n]!;
    const b = p[i]!;
    const c = p[(i + 1) % n]!;
    const raio = b[2] ?? padrao;
    const bx = b[0]!;
    const by = b[1]!;
    if (raio <= 0 || seg < 1) {
      r.push([bx, by]);
      continue;
    }
    const la = Math.hypot(a[0]! - bx, a[1]! - by);
    const lc = Math.hypot(c[0]! - bx, c[1]! - by);
    const d = Math.min(raio, la * 0.48, lc * 0.48);
    const p1: P2 = [bx + ((a[0]! - bx) * d) / la, by + ((a[1]! - by) * d) / la];
    const p2: P2 = [bx + ((c[0]! - bx) * d) / lc, by + ((c[1]! - by) * d) / lc];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg;
      // Bézier com alça de círculo (0,55), mais redonda que a quadrática simples
      const c1: P2 = [misturar(p1[0], bx, 0.56), misturar(p1[1], by, 0.56)];
      const c2: P2 = [misturar(p2[0], bx, 0.56), misturar(p2[1], by, 0.56)];
      const u = 1 - t;
      r.push([
        u * u * u * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p2[0],
        u * u * u * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p2[1],
      ]);
    }
  }
  return r;
}

/** Diz se a aresta i (de a para b) fica parada quando o contorno é deslocado. */
export type AoLongo = (a: P2, b: P2, i: number) => boolean;

/** Direção de deslocamento de cada vértice (já com o fator do canto), para fora do polígono. */
function mitras(p: readonly P2[], parado?: AoLongo): P2[] {
  const n = p.length;
  const s = area2(p) > 0 ? 1 : -1;
  const lado = (i: number): { n: P2; d: number } => {
    const a = p[i]!;
    const b = p[(i + 1) % n]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { n: [((b[1] - a[1]) / l) * s, (-(b[0] - a[0]) / l) * s], d: parado?.(a, b, i) ? 0 : 1 };
  };
  return p.map((_, i): P2 => {
    const a = lado((i + n - 1) % n);
    const b = lado(i);
    const det = a.n[0] * b.n[1] - a.n[1] * b.n[0];
    if (Math.abs(det) < 0.08) {
      const k = Math.max(a.d, b.d);
      const m: P2 = [a.n[0] + b.n[0], a.n[1] + b.n[1]];
      const l = Math.hypot(m[0], m[1]) || 1;
      return [(m[0] / l) * k, (m[1] / l) * k];
    }
    const x = (a.d * b.n[1] - b.d * a.n[1]) / det;
    const y = (a.n[0] * b.d - b.n[0] * a.d) / det;
    const l = Math.hypot(x, y);
    const f = l > 1.6 ? 1.6 / l : 1;
    return [x * f, y * f];
  });
}

/** Desloca o contorno `d` metros para fora (negativo encolhe). */
export function deslocar(p: readonly P2[], d: number, parado?: AoLongo): P2[] {
  const m = mitras(p, parado);
  return p.map((q, i): P2 => [q[0] + m[i]![0] * d, q[1] + m[i]![1] * d]);
}

/** Corta o polígono por uma reta u=valor ou v=valor (Sutherland-Hodgman). */
function cortar(p: readonly P2[], eixo: 0 | 1, valor: number, maior: boolean): P2[] {
  const r: P2[] = [];
  const dentro = (q: P2) => (maior ? q[eixo] >= valor - 1e-9 : q[eixo] <= valor + 1e-9);
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    const da = dentro(a);
    if (da) r.push(a);
    if (da !== dentro(b)) {
      const t = (valor - a[eixo]) / (b[eixo] - a[eixo]);
      r.push(eixo === 0 ? [valor, misturar(a[1], b[1], t)] : [misturar(a[0], b[0], t), valor]);
    }
  }
  return r;
}

const cruzam = (a: P2, b: P2, c: P2, d: P2) => {
  const o = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};

/** Costura os furos no contorno por pontes, para virar um polígono só. */
function costurar(contorno: readonly P2[], furos: readonly (readonly P2[])[]): P2[] {
  let base = area2(contorno) > 0 ? [...contorno] : [...contorno].reverse();
  for (const f of furos) {
    const furo = area2(f) < 0 ? [...f] : [...f].reverse();
    let melhor = Infinity;
    let bi = 0;
    let fi = 0;
    const bloqueada = (a: P2, b: P2) => {
      for (const pol of [base, ...furos])
        for (let i = 0; i < pol.length; i++) if (cruzam(a, b, pol[i]!, pol[(i + 1) % pol.length]!)) return true;
      return false;
    };
    base.forEach((a, i) =>
      furo.forEach((b, j) => {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d < melhor && !bloqueada(a, b)) {
          melhor = d;
          bi = i;
          fi = j;
        }
      }),
    );
    base = [
      ...base.slice(0, bi + 1),
      ...furo.slice(fi),
      ...furo.slice(0, fi + 1),
      ...base.slice(bi),
    ];
  }
  return base;
}

// ---------------------------------------------------------------- malha

export type TipoUV = 'pintura' | 'paleta' | 'uv';

export interface OpcoesPainel {
  furos?: readonly (readonly P2[])[];
  us: number[];
  vs: number[];
  /** Afunda a chapa inteira. */
  prof?: number;
  /** Mostra o avesso (forros internos). */
  avesso?: boolean;
  /** Virada da beirada: pares [para fora, para dentro da chapa]. */
  borda?: readonly P2[] | null;
  parado?: AoLongo;
  uv?: (u: number, v: number) => P2;
}

export interface OpcoesGrade {
  fechaI?: boolean;
  fechaJ?: boolean;
  /** Ângulo, em graus, a partir do qual a aresta fica viva. */
  limiar?: number;
  /** Para onde as faces olham: um vetor, ou 'eixo' (para longe do centro de cada anel). */
  fora: P3 | 'eixo' | 'dentro';
  normal?: (i: number, j: number) => P3 | undefined;
  uv?: (i: number, j: number) => P2;
  ao?: (i: number, j: number) => number;
}

/** Junta vértices de muitas peças num desenho só. */
export class Malha {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly rgba: number[] = [];
  readonly idx: number[] = [];
  private matriz: Matrix4 | null = null;
  private matNormal = new Matrix3();
  private indice = 0;
  private ao = 1;
  private cor: readonly [number, number, number, number] = [1, 1, 1, 1];
  /** Sombra de contato assada por posição, multiplica a oclusão da peça. */
  aoDe: ((p: P3, n: P3) => number) | null = null;

  constructor(
    private readonly tipo: TipoUV,
    private readonly totalTintas = 1,
    private readonly comCor = false,
    /** Carro de cenário: menos linhas, dobras simples e caixas sem chanfro. */
    readonly leve = false,
  ) {}

  private ralear<Q>(l: readonly Q[]): Q[] {
    return this.leve ? l.filter((_, i) => i % 2 === 0 || i === l.length - 1) : [...l];
  }

  tinta(indice: number, ao = 1) {
    this.indice = indice;
    this.ao = ao;
    return this;
  }

  corVertice(r: number, g: number, b: number, a: number) {
    this.cor = [r, g, b, a];
    return this;
  }

  /** Executa `fazer` com as peças movidas pela matriz (acumula com a de fora). */
  com(m: Matrix4, fazer: () => void) {
    const antes = this.matriz;
    this.definirMatriz(antes ? antes.clone().multiply(m) : m);
    fazer();
    this.definirMatriz(antes);
  }

  private definirMatriz(m: Matrix4 | null) {
    this.matriz = m;
    if (m) this.matNormal.getNormalMatrix(m);
  }

  vert(p: P3, n: P3, uv?: P2, ao = this.ao): number {
    let q = p;
    let m = n;
    if (this.matriz) {
      const v = new Vector3(p[0], p[1], p[2]).applyMatrix4(this.matriz);
      const w = new Vector3(n[0], n[1], n[2]).applyMatrix3(this.matNormal).normalize();
      q = [v.x, v.y, v.z];
      m = [w.x, w.y, w.z];
    }
    this.pos.push(q[0], q[1], q[2]);
    this.nor.push(m[0], m[1], m[2]);
    const sombra = limitar(ao * (this.aoDe ? this.aoDe(q, m) : 1), 0.004, 0.996);
    if (uv) this.uv.push(uv[0], uv[1]);
    else if (this.tipo === 'pintura') this.uv.push(sombra, 0.5);
    else this.uv.push((this.indice + 0.5) / this.totalTintas, sombra);
    if (this.comCor) this.rgba.push(...this.cor);
    return this.pos.length / 3 - 1;
  }

  /** Triângulo com a volta corrigida para concordar com as normais dos vértices. */
  tri(a: number, b: number, c: number) {
    const P = (i: number): P3 => [this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!];
    const N = (i: number): P3 => [this.nor[i * 3]!, this.nor[i * 3 + 1]!, this.nor[i * 3 + 2]!];
    const g = cruz(sub(P(b), P(a)), sub(P(c), P(a)));
    if (g[0] * g[0] + g[1] * g[1] + g[2] * g[2] < 1e-18) return;
    if (ponto(g, soma(soma(N(a), N(b)), N(c))) >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }

  /** Chapa recortada num contorno desenhado no plano do mapa, curva como o mapa manda. */
  painel(mapa: Mapa, contorno: readonly P2[], o: OpcoesPainel) {
    const prof = o.prof ?? 0;
    const poly = costurar(contorno, o.furos ?? []);
    const cache = new Map<string, number>();
    const vertice = (q: P2) => {
      const k = `${Math.round(q[0] * 1e5)},${Math.round(q[1] * 1e5)}`;
      let i = cache.get(k);
      if (i === undefined) {
        const n = normalDe(mapa, q[0], q[1]);
        const p = soma(mapa.p(q[0], q[1]), n, -prof);
        i = this.vert(p, o.avesso ? [-n[0], -n[1], -n[2]] : n, o.uv?.(q[0], q[1]));
        cache.set(k, i);
      }
      return i;
    };
    const us = [-1e3, ...this.ralear(o.us), 1e3];
    const vs = [-1e3, ...this.ralear(o.vs), 1e3];
    for (let i = 0; i < us.length - 1; i++) {
      const coluna = cortar(cortar(poly, 0, us[i]!, true), 0, us[i + 1]!, false);
      if (coluna.length < 3) continue;
      for (let j = 0; j < vs.length - 1; j++) {
        const bruta = cortar(cortar(coluna, 1, vs[j]!, true), 1, vs[j + 1]!, false);
        const cel = bruta.filter((q, k) => {
          const a = bruta[(k + bruta.length - 1) % bruta.length]!;
          return Math.hypot(q[0] - a[0], q[1] - a[1]) > 1e-6;
        });
        if (cel.length < 3 || Math.abs(area2(cel)) < 1e-9) continue;
        if (cel.length <= 4 && convexo(cel)) {
          const ids = cel.map(vertice);
          for (let k = 2; k < ids.length; k++) this.tri(ids[0]!, ids[k - 1]!, ids[k]!);
          continue;
        }
        const pts = cel.map((q) => new Vector2(q[0], q[1]));
        for (const f of ShapeUtils.triangulateShape(pts, [])) {
          const [a, b, c] = [cel[f[0]!]!, cel[f[1]!]!, cel[f[2]!]!];
          if (Math.abs(area2([a, b, c])) > 1e-9) this.tri(vertice(a), vertice(b), vertice(c));
        }
      }
    }
    if (o.borda) {
      this.beirada(mapa, contorno, o.borda, { prof, parado: o.parado });
      for (const f of o.furos ?? []) this.beirada(mapa, f, o.borda, { prof, paraDentro: true });
    }
  }

  /**
   * Varre um perfil [deslocamento, profundidade] ao longo da beirada de um contorno:
   * serve para dobrar chapa, borracha de vidro e moldura.
   */
  beirada(
    mapa: Mapa,
    contorno: readonly P2[],
    perfil: readonly P2[],
    o: { prof?: number; parado?: AoLongo; paraDentro?: boolean; vivo?: boolean; avesso?: boolean; escurecer?: boolean } = {},
  ) {
    if (this.leve && perfil.length > 3) perfil = [perfil[0]!, perfil[perfil.length >> 1]!, perfil[perfil.length - 1]!];
    const s = o.paraDentro ? -1 : 1;
    const m = mitras(contorno, o.parado);
    const n = contorno.length;
    const base = o.prof ?? 0;
    const k = perfil.length;
    const normal2 = (j: number): P2 => {
      const seg = (a: number): P2 | null => {
        const p = perfil[a];
        const q = perfil[a + 1];
        if (!p || !q) return null;
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      };
      const a = seg(j - 1);
      const b = seg(j);
      return a && b ? [a[0] + b[0], a[1] + b[1]] : (a ?? b ?? [1, 0]);
    };
    const ponto3 = (i: number, j: number, dir: P2): { p: P3; n: P3 } => {
      const q = contorno[i % n]!;
      const d = m[i % n]!;
      const [off, prof] = perfil[j]!;
      const u = q[0] + d[0] * off * s;
      const v = q[1] + d[1] * off * s;
      const nn = normalDe(mapa, u, v);
      const e = 1e-3;
      const fora = normalizar(sub(mapa.p(u + d[0] * s * e, v + d[1] * s * e), mapa.p(u, v)));
      const sinal = o.avesso ? -1 : 1;
      const nor = normalizar(soma([nn[0] * dir[0], nn[1] * dir[0], nn[2] * dir[0]], fora, dir[1]));
      return {
        p: soma(mapa.p(u, v), nn, -(base + prof)),
        n: [nor[0] * sinal, nor[1] * sinal, nor[2] * sinal],
      };
    };
    const sombra = (j: number) => {
      if (o.escurecer === false) return this.ao;
      return this.ao * misturar(1, 0.05, suave((perfil[j]![1] - perfil[0]![1] - 0.002) / 0.008));
    };
    const parado = (i: number) => o.parado?.(contorno[i]!, contorno[(i + 1) % n]!, i) ?? false;
    if (o.vivo) {
      for (let j = 0; j < k - 1; j++) {
        const a = perfil[j]!;
        const b = perfil[j + 1]!;
        const dir: P2 = [b[0] - a[0], b[1] - a[1]];
        const l = contorno.map((_, i) => [ponto3(i, j, dir), ponto3(i, j + 1, dir)] as const);
        const ids = l.map(([x, y]) => [this.vert(x.p, x.n), this.vert(y.p, y.n)] as const);
        for (let i = 0; i < n; i++) if (!parado(i)) this.quad(ids[i]![0], ids[(i + 1) % n]![0], ids[(i + 1) % n]![1], ids[i]![1]);
      }
      return;
    }
    // só quem nasce na própria chapa herda a normal dela
    const emenda = !o.avesso && Math.hypot(perfil[0]![0], perfil[0]![1]) < 1e-6;
    const ids = contorno.map((_, i) =>
      perfil.map((_q, j) => {
        const v = ponto3(i, j, emenda && j === 0 ? [1, 0] : normal2(j));
        return this.vert(v.p, v.n, undefined, sombra(j));
      }),
    );
    for (let i = 0; i < n; i++) {
      if (parado(i)) continue;
      const a = ids[i]!;
      const b = ids[(i + 1) % n]!;
      for (let j = 0; j < k - 1; j++) this.quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!);
    }
  }

  quad(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** Malha de uma grade de pontos, com arestas vivas só onde o ângulo passa do limiar. */
  grade(pts: readonly (readonly P3[])[], o: OpcoesGrade) {
    const ni = pts.length;
    const nj = pts[0]!.length;
    const qi = o.fechaI ? ni : ni - 1;
    const qj = o.fechaJ ? nj : nj - 1;
    const P = (i: number, j: number) => pts[(i + ni) % ni]![(j + nj) % nj]!;
    const nq: (P3 | null)[] = [];
    let voto = 0;
    for (let i = 0; i < qi; i++) {
      const linha = pts[i]!;
      const centro = linha.reduce<P3>((s, p) => soma(s, p, 1 / nj), [0, 0, 0]);
      for (let j = 0; j < qj; j++) {
        const d1 = sub(P(i + 1, j + 1), P(i, j));
        const d2 = sub(P(i + 1, j), P(i, j + 1));
        const g = cruz(d1, d2);
        const l = Math.hypot(g[0], g[1], g[2]);
        nq.push(l < 1e-12 ? null : g);
        if (typeof o.fora === 'string') {
          const meio = soma(soma(soma(P(i, j), P(i + 1, j + 1)), P(i + 1, j)), P(i, j + 1));
          const dir = sub([meio[0] / 4, meio[1] / 4, meio[2] / 4], centro);
          voto += ponto(g, dir) * (o.fora === 'dentro' ? -1 : 1);
        } else voto += ponto(g, o.fora);
      }
    }
    const s = voto >= 0 ? 1 : -1;
    const cosLim = Math.cos(((o.limiar ?? 35) * Math.PI) / 180);
    const Q = (i: number, j: number): P3 | null => {
      if (o.fechaI) i = (i + ni) % ni;
      if (o.fechaJ) j = (j + nj) % nj;
      return i < 0 || j < 0 || i >= qi || j >= qj ? null : nq[i * qj + j]!;
    };
    const cache = new Map<string, number>();
    const canto = (i: number, j: number, face: P3): number => {
      const iv = o.fechaI && !o.uv ? i % ni : i;
      const jv = o.fechaJ && !o.uv ? j % nj : j;
      let n: P3 | undefined = o.normal?.(iv, jv);
      if (!n) {
        const nf = normalizar(face);
        let a: P3 = [0, 0, 0];
        for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
          const q = Q(i + di, j + dj);
          if (q && ponto(normalizar(q), nf) >= cosLim) a = soma(a, q);
        }
        n = normalizar([a[0] * s, a[1] * s, a[2] * s]);
      }
      const k = `${iv},${jv},${n.map((x) => Math.round(x * 200)).join()}`;
      let id = cache.get(k);
      if (id === undefined) {
        id = this.vert(P(i, j), n, o.uv?.(i, j), o.ao ? o.ao(iv, jv) : this.ao);
        cache.set(k, id);
      }
      return id;
    };
    for (let i = 0; i < qi; i++)
      for (let j = 0; j < qj; j++) {
        const f = nq[i * qj + j];
        if (!f) continue;
        this.quad(canto(i, j, f), canto(i + 1, j, f), canto(i + 1, j + 1, f), canto(i, j + 1, f));
      }
  }

  /** Filete: une duas beiradas passando por um canto vivo `c`, em `seg` tiras. */
  filete(a: readonly P3[], c: readonly P3[], b: readonly P3[], seg: number, fora: P3, nA?: (i: number) => P3, nB?: (i: number) => P3) {
    const pts = a.map((pa, i) =>
      faixa(0, 1, seg).map((t): P3 => {
        const u = 1 - t;
        const pc = c[i]!;
        const pb = b[i]!;
        return [0, 1, 2].map((k) => u * u * pa[k]! + 2 * u * t * pc[k]! + t * t * pb[k]!) as unknown as P3;
      }),
    );
    this.grade(pts, {
      fora,
      limiar: 180,
      normal: (i, j) => (j === 0 ? nA?.(i) : j === seg ? nB?.(i) : undefined),
    });
  }

  /** Superfície de revolução em torno do eixo X. Perfil de pares [raio, x]. */
  torno(perfil: readonly P2[], seg: number, o: { limiar?: number; fora?: 'eixo' | 'dentro' | P3; raio?: (i: number, j: number) => number } = {}) {
    if (this.leve) seg = Math.max(8, Math.round(seg * 0.6));
    const pts = perfil.map(([r, x], j) =>
      Array.from({ length: seg }, (_, i): P3 => {
        const a = (i / seg) * Math.PI * 2;
        const rr = r + (o.raio?.(i, j) ?? 0);
        return [x, rr * Math.sin(a), rr * Math.cos(a)];
      }),
    );
    this.grade(pts, { fechaJ: true, limiar: o.limiar ?? 35, fora: o.fora ?? 'eixo' });
  }

  /** Cano por uma linha de pontos. */
  tubo(linha: readonly P3[], raio: number | ((i: number) => number), lados = 8, o: { fecha?: boolean; tampa?: boolean } = {}) {
    if (this.leve) lados = Math.max(3, lados - 3);
    const n = linha.length;
    let ref: P3 = [0, 1, 0];
    const aneis = linha.map((p, i) => {
      const a = linha[o.fecha ? (i + n - 1) % n : Math.max(0, i - 1)]!;
      const b = linha[o.fecha ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
      const t = normalizar(sub(b, a));
      if (Math.abs(ponto(t, ref)) > 0.95) ref = [t[1], t[2], t[0]];
      const e1 = normalizar(cruz(ref, t));
      const e2 = cruz(t, e1);
      ref = e2;
      const r = typeof raio === 'number' ? raio : raio(i);
      return Array.from({ length: lados }, (_, k): P3 => {
        const g = (k / lados) * Math.PI * 2;
        return soma(soma(p, e1, Math.cos(g) * r), e2, Math.sin(g) * r);
      });
    });
    this.grade(aneis, { fechaI: o.fecha, fechaJ: true, limiar: 70, fora: 'eixo' });
    if (o.tampa && !o.fecha) {
      this.tampa(aneis[0]!, normalizar(sub(linha[0]!, linha[1]!)));
      this.tampa(aneis[n - 1]!, normalizar(sub(linha[n - 1]!, linha[n - 2]!)));
    }
  }

  /** Fecha um anel com um leque plano. */
  tampa(anel: readonly P3[], n: P3, uv?: (p: P3) => P2) {
    const c = anel.reduce<P3>((s, p) => soma(s, p, 1 / anel.length), [0, 0, 0]);
    const ic = this.vert(c, n, uv?.(c));
    const ids = anel.map((p) => this.vert(p, n, uv?.(p)));
    ids.forEach((id, i) => this.tri(ic, id, ids[(i + 1) % ids.length]!));
  }

  /**
   * Caixa com chanfro: as normais das faces ficam retas e o chanfro faz o
   * degradê entre elas, o que lê como canto arredondado com 44 triângulos.
   */
  caixa(centro: P3, tam: P3, chanfro: number, rot?: readonly [number, number, number], afina?: (p: P3) => P3) {
    const h = [tam[0] / 2, tam[1] / 2, tam[2] / 2];
    const r = this.leve ? 0 : Math.min(chanfro, h[0]! * 0.98, h[1]! * 0.98, h[2]! * 0.98);
    const mat = new Matrix4().makeRotationFromEuler(new Euler(...(rot ?? [0, 0, 0]))).setPosition(...(centro as [number, number, number]));
    this.com(mat, () => {
      const id: Record<string, number> = {};
      const v = (eixo: number, sinal: readonly number[]) => {
        const k = `${eixo}|${sinal.join()}`;
        if (id[k] === undefined) {
          const p = [0, 1, 2].map((a) => sinal[a]! * (a === eixo ? h[a]! : h[a]! - r)) as unknown as P3;
          const n = [0, 1, 2].map((a) => (a === eixo ? sinal[a]! : 0)) as unknown as P3;
          id[k] = this.vert(afina ? afina(p) : p, n);
        }
        return id[k]!;
      };
      for (let e = 0; e < 3; e++) {
        const b = (e + 1) % 3;
        const c = (e + 2) % 3;
        const S = (x: number, y: number, z: number) => {
          const s = [0, 0, 0];
          s[e] = x;
          s[b] = y;
          s[c] = z;
          return s;
        };
        for (const s of [1, -1]) {
          this.quad(v(e, S(s, 1, 1)), v(e, S(s, -1, 1)), v(e, S(s, -1, -1)), v(e, S(s, 1, -1)));
          if (r > 0) for (const t of [1, -1]) this.quad(v(e, S(s, t, 1)), v(e, S(s, t, -1)), v(b, S(s, t, -1)), v(b, S(s, t, 1)));
        }
      }
      if (r > 0) for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) this.tri(v(0, [x, y, z]), v(1, [x, y, z]), v(2, [x, y, z]));
    });
  }

  /** Loft de seções fechadas, com tampas. */
  loft(secoes: readonly (readonly P3[])[], limiar = 50, tampas = true) {
    this.grade(secoes, { fechaJ: true, limiar, fora: 'eixo' });
    if (!tampas) return;
    const meio = (s: readonly P3[]) => s.reduce<P3>((a, p) => soma(a, p, 1 / s.length), [0, 0, 0]);
    const n = secoes.length;
    this.tampa(secoes[0]!, normalizar(sub(meio(secoes[0]!), meio(secoes[1]!))));
    this.tampa(secoes[n - 1]!, normalizar(sub(meio(secoes[n - 1]!), meio(secoes[n - 2]!))));
  }

  /** Retângulo solto com UV de 0 a 1 dentro da janela [u0,v0,u1,v1]. */
  retangulo(centro: P3, l: number, a: number, rot: readonly [number, number, number], uv?: readonly [number, number, number, number]) {
    const mat = new Matrix4().makeRotationFromEuler(new Euler(...(rot as [number, number, number]))).setPosition(...(centro as [number, number, number]));
    this.com(mat, () => {
      const q = (x: number, y: number) =>
        this.vert([(x * l) / 2, (y * a) / 2, 0], [0, 0, 1], uv && [misturar(uv[0], uv[2], (x + 1) / 2), misturar(uv[1], uv[3], (y + 1) / 2)]);
      this.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1));
    });
  }

  /** O que não pode se misturar ao juntar vértices: a tinta da paleta. */
  separa(i: number) {
    return this.tipo === 'paleta' ? Math.floor(this.uv[i * 2]! * this.totalTintas) : 0;
  }

  /** Fica só com os vértices da lista, nessa ordem, e com os triângulos dados. */
  refazer(vertices: readonly number[], idx: readonly number[]) {
    const troca = (l: number[], n: number) => {
      const novo = vertices.flatMap((v) => l.slice(v * n, v * n + n));
      l.length = 0;
      for (const x of novo) l.push(x);
    };
    troca(this.pos, 3);
    troca(this.nor, 3);
    troca(this.uv, 2);
    if (this.comCor) troca(this.rgba, 4);
    this.idx.length = 0;
    for (const i of idx) this.idx.push(i);
  }

  get triangulos() {
    return this.idx.length / 3;
  }

  /** `ajuste` leva as medidas de projeto para as da ficha. */
  geometria(ajuste?: (p: P3) => P3): BufferGeometry {
    const g = new BufferGeometry();
    const pos = new Float32Array(this.pos);
    if (ajuste)
      for (let i = 0; i < pos.length; i += 3) {
        const q = ajuste([pos[i]!, pos[i + 1]!, pos[i + 2]!]);
        pos.set(q, i);
      }
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    if (this.comCor) g.setAttribute('color', new Float32BufferAttribute(this.rgba, 4));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

function convexo(p: readonly P2[]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    const c = p[(i + 2) % p.length]!;
    const k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(k) < 1e-12) continue;
    if (s === 0) s = Math.sign(k);
    else if (Math.sign(k) !== s) return false;
  }
  return true;
}

/** Contorno de retângulo arredondado no plano, centrado em 0. */
export function retArredondado(l: number, a: number, r: number, seg = 4): P2[] {
  return arredondar([[-l / 2, -a / 2], [l / 2, -a / 2], [l / 2, a / 2], [-l / 2, a / 2]], r, seg);
}
