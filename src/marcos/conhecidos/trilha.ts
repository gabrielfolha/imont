import { type Acabamento, acabamento } from '../../cenario/camadas';
import type { P3 } from '../../cenario/malha';
import type { Ponto } from '../tipos';
import { forrar } from './chaos';
import type { Obrado } from './marco';

const CAL = acabamento('concreto', '#e9e6dc', { sujeira: 0.35 });

/** Curva que passa pelos pontos dados, com um ponto a cada `passo` metros. */
export function curva(p: readonly Ponto[], passo = 4): Ponto[] {
  const saida: Ponto[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)]!, p[i]!, p[i + 1]!, p[Math.min(p.length - 1, i + 2)]!];
    const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / passo));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = (e: 0 | 1) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3);
      saida.push([f(0), f(1)]);
    }
  }
  return [...saida, p[p.length - 1]!];
}

/** A linha afastada `d` metros para a direita de quem anda nela (x para a frente, z para o lado). */
export function aoLado(eixo: readonly Ponto[], d: number): Ponto[] {
  return eixo.map((p, i) => {
    const [a, b] = [eixo[Math.max(0, i - 1)]!, eixo[Math.min(eixo.length - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
  });
}

/** Contorno de um caminho de meia largura `meia`. */
export const faixaDe = (eixo: readonly Ponto[], meia: number): Ponto[] => [...aoLado(eixo, meia), ...aoLado(eixo, -meia).reverse()];

/** Caminho pavimentado que acompanha o terreno; `borda` põe a beirada branca dos dois lados. */
export function trilha(o: Obrado, eixo: readonly Ponto[], meia: number, a: Acabamento, borda = 0): void {
  const { m, chao } = o;
  const [d, e] = [aoLado(eixo, meia), aoLado(eixo, -meia)];
  // aos pedaços: um contorno comprido e torto demais confunde o recorte
  for (let i = 0; i < eixo.length - 1; i += 2) forrar(o, [...d.slice(i, i + 3), ...e.slice(i, i + 3).reverse()], a, 0.07, 8);
  if (!borda || m.simples) return;
  m.com({ classe: 'chao', solo: -99 }, () => {
    for (const s of [-1, 1]) {
      const [p, q] = [aoLado(eixo, s * (meia - borda)), s > 0 ? d : e];
      const no = ([x, z]: Ponto): P3 => [x, chao(x, z) + 0.09, z];
      for (let i = 0; i < eixo.length - 1; i++) {
        const f = [no(q[i]!), no(q[i + 1]!), no(p[i + 1]!), no(p[i]!)];
        m.face(s > 0 ? f : f.reverse(), CAL);
      }
    }
  });
}
