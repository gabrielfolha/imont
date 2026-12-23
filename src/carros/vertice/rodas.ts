/** Roda de fábrica do Vértice Sedã: cinco braços que abrem em Y na aba, preta com a face usinada. */
import type { BufferGeometry } from 'three';
import { Malha, faixa, misturar, suave } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { construirAro, construirPneu, construirRaio, raioAro } from '../rodas/pneu';
import type { MedidaRoda, Raio } from '../rodas/pneu';

const BRACOS = 5;
/** Onde o braço se divide, em fração do raio. */
const RACHA = 0.5;
/** Quanto cada ramo se afasta do meio do braço, em radianos. */
const abre = (f: number) => 0.33 * suave((f - RACHA + 0.12) / (1.18 - RACHA)) ** 0.8;
/** Face da roda: funda no cubo, sobe até perto da aba. */
const altura = (f: number) => misturar(0.46, 0.72, suave((f - 0.12) / 0.85));

const ypsilon: DesenhoRoda = {
  id: 'ypsilon',
  nome: 'Ípsilon 17',
  aro: (r) => (r < 0.3 ? 15 : r < 0.33 ? 17 : 18),
  construir(m, med) {
    const w = med.largura / 2;
    const A = med.aro - 0.007;
    construirAro(m, med, T.ligaDiamante, T.ligaPreta, med.aro * 0.7);
    const s = (f: number, frente: number, e: number, giro = 0, fundo = 1.45): Raio => ({ r: A * f, frente: frente * med.aro, fundo: frente * med.aro * fundo + 0.003, x: w * altura(f), e, giro });
    for (let i = 0; i < BRACOS; i++) {
      const a = (i / BRACOS) * Math.PI * 2;
      construirRaio(m, a, [s(0.2, 0.074, 0.03), s(0.34, 0.066, 0.034), s(RACHA + 0.03, 0.074, 0.034, 0, 1.25)], T.ligaDiamante, T.ligaPreta, 0.003);
      for (const l of [-1, 1]) construirRaio(m, a, [s(RACHA, 0.036, 0.034, l * 0.074), s(0.68, 0.034, 0.032, l * abre(0.68)), s(0.85, 0.036, 0.026, l * abre(0.85)), s(1, 0.046, 0.014, l * abre(1))], T.ligaDiamante, T.ligaPreta, 0.0028);
      // fundo do V: fecha a raiz dos dois ramos com uma alma preta
      const alma = (f: number, k: number): P3 => {
        const g = a + k * Math.max(0.02, abre(f) - 0.03);
        return [w * altura(f) - 0.012, A * f * Math.sin(g), A * f * Math.cos(g)];
      };
      m.tinta(T.ligaPreta, 0.7);
      m.grade([0.5, 0.58, 0.65].map((f) => [alma(f, -1), alma(f, 1)]), { fora: [1, 0, 0], limiar: 60 });
    }
    cubo(m, w * 0.47, 0.275 * med.aro);
  },
};

/** Prato do cubo com cinco porcas no fundo e tampinha escura com aro usinado. */
function cubo(m: Malha, x: number, raio: number) {
  m.tinta(T.ligaPreta, 0.95);
  m.torno([[0.026, x - 0.003], [raio * 0.88, x], [raio, x - 0.006], [raio * 1.04, x - 0.03]], 20, { limiar: 45, fora: [1, 0, 0] });
  for (let i = 0; i < BRACOS; i++) {
    const a = ((i + 0.5) / BRACOS) * Math.PI * 2;
    const anel = (r: number, dx: number, n: number): P3[] => faixa(0, 1, n).slice(0, n).map((k) => [x + dx, raio * 0.64 * Math.sin(a) + r * Math.sin(k * 6.28318), raio * 0.64 * Math.cos(a) + r * Math.cos(k * 6.28318)]);
    m.tinta(T.vazio, 0.2);
    m.tampa(anel(0.0112, 0.0006, 9), [1, 0, 0]);
    m.tinta(T.aco, 0.8);
    m.grade([anel(0.0082, 0.0004, 6), anel(0.0076, 0.004, 6)], { fechaJ: true, limiar: 30, fora: 'eixo' });
    m.tampa(anel(0.0076, 0.004, 6), [1, 0, 0]);
  }
  m.tinta(T.ligaDiamante);
  m.torno([[0.0285, x - 0.002], [0.0275, x + 0.0035], [0.0245, x + 0.0035]], 20, { limiar: 30, fora: [1, 0, 0] });
  m.tinta(T.ligaPreta);
  m.torno([[0.0245, x + 0.0034], [0.012, x + 0.0052], [0.0001, x + 0.0056]], 12, { limiar: 60, fora: [1, 0, 0] });
}

