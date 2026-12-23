/** Peças de cabine que servem em qualquer carro: almofadas, difusores e volantes. */
import { Matrix4 } from 'three';
import { faixa, limitar, misturar3, retArredondado, soma, suave } from './malha';
import type { Malha, P3 } from './malha';
import { T } from './materiais';

export interface SecaoAlmofada {
  c: P3;
  /** Direção da face que encosta na pessoa. */
  frente: P3;
  l: number;
  e: number;
  /** Altura das abas laterais. */
  aba: number;
}

export interface Pano {
  lado: number;
  miolo: number;
  listra: number;
}

/** Almofada em loft: laterais lisas e miolo em gomos, levemente estufado. */
export function almofada(m: Malha, secoes: SecaoAlmofada[], miolo: number, gomos: number, ao: number, pano: Pano, voltas = secoes[1]!.l < 0.3 ? 14 : 20) {
  const n = m.leve ? 12 : voltas;
  if (m.leve) gomos = Math.min(gomos, 3);
  const forma = (s: SecaoAlmofada): P3[] =>
    faixa(0, 1, n).slice(0, n).map((k) => {
      const a = k * 2 * Math.PI;
      const pot = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
      const x = (s.l / 2) * pot(Math.cos(a), 0.45);
      let d = (s.e / 2) * pot(Math.sin(a), 0.55);
      if (Math.sin(a) > 0.05) d += s.aba * suave((Math.abs(x) / (s.l / 2) - miolo * 0.95) / (0.9 - miolo * 0.95)) * suave(Math.sin(a) * 2);
      return soma([s.c[0] + x, s.c[1], s.c[2]], s.frente, d);
    });
  m.tinta(pano.lado, ao);
  m.loft(secoes.map(forma), 70);
  const lado = faixa(-1, 1, gomos);
  for (let k = 0; k < gomos; k++) {
    m.tinta(k % 2 ? pano.listra : pano.miolo, ao);
    const xs = [lado[k]!, (lado[k]! + lado[k + 1]!) / 2, lado[k + 1]!];
    m.grade(
      secoes.map((s, i) => {
        const some = i === 0 || i === secoes.length - 1 ? -0.012 : 0.0035;
        return xs.map((x, j): P3 => soma([s.c[0] + (x * miolo * s.l) / 2, s.c[1], s.c[2]], s.frente, s.e / 2 + some + (j === 1 ? 0.004 : 0)));
      }),
      { fora: secoes[1]!.frente, limiar: 60 },
    );
  }
}

/** Saída de ar virada para trás, com aletas. */
export function difusor(m: Malha, c: P3, l: number, a: number, giroX = 0) {
  m.com(new Matrix4().makeRotationY(Math.PI).multiply(new Matrix4().makeRotationX(giroX)).setPosition(c[0], c[1], c[2]), () => {
    m.tinta(T.plastico, 0.7);
    const r = (k: number, z: number): P3[] => retArredondado(l * k, a * k, 0.007, 2).map(([x, y]) => [x, y, z]);
    m.grade([r(1, -0.006), r(1, 0.005), r(0.9, 0.006), r(0.88, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.vazio, 0.1);
    m.tampa(r(0.88, -0.012), [0, 0, 1]);
    m.tinta(T.plastico, 0.7);
    for (let i = 0; i < 4; i++) {
      const y = a * (-0.3 + i * 0.2);
      const x = l * 0.44;
      m.grade([-x, x].map((q): P3[] => [[q, y + 0.004, -0.007], [q, y + 0.001, 0.004], [q, y - 0.0014, 0.004], [q, y - 0.001, -0.007]]), { fora: [0, 0.3, 1], limiar: 40 });
    }
  });
}

/** Fecha um contorno quase plano ligando o lado de cima ao de baixo, sem estufar os cantos côncavos. */
export function preencher(m: Malha, c: readonly P3[], n: P3) {
  const xs = [...new Set(c.map((p) => Math.round(p[0] * 1e5)))].sort((a, b) => a - b).map((x) => x / 1e5);
  const corte = (x: number, cima: boolean): P3 => {
    let melhor: P3 | null = null;
    for (let i = 0; i < c.length; i++) {
      const a = c[i]!;
      const b = c[(i + 1) % c.length]!;
      const x0 = Math.min(a[0], b[0]);
      const x1 = Math.max(a[0], b[0]);
      if (x < x0 - 2e-5 || x > x1 + 2e-5) continue;
      for (const q of x1 - x0 < 2e-5 ? [a, b] : [misturar3(a, b, limitar((x - a[0]) / (b[0] - a[0])))])
        if (!melhor || (cima ? q[1] > melhor[1] : q[1] < melhor[1])) melhor = q;
    }
    return melhor!;
  };
  m.grade(xs.map((x) => [corte(x, true), corte(x, false)]), { fora: n, limiar: 80 });
}
