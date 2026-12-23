/** Roda de fábrica do Carreto: seis laços pretos de face usinada, braço comprido e braço curto unidos por fora. */
import type { BufferGeometry } from 'three';
import { faixa, Malha, misturar, suave } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS } from '../comum/materiais';
import type { DesenhoRoda } from '../rodas';
import { raioAro } from '../rodas/pneu';

/** Fita da face, em frações do raio do aro: [borda de fora do laço, borda de dentro]. */
const FITA: readonly [P2, P2][] = [
  [[0.3, 0.145], [0.284, 0.168]],
  [[0.402, 0.36], [0.35, 0.35]],
  [[0.505, 0.575], [0.42, 0.55]],
  [[0.6, 0.782], [0.482, 0.742]],
  [[0.47, 0.866], [0.385, 0.81]],
  [[0.314, 0.934], [0.278, 0.842]],
  [[0.137, 0.976], [0.17, 0.866]],
  [[-0.045, 0.984], [0.07, 0.868]],
  [[-0.083, 0.73], [0.028, 0.7]],
  [[-0.06, 0.49], [-0.03, 0.482]],
];

const laco: DesenhoRoda = {
  id: 'liga-laco',
  nome: 'Liga seis laços',
  aro: (r) => (r < 0.3 ? 15 : r < 0.33 ? 16 : 17),
  construir(m, { largura, aro: A }) {
    const w = largura / 2;
    const leve = m.leve;
    // aba e tambor pretos, disco e cubo
    m.tinta(T.ligaPreta, 0.95);
    m.torno([[A - 0.001, w * 0.7], [A + 0.005, w * 0.77], [A - 0.003, w * 0.78], [A - 0.0085, w * 0.55]], 30, { limiar: 50, fora: [1, 0, 0] });
    m.tinta(T.ligaPreta, 0.35);
    m.torno([[A - 0.0085, w * 0.56], [A - 0.014, w * 0.1], [A - 0.001, -w * 0.76]], 20, { limiar: 60, fora: 'dentro' });
    const xd = -w * 0.02;
    const d = A * 0.68;
    m.tinta(T.disco, 0.6);
    m.torno([[d * 0.45, xd], [d, xd], [d, xd - 0.014]], 24, { limiar: 40, fora: [1, 0, 0] });
    m.tinta(T.acoPreto, 0.5);
    m.torno([[0.001, xd + 0.02], [d * 0.46, xd + 0.02], [d * 0.5, xd - 0.002]], 14, { limiar: 40, fora: [1, 0, 0] });
    m.torno([[0, -w * 0.5], [d * 1.04, -w * 0.32]], 14, { fora: [-1, 0, 0] });
    // a face afunda para o centro
    const altura = (f: number) => w * misturar(0.54, 0.76, suave((f - 0.3) / 0.62));
    const giro = ([x, y]: P2, a: number, prof = 0, folga = 0): P3 => {
      const f = Math.hypot(x, y);
      const k = A * (1 + folga / Math.max(0.2, f));
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return [altura(f) - prof, k * (y * c - x * s), -k * (x * c + y * s)];
    };
    const fita = leve ? FITA.filter((_, i) => i !== 1 && i !== 4 && i !== 6) : FITA;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      m.tinta(T.ligaDiamante, 1);
      m.grade(fita.map(([e, d2]) => [giro(e, a), giro(d2, a)]), { fora: [1, 0, 0], limiar: 60 });
      m.tinta(T.ligaPreta, 0.95);
      // laterais pretas: quina quebrada e parede até o fundo
      const meio = giro([0.25, 0.62], a, 0.02);
      for (const l of [0, 1] as const) {
        const parede = fita.map((q) => [giro(q[l], a), giro(q[l], a, 0.0028, l ? -0.008 : 0.008), giro(q[l], a, 0.036, l ? -0.03 : 0.03)]);
        const p = parede[fita.length >> 1]!;
        const s = l ? 1 : -1;
        m.grade(parede, { fora: [0.4, (meio[1] - p[2]![1]) * s * 30, (meio[2] - p[2]![2]) * s * 30], limiar: 30, ao: (_i, j) => [1, 0.95, 0.35][j]! });
      }
      // raiz dos dois braços, até o miolo
      m.grade(([[[-0.09, 0.7], [0.032, 0.68]], [[-0.085, 0.52], [0.05, 0.5]], [[-0.07, 0.33], [0.1, 0.31]]] as [P2, P2][]).map(([e, d2]) => [giro(e, a, 0.026), giro(e, a, 0.003), giro(d2, a, 0.003), giro(d2, a, 0.026)]), { fora: [1, 0, 0], limiar: 40, ao: (_i, j) => [0.4, 0.95, 0.95, 0.4][j]! });
    }
    // miolo preto com quatro parafusos e tampinha
    const x = altura(0.3) - 0.001;
    m.tinta(T.ligaPreta, 0.95);
    m.torno([[0.0001, x - 0.002], [A * 0.36, x], [A * 0.43, x - 0.006], [A * 0.44, x - 0.03]], leve ? 16 : 24, { limiar: 45, fora: [1, 0, 0] });
    const anel = (r: number, dx: number, n: number, c: P2 = [0, 0]) => Array.from({ length: n }, (_, k): P3 => [x + dx, c[0] + r * Math.sin((k / n) * 6.28318), c[1] + r * Math.cos((k / n) * 6.28318)]);
    if (!leve)
      for (let i = 0; i < 4; i++) {
        const g = ((i + 0.5) / 4) * Math.PI * 2;
        const c: P2 = [A * 0.245 * Math.sin(g), A * 0.245 * Math.cos(g)];
        m.tinta(T.vazio, 0.2);
        m.tampa(anel(0.0115, 0.0004, 10, c), [1, 0, 0]);
        m.tinta(T.aco, 0.8);
        m.grade([anel(0.0084, 0.0004, 6, c), anel(0.0078, 0.004, 6, c)], { fechaJ: true, limiar: 30, fora: 'eixo' });
        m.tampa(anel(0.0078, 0.004, 6, c), [1, 0, 0]);
      }
    m.tinta(T.calota, 0.9);
    m.grade([anel(0.0285, 0, 18), anel(0.0275, 0.0045, 18), anel(0.0245, 0.0045, 18)], { fechaJ: true, limiar: 45, fora: [1, 0, 0] });
    m.tinta(T.pretoBrilho, 1);
    m.tampa(anel(0.0246, 0.0042, 18), [1, 0, 0]);
    m.tinta(T.calota, 0.95);
    for (const [y, l, z] of [[-0.0075, 0.021, 0], [0, 0.027, 0], [0.0075, 0.013, 0.004]] as const) m.caixa([x + 0.0045, y, z], [0.002, 0.0038, l], 0);
  },
};

