/** Roda de fábrica do Sterna Coupé: catorze raios finos e retos, face usinada e lateral cinza. */
import type { BufferGeometry } from 'three';
import { Malha, faixa, misturar, suave } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { construirAro, construirPneu, raioAro } from '../rodas/pneu';
import type { MedidaRoda } from '../rodas/pneu';

const RAIOS = 14;
const FUROS = 5;
/** Raio do prato do cubo, em fração do aro. */
const PRATO = 0.34;
/** Face da roda: rasa no cubo e quase rente à aba na ponta. */
const altura = (f: number) => misturar(0.5, 0.73, suave((f - 0.2) / 1.0));
/** Meia largura da face do raio: nasce larga no prato, afina e volta a abrir na aba. */
const meia = (f: number) => 0.022 + 0.022 * Math.max(0, 0.55 - f) ** 1.2 + 0.034 * Math.max(0, f - 0.62) ** 1.4;

const leque: DesenhoRoda = {
  id: 'leque',
  nome: 'Leque 18',
  aro: (r) => (r < 0.3 ? 16 : r < 0.335 ? 18 : 19),
  construir(m, med) {
    const w = med.largura / 2;
    const A = med.aro - 0.006;
    construirAro(m, med, T.ligaDiamante, T.ligaSombra, med.aro * 0.7);
    const fs = [PRATO - 0.03, 0.54, 0.84, 1];
    for (let i = 0; i < RAIOS; i++) {
      const a = (i / RAIOS) * Math.PI * 2;
      const [c, k] = [Math.cos(a), Math.sin(a)];
      const em = (f: number, t: number, x: number): P3 => [x, A * f * k + t * c, A * f * c - t * k];
      m.tinta(T.ligaDiamante, 1);
      m.grade(fs.map((f) => [-1, 1].map((l) => em(f, l * meia(f) * med.aro, w * altura(f)))), { fora: [1, 0, 0], limiar: 70 });
      // laterais fundas e cinzas, que abrem para trás
      m.tinta(T.ligaSombra, 0.85);
      for (const l of [-1, 1])
        m.grade(
          fs.map((f) => {
            const h = meia(f) * med.aro;
            const e = misturar(0.034, 0.012, suave((f - 0.4) / 0.6));
            return [em(f, l * h, w * altura(f)), em(f, l * (h + 0.0018), w * altura(f) - 0.0025), em(f, l * (h * 1.45 + 0.002), w * altura(f) - e)];
          }),
          { fora: [0.35, l * c, -l * k], limiar: 25, ao: (_i, j) => [1, 0.95, 0.35][j]! },
        );
    }
    cubo(m, w * altura(PRATO), PRATO * A);
  },
};

/** Prato usinado com cinco furos fundos e tampinha com aro escuro. */
function cubo(m: Malha, x: number, raio: number) {
  m.tinta(T.ligaDiamante, 1);
  m.torno([[0.03, x - 0.006], [0.0335, x - 0.0045], [raio * 0.93, x - 0.0004], [raio * 1.02, x - 0.004], [raio * 1.03, x - 0.03]], 28, { limiar: 45, fora: [1, 0, 0] });
  for (let i = 0; i < FUROS; i++) {
    const a = ((i + 0.25) / FUROS) * Math.PI * 2;
    const anel = (r: number, dx: number, n: number): P3[] => faixa(0, 1, n).slice(0, n).map((k) => [x + dx, raio * 0.68 * Math.sin(a) + r * Math.sin(k * 6.28318), raio * 0.68 * Math.cos(a) + r * Math.cos(k * 6.28318)]);
    m.tinta(T.vazio, 0.15);
    m.tampa(anel(0.0112, -0.0004, 11), [1, 0, 0]);
    m.tinta(T.acoPreto, 0.9);
    m.tampa(anel(0.0072, 0.0004, 6), [1, 0, 0]);
  }
  m.tinta(T.ligaSombra, 0.9);
  m.torno([[0.031, x - 0.006], [0.0305, x + 0.001], [0.027, x + 0.0025]], 20, { limiar: 30, fora: [1, 0, 0] });
  m.tinta(T.ligaDiamante);
  m.torno([[0.027, x + 0.0025], [0.0255, x + 0.0034], [0.024, x + 0.0024]], 20, { limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.pretoBrilho);
  m.torno([[0.024, x + 0.0024], [0.012, x + 0.0042], [0.0001, x + 0.0046]], 14, { limiar: 60, fora: [1, 0, 0] });
}

/** Entram no catálogo quando o carro for para a garagem. */
export const rodasNovas: readonly DesenhoRoda[] = [leque];

const medida = (raio: number, largura: number): MedidaRoda => ({ raio, largura, aro: raioAro(leque.aro(raio), raio) });

/** Roda completa, para o carro sair com ela antes de o desenho entrar no catálogo. */
export function rodaDeFabrica(raio: number, largura: number): BufferGeometry {
  const m = new Malha('paleta', TOTAL_TINTAS);
  const med = medida(raio, largura);
  construirPneu(m, med);
  leque.construir(m, med);
  return m.geometria();
}

/** A mesma roda para carro parado: pneu em poucas voltas e raios em fitas chatas. */
export function rodaParada(raio: number, largura: number): BufferGeometry {
  const m = new Malha('paleta', TOTAL_TINTAS, false, true);
  const { aro } = medida(raio, largura);
  const w = largura / 2;
  const N = 24;
  m.tinta(T.pneuLateral);
  m.torno([[aro, w * 0.78], [aro + (raio - aro) * 0.5, w], [raio - 0.01, w * 0.88]], N, { limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.pneu);
  m.torno([[raio - 0.01, w * 0.88], [raio, w * 0.68], [raio, -w * 0.68], [raio - 0.01, -w * 0.88]], N, { limiar: 60 });
  m.tinta(T.pneuLateral);
  m.torno([[raio - 0.01, -w * 0.88], [aro * 0.9, -w * 0.8]], 12, { fora: [-1, 0, 0] });
  m.tinta(T.ligaDiamante);
  m.torno([[aro + 0.004, w * 0.79], [aro - 0.009, w * 0.66]], N, { fora: [1, 0, 0] });
  m.tinta(T.vazio, 0.35);
  m.torno([[aro - 0.009, w * 0.66], [aro - 0.014, -w * 0.05], [0.0001, -w * 0.05]] as P2[], 14, { limiar: 30, fora: [1, 0, 0] });
  const A = aro - 0.006;
  m.tinta(T.ligaDiamante, 0.95);
  for (let i = 0; i < RAIOS; i++) {
    const a = (i / RAIOS) * Math.PI * 2;
    const p = (f: number, l: number): P3 => {
      const t = l * (meia(f) + 0.004) * aro;
      return [w * altura(f), A * f * Math.sin(a) + t * Math.cos(a), A * f * Math.cos(a) - t * Math.sin(a)];
    };
    m.grade([PRATO * 0.8, 1].map((f) => [p(f, -1), p(f, 1)]), { fora: [1, 0, 0], limiar: 60 });
  }
  m.torno([[PRATO * aro, w * altura(PRATO) + 0.001], [0.026, w * altura(PRATO)]], 14, { fora: [1, 0, 0] });
  m.tinta(T.pretoBrilho);
  m.torno([[0.026, w * altura(PRATO)], [0.0001, w * altura(PRATO) + 0.003]], 10, { fora: [1, 0, 0] });
  return m.geometria();
}