/** Entram no catálogo quando o carro for para a garagem. */
export const rodasNovas: readonly DesenhoRoda[] = [ypsilon];

const medida = (raio: number, largura: number): MedidaRoda => ({ raio, largura, aro: raioAro(ypsilon.aro(raio), raio) });

/** Roda completa, para o carro sair com ela antes de o desenho entrar no catálogo. */
export function rodaDeFabrica(raio: number, largura: number): BufferGeometry {
  const m = new Malha('paleta', TOTAL_TINTAS);
  const med = medida(raio, largura);
  construirPneu(m, med);
  ypsilon.construir(m, med);
  return m.geometria();
}

/** A mesma roda para carro parado: pneu em poucas voltas e braços em fitas chatas. */
export function rodaParada(raio: number, largura: number): BufferGeometry {
  const m = new Malha('paleta', TOTAL_TINTAS, false, true);
  const { aro } = medida(raio, largura);
  const w = largura / 2;
  const N = 24;
  m.tinta(T.pneuLateral);
  m.torno([[aro, w * 0.78], [aro + (raio - aro) * 0.5, w], [raio - 0.012, w * 0.9]], N, { limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.pneu);
  m.torno([[raio - 0.012, w * 0.9], [raio, w * 0.68], [raio, -w * 0.68], [raio - 0.012, -w * 0.9]], N, { limiar: 60 });
  m.tinta(T.pneuLateral);
  m.torno([[raio - 0.012, -w * 0.9], [aro * 0.9, -w * 0.8]], 12, { fora: [-1, 0, 0] });
  m.tinta(T.ligaDiamante);
  m.torno([[aro + 0.004, w * 0.78], [aro - 0.009, w * 0.66]], N, { fora: [1, 0, 0] });
  // fundo escuro com o disco e, na frente, os braços
  m.tinta(T.vazio, 0.3);
  m.torno([[aro - 0.009, w * 0.66], [aro - 0.014, -w * 0.05], [0.0001, -w * 0.05]] as P2[], 16, { limiar: 30, fora: [1, 0, 0] });
  const A = aro - 0.007;
  const p = (a: number, f: number, t: number): P3 => {
    const g = a + (t * aro) / (A * f);
    return [w * altura(f), A * f * Math.sin(g), A * f * Math.cos(g)];
  };
  for (let i = 0; i < BRACOS; i++) {
    const a = (i / BRACOS) * Math.PI * 2;
    m.tinta(T.ligaDiamante);
    m.grade([0.1, RACHA + 0.04].map((f) => [p(a, f, -0.072), p(a, f, 0.072)]), { fora: [1, 0, 0], limiar: 60 });
    for (const l of [-1, 1]) m.grade([RACHA, 0.72, 1].map((f) => [p(a + l * (f === RACHA ? 0.074 : abre(f)), f, -0.038), p(a + l * (f === RACHA ? 0.074 : abre(f)), f, 0.038)]), { fora: [1, 0, 0], limiar: 60 });
  }
  m.tinta(T.ligaPreta);
  m.torno([[0.27 * aro, w * 0.5], [0.0001, w * 0.52]], 10, { fora: [1, 0, 0] });
  return m.geometria();
}
