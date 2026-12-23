import { ShapeUtils, Vector2 } from 'three';
import { type Acabamento, acabamento } from '../../cenario/camadas';
import type { Malha, P3 } from '../../cenario/malha';
import type { Ponto } from '../tipos';
import type { Chao, Obrado } from './marco';

type Pol = readonly Ponto[];

const area = (p: Pol) => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * a[1], 0) / 2;

/** Parte de `pol` (qualquer forma) dentro da célula convexa. */
export function aparar(pol: Pol, celula: Pol): Ponto[] {
  const s = Math.sign(area(celula)) || 1;
  let q: Ponto[] = [...pol];
  for (let i = 0; i < celula.length && q.length; i++) {
    const [a, b] = [celula[i]!, celula[(i + 1) % celula.length]!];
    const lado = (p: Ponto) => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const novo: Ponto[] = [];
    q.forEach((p, k) => {
      const n = q[(k + 1) % q.length]!;
      const [fp, fn] = [lado(p), lado(n)];
      if (fp >= 0) novo.push(p);
      if (fp * fn < 0) { const t = fp / (fp - fn); novo.push([p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t]); }
    });
    q = novo;
  }
  return q;
}

/** Cobre com um acabamento o que a célula tem do polígono, na altura do chão mais `alto`. */
function deitar(m: Malha, pol: Pol, chao: Chao, a: Acabamento, alto: number): void {
  if (pol.length < 3 || Math.abs(area(pol)) < 0.01) return;
  const v = pol.map(([x, z]) => new Vector2(x, z));
  for (const [i, j, k] of ShapeUtils.triangulateShape(v, []) as [number, number, number][]) {
    const t = [pol[i]!, pol[j]!, pol[k]!].map(([x, z]): P3 => [x, chao(x, z) + alto, z]);
    const cima = (t[1]![2] - t[0]![2]) * (t[2]![0] - t[0]![0]) - (t[1]![0] - t[0]![0]) * (t[2]![2] - t[0]![2]);
    if (Math.abs(cima) < 1e-5) continue;
    m.face(cima > 0 ? t : t.reverse(), a);
  }
}

const caixaDe = (p: Pol) => [Math.min(...p.map((a) => a[0])), Math.max(...p.map((a) => a[0])), Math.min(...p.map((a) => a[1])), Math.max(...p.map((a) => a[1]))] as const;

/** Lado do quadradinho do terreno da cidade, cortado ao meio na mesma diagonal daqui. */
const GRADE = 2;

/**
 * Piso num polígono qualquer, em pedaços de `lado` metros que acompanham o terreno. Na beira, onde o terreno da cidade
 * ainda aparece, o pedaço se parte até casar com os triângulos dele: senão a terra passa por cima do piso.
 */
export function forrar(o: Obrado, pol: Pol, a: Acabamento, alto: number, lado = 8): void {
  const [x0, x1, z0, z1] = caixaDe(pol);
  const naBeira = (x: number, z: number, l: number): boolean => {
    for (let i = 0; i <= l; i += GRADE) for (let j = 0; j <= l; j += GRADE) if (o.terra!(x + i, z + j)) return true;
    return false;
  };
  const cobrir = (x: number, z: number, l: number): void => {
    const p = aparar(pol, [[x, z], [x + l, z], [x + l, z + l], [x, z + l]]);
    if (p.length < 3) return;
    if (o.m.simples || !o.terra || !naBeira(x, z, l)) return deitar(o.m, p, o.chao, a, alto);
    if (l > GRADE) {
      const q = l / 2;
      for (const [i, j] of [[0, 0], [q, 0], [0, q], [q, q]] as const) cobrir(x + i, z + j, q);
      return;
    }
    deitar(o.m, aparar(pol, [[x, z], [x + l, z], [x, z + l]]), o.chao, a, alto);
    deitar(o.m, aparar(pol, [[x + l, z], [x + l, z + l], [x, z + l]]), o.chao, a, alto);
  };
  o.m.com({ classe: 'chao', solo: -99 }, () => {
    for (let x = Math.floor(x0 / lado) * lado; x < x1; x += lado) for (let z = Math.floor(z0 / lado) * lado; z < z1; z += lado) cobrir(x, z, lado);
  });
}

