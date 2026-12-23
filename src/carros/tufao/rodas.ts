/** Roda de fábrica do Tufão: aro 18 preto, seis pares de raios que se abrem, e pneu de uso misto. */
import type { BufferGeometry } from 'three';
import { Malha, misturar, suave } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import { construirAro, construirMiolo, construirRaio, raioAro } from '../rodas/pneu';
import type { MedidaRoda, Raio } from '../rodas/pneu';
import type { DesenhoRoda } from '../rodas';

/** Blocos altos do ombro, por cima do pneu liso do catálogo: é o que dá cara de terra. */
function blocos(m: Malha, { raio: R, largura }: MedidaRoda) {
  const w = largura / 2;
  const n = m.leve ? 12 : 22;
  const perfil: P2[] = [[R - 0.034, 0.985], [R - 0.017, 0.962], [R - 0.0015, 0.86], [R + 0.0028, 0.72], [R + 0.0028, 0.5], [R - 0.003, 0.47]];
  m.tinta(T.pneu, 0.95);
  for (const l of [1, -1])
    for (let i = 0; i < n; i++) {
      const g0 = ((i + (l > 0 ? 0 : 0.5)) / n) * Math.PI * 2;
      const larg = ((i % 2 ? 0.64 : 0.72) * Math.PI) / n;
      const torto = 0.05;
      const linha = ([[-1, -0.0065], [-0.9, 0], [0.9, 0], [1, -0.0065]] as const).map(([k, d]) =>
        perfil.map(([r, x]): P3 => {
          const g = g0 + k * larg + (0.85 - x) * torto * l * 2;
          const rr = r + d;
          return [w * x * l, rr * Math.sin(g), rr * Math.cos(g)];
        }),
      );
      m.grade(linha, { fora: [0.5 * l, Math.sin(g0), Math.cos(g0)], limiar: 30, ao: (q) => (q === 0 || q === 3 ? 0.35 : 1) });
    }
  if (m.leve) return;
  // cortes em ziguezague no miolo da banda
  m.tinta(T.vazio, 0.3);
  const c = 30;
  for (const l of [1, -1])
    for (let i = 0; i < c; i++) {
      const g0 = ((i + (l > 0 ? 0 : 0.5)) / c) * Math.PI * 2;
      m.grade([0.06, 0.2, 0.36].map((x, j) => [-1, 1].map((k): P3 => { const g = g0 + (k * 0.0024 + (j === 1 ? 0.012 : 0)) / R; return [w * x * l, (R + 0.0007) * Math.sin(g), (R + 0.0007) * Math.cos(g)]; })), { fora: [0, Math.sin(g0), Math.cos(g0)], limiar: 90 });
    }
}

const seisDuplos: DesenhoRoda = {
  id: 'trilha-seis',
  nome: 'Trilha seis raios',
  aro: (r) => (r < 0.3 ? 15 : r < 0.33 ? 16 : 18),
  construir(m, med) {
    const w = med.largura / 2;
    construirAro(m, med, T.ligaPreta, T.acoPreto, med.aro * 0.7);
    const A = med.aro - 0.007;
    const altura = (f: number) => misturar(0.5, 0.75, suave((f - 0.2) / 0.85));
    for (let i = 0; i < 6; i++)
      for (const l of [-1, 1]) {
        // os dois raios do par saem quase juntos do miolo e chegam separados ao aro
        const s = (f: number, frente: number, e: number): Raio => ({ r: A * f, frente: frente * med.aro, fundo: frente * med.aro * 1.45, x: w * altura(f), e, giro: l * (0.115 + 0.075 * f + 0.05 * suave((f - 0.8) / 0.2)) });
        construirRaio(m, (i / 6) * Math.PI * 2, [s(0.24, 0.036, 0.034), s(0.45, 0.043, 0.036), s(0.72, 0.05, 0.03), s(0.9, 0.054, 0.022), s(1, 0.062, 0.014)], T.ligaPreta, T.ligaPreta, 0.004);
      }
    // alma rebaixada entre os dois raios do par
    m.tinta(T.ligaPreta, 0.55);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.grade([0.24, 0.4, 0.56].map((f, k) => [-1, 1].map((q): P3 => { const g = a + q * (0.1 + 0.06 * f); return [w * altura(f) - 0.006 - 0.01 * k, A * f * Math.sin(g), A * f * Math.cos(g)]; })), { fora: [1, 0, 0], limiar: 60 });
    }
    construirMiolo(m, w * 0.52, 0.315 * med.aro, 6, T.ligaPreta, T.ligaPreta);
    blocos(m, med);
  },
};

/** Para o catálogo comum entrar com a roda de fábrica deste carro. */
export const rodasNovas: readonly DesenhoRoda[] = [seisDuplos];

let parada: BufferGeometry | null = null;
/** A mesma roda para carro de cenário: pneu, prato e doze raios chapados, com um quinto dos triângulos. */
export function rodaParada(raio: number, largura: number): BufferGeometry {
  if (parada) return parada;
  const m = new Malha('paleta', TOTAL_TINTAS);
  const w = largura / 2;
  const A = raioAro(18, raio);
  const N = 20;
  m.tinta(T.pneuLateral);
  m.torno([[A - 0.002, w * 0.76], [misturar(A, raio, 0.5), w], [raio - 0.02, w * 0.94]], N, { limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.pneu);
  m.torno([[raio - 0.02, w * 0.94], [raio, w * 0.7], [raio, -w * 0.7], [raio - 0.03, -w * 0.97], [A, -w * 0.8]], N, { limiar: 50 });
  m.tinta(T.ligaPreta);
  m.torno([[A + 0.004, w * 0.78], [A - 0.012, w * 0.6]], N, { fora: [1, 0, 0] });
  m.tinta(T.vazio, 0.25);
  m.torno([[A - 0.012, w * 0.6], [A * 0.7, w * 0.1], [0.001, w * 0.1]], N, { fora: [1, 0, 0], limiar: 70 });
  m.tinta(T.ligaPreta);
  for (let i = 0; i < 6; i++)
    for (const l of [-1, 1]) {
      const p = (f: number, k: number): P3 => {
        const g = (i / 6) * Math.PI * 2 + l * (0.115 + 0.075 * f) + (k * 0.046 * A) / (A * f);
        return [w * misturar(0.5, 0.74, suave((f - 0.2) / 0.85)), A * f * Math.sin(g), A * f * Math.cos(g)];
      };
      m.grade([0.24, 0.6, 0.97].map((f) => [p(f, -1), p(f, 1)]), { fora: [1, 0, 0], limiar: 60 });
    }
  m.torno([[0.32 * A, w * 0.44], [0.3 * A, w * 0.53], [0.001, w * 0.54]], 12, { limiar: 40, fora: [1, 0, 0] });
  return (parada = m.geometria());
}
