/**
 * Pneu e aro no referencial da roda: eixo em X, lado de fora em +X, centro na origem.
 * O raio externo vem sempre da ficha do carro; o que muda entre rodas é o aro.
 */
import { misturar, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';

export interface MedidaRoda {
  /** Raio externo do pneu. */
  raio: number;
  largura: number;
  /** Raio do assento do pneu no aro. */
  aro: number;
}

/** Raio do aro em metros, sem deixar o flanco do pneu fino demais. */
export const raioAro = (polegadas: number, raio: number) => Math.min(polegadas * 0.0127 + 0.004, raio - 0.046);

export function construirPneu(m: Malha, { raio: R, largura: L, aro: A }: MedidaRoda, segmentos = 38) {
  const w = L / 2;
  const h = R - A;
  const barriga = Math.min(0.17, 0.1 + h * 0.5);
  const espelhar = (p: P2[]) => p.map(([r, x]): P2 => [r, -x]).reverse();
  if (m.leve) {
    // a 5 metros só contam o contorno redondo, a barriga do flanco e o ombro
    m.tinta(T.pneuLateral);
    m.torno([[A - 0.001, w * 0.74], [A + h * 0.42, w * 0.99], [R - h * barriga * 0.7, w * 0.9]], 38, { limiar: 50, fora: [1, 0, 0] });
    m.tinta(T.pneu);
    m.torno([[R - h * barriga * 0.7, w * 0.9], [R, w * 0.7], [R, -w * 0.7], [R - h * barriga * 0.7, -w * 0.9], [A, -w]], 38, { limiar: 50 });
    return;
  }
  // flanco: do talão ao ombro, com a aba de proteção do aro
  const flanco: P2[] = [
    [A - 0.001, w * 0.74],
    [A + h * 0.06, w * 0.8],
    [A + h * 0.18, w * 0.906],
    [A + h * 0.38, w * 0.975],
    [A + h * 0.55, w],
    [A + h * 0.72, w * 0.982],
  ];
  const ombro: P2[] = [
    [R - h * barriga, w * 0.925],
    [R - h * barriga * 0.42, w * 0.84],
    [R - 0.0012, w * 0.72],
  ];
  const f = 0.0068;
  const sulco = (x: number, l: number): P2[] => [[R - 0.0003, x + l], [R - f, x], [R - 0.0003, x - l]];
  const N = segmentos;
  m.tinta(T.pneuLateral);
  m.torno(flanco, N, { limiar: 45, fora: [1, 0, 0] });
  m.torno(espelhar([flanco[1]!, flanco[4]!, flanco[5]!]), 24, { limiar: 45, fora: [-1, 0, 0] });
  m.tinta(T.pneu);
  const lado: P2[] = [flanco[flanco.length - 1]!, ...ombro, ...sulco(w * 0.4, w * 0.05)];
  m.torno([...lado, ...espelhar(lado)], N, { limiar: 40 });
  // cortes do ombro: riscos escuros por cima da borracha, bem mais leves que talhar a malha
  m.tinta(T.vazio, 0.3);
  const cortes = 22;
  const linha: P2[] = [ombro[1]!, ombro[2]!, [R - 0.0003, w * 0.5]];
  for (const l of [1, -1])
    for (let i = 0; i < cortes; i++) {
      const a = ((i + (l > 0 ? 0 : 0.5)) / cortes) * Math.PI * 2;
      const lado = linha.map(([r, x], j) => [-1, 1].map((k): P3 => {
        const g = a + (k * 0.0019) / R + j * 0.006 * l;
        const rr = r + 0.0008;
        return [x * l, rr * Math.sin(g), rr * Math.cos(g)];
      }));
      m.grade(lado, { fora: [0.6 * l, Math.sin(a), Math.cos(a)], limiar: 90 });
    }
}

/** Aba e tambor do aro, disco, pinça e cubo. `tinta` é a da aba de fora. */
export function construirAro(m: Malha, { largura: L, aro: A }: MedidaRoda, tinta: number, tambor: number, disco: number) {
  const w = L / 2;
  const xd = -w * 0.02;
  if (m.leve) {
    m.tinta(tinta, 0.95);
    m.torno([[A + 0.003, w * 0.74], [A - 0.0085, w * 0.6]], 22, { fora: [1, 0, 0] });
    // um fundo só: tambor escuro e disco
    m.tinta(tambor, 0.3);
    m.torno([[A - 0.0085, w * 0.6], [A - 0.012, xd]], 14, { limiar: 60, fora: 'dentro' });
    m.torno([[A - 0.012, xd], [disco, xd]], 14, { fora: [1, 0, 0] });
    m.tinta(T.disco, 0.6);
    m.torno([[disco, xd], [0.001, xd]], 14, { fora: [1, 0, 0] });
    return;
  }
  m.tinta(tinta, 0.95);
  m.torno([[A - 0.001, w * 0.7], [A + 0.005, w * 0.76], [A + 0.0028, w * 0.8], [A - 0.003, w * 0.77], [A - 0.0085, w * 0.55]], 34, { limiar: 50, fora: [1, 0, 0] });
  m.tinta(tambor, 0.42);
  m.torno([[A - 0.0085, w * 0.56], [A - 0.014, w * 0.1], [A + 0.0045, -w * 0.72], [A - 0.001, -w * 0.76]], 20, { limiar: 60, fora: 'dentro' });
  m.tinta(T.disco, 0.75);
  m.torno([[disco * 0.5, xd], [disco, xd], [disco, xd - 0.014]], 22, { limiar: 40 });
  m.tinta(T.acoPreto, 0.5);
  m.torno([[0.001, xd + 0.022], [disco * 0.44, xd + 0.022], [disco * 0.5, xd - 0.002]], 14, { limiar: 40, fora: [1, 0, 0] });
  // proteção por dentro
  m.torno([[0.0, -w * 0.55], [0.055, -w * 0.55], [disco * 1.04, -w * 0.3]], 14, { limiar: 40, fora: [-1, 0, 0] });
}

export interface Raio {
  /** Distância do centro. */
  r: number;
  /** Meia largura da face da frente e da base. */
  frente: number;
  fundo: number;
  /** Posição em X da face e espessura até a base. */
  x: number;
  e: number;
  /** Desvio angular, para raio torcido ou em Y. */
  giro?: number;
}

/**
 * Raio de liga: loft de seções em trapézio com quina quebrada.
 * A face da frente sai com a própria tinta, o que dá o usinado diamantado.
 */
export function construirRaio(m: Malha, angulo: number, secoes: readonly Raio[], face: number, lateral: number, quina = 0.0022) {
  const pos = (s: Raio, tang: number, x: number): P3 => {
    const a = angulo + (s.giro ?? 0);
    const [c, k] = [Math.cos(a), Math.sin(a)];
    return [x, s.r * k + tang * c, s.r * c - tang * k];
  };
  m.tinta(face, 1);
  m.grade(secoes.map((s) => [-1, 0, 1].map((l) => pos(s, l * s.frente, s.x))), { fora: [1, 0, 0], limiar: 70 });
  m.tinta(lateral, 0.9);
  for (const l of [-1, 1]) {
    const a = angulo;
    m.grade(
      secoes.map((s) => [pos(s, l * s.frente, s.x), pos(s, l * (s.frente + quina * 0.8), s.x - quina), pos(s, l * (s.fundo + quina), s.x - s.e)]),
      { fora: [0.3, l * Math.cos(a), -l * Math.sin(a)], limiar: 25, ao: (_i, j) => [1, 0.95, 0.35][j]! },
    );
  }
}

/** Miolo da liga: prato, furos dos parafusos e tampinha com o emblema. */
export function construirMiolo(m: Malha, x: number, raio: number, parafusos: number, tinta: number, tampinha: number) {
  m.tinta(tinta, 0.95);
  if (m.leve) {
    m.torno([[0.0001, x + 0.003], [raio, x], [raio * 1.04, x - 0.03]], 10, { limiar: 45, fora: [1, 0, 0] });
    return;
  }
  const rp = raio * 0.62;
  m.torno([[0.0275, x - 0.004], [0.03, x - 0.0005], [raio * 0.9, x], [raio, x - 0.004], [raio * 1.04, x - 0.03]], 24, { limiar: 45, fora: [1, 0, 0] });
  for (let i = 0; i < parafusos; i++) {
    const a = ((i + 0.5) / parafusos) * Math.PI * 2;
    const c: P3 = [0, rp * Math.sin(a), rp * Math.cos(a)];
    const anel = (r: number, dx: number, n = 8) => Array.from({ length: n }, (_, k): P3 => [x + dx, c[1] + r * Math.sin((k / n) * 6.28318), c[2] + r * Math.cos((k / n) * 6.28318)]);
    m.tinta(T.vazio, 0.2);
    m.tampa(anel(0.0105, 0.0006), [1, 0, 0]);
    m.tinta(T.aco, 0.7);
    m.grade([anel(0.0082, 0.0004, 6), anel(0.0076, 0.0035, 6)], { fechaJ: true, limiar: 30, fora: 'eixo' });
    m.tampa(anel(0.0076, 0.0035, 6), [1, 0, 0]);
  }
  m.tinta(tampinha, 1);
  m.torno([[0.0275, x - 0.004], [0.027, x + 0.002], [0.024, x + 0.0036], [0.0001, x + 0.0045]], 14, { limiar: 45, fora: [1, 0, 0] });
}

export const curva = (a: number, b: number, t: number) => misturar(a, b, suave(t));