export interface Anel {
  r0: number;
  r1: number;
  a: Acabamento;
}

/** Calçamento em anéis com centro em `c`, do menor para o maior, recortado pelo polígono. */
export function forrarAneis(o: Obrado, pol: Pol, c: Ponto, aneis: readonly Anel[], alto: number): void {
  // sempre dobrando, para a beira de dentro cair em cima da corda do anel de antes
  const lados = (r: number) => (o.m.simples ? 0.5 : 1) * (r < 6 ? 16 : r < 24 ? 32 : 64);
  o.m.com({ classe: 'chao', solo: -99 }, () => {
    let antes = 0;
    for (const { r0, r1, a } of aneis) {
      const n = lados(r1);
      const corda = (Math.PI * 2) / (antes || n);
      for (let i = 0; i < n; i++) {
        const [t0, t1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
        const p = (r: number, t: number): Ponto => {
          const k = r === r0 ? (r * Math.cos(corda / 2)) / Math.cos((t % corda) - corda / 2) : r;
          return [c[0] + Math.cos(t) * k, c[1] + Math.sin(t) * k];
        };
        deitar(o.m, aparar(pol, r0 < 0.01 ? [p(r1, t0), p(r1, t1), c] : [p(r0, t0), p(r1, t0), p(r1, t1), p(r0, t1)]), o.chao, a, alto);
      }
      antes = n;
    }
  });
}

/** A grama das praças é aparada e molhada: um pouco mais verde do que a do mato. */
export const GRAMA = acabamento('grama', '#cfe6b8');
const GUIA = acabamento('concreto', '#cfccc2', { sujeira: 0.4 });

/** Canteiro de grama com a guia em volta. */
export function canteiro(o: Obrado, pol: Pol, guia = 0.12, a: Acabamento = GRAMA): void {
  forrar(o, pol, a, guia * 0.75);
  if (!guia) return;
  const p = area(pol) > 0 ? [...pol].reverse() : pol;
  p.forEach((q, i) => {
    const s = p[(i + 1) % p.length]!;
    const l = Math.hypot(s[0] - q[0], s[1] - q[1]);
    if (l < 0.05) return;
    const n = Math.max(1, Math.ceil(l / 9));
    for (let k = 0; k < n; k++) {
      const no = (t: number): Ponto => [q[0] + (s[0] - q[0]) * t, q[1] + (s[1] - q[1]) * t];
      const [u, v] = [no(k / n), no((k + 1) / n)];
      const [yu, yv] = [o.chao(u[0], u[1]), o.chao(v[0], v[1])];
      o.m.com({ classe: 'chao', solo: -99 }, () => o.m.entre(u, v, (c) => {
        o.m.face([[0, yu - 0.1, 0.06], [c, yv - 0.1, 0.06], [c, yv + guia, 0.06], [0, yu + guia, 0.06]], GUIA);
        o.m.face([[0, yu + guia, 0.06], [c, yv + guia, 0.06], [c, yv + guia, -0.06], [0, yu + guia, -0.06]], GUIA);
      }));
    }
  });
}

/** Chapa grossa recortada em pé: letra, brasão, placa. Contorno em x e y, anti-horário. */
export function extrudar(m: Malha, contorno: Pol, furos: readonly Pol[], z0: number, z1: number, a: Acabamento, borda = a): void {
  const v = (p: Pol) => p.map(([x, y]) => new Vector2(x, y));
  const todos = [contorno, ...furos].flat();
  for (const [i, j, k] of ShapeUtils.triangulateShape(v(contorno), furos.map(v)) as [number, number, number][]) {
    let t = [todos[i]!, todos[j]!, todos[k]!];
    if (area(t) < 0) t = t.reverse();
    m.face(t.map(([x, y]): P3 => [x, y, z1]), a);
    m.face([...t].reverse().map(([x, y]): P3 => [x, y, z0]), a);
  }
  const laterais = (p: Pol, fora: boolean) => p.forEach((q, i) => {
    const s = p[(i + 1) % p.length]!;
    const f: P3[] = [[q[0], q[1], z1], [q[0], q[1], z0], [s[0], s[1], z0], [s[0], s[1], z1]];
    m.face(fora ? f : f.reverse(), borda);
  });
  laterais(area(contorno) > 0 ? contorno : [...contorno].reverse(), true);
  for (const f of furos) laterais(area(f) > 0 ? f : [...f].reverse(), false);
}

/** Letras de bloco, com altura 1. */
const P_FURO: Pol = [[0.22, 0.56], [0.44, 0.56], [0.44, 0.82], [0.22, 0.82]];
const LETRAS: Record<string, readonly [Pol, readonly Pol[]]> = {
  P: [[[0, 0], [0.22, 0], [0.22, 0.38], [0.5, 0.38], [0.66, 0.5], [0.66, 0.88], [0.5, 1], [0, 1]], [P_FURO]],
  A: [[[0, 0], [0.22, 0], [0.28, 0.2], [0.48, 0.2], [0.54, 0], [0.76, 0], [0.51, 1], [0.25, 1]], [[[0.33, 0.38], [0.43, 0.38], [0.38, 0.72]]]],
  T: [[[0.24, 0], [0.46, 0], [0.46, 0.8], [0.7, 0.8], [0.7, 1], [0, 1], [0, 0.8], [0.24, 0.8]], []],
  O: [[[0.16, 0], [0.54, 0], [0.7, 0.16], [0.7, 0.84], [0.54, 1], [0.16, 1], [0, 0.84], [0, 0.16]], [[[0.22, 0.2], [0.48, 0.2], [0.48, 0.8], [0.22, 0.8]]]],
  B: [[[0, 0], [0.5, 0], [0.66, 0.14], [0.66, 0.42], [0.56, 0.52], [0.64, 0.62], [0.64, 0.86], [0.5, 1], [0, 1]], [[[0.22, 0.18], [0.44, 0.18], [0.44, 0.42], [0.22, 0.42]], [[0.22, 0.6], [0.42, 0.6], [0.42, 0.82], [0.22, 0.82]]]],
  R: [[[0, 0], [0.22, 0], [0.22, 0.36], [0.32, 0.36], [0.46, 0], [0.7, 0], [0.54, 0.4], [0.66, 0.5], [0.66, 0.88], [0.5, 1], [0, 1]], [P_FURO]],
  N: [[[0, 0], [0.2, 0], [0.2, 0.62], [0.48, 0], [0.7, 0], [0.7, 1], [0.5, 1], [0.5, 0.4], [0.22, 1], [0, 1]], []],
  C: [[[0.16, 0], [0.54, 0], [0.7, 0.16], [0.7, 0.34], [0.48, 0.34], [0.48, 0.2], [0.22, 0.2], [0.22, 0.8], [0.48, 0.8], [0.48, 0.66], [0.7, 0.66], [0.7, 0.84], [0.54, 1], [0.16, 1], [0, 0.84], [0, 0.16]], []],
};

/** Palavra em letra de bloco, em pé, começando em x. Devolve onde termina. */
export function palavra(m: Malha, texto: string, x: number, y: number, h: number, z0: number, z1: number, a: Acabamento, borda = a): number {
  for (const c of texto) {
    const l = LETRAS[c];
    if (!l) throw new Error(`letra de bloco sem desenho: ${c}`);
    const por = (p: Pol): Pol => p.map(([u, v]): Ponto => [x + u * h, y + v * h]);
    extrudar(m, por(l[0]), l[1].map(por), z0, z1, a, borda);
    x += (Math.max(...l[0].map((p) => p[0])) + 0.12) * h;
  }
  return x - 0.12 * h;
}
