import type { Acabamento } from '../camadas';
import type { Malha } from '../malha';
import { vidro } from './aberturas';

export type Ponto = readonly [x: number, z: number];

/** Buraco numa parede: porta, janela ou vão de garagem. Alturas do mapa, x a partir da ponta esquerda. */
export interface Vao {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Quanto a peça fica para dentro da face da parede. */
  recuo: number;
  desenhar?(m: Malha, v: Vao): void;
}

const EPS = 0.004;

/** Parede de `x0` a `x1` com buracos de verdade. Debaixo de cada janela a sujeira recomeça a escorrer do peitoril. */
export function parede(m: Malha, x0: number, x1: number, y0: number, y1: number, vaos: readonly Vao[], a: Acabamento, topo = y1): void {
  const dentro = vaos.filter((v) => v.x0 > x0 - EPS && v.x1 < x1 + EPS && v.y1 <= y1 + EPS);
  if (m.simples) {
    // de longe basta a parede inteira com o vidro colado nela
    m.placa(x0, x1, y0, y1, 0, a, { topo });
    for (const v of dentro) vidro(m, v.x0, v.x1, v.y0, v.y1, 0.03, () => 0.5, 0.4);
    return;
  }
  const linhas = (de: number, ate: number, meio: number[]) => [de, ...[...new Set(meio)].filter((v) => v > de + EPS && v < ate - EPS).sort((p, q) => p - q), ate];
  const xs = linhas(x0, x1, dentro.flatMap((v) => [v.x0, v.x1]));
  const ys = linhas(y0, y1, dentro.flatMap((v) => [v.y0, v.y1]));
  for (let i = 0; i + 1 < xs.length; i++) {
    const [a0, a1] = [xs[i]!, xs[i + 1]!];
    const nesta = dentro.filter((v) => v.x0 < a1 - EPS && v.x1 > a0 + EPS);
    for (let j = 0; j + 1 < ys.length; j++) {
      const [b0, b1] = [ys[j]!, ys[j + 1]!];
      if (nesta.some((v) => v.y0 < b1 - EPS && v.y1 > b0 + EPS)) continue;
      const acima = nesta.filter((v) => v.y0 >= b1 - EPS).reduce((y, v) => Math.min(y, v.y0), topo);
      m.placa(a0, a1, b0, b1, 0, a, { topo: acima });
    }
  }
  for (const v of dentro) {
    const f = -v.recuo;
    m.abertura('vao', v.x0, v.x1, v.y0, v.y1, v.recuo);
    m.com({ luz: m.luz * 0.8 }, () => {
      m.face([[v.x0, v.y0, 0], [v.x0, v.y0, f], [v.x0, v.y1, f], [v.x0, v.y1, 0]], a, { topo: v.y1 });
      m.face([[v.x1, v.y0, f], [v.x1, v.y0, 0], [v.x1, v.y1, 0], [v.x1, v.y1, f]], a, { topo: v.y1 });
      m.piso(v.x0, v.x1, v.y1, f, 0, a, true);
      if (v.y0 > y0 + EPS) m.piso(v.x0, v.x1, v.y0, f, 0, a);
    });
    v.desenhar?.(m, v);
  }
}

/**
 * A mesma parede com os mesmos vãos fundos, para o alto do prédio: cada tira entre janelas é uma face só, e o que só se veria
 * de cima fica de fora. As tiras não casam vértice com vértice, por isso vai um forro atrás do vidro: sem ele piscaria o céu na emenda.
 */
export function paredeDoAlto(m: Malha, x0: number, x1: number, y0: number, y1: number, vaos: readonly Vao[], a: Acabamento, topo = y1): void {
  const xs = [x0, ...[...new Set(vaos.flatMap((v) => [v.x0, v.x1]))].filter((x) => x > x0 + EPS && x < x1 - EPS).sort((p, q) => p - q), x1];
  m.placa(x0 + 0.02, x1 - 0.02, y0, y1, -Math.max(0, ...vaos.map((v) => v.recuo)) - 0.03, a, { topo });
  for (let i = 0; i + 1 < xs.length; i++) {
    const [a0, a1] = [xs[i]!, xs[i + 1]!];
    const nesta = vaos.filter((v) => v.x0 < a1 - EPS && v.x1 > a0 + EPS).sort((p, q) => p.y0 - q.y0);
    let de = y0;
    for (const v of nesta) {
      if (v.y0 > de + EPS) m.placa(a0, a1, de, v.y0, 0, a, { topo: v.y0 });
      de = Math.max(de, v.y1);
    }
    if (de < y1 - EPS) m.placa(a0, a1, de, y1, 0, a, { topo });
  }
  for (const v of vaos) {
    const f = -v.recuo;
    m.abertura('vao', v.x0, v.x1, v.y0, v.y1, v.recuo);
    m.com({ luz: m.luz * 0.8 }, () => {
      m.face([[v.x0, v.y0, 0], [v.x0, v.y0, f], [v.x0, v.y1, f], [v.x0, v.y1, 0]], a, { topo: v.y1 });
      m.face([[v.x1, v.y0, f], [v.x1, v.y0, 0], [v.x1, v.y1, 0], [v.x1, v.y1, f]], a, { topo: v.y1 });
      m.piso(v.x0, v.x1, v.y1, f, 0, a, true);
    });
    v.desenhar?.(m, v);
  }
}

