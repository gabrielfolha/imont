/**
 * Enxuga um carro pronto até um total de triângulos, para as cópias paradas no cenário.
 *
 * Junta vértices vizinhos na ordem do estrago que cada junção faz (quádricas de erro). Um
 * vértice só anda para cima de outro que já existe, então normal, tinta e sombra continuam
 * valendo, e a conta é uma só para todas as malhas: a lataria fica com os triângulos que o
 * fundo e a cabine não precisam.
 */
import type { Malha, P3 } from './malha';

export interface Parte {
  malha: Malha;
  /** Quanto a forma desta malha pesa: 1 para o que se vê, menos para o que fica escondido. */
  peso: (p: P3) => number;
  /** Custo de trocar a normal, em metros de erro para uma virada completa. */
  brilho: number;
  /** Onde a beirada de chapa não pode andar: recortes com peças encaixadas. */
  firme?: (p: P3) => boolean;
}

/** Quanto a beirada de uma chapa resiste a sair do lugar. */
const BEIRADA = 2.5;

/**
 * `miudeza`: peças soltas menores que isto somem inteiras.
 * `perto`: o carro será visto de perto. O erro conta igual em peça grande e em peça pequena,
 * senão as barrinhas da grade e as teclas somem antes de um painel perder um triângulo à toa.
 */
