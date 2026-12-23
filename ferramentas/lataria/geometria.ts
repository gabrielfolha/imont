/** Contas de casco convexo, em três dimensões e visto de cima. */
import { Vector3 } from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';

export type P3 = [x: number, y: number, z: number];
export type P2 = [x: number, z: number];

export interface Casco {
  /** Quatro números por face: a normal para fora e a distância dela até a origem. */
  planos: number[];
  pontos: P3[];
  arestas: [P3, P3][];
}

export function casco(pontos: readonly P3[]): Casco {
  const h = new ConvexHull().setFromPoints(pontos.map((p) => new Vector3(...p)));
  const planos: number[] = [];
  const arestas: Casco['arestas'] = [];
  const vistos = new Map<string, P3>();
  const ponto = (v: Vector3): P3 => {
    const k = v.toArray().join();
    let p = vistos.get(k);
    if (!p) vistos.set(k, (p = v.toArray()));
    return p;
  };
  for (const f of h.faces) {
    planos.push(f.normal.x, f.normal.y, f.normal.z, f.constant);
    let e = f.edge;
    do {
      arestas.push([ponto(e.tail()!.point), ponto(e.head().point)]);
      e = e.next;
    } while (e !== f.edge);
  }
  return { planos, pontos: [...vistos.values()], arestas };
}

/** Distância com sinal até o casco: positiva fora dele. */
export function ateCasco({ planos: n }: Casco, [x, y, z]: P3): number {
  let m = -Infinity;
  for (let i = 0; i < n.length; i += 4) m = Math.max(m, n[i]! * x + n[i + 1]! * y + n[i + 2]! * z - n[i + 3]!);
  return m;
}

/** Contorno convexo dos pontos, em sentido anti-horário. */
export function contornoConvexo(pontos: readonly P2[]): P2[] {
  const s = [...pontos].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length < 3) return s;
  const metade = (l: P2[]) => {
    const h: P2[] = [];
    for (const c of l) {
      for (; h.length > 1; h.pop()) {
        const [a, b] = [h.at(-2)!, h.at(-1)!];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-9) break;
      }
      h.push(c);
    }
    h.pop();
    return h;
  };
  return [...metade(s), ...metade(s.reverse())];
}

/** Distância com sinal até um contorno convexo anti-horário: positiva fora dele. */
export function ateContorno(c: readonly P2[], x: number, z: number): number {
  if (c.length < 3) return Infinity;
  let m = -Infinity;
  c.forEach(([ax, az], i) => {
    const [bx, bz] = c[(i + 1) % c.length]!;
    const [dx, dz] = [bx - ax, bz - az];
    m = Math.max(m, ((x - ax) * dz - (z - az) * dx) / (Math.hypot(dx, dz) || 1));
  });
  return m;
}

/** O pedaço do casco entre duas alturas, visto de cima. */
export function fatia({ arestas }: Casco, y0: number, y1: number): P2[] {
  const p: P2[] = [];
  for (const [a, b] of arestas) {
    if (a[1] >= y0 && a[1] <= y1) p.push([a[0], a[2]]);
    for (const y of [y0, y1]) {
      if (a[1] < y === b[1] < y) continue;
      const t = (y - a[1]) / (b[1] - a[1]);
      p.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return contornoConvexo(p);
}

const espelhado = (p: P3): P3[] => (Math.abs(p[0]) < 1e-3 ? [[0, p[1], p[2]]] : [p, [-p[0], p[1], p[2]]]);

/** Só o que pode ser ponta de um casco: o contorno de cada camada desta altura, igual dos dois lados do carro. */
export function camadas(pontos: readonly P3[], altura: number): P3[] {
  const por = new Map<number, P3[]>();
  for (const p of pontos) {
    const k = Math.floor(p[1] / altura);
    const l = por.get(k);
    if (l) l.push(p);
    else por.set(k, [p]);
  }
  return [...por.values()].flatMap((l) => {
    const alturas = new Map(l.map(([x, y, z]) => [`${Math.abs(x)} ${z}`, y]));
    return contornoConvexo(l.flatMap(([x, , z]): P2[] => [[x, z], [-x, z]])).map(([x, z]): P3 => [x, alturas.get(`${Math.abs(x)} ${z}`)!, z]);
  });
}

/** Casco de poucos pontos: vai pegando o que mais sobra para fora até nada sobrar mais que `erro`. */
export function enxugar(pontos: readonly P3[], erro: number, limite: number): Casco {
  const escolhidos = new Map<string, P3>();
  const pegar = (p: P3) => espelhado(p).forEach((q) => escolhidos.set(q.join(), q));
  for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 1], [1, 0, -1]] as const) {
    const quanto = (p: P3) => p[0] * a + p[1] * b + p[2] * c;
    pegar(pontos.reduce((m, p) => (quanto(p) > quanto(m) ? p : m)));
  }
  const esquerda = pontos.filter((p) => p[0] >= 0);
  for (;;) {
    const c = casco([...escolhidos.values()]);
    let [pior, m]: [P3 | null, number] = [null, erro];
    for (const p of esquerda) {
      const d = ateCasco(c, p);
      if (d > m) [pior, m] = [p, d];
    }
    const antes = escolhidos.size;
    if (!pior || antes >= limite) return c;
    pegar(pior);
    if (escolhidos.size === antes) return c;
  }
}
