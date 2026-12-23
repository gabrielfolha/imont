/** Roda de fábrica do Cerrado: aço pintado de branco, dez janelas arredondadas perto da aba e porcas à mostra. */
import type { BufferGeometry } from 'three';
import { Malha, Perfil, faixa } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { macio } from '../comum/lataria';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { construirAro, raioAro } from '../rodas/pneu';

const JANELAS = 10;
/** Medidas para um aro de 22 cm de raio; as outras saem por escala. */
const PADRAO = 0.22;
const altura = new Perfil([[0, 0.054, 0], [0.066, 0.054, 0.006], [0.082, 0.066, 0.008], [0.122, 0.0715, 0.012], [0.2, 0.058, 0.01], [0.2145, 0.043, 0]]);

const acoDezJanelas: DesenhoRoda = {
  id: 'aco-dez-janelas',
  nome: 'Aço branco de dez janelas',
  aro: (r) => (r < 0.3 ? 14 : r < 0.33 ? 16 : 17),
  construir(m, med) {
    const k = med.aro / PADRAO;
    const w = med.largura / 2;
    construirAro(m, med, T.brancoFosco, T.acoPreto, med.aro * 0.66);
    const x = (r: number) => (altura.em(r) - 0.054) * k + w * 0.54;
    const R0 = 0.15;
    const prato: Mapa = { sinal: 1, p: (u, r): P3 => [x(r), r * k * Math.sin(u / R0), r * k * Math.cos(u / R0)] };
    const meio = (Math.PI / JANELAS) * R0;
    m.tinta(T.brancoFosco);
    for (let i = 0; i < JANELAS; i++) {
      const c = 2 * i * meio;
      const janela = macio(([[-0.44, 0.143], [0.44, 0.143], [0.62, 0.193], [-0.62, 0.193]] as P2[]).map(([f, r]) => [c + f * meio, r, 0.0135]), m.leve ? 1 : 3);
      const us = [-1, -0.5, 0, 0.5, 1].map((f) => c + f * meio);
      m.painel(prato, [...us.map((u): P2 => [u, 0.124]), ...[...us].reverse().map((u): P2 => [u, 0.2135])], { us: us.slice(1, 4), vs: m.leve ? [] : [0.2], furos: [janela], borda: null });
      m.beirada(prato, janela, [[0, 0], [0.0028, 0.0025], [0.0036, 0.014]], { paraDentro: true });
    }
    m.torno([0.034, 0.063, 0.073, 0.084, 0.124].map((r): P2 => [r * k, x(r)]), 4 * JANELAS, { limiar: 60, fora: [1, 0, 0] });
    // cinco porcas e a tampinha preta
    const anel = (cy: number, cz: number, r: number, dx: number, n: number): P3[] => faixa(0, 1, n).slice(0, n).map((q) => [x(0) + dx, cy + r * Math.sin(q * 6.28318), cz + r * Math.cos(q * 6.28318)]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const [cy, cz] = [0.054 * k * Math.sin(a), 0.054 * k * Math.cos(a)];
      m.tinta(T.vazio, 0.3);
      m.tampa(anel(cy, cz, 0.0125, 0.0005, 10), [1, 0, 0]);
      m.tinta(T.cromado, 0.8);
      m.grade([anel(cy, cz, 0.0098, 0, 6), anel(cy, cz, 0.0094, 0.013, 6), anel(cy, cz, 0.006, 0.0165, 6)], { fechaJ: true, limiar: 30, fora: 'eixo' });
      m.tampa(anel(cy, cz, 0.006, 0.0165, 6), [1, 0, 0]);
    }
    m.tinta(T.plastico);
    const p = x(0);
    m.torno([[0.036 * k, p - 0.002], [0.0345 * k, p + 0.012], [0.03 * k, p + 0.0155], [0.0001, p + 0.017]], 16, { limiar: 45, fora: [1, 0, 0] });
    m.tinta(T.cromado);
    m.torno([[0.021 * k, p + 0.0155], [0.019 * k, p + 0.0182], [0.0168 * k, p + 0.0158]], 14, { limiar: 45, fora: [1, 0, 0] });
  },
};

/** Entram no catálogo de rodas quando o carro for para a garagem. */
export const rodasNovas: readonly DesenhoRoda[] = [acoDezJanelas];

/** A mesma roda para carro parado: pneu e prato em poucas voltas, janelas só pintadas. */
export function geometriaRodaParada(raio: number, largura: number): BufferGeometry {
  const m = new Malha('paleta', TOTAL_TINTAS);
  const A = raioAro(acoDezJanelas.aro(raio), raio);
  const w = largura / 2;
  const h = raio - A;
  m.tinta(T.pneu);
  m.torno([[A, w * 0.76], [A + h * 0.5, w], [raio - h * 0.12, w * 0.92], [raio, w * 0.7], [raio, -w * 0.7], [raio - h * 0.12, -w * 0.92], [A + h * 0.5, -w], [A, -w * 0.8]], 20, { limiar: 40 });
  const k = A / PADRAO;
  const x = (r: number) => (altura.em(r) - 0.054) * k + w * 0.54;
  m.tinta(T.brancoFosco);
  m.torno([[A + 0.004, w * 0.76], [A - 0.006, w * 0.74], ...[0.2, 0.122, 0.08, 0.066].map((r): P2 => [r * k, x(r)]), [0.0001, x(0)]], 20, { limiar: 50, fora: [1, 0, 0] });
  m.tinta(T.vazio, 0.3);
  m.torno([[A, -w * 0.7], [0.0001, -w * 0.6]], 10, { fora: [-1, 0, 0] });
  for (let i = 0; i < JANELAS; i++) {
    const c = (i / JANELAS) * Math.PI * 2;
    const P = (f: number, r: number): P3 => [x(r) + 0.0022, r * k * Math.sin(c + (f * Math.PI) / JANELAS), r * k * Math.cos(c + (f * Math.PI) / JANELAS)];
    m.tampa([P(-0.28, 0.143), P(0.28, 0.143), P(0.44, 0.156), P(0.56, 0.18), P(0.42, 0.193), P(-0.42, 0.193), P(-0.56, 0.18), P(-0.44, 0.156)], [1, 0, 0]);
  }
  m.tinta(T.plastico);
  m.torno([[0.034 * k, x(0)], [0.03 * k, x(0) + 0.015], [0.0001, x(0) + 0.016]], 10, { limiar: 45, fora: [1, 0, 0] });
  return m.geometria();
}