export function simplificar(partes: readonly Parte[], alvo: number, { miudeza = 0.012, perto = false } = {}) {
  const area = (dobro: number) => (perto ? 4e-4 : dobro / 2);
  let nv = 0;
  let nt = 0;
  for (const { malha } of partes) {
    nv += malha.pos.length / 3;
    nt += malha.idx.length / 3;
  }
  if (nt <= alvo) return;
  // vértices de todas as malhas numa lista só; `no` junta os que ocupam o mesmo ponto com a mesma tinta
  const V = new Float64Array(nv * 3);
  const N = new Float64Array(nv * 3);
  const parteDe = new Uint8Array(nv);
  const no = new Int32Array(nv);
  const tri = new Int32Array(nt * 3);
  const X: number[] = [];
  const pesoNo: number[] = [];
  const presoNo: boolean[] = [];
  const donos: number[][] = [];
  const inicio: number[] = [];
  let bv = 0;
  let bt = 0;
  partes.forEach(({ malha: m, peso, firme }, k) => {
    inicio.push(bv);
    const n = m.pos.length / 3;
    const cache = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const v = bv + i;
      parteDe[v] = k;
      const p: P3 = [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!];
      for (let c = 0; c < 3; c++) {
        V[v * 3 + c] = p[c]!;
        N[v * 3 + c] = m.nor[i * 3 + c]!;
      }
      const chave = `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)},${m.separa(i)}`;
      let j = cache.get(chave);
      if (j === undefined) {
        j = pesoNo.length;
        cache.set(chave, j);
        X.push(p[0], p[1], p[2]);
        pesoNo.push(peso(p));
        presoNo.push(firme?.(p) ?? false);
        donos.push([]);
      }
      no[v] = j;
      donos[j]!.push(v);
    }
    for (const i of m.idx) tri[bt++] = bv + i;
    bv += n;
  });
  const nn = pesoNo.length;
  const vivo = new Uint8Array(nt).fill(1);
  const deNo: number[][] = Array.from({ length: nn }, () => []);
  let total = nt;
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [no[tri[t * 3]!]!, no[tri[t * 3 + 1]!]!, no[tri[t * 3 + 2]!]!];
    if (a === b || b === c || c === a) {
      vivo[t] = 0;
      total--;
      continue;
    }
    deNo[a]!.push(t);
    deNo[b]!.push(t);
    deNo[c]!.push(t);
  }

  // peças soltas menores que a miudeza somem inteiras
  const pai = Int32Array.from({ length: nn }, (_, i) => i);
  const raiz = (i: number) => {
    while (pai[i] !== i) i = pai[i] = pai[pai[i]!]!;
    return i;
  };
  for (let t = 0; t < nt; t++)
    if (vivo[t]) {
      const a = raiz(no[tri[t * 3]!]!);
      pai[raiz(no[tri[t * 3 + 1]!]!)] = a;
      pai[raiz(no[tri[t * 3 + 2]!]!)] = a;
    }
  const caixa = new Map<number, number[]>();
  for (let i = 0; i < nn; i++) {
    const r = raiz(i);
    let c = caixa.get(r);
    if (!c) caixa.set(r, (c = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) {
      c[k] = Math.min(c[k]!, X[i * 3 + k]!);
      c[k + 3] = Math.max(c[k + 3]!, X[i * 3 + k]!);
    }
  }
  for (let t = 0; t < nt; t++) {
    if (!vivo[t]) continue;
    const c = caixa.get(raiz(no[tri[t * 3]!]!))!;
    if (Math.hypot(c[3]! - c[0]!, c[4]! - c[1]!, c[5]! - c[2]!) < miudeza) {
      vivo[t] = 0;
      total--;
    }
  }

  // ---------------------------------------------------------------- quádricas
  const Q = new Float64Array(nn * 10);
  const somaPlano = (i: number, a: number, b: number, c: number, d: number, w: number) => {
    const o = i * 10;
    const l = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 10; k++) Q[o + k]! += l[k]! * w;
  };
  const erroEm = (i: number, x: number, y: number, z: number) => {
    const o = i * 10;
    return Math.abs(
      Q[o]! * x * x + 2 * Q[o + 1]! * x * y + 2 * Q[o + 2]! * x * z + 2 * Q[o + 3]! * x + Q[o + 4]! * y * y + 2 * Q[o + 5]! * y * z + 2 * Q[o + 6]! * y + Q[o + 7]! * z * z + 2 * Q[o + 8]! * z + Q[o + 9]!,
    );
  };
  const g = [0, 0, 0];
  /** Normal com o dobro da área do triângulo, trocando `de` por `para` se pedido. */
  const face = (a: number, b: number, c: number) => {
    const [ax, ay, az] = [X[a * 3]!, X[a * 3 + 1]!, X[a * 3 + 2]!];
    const [ux, uy, uz] = [X[b * 3]! - ax, X[b * 3 + 1]! - ay, X[b * 3 + 2]! - az];
    const [vx, vy, vz] = [X[c * 3]! - ax, X[c * 3 + 1]! - ay, X[c * 3 + 2]! - az];
    g[0] = uy * vz - uz * vy;
    g[1] = uz * vx - ux * vz;
    g[2] = ux * vy - uy * vx;
    return Math.hypot(g[0], g[1], g[2]);
  };
  const usos = new Map<number, number>();
  const chaveAresta = (a: number, b: number) => (a < b ? a * nn + b : b * nn + a);
  for (let t = 0; t < nt; t++) {
    if (!vivo[t]) continue;
    const q = [no[tri[t * 3]!]!, no[tri[t * 3 + 1]!]!, no[tri[t * 3 + 2]!]!];
    const l = face(q[0]!, q[1]!, q[2]!);
    if (l > 1e-14) {
      const [a, b, c] = [g[0]! / l, g[1]! / l, g[2]! / l];
      const d = -(a * X[q[0]! * 3]! + b * X[q[0]! * 3 + 1]! + c * X[q[0]! * 3 + 2]!);
      for (const i of q) somaPlano(i, a, b, c, d, area(l) * pesoNo[i]!);
    }
    for (let k = 0; k < 3; k++) {
      const c = chaveAresta(q[k]!, q[(k + 1) % 3]!);
      usos.set(c, (usos.get(c) ?? 0) + 1);
    }
  }
  const beira = new Uint8Array(nn);
  for (let t = 0; t < nt; t++) {
    if (!vivo[t]) continue;
    const q = [no[tri[t * 3]!]!, no[tri[t * 3 + 1]!]!, no[tri[t * 3 + 2]!]!];
    for (let k = 0; k < 3; k++) {
      const [i, j] = [q[k]!, q[(k + 1) % 3]!];
      if (usos.get(chaveAresta(i, j)) !== 1) continue;
      beira[i] = beira[j] = 1;
      const l = face(q[0]!, q[1]!, q[2]!) || 1;
      const [ex, ey, ez] = [X[j * 3]! - X[i * 3]!, X[j * 3 + 1]! - X[i * 3 + 1]!, X[j * 3 + 2]! - X[i * 3 + 2]!];
      const e = Math.hypot(ex, ey, ez) || 1;
      const [a, b, c] = [(ey * g[2]! - ez * g[1]!) / (e * l), (ez * g[0]! - ex * g[2]!) / (e * l), (ex * g[1]! - ey * g[0]!) / (e * l)];
      const d = -(a * X[i * 3]! + b * X[i * 3 + 1]! + c * X[i * 3 + 2]!);
      for (const n of [i, j]) somaPlano(n, a, b, c, d, area(2 * e * Math.max(e, 0.02)) * BEIRADA * pesoNo[n]!);
    }
  }

  // ---------------------------------------------------------------- junções
  /** Vértice de `para` que melhor continua a normal de `v`. */
  const irmao = (v: number, para: number) => {
    let melhor = -1;
    let m = -2;
    for (const w of donos[para]!) {
      const d = N[v * 3]! * N[w * 3]! + N[v * 3 + 1]! * N[w * 3 + 1]! + N[v * 3 + 2]! * N[w * 3 + 2]!;
      if (d > m) {
        m = d;
        melhor = w;
      }
    }
    return { v: melhor, d: m };
  };
  const custo = (de: number, para: number): number => {
    const [x, y, z] = [X[para * 3]!, X[para * 3 + 1]!, X[para * 3 + 2]!];
    if (beira[de] && (presoNo[de] || !beira[para])) return Infinity;
    let c = erroEm(de, x, y, z);
    for (const t of deNo[de]!) {
      if (!vivo[t]) continue;
      const q = [no[tri[t * 3]!]!, no[tri[t * 3 + 1]!]!, no[tri[t * 3 + 2]!]!];
      const k = q.indexOf(de);
      if (q.includes(para)) continue;
      const l0 = face(q[0]!, q[1]!, q[2]!);
      const [nx, ny, nz] = [g[0]!, g[1]!, g[2]!];
      q[k] = para;
      const l1 = face(q[0]!, q[1]!, q[2]!);
      if (l1 < 1e-12 || nx * g[0]! + ny * g[1]! + nz * g[2]! < 0.35 * l0 * l1) return Infinity;
      const v = tri[t * 3 + k]!;
      const b = partes[parteDe[v]!]!.brilho;
      c += area(l1) * b * b * Math.max(0, 1 - irmao(v, para).d) * pesoNo[de]!;
    }
    // desempate: prefere arestas curtas
    const dx = x - X[de * 3]!;
    const dy = y - X[de * 3 + 1]!;
    const dz = z - X[de * 3 + 2]!;
    return c + (dx * dx + dy * dy + dz * dz) * 1e-9;
  };

  const versao = new Int32Array(nn);
  const morto = new Uint8Array(nn);
  const fila: number[][] = [];
  const poe = (e: number[]) => {
    let i = fila.push(e) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fila[p]![0]! <= e[0]!) break;
      fila[i] = fila[p]!;
      i = p;
    }
    fila[i] = e;
  };
  const tira = () => {
    const topo = fila[0]!;
    const e = fila.pop()!;
    if (!fila.length) return topo;
    let i = 0;
    for (;;) {
      let f = 2 * i + 1;
      if (f >= fila.length) break;
      if (f + 1 < fila.length && fila[f + 1]![0]! < fila[f]![0]!) f++;
      if (fila[f]![0]! >= e[0]!) break;
      fila[i] = fila[f]!;
      i = f;
    }
    fila[i] = e;
    return topo;
  };
  const aresta = (a: number, b: number) => {
    const ab = custo(a, b);
    const ba = custo(b, a);
    const c = Math.min(ab, ba);
    if (c === Infinity) return;
    poe(ab <= ba ? [c, a, b, versao[a]!, versao[b]!] : [c, b, a, versao[b]!, versao[a]!]);
  };
  for (const c of usos.keys()) aresta(Math.floor(c / nn), c % nn);
  usos.clear();

  while (total > alvo && fila.length) {
    const [, de, para, vd, vp] = tira() as [number, number, number, number, number];
    if (morto[de] || morto[para] || versao[de] !== vd || versao[para] !== vp) continue;
    if (custo(de, para) === Infinity) continue;
    for (const t of deNo[de]!) {
      if (!vivo[t]) continue;
      const o = t * 3;
      const k = [0, 1, 2].findIndex((i) => no[tri[o + i]!] === de);
      if ([0, 1, 2].some((i) => no[tri[o + i]!] === para)) {
        vivo[t] = 0;
        total--;
        continue;
      }
      tri[o + k] = irmao(tri[o + k]!, para).v;
      deNo[para]!.push(t);
    }
    morto[de] = 1;
    for (let k = 0; k < 10; k++) Q[para * 10 + k]! += Q[de * 10 + k]!;
    versao[para]!++;
    const lista = deNo[para]!.filter((t) => vivo[t]);
    deNo[para] = lista;
    deNo[de] = [];
    const vizinhos = new Set<number>();
    for (const t of lista) for (let i = 0; i < 3; i++) vizinhos.add(no[tri[t * 3 + i]!]!);
    vizinhos.delete(para);
    for (const n of vizinhos) aresta(para, n);
  }

  // ---------------------------------------------------------------- devolve para as malhas
  partes.forEach(({ malha }, k) => {
    const novo = new Map<number, number>();
    const idx: number[] = [];
    for (let t = 0; t < nt; t++) {
      if (!vivo[t] || parteDe[tri[t * 3]!] !== k) continue;
      for (let i = 0; i < 3; i++) {
        const v = tri[t * 3 + i]! - inicio[k]!;
        let j = novo.get(v);
        if (j === undefined) novo.set(v, (j = novo.size));
        idx.push(j);
      }
    }
    malha.refazer([...novo.keys()], idx);
  });
}
