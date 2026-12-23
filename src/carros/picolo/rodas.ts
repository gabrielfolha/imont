/** Rodas de fábrica do Pícolo: aro 15 de liga com cinco raios duplos. */
import type { BufferGeometry } from 'three';
import { Malha } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { construirAro, construirMiolo, construirRaio, raioAro } from '../rodas/pneu';
import type { MedidaRoda, Raio } from '../rodas/pneu';

/** Cinco pares de raios retos e paralelos, com um rasgo entre os dois de cada par. */
const ligaCincoDuplos: DesenhoRoda = {
  id: 'liga-cinco-duplos',
  nome: 'Liga cinco raios duplos',
  aro: (r) => (r < 0.29 ? 14 : r < 0.32 ? 15 : r < 0.34 ? 16 : 17),
  construir(m: Malha, med: MedidaRoda) {
    const w = med.largura / 2;
    construirAro(m, med, T.liga, T.ligaSombra, med.aro * 0.7);
    const A = med.aro - 0.007;
    const n = 5;
    // os dois raios do par correm paralelos: o giro cai com o raio
    const meia = 0.112 * med.aro;
    for (let i = 0; i < n; i++)
      for (const l of [-1, 1]) {
        const s = (f: number, frente: number, x: number, e: number, k = 1): Raio => ({ r: A * f, frente: frente * med.aro, fundo: frente * med.aro * 1.25, x: w * x, e, giro: l * Math.asin(Math.min(0.9, (meia * k) / (A * f))) });
        construirRaio(m, (i / n) * Math.PI * 2, [s(0.22, 0.078, 0.6, 0.034), s(0.4, 0.074, 0.63, 0.034), s(0.62, 0.074, 0.665, 0.031), s(0.82, 0.08, 0.69, 0.026, 1.06), s(0.94, 0.098, 0.705, 0.02, 1.16), s(1.0, 0.125, 0.71, 0.013, 1.25)], T.liga, T.ligaSombra, 0.0035);
      }
    construirMiolo(m, w * 0.6, 0.33 * med.aro, 4, T.liga, T.ligaSombra);
  },
};

export const rodasNovas: readonly DesenhoRoda[] = [ligaCincoDuplos];

/** A mesma roda para carro parado: pneu em poucas voltas e raios só com a face e os lados. */
export function geometriaRodaParada(raio: number, largura: number): BufferGeometry {
  const m = new Malha('paleta', TOTAL_TINTAS);
  const A = raioAro(ligaCincoDuplos.aro(raio), raio);
  const w = largura / 2;
  const h = raio - A;
  m.tinta(T.pneuLateral);
  m.torno([[A, w * 0.74], [A + h * 0.5, w], [raio - h * 0.12, w * 0.92]], 20, { limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.pneu);
  m.torno([[raio - h * 0.12, w * 0.92], [raio, w * 0.7], [raio, -w * 0.78], [A, -w * 0.94]], 20, { limiar: 40 });
  m.tinta(T.liga, 0.95);
  m.torno([[A + 0.003, w * 0.76], [A - 0.008, w * 0.6]], 20, { limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.ligaSombra, 0.35);
  m.torno([[A - 0.008, w * 0.6], [A - 0.012, -w * 0.05]], 14, { limiar: 60, fora: 'dentro' });
  m.tinta(T.acoPreto, 0.35);
  m.torno([[A - 0.012, -w * 0.05], [0.0001, -w * 0.05]], 14, { limiar: 60, fora: [1, 0, 0] });
  m.torno([[A, -w * 0.9], [0.0001, -w * 0.8]], 10, { fora: [-1, 0, 0] });
  for (let i = 0; i < 5; i++)
    for (const l of [-1, 1]) {
      // do cubo ao aro: distância, afastamento do meio do par, meia largura e altura da face
      const c = (i / 5) * Math.PI * 2;
      const q = [[0.2, 0.1, 0.075, 0.6], [0.7, 0.112, 0.074, 0.67], [1, 0.14, 0.11, 0.71]].map(([r, f, e, x]) =>
        [-1, 1].map((k): P3 => {
          const [d, t] = [r! * (A - 0.007), (l * f! + k * e!) * A];
          return [w * x!, d * Math.sin(c) + t * Math.cos(c), d * Math.cos(c) - t * Math.sin(c)];
        }),
      );
      m.tinta(T.liga, 1);
      m.grade(q, { fora: [1, 0, 0], limiar: 60 });
      m.tinta(T.ligaSombra, 0.6);
      for (const k of [0, 1]) m.grade(q.map((s) => [s[k]!, [s[k]![0] - 0.03, s[k]![1], s[k]![2]] as P3]), { fora: [0, (k * 2 - 1) * Math.cos(c), (1 - k * 2) * Math.sin(c)], limiar: 60 });
    }
  m.tinta(T.liga, 1);
  m.torno([[A * 0.34, w * 0.5], [A * 0.32, w * 0.61], [0.0001, w * 0.63]], 12, { limiar: 45, fora: [1, 0, 0] });
  m.tinta(T.ligaSombra, 0.9);
  m.torno([[0.027, w * 0.62], [0.024, w * 0.62 + 0.004], [0.0001, w * 0.62 + 0.004]], 10, { limiar: 45, fora: [1, 0, 0] });
  return m.geometria();
}