let parada: BufferGeometry | null = null;
/** Roda do carro parado: o mesmo desenho dos laços, em fitas chapadas sobre um prato preto. */
export function rodaParada(R: number, largura: number): BufferGeometry {
  if (parada) return parada;
  const m = new Malha('paleta', TOTAL_TINTAS, false, true);
  const w = largura / 2;
  const A = raioAro(laco.aro(R), R);
  const anel = (r: number, x: number, n: number): P3[] => faixa(0, n - 1, n - 1).map((k) => [x, r * Math.sin((k / n) * 2 * Math.PI), r * Math.cos((k / n) * 2 * Math.PI)]);
  m.tinta(T.pneu, 0.85);
  m.grade([[A, -w * 0.8], [R * 0.985, -w * 0.86], [R, -w * 0.6], [R, w * 0.6], [R * 0.985, w * 0.86], [A + 0.004, w * 0.86]].map(([r, x]) => anel(r!, x!, 24)), { fechaJ: true, limiar: 40, fora: 'eixo' });
  m.tinta(T.ligaPreta, 0.5);
  m.grade([anel(A + 0.004, w * 0.84, 24), anel(A * 0.93, w * 0.5, 24), anel(A * 0.3, w * 0.4, 24)], { fechaJ: true, limiar: 60, fora: [1, 0, 0] });
  m.tinta(T.ligaPreta, 0.9);
  m.tampa(anel(A * 0.44, w * 0.55, 10), [1, 0, 0]);
  m.tinta(T.calota, 0.9);
  m.tampa(anel(0.028, w * 0.57, 6), [1, 0, 0]);
  m.tampa(anel(A, -w * 0.4, 10), [-1, 0, 0]);
  m.tinta(T.ligaDiamante, 0.95);
  for (let i = 0; i < 6; i++) {
    const [c, s] = [Math.cos((i / 3) * Math.PI), Math.sin((i / 3) * Math.PI)];
    const q = ([x, y]: P2): P3 => [w * misturar(0.56, 0.78, suave((Math.hypot(x, y) - 0.3) / 0.62)), A * (y * c - x * s), -A * (x * c + y * s)];
    m.grade([0, 2, 3, 5, 7, 9].map((k) => FITA[k]!.map(q)), { fora: [1, 0, 0], limiar: 90 });
  }
  return (parada = m.geometria());
}

export const rodasNovas: readonly DesenhoRoda[] = [laco];
