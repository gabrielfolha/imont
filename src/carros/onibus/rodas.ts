/** Roda de aço de 22,5 polegadas: disco com dez janelas, porcas e cubo. Na traseira ela é funda e dupla. */
import { Malha, faixa } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { raioAro } from '../rodas/pneu';
import type { MedidaRoda } from '../rodas/pneu';
import type { DesenhoRoda } from '../rodas';
import type { BufferGeometry } from 'three';

/** Distância entre os centros dos dois pneus de trás. */
export const VAO_DUPLO = 0.325;
export const RODA = 'aco-onibus';

function pneuLargo(m: Malha, { raio: R, largura: L, aro: A }: MedidaRoda, dx: number, simples: boolean) {
  const w = L / 2;
  const h = R - A;
  const n = m.leve ? 18 : 34;
  const flanco: P2[] = [[A - 0.002, w * 0.7], [A + h * 0.1, w * 0.86], [A + h * 0.38, w * 0.985], [A + h * 0.6, w], [A + h * 0.82, w * 0.95]];
  const ombro: P2[] = [[R - h * 0.07, w * 0.86], [R - 0.002, w * 0.77]];
  const sulco = (x: number): P2[] => [[R, x + 0.007], [R - 0.012, x], [R, x - 0.007]];
  const meia: P2[] = m.leve || simples ? [[R, w * 0.3]] : [...sulco(w * 0.5), ...sulco(w * 0.17)];
  const vira = (p: P2[]) => p.map(([r, x]): P2 => [r, -x]).reverse();
  const anda = (p: P2[]) => p.map(([r, x]): P2 => [r, x + dx]);
  m.tinta(T.pneuLateral, simples ? 0.5 : 1);
  m.torno(anda(flanco), n, { limiar: 45, fora: [1, 0, 0] });
  m.torno(anda(vira(flanco).filter((_, i) => i % 2 === 0)), n >> 1, { limiar: 45, fora: [-1, 0, 0] });
  m.tinta(T.pneu, simples ? 0.6 : 1);
  const l: P2[] = [flanco[4]!, ...ombro, ...meia];
  m.torno(anda([...l, ...vira(l)]), n, { limiar: 40 });
}

/** `face` é o X do disco; `fundo` diz se o cubo salta (traseira) ou se o disco é que salta (frente). */
function disco(m: Malha, { largura: L, aro: A }: MedidaRoda, dx: number, tras: boolean) {
  const w = L / 2;
  const leve = m.leve;
  const n = leve ? 20 : 34;
  const x = (k: number) => w * k + dx;
  m.tinta(T.liga, 0.95);
  m.torno([[A - 0.002, x(0.68)], [A + 0.012, x(0.74)], [A + 0.012, x(0.8)], [A - 0.004, x(0.8)], [A - 0.018, x(0.6)]], n, { limiar: 50, fora: [1, 0, 0] });
  m.tinta(T.ligaSombra, 0.6);
  const face = tras ? -0.42 : 0.42;
  m.torno([[A - 0.018, x(0.6)], [A - 0.03, x(face - 0.06)]], leve ? 14 : 28, { limiar: 60, fora: 'dentro' });
  // disco com janelas ovais
  const R0 = A - 0.03;
  const R1 = 0.165;
  const queda = tras ? -0.25 : 0.24;
  const em = (r: number, a: number, d = 0): P3 => [x(face + queda * Math.sin(Math.min(1, Math.max(0, (R0 - r) / (R0 - R1))) * 1.5708)) + d, r * Math.sin(a), r * Math.cos(a)];
  const passo = leve ? 20 : 30;
  m.tinta(T.liga, 0.95);
  m.grade([R0, 0.225, 0.195, R1, 0.09].map((r) => faixa(0, 1, passo).slice(0, passo).map((k) => em(r, k * 2 * Math.PI))), { fechaJ: true, limiar: 50, fora: [1, 0, 0] });
  const janelas = leve ? 8 : 10;
  m.tinta(T.vazio, 0.25);
  for (let i = 0; i < janelas; i++) {
    const a = ((i + 0.5) / janelas) * Math.PI * 2;
    const meio = (R0 + 0.2) / 2 + 0.002;
    const oval = faixa(0, 1, leve ? 6 : 10).slice(0, leve ? 6 : 10).map((k): P3 => em(meio + 0.017 * Math.sin(k * 6.28318), a + (0.034 * Math.cos(k * 6.28318)) / meio, 0.0022));
    m.tampa(oval, [1, 0, 0]);
  }
  // porcas em roda, com proteção, e cubo
  const xc = x(face + queda);
  if (!leve) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const c: P2 = [0.1425 * Math.sin(a), 0.1425 * Math.cos(a)];
      const anel = (r: number, d: number) => faixa(0, 1, 6).slice(0, 6).map((k): P3 => [xc + d, c[0] + r * Math.sin(k * 6.28318), c[1] + r * Math.cos(k * 6.28318)]);
      m.tinta(T.aco, 0.9);
      m.grade([anel(0.0165, 0), anel(0.0155, 0.022)], { fechaJ: true, limiar: 30, fora: 'eixo' });
      m.tampa(anel(0.0155, 0.022), [1, 0, 0]);
    }
  }
  const s = leve ? 12 : 24;
  m.tinta(tras ? T.ligaSombra : T.liga, 0.9);
  if (tras) m.torno([[0.108, xc], [0.104, xc + 0.09], [0.094, xc + 0.105], [0.05, xc + 0.108], [0.046, xc + 0.118], [0.0001, xc + 0.12]], s, { limiar: 40, fora: [1, 0, 0] });
  else m.torno([[0.102, xc], [0.098, xc + 0.03], [0.08, xc + 0.045], [0.074, xc + 0.052], [0.0001, xc + 0.058]], s, { limiar: 40, fora: [1, 0, 0] });
  // tambor por trás das janelas
  m.tinta(T.acoPreto, 0.5);
  m.torno([[A * 0.86, x(-0.7)], [0.02, x(-0.72)]], 16, { fora: [-1, 0, 0] });
}

function construir(m: Malha, med: MedidaRoda, tras: boolean) {
  const dx = tras ? VAO_DUPLO / 2 : 0;
  pneuLargo(m, med, dx, false);
  disco(m, med, dx, tras);
  if (!tras) return;
  pneuLargo(m, med, -dx, true);
  m.tinta(T.acoPreto, 0.4);
  m.torno([[med.aro, -dx - med.largura * 0.3], [0.03, -dx - med.largura * 0.3]], 14, { fora: [-1, 0, 0] });
}

export const rodasNovas: readonly DesenhoRoda[] = [{ id: RODA, nome: 'Aço 22,5 pesada', aro: () => 22.5, construir: (m, med) => disco(m, med, 0, false) }];

const prontas = new Map<string, BufferGeometry>();
export function geometriaRodaOnibus(raio: number, largura: number, tras: boolean, leve: boolean): BufferGeometry {
  const chave = `${raio}|${largura}|${tras}|${leve}`;
  let g = prontas.get(chave);
  if (!g) {
    const m = new Malha('paleta', TOTAL_TINTAS, false, leve);
    construir(m, { raio, largura, aro: raioAro(22.5, raio) }, tras);
    g = m.geometria();
    prontas.set(chave, g);
  }
  return g;
}
