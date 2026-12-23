/** Rodas de fábrica do Pícolo: aro 15 de liga com cinco raios duplos. */
import type { Malha } from '../comum/malha';
import { T } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { construirAro, construirMiolo, construirRaio } from '../rodas/pneu';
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