const area = (c: readonly Ponto[]) => c.reduce((s, p, i) => s + p[0] * c[(i + 1) % c.length]![1] - c[(i + 1) % c.length]![0] * p[1], 0) / 2;

/** Contorno na ordem em que as paredes são vistas de fora, da esquerda para a direita, sem pontos repetidos nem alinhados. */
export function arrumar(contorno: readonly Ponto[]): Ponto[] {
  const longe = contorno.filter((p, i) => {
    const q = contorno[(i + 1) % contorno.length]!;
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05;
  });
  const limpo = longe.filter((p, i) => {
    const [a, b] = [longe[(i + longe.length - 1) % longe.length]!, longe[(i + 1) % longe.length]!];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 0.01;
  });
  return area(limpo) > 0 ? limpo.reverse() : limpo;
}

/** O lado `a`-`b` está em cima do lado `p`-`q`, em qualquer sentido. */
function colinear(p: Ponto, q: Ponto, a: Ponto, b: Ponto): boolean {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [a, b].every(([x, z]) => {
    const [dx, dz] = [x - p[0], z - p[1]];
    const s = (dx * (q[0] - p[0]) + dz * (q[1] - p[1])) / l;
    return Math.abs(dz * (q[0] - p[0]) - dx * (q[1] - p[1])) / l < 0.03 && s > -0.1 && s < l + 0.1;
  });
}

/** Onde foram parar, no contorno já arrumado, os lados `quais` do contorno solto. */
export const ladosEm = (solto: readonly Ponto[], quais: readonly number[], contorno: readonly Ponto[]): Set<number> =>
  new Set(quais.length ? contorno.flatMap((a, i) => (quais.some((k) => colinear(solto[k]!, solto[(k + 1) % solto.length]!, a, contorno[(i + 1) % contorno.length]!)) ? [i] : [])) : []);

export const areaDe = (c: readonly Ponto[]): number => Math.abs(area(c));

/** Todas as quinas para fora? Só assim o telhado de água em cada lado fecha sozinho. */
export function convexo(c: readonly Ponto[]): boolean {
  return c.every((p, i) => {
    const [q, s] = [c[(i + 1) % c.length]!, c[(i + 2) % c.length]!];
    return (q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0]) < 1e-6;
  });
}

/** Afasta cada lado do contorno em `d` metros para fora. Quina muito fechada não vira espinho. */
export function crescer(c: readonly Ponto[], d: number): Ponto[] {
  return c.map((p, i) => {
    const [a, b] = [c[(i + c.length - 1) % c.length]!, c[(i + 1) % c.length]!];
    const fora = (u: Ponto, v: Ponto): Ponto => {
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]);
      return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l];
    };
    const [n0, n1] = [fora(a, p), fora(p, b)];
    const k = d / Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [p[0] + (n0[0] + n1[0]) * k, p[1] + (n0[1] + n1[1]) * k];
  });
}

/** Levanta as paredes de um contorno. `vaosDe` recebe o lado e o comprimento dele e diz onde abrir. */
export function volume(m: Malha, contorno: readonly Ponto[], y0: number, y1: number, a: Acabamento | ((lado: number) => Acabamento), vaosDe: (lado: number, comprimento: number) => readonly Vao[] = () => [], topo = y1): void {
  contorno.forEach((p, i) => {
    m.entre(p, contorno[(i + 1) % contorno.length]!, (l) => parede(m, 0, l, y0, y1, vaosDe(i, l), typeof a === 'function' ? a(i) : a, topo));
  });
}

export const retangulo = (x0: number, x1: number, z0: number, z1: number): Ponto[] => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
