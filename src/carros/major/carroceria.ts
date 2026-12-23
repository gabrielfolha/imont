/** Chapas, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, soma, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';
import { contornar, macio, RECUO, risco } from '../comum/lataria';
import type { Trecho } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ARCO_D, ARCO_T, S_CANTO, S_CENTRO, S_FIM, T_CINTURA, T_FRISO, T_OMBRO, Z_CAPO_D, Z_CAPO_T, Z_COLA_BASE, Z_COLA_TOPO, Z_COTOVELO, Z_FIM_TETO,
  alturaCapo, alturaTeto, baseVidro, beiraParabrisa, beiraTeto, calha, capo, corpo, corpoCom, cromado, deFrente, deTras, emendaCapoST, lado, noLado, parabrisa,
  teto, tf, tt, xEmendaCapo, xNaTraseira, xVinco, yTraseira, zCauda, zFrenteCapo, zFundoCapo,
} from './forma';

/** Chapa e vidro da receita comum com a beirada em dois passos: mesma fresta e mesma borracha, metade dos triângulos. */
const DOBRA: P2[] = [[0, 0], [0.0016, 0.0009], [0.0024, 0.012]];
function chapa(m: Malha, mapa: Mapa, contorno: readonly P2[], us: number[], vs: number[], parado?: AoLongo, furos?: P2[][]) {
  if (m.leve) {
    const q = ralo(m, mapa, contorno, parado);
    contorno = q.c;
    parado = q.fixo;
  }
  m.painel(mapa, deslocar(contorno, -RECUO, parado), { us, vs, parado, borda: m.leve ? [[0, 0], [0.0024, 0.005]] : DOBRA, furos: furos?.map((f) => deslocar(f, 0.0024)) });
}
/** Carro parado: tira do contorno os pontos que quase não mudam a linha. No dirigido devolve tudo. */
export function ralo(m: Malha, mapa: Mapa, c: readonly P2[], fixo: AoLongo = () => false, tol = 0.006): { c: P2[]; fixo: AoLongo } {
  if (!m.leve) return { c: [...c], fixo };
  const n = c.length;
  const f = c.map((q, i) => fixo(q, c[(i + 1) % n]!, i));
  const p = c.map(([s, t]) => mapa.p(s, t));
  const longe = (i: number, a: number, b: number) => {
    const [A, B, Q] = [p[a % n]!, p[b % n]!, p[i % n]!];
    const d = B.map((v, k) => v - A[k]!);
    const l2 = d.reduce((s, v) => s + v * v, 0) || 1;
    const k = limitar(Q.reduce((s, v, j) => s + (v - A[j]!) * d[j]!, 0) / l2);
    return Math.hypot(...Q.map((v, j) => v - A[j]! - d[j]! * k));
  };
  const fica = new Set<number>();
  const corta = (a: number, b: number) => {
    let [pior, onde] = [tol, -1];
    for (let i = a + 1; i < b; i++) { const d = longe(i, a, b); if (d > pior) [pior, onde] = [d, i]; }
    if (onde < 0) return;
    fica.add(onde % n);
    corta(a, onde);
    corta(onde, b);
  };
  const nos = c.map((_, i) => i).filter((i) => i === 0 || f[i] !== f[(i + n - 1) % n]);
  if (nos.length < 2) nos.push(n >> 1);
  nos.forEach((i) => fica.add(i));
  nos.forEach((i, k) => corta(i, k + 1 < nos.length ? nos[k + 1]! : n + nos[0]!));
  const ids = [...fica].sort((a, b) => a - b);
  const g = ids.map((i) => f[i]!);
  return { c: ids.map((i) => c[i]!), fixo: (_a, _b, i) => g[i] ?? false };
}
function vidroCom(p: Pecas, mapa: Mapa, vao: readonly P2[], us: number[], vs: number[], o: { largura: number; prof: number }) {
  if (p.paleta.leve) {
    p.vidro.painel(mapa, ralo(p.paleta, mapa, vao).c, { us, vs, prof: 0.002 });
    return;
  }
  p.paleta.tinta(T.borracha);
  p.paleta.beirada(mapa, vao, [[-0.003, -0.0014], [o.largura, o.prof - 0.001], [o.largura + 0.001, o.prof + 0.004]], { paraDentro: true, escurecer: false });
  p.vidro.painel(mapa, deslocar(vao, -(o.largura - 0.002)), { us, vs, prof: o.prof });
}

type Pt = readonly (number | undefined)[];
export const L = (l: readonly Pt[]) => l.map(([z, y]): P2 => lado(z!, y!));
export const F = (l: readonly Pt[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
export const R = (l: readonly Pt[]) => l.map(([x, y]): P2 => deTras(x!, y!));

/** Linha lisa passando por pontos [x, y, z] da chapa: na quina da frente acha pelo lado, no resto pela frente. */
const naFrente = ([x, y, z]: P3): P2 => (z < 1.93 ? lado(z, y) : deFrente(x, y));
const naTras = ([x, y, z]: P3): P2 => (z > -2.06 ? lado(z, y) : deTras(x, y));
export const suavizar = (pts: readonly P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, n).map((q) => l.p(q));
};

// ------------------------------------------------------------ linhas medidas

/** Contorno de baixo do conjunto grade e farol, do centro para fora, e a ponta de fora do farol. */
export const FAROL_BAIXO: P3[] = [[0.474, 0.794, 2.203], [0.484, 0.808, 2.19], [0.5, 0.823, 2.176], [0.523, 0.8325, 2.163], [0.58, 0.8385, 2.13], [0.645, 0.844, 2.093], [0.7, 0.85, 2.05], [0.746, 0.855, 2.002], [0.775, 0.8595, 1.95], [0.792, 0.864, 1.909]];
export const FAROL_FORA: P3[] = [[0.801, 0.875, 1.881], [0.808, 0.9, 1.85], [0.81, 0.924, 1.827], [0.808, 0.948, 1.8], [0.805, 0.969, 1.774], [0.797, 0.998, 1.742]];
/** Beirada do capô sobre a grade e o farol: [x, y]. */
export const yFrenteCapo = new Curva([[0, 0.986], [0.3, 0.987], [0.5, 0.99], [0.6, 0.994], [0.65, 1.005], [0.7, 1.012], [0.74, 1.016]], { de: 0 });
const EMENDA_CHOQUE: P3[] = [[0.797, 0.998, 1.742], [0.82, 0.979, 1.715], [0.84, 0.955, 1.691], [0.863, 0.907, 1.65]];
const QUINA_ARCO_D = 1.622;
const QUINA_ARCO_T = -1.705;
const PORTA_D: Pt[] = [[0.823, 0.36], [0.835, 0.447], [0.851, 0.55], [0.864, 0.653], [0.87, 0.73], [0.873, 0.808], [0.874, 0.868], [0.873, 0.928], [0.872, 0.99], [0.868, 1.049], [0.86, 1.13], [0.858, 1.146]];
const COLUNA_B: Pt[] = [[-0.194, 0.38], [-0.187, 0.45], [-0.184, 0.512], [-0.183, 0.671], [-0.183, 0.75], [-0.185, 0.829], [-0.1905, 0.885], [-0.198, 0.935], [-0.204, 1.005], [-0.21, 1.077], [-0.219, 1.16], [-0.221, 1.18]];
const COLUNA_C: Pt[] = [[-1.269, 0.863], [-1.274, 0.941], [-1.269, 1.031], [-1.253, 1.121], [-1.226, 1.176], [-1.205, 1.2085]];
/** Emenda da lateral com o para-choque de trás: da ponta da lanterna até a caixa de roda. */
const EMENDA_T: P3[] = [[0.8, 1.127, -2.003], [0.809, 1.098, -2.005], [0.817, 1.061, -2.006], [0.822, 1.031, -1.999], [0.831, 0.993, -1.98], [0.84, 0.974, -1.954], [0.87, 0.911, -1.84], [0.888, 0.847, -1.725]];
/** Beirada da tampa traseira, de cima para baixo: [x, y]. */
export const BORDA_TAMPA: Pt[] = [[0.678, 1.228], [0.679, 1.126], [0.678, 1.09], [0.678, 0.918], [0.672, 0.872], [0.668, 0.832], [0.652, 0.789], [0.634, 0.763], [0.598, 0.742], [0.55, 0.737], [0.3, 0.74], [0, 0.744]];
/** Coluna de trás: fresta entre a lateral e a tampa, [y, z]. */
export const FRESTA_D: P2[] = [[1.236, -2.112], [1.28, -2.084], [1.318, -2.061], [1.39, -2.022], [1.457, -1.987], [1.53, -1.948], [1.585, -1.918]];

export const T_PORTA = 0.386;
const T_SOLEIRA = 0.29;
const arco = (a: Linha2, de: number, ate: number, n: number): P2[] => faixa(de, ate, n).map((q) => lado(...a.p(q)));
const cortaArco = (a: Linha2, z: number, de: number, ate: number) => a.sDe(0, z, de, ate);
export const CORTE_D = cortaArco(ARCO_D.fora, QUINA_ARCO_D, 0.3, 0.9);
export const CORTE_T = cortaArco(ARCO_T.fora, QUINA_ARCO_T, 0.9, 1.35);
const CORTE_C = cortaArco(ARCO_T.fora, -1.269, 0.55, 0.9);

function contornos() {
  const eixoF = (y: number): P2 => [0, tf(y)];
  const c1 = (y: number): P2 => deTras(0, y);
  const doFriso = (de: number, ate: number, n: number, t: number) => faixa(de, ate, n).map((z): P2 => [lado(z, 0.5)[0], t]);
  const topoPorta = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z): P2 => lado(z, baseVidro.em(z) - 0.002));
  const emenda = faixa(Z_CAPO_T, Z_CAPO_D, 9).map(emendaCapoST);
  const pontaFarol = FAROL_FORA.map(naFrente);
  const cantoCapo = L([[1.8, 1.017]])[0]!;

  const paralama = contornar(
    { fixo: arco(ARCO_D.fora, CORTE_D, ARCO_D.fora.fim, 26) },
    [...L(PORTA_D), ...L([[0.87, 1.166], [0.95, 1.168], [1.03, 1.1625], [1.09, 1.133]]), ...emenda, cantoCapo, ...EMENDA_CHOQUE.map(naFrente)],
  );
  const portaD = contornar([...L([...PORTA_D].slice(1).reverse()), ...doFriso(0.826, -0.193, 5, T_PORTA), ...L(COLUNA_B).slice(1), ...topoPorta(-0.23, 0.84, 7)]);
  const portaT = contornar(
    [...L([...COLUNA_B].slice(1).reverse()), ...doFriso(-0.194, -0.92, 5, T_PORTA)],
    { fixo: arco(ARCO_T.fora, 0.1, CORTE_C, 12) },
    [...L(COLUNA_C), ...topoPorta(-1.195, -0.23, 6)],
  );
  const soleira = contornar(
    { fixo: doFriso(0.852, -0.918, 6, T_SOLEIRA) },
    { fixo: arco(ARCO_T.fora, 0, 0.094, 2) },
    [...doFriso(-0.92, 0.826, 6, T_PORTA), lado(0.85, 0.36)],
  );
  const lateral = contornar(
    { fixo: arco(ARCO_T.fora, CORTE_C, CORTE_T, 12) },
    [...[...EMENDA_T].reverse().map(naTras), ...L([[-1.985, 1.133], [-1.967, 1.144], [-1.93, 1.185], [-1.899, 1.224]]), ...topoPorta(-1.85, -1.21, 6), ...L([...COLUNA_C].reverse())],
  );

  const beiraBaixa: P2[] = [eixoF(0.283), ...F([[0.2, 0.282], [0.4, 0.28], [0.56, 0.278], [0.68, 0.278], [0.76, 0.28]]), lado(1.885, 0.286)];
  const choqueD = contornar(
    { fixo: beiraBaixa },
    { fixo: arco(ARCO_D.fora, 0, CORTE_D, 14) },
    [...[...EMENDA_CHOQUE].reverse().map(naFrente), ...[...pontaFarol].reverse(), ...[...FAROL_BAIXO].reverse().map(naFrente), ...F([[0.47, 0.787], [0.456, 0.772], [0.43, 0.7655], [0.3, 0.765], [0.15, 0.765]]), eixoF(0.765)],
    { fixo: [eixoF(0.765), eixoF(0.597), eixoF(0.556)] },
    contornoBoca(),
    { fixo: [eixoF(0.397), eixoF(0.283)] },
  );
  const choqueT = contornar(
    { fixo: arco(ARCO_T.fora, CORTE_T, ARCO_T.fora.fim, 12) },
    { fixo: [...L([[-1.89, 0.352], [-1.98, 0.352]]), ...R([[0.79, 0.357], [0.692, 0.38], [0.6, 0.394], [0.495, 0.401], [0.3, 0.404], [0.15, 0.404]]), c1(0.404)] },
    { fixo: [c1(0.404), c1(0.744)] },
    [...R([...BORDA_TAMPA].slice(1).reverse()), ...[[0.7, 1.128, -2.19], [0.76, 1.128, -2.1]].map((q) => naTras(q as unknown as P3)), ...EMENDA_T.map(naTras)],
  );
  const tampa = contornar(R([...BORDA_TAMPA].slice(1)), { fixo: [c1(0.744), c1(1.13)] }, R([[0, 1.13], [0.3, 1.13], [0.5, 1.13], [0.679, 1.126]]));
  return { paralama, portaD, portaT, soleira, lateral, choqueD, choqueT, tampa, vidros: vaosLaterais() };
}

/** Grade de baixo, em trapézio. */
export function contornoBoca(): P2[] {
  const q = (x: number, y: number, r?: number) => [...deFrente(x, y), r];
  return macio([[0, tf(0.556)], q(0.2, 0.556), q(0.436, 0.556, 0.012), q(0.453, 0.485), q(0.468, 0.402, 0.03), q(0.4, 0.396), q(0.2, 0.397), [0, tf(0.397)]]);
}
/** Bolso do farol de neblina no canto do para-choque. */
export const contornoBolso = (): P2[] => {
  const pts: [P3, number][] = [
    [[0.737, 0.683, 2.03], 0.012], [[0.762, 0.673, 1.995], 0.02], [[0.783, 0.628, 1.946], 0.02], [[0.797, 0.582, 1.905], 0.012], [[0.797, 0.541, 1.909], 0.012], [[0.789, 0.483, 1.932], 0.02], [[0.738, 0.472, 2.028], 0.01], [[0.665, 0.478, 2.106], 0.02], [[0.613, 0.55, 2.148], 0.006], [[0.603, 0.606, 2.155], 0.006], [[0.628, 0.657, 2.139], 0.02],
  ];
  return macio(pts.map(([q, r]) => [...naFrente(q), r])).reverse();
};

let memo: ReturnType<typeof contornos> | null = null;
export const contorno = () => (memo ??= contornos());

// ------------------------------------------------------------ vidros laterais

/** Altura do friso medida na perpendicular, `folga` para dentro. */
const sobFriso = (z: number, folga: number) => {
  const inc = (cromado.em(z + 0.01) - cromado.em(z - 0.01)) / 0.02;
  return cromado.em(z) - folga * Math.hypot(1, inc);
};
const MOLDURA = 0.03;
/** Linha inclinada de baixo para cima: z na altura da base e no friso. */
const inclinada = (zb: number, zt: number) => (y: number) => misturar(zb, zt, (y - 1.18) / 0.4);
export const VAO_B: [(y: number) => number, (y: number) => number] = [inclinada(-0.188, -0.262), inclinada(-0.258, -0.322)];
export const VAO_C: [(y: number) => number, (y: number) => number] = [inclinada(-1.158, -1.108), inclinada(-1.262, -1.158)];
export const VAO_FIXO: [(y: number) => number, (y: number) => number] = [inclinada(-0.94, -0.925), inclinada(-0.957, -0.943)];
function vaosLaterais() {
  const b = 0.012;
  const P = (z: number, y: number, r?: number) => [...lado(z, y), r];
  const cima = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => P(z, sobFriso(z, MOLDURA)));
  const pe = (f: (y: number) => number, r: number) => { const y = baseVidro.em(f(1.19)) + b; return P(f(y), y, r); };
  const topo = (f: (y: number) => number, r: number) => { const y = sobFriso(f(1.57), MOLDURA); return P(f(y), y, r); };
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], 4).slice(0, -1);
  return {
    frente: fecha([P(0.3, baseVidro.em(0.3) + b), pe(VAO_B[0], 0.01), topo(VAO_B[0], 0.016), ...cima(-0.16, 0.7, 11), P(0.79, sobFriso(0.79, MOLDURA), 0.012), P(0.812, baseVidro.em(0.81) + b, 0.01)]),
    tras: fecha([P(-0.6, baseVidro.em(-0.6) + b), pe(VAO_FIXO[0], 0.008), topo(VAO_FIXO[0], 0.012), ...cima(-0.85, -0.42, 5), topo(VAO_B[1], 0.016), pe(VAO_B[1], 0.01)]),
    fixo: fecha([P(-1.05, baseVidro.em(-1.05) + b), pe(VAO_C[0], 0.01), topo(VAO_C[0], 0.012), P(-1.03, sobFriso(-1.03, MOLDURA)), topo(VAO_FIXO[1], 0.008), pe(VAO_FIXO[1], 0.008)]),
    vigia: fecha([P(-1.5, baseVidro.em(-1.5) + b), P(-1.7, 1.238), P(-1.822, 1.268, 0.02), ...cima(-1.74, -1.6, 3), P(-1.548, 1.499, 0.04), ...cima(-1.46, -1.24, 3), topo(VAO_C[1], 0.012), pe(VAO_C[1], 0.012)]),
  };
}

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.6)[0];
export const S_LINHAS = linhas(
  faixa(0, deFrente(0.46, 0.7)[0], 4), faixa(deFrente(0.46, 0.7)[0], sZ(1.86), 9), faixa(sZ(1.86), sZ(1.0), 6), faixa(sZ(1.0), sZ(-1.0), 7), faixa(sZ(-1.0), sZ(-1.62), 3),
  faixa(sZ(-1.62), S_CENTRO, 11), faixa(S_CENTRO, S_FIM, 3),
);
export const T_LINHAS = linhas([0.265, 0.295, 0.325, 0.345, 0.377, 0.394, 0.406, 0.44, 0.478, 0.485], [T_FRISO], [0.495, 0.503, 0.515, 0.535, 0.57, 0.62, 0.69, 0.77, 0.855, 0.93, 1.0], [T_OMBRO], [1.105], [T_CINTURA], [1.2, 1.3, 1.4, 1.5, 1.57, 1.604]);

const degrau = (x: number, l: number) => suave(x / l + 0.5);

// ------------------------------------------------------------ relevos dos para-choques

const linhaAte = (pts: readonly P2[]) => new Curva(pts);
/** Beiço do para-choque dianteiro: abaixo desta altura a chapa volta para fora. */
const Y_BEICO = 0.424;
/** Vinco de cima do nicho da neblina. */
const Y_NICHO = 0.7;
export const BARRA = { y0: 0.557, y1: 0.597, x: 0.541 };
function relevoD(_s: number, _t: number, p: P3) {
  const [x0, y, z] = p;
  const x = Math.abs(x0);
  if (y > 0.76 || z < 1.7) return 0;
  const longe = suave((z - 1.7) / 0.1);
  let h = 0;
  // barra na cor do carro, de um LED ao outro
  h += 0.013 * degrau(y - BARRA.y0, 0.007) * degrau(BARRA.y1 - y, 0.007) * degrau(BARRA.x - x, 0.012);
  // nicho em volta da neblina e do sensor
  const abre = misturar(degrau(x - 0.553, 0.014), suave((x - 0.43) / 0.12), degrau(y - 0.602, 0.01));
  const fundoN = degrau(Y_NICHO - y, 0.024) * abre * (1 - suave((x - 0.7) / 0.085));
  const acimaBeico = degrau(y - Y_BEICO, 0.012);
  h -= 0.02 * fundoN * misturar(1, acimaBeico, degrau(x - 0.553, 0.014));
  // beiço de baixo
  if (x > 0.5) h += 0.007 * (1 - acimaBeico) * longe * degrau(y - 0.3, 0.06) * suave((x - 0.5) / 0.08);
  // queixo: dois vincos que abraçam o friso cromado
  h += 0.008 * suave((0.4 - y) / 0.02) * suave((y - 0.3) / 0.03) * degrau(0.73 - x, 0.06);
  return h;
}

/** Linha de cima do para-choque de trás, onde ele salta para fora da chapa. */
const beicoX = linhaAte([[0, 0.7], [0.376, 0.694], [0.45, 0.688], [0.6, 0.684], [0.7, 0.68], [0.74, 0.66], [0.774, 0.624], [0.81, 0.6], [0.846, 0.59], [0.9, 0.576]]);
/** Vinco que cruza a tampa e desce pela quina até a roda. */
const vincoX = linhaAte([[0, 0.928], [0.45, 0.927], [0.6, 0.93], [0.68, 0.93], [0.735, 0.925], [0.762, 0.905], [0.789, 0.862], [0.82, 0.787], [0.839, 0.748], [0.856, 0.732], [0.9, 0.73]]);
const naTraseiraS = (s: number) => limitar(s <= S_FIM ? s : 2 * S_FIM - s, S_CANTO, S_FIM);
export const beicoT = tabelar((s) => beicoX.em(limitar(xNaTraseira(s), 0, 0.9)), S_CANTO, S_FIM, 300);
const vincoT = tabelar((s) => vincoX.em(limitar(xNaTraseira(s), 0, 0.9)), S_CANTO, S_FIM, 300);
const vale = (s: number, p: P3) => {
  if (p[2] > -1.8) return 0;
  const d = p[1] - vincoT(naTraseiraS(s));
  const some = suave((-1.88 - p[2]) / 0.09);
  return some * (-0.012 * Math.exp(-((d / 0.02) ** 2)) + 0.004 * suave(-d / 0.05) * suave((p[1] - 0.72) / 0.05));
};
/** Nicho fundo da placa: meia largura do fundo a cada altura, com a parede inclinada em volta. */
const PLACA_T = linhaAte([[0.93, 0.375], [0.985, 0.398], [1.035, 0.41], [1.13, 0.43], [1.2, 0.44]]);
export const FUNDO_PLACA = 0.05;
const berco = (p: P3) => (p[1] < 0.9 ? 0 : -FUNDO_PLACA * suave((PLACA_T.em(Math.min(p[1], 1.2)) + 0.058 - Math.abs(p[0])) / 0.058) * suave((p[1] - 0.944) / 0.02));
export const FAIXA_T = { y0: 0.606, y1: 0.66 };
function relevoT(s: number, _t: number, p: P3) {
  const x = Math.abs(p[0]);
  const y = p[1];
  if (y > 0.735) return vale(s, p);
  const dentro = degrau(beicoT(naTraseiraS(s)) - y, 0.012);
  let h = misturar(0.012, 0.026, suave((-2.0 - p[2]) / 0.2)) * dentro;
  if (p[2] > -1.92) h *= misturar(1, 0.6, suave((p[2] + 1.92) / 0.06));
  // painel de baixo recuado em volta da faixa prateada e do sensor
  h -= 0.007 * degrau(0.598 - y, 0.01) * degrau(0.688 - x, 0.01) * degrau(y - 0.462, 0.012) * degrau(-2.1 - p[2], 0.05);
  return h + vale(s, p);
}
/**
 * Malha dobrada: a coordenada v acompanha os dois vincos, que descem na quina. Assim cada
 * vinco tem sempre uma linha da malha em cima dele e o reflexo não serrilha.
 */
const NOS_V = [0.3, 0.7, 0.93, 1.1, 1.3];
const nosY = (s: number) => { const q = naTraseiraS(s); return [0.3, beicoT(q), vincoT(q), 1.1, 1.3]; };
const entre = (x: number, a: readonly number[], b: readonly number[]) => {
  let i = 0;
  while (i < a.length - 2 && x > a[i + 1]!) i++;
  return b[i]! + ((x - a[i]!) * (b[i + 1]! - b[i]!)) / (a[i + 1]! - a[i]!);
};
const dobrada = (m: Mapa): Mapa => ({ sinal: 1, p: (s, v) => m.p(s, tt(entre(v, NOS_V, nosY(s)))) });
const dobrar = (l: readonly P2[]) => l.map(([s, t]): P2 => [s, entre(yTraseira(t), nosY(s), NOS_V)]);
export const choqueD = corpoCom(relevoD);
export const choqueT = corpoCom(relevoT);
export const tampaT = corpoCom((s, _t, p) => vale(s, p) + berco(p));

// ------------------------------------------------------------ montagem

const LADOS = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93, 1];

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno();
  m.tinta(0);
  vidro.corVertice(0.008, 0.011, 0.012, 0.5);
  const inteira = (k: { c: P2[]; fixo: AoLongo }, mapa: Mapa = corpo, vs = T_LINHAS, us = S_LINHAS, furos?: P2[][]) => chapa(m, mapa, k.c, us, vs, k.fixo, furos);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.portaT);
    inteira(c.soleira);
    inteira(c.lateral);
    const vD = linhas([0.3, 0.33, 0.38, 0.4, 0.417, 0.431, 0.47, 0.52], [0.5535, 0.5605, 0.5935, 0.6005], [0.64, 0.675, 0.688, 0.7, 0.712, 0.74, 0.785, 0.815, 0.838, 0.854, 0.88, 0.93].map(tf));
    const uD = linhas(S_LINHAS, [0.42, 0.5, 0.535, 0.547, 0.56].map((x) => deFrente(x, 0.6)[0]), [1.72, 1.8, 1.95].map((z) => lado(z, 0.5)[0]));
    inteira(c.choqueD, choqueD, vD, uD, [contornoBolso()]);
    const vT = [0.36, 0.4, 0.455, 0.469, 0.53, 0.593, 0.603, 0.65, 0.692, 0.708, 0.75, 0.82, 0.885, 0.91, 0.921, 0.93, 0.939, 0.95, 0.975, 1.03, 1.09];
    const uT = linhas(faixa(lado(-1.68, 0.6)[0], S_CENTRO, 15), faixa(S_CENTRO, S_FIM, 3), [0.68, 0.692].map((x) => deTras(x, 0.6)[0]));
    chapa(m, dobrada(choqueT), dobrar(c.choqueT.c), uT, vT, c.choqueT.fixo);
    const vP = linhas([0.8, 0.88, 0.905, 0.919, 0.93, 0.944, 0.965, 0.985, 1.04, 1.1].map((y) => deTras(0, y)[1]));
    inteira(c.tampa, tampaT, vP, linhas(S_LINHAS, [0.385, 0.41, 0.435, 0.46, 0.485].map((x) => deTras(x, 1)[0])));
    anel(m, ARCO_D, 30);
    anel(m, ARCO_T, 30);
    construirCapo(m);
    m.tinta(0);
    emendasDoArco(paleta);
    colunas(paleta);
    construirTeto(paleta);
    construirAerofolio(paleta);
    molduraLateral(p);
    frisoCromado(paleta);
    canaleta(paleta);
    trilho(p);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  vidroCom(p, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)], linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 7), { largura: 0.022, prof: 0.004 });
  vidroTraseiro(p);
}

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
export const vaoParabrisa: P2[] = macio([[0, 0.012], [0.5, 0.012], [0.985, 0.012, 0.03], [0.985, 0.5], [0.985, 0.985, 0.04], [0.5, 0.985], [0, 0.985]], 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ arcos de roda

/** Moldura do arco na cor do carro: quina viva por fora, face larga e dobra para dentro da caixa. */
function anel(m: Malha, a: typeof ARCO_D, n: number) {
  if (m.leve) n = 22;
  const ks = m.leve ? [-0.06, 0.2, 1] : [-0.06, 0.02, 0.2, 0.6, 1];
  const alt = (k: number) => (k <= 0.02 ? 0 : k < 0.2 ? 0.013 * (k / 0.2) : misturar(0.013, 0.025, (k - 0.2) / 0.8) - 0.002 * suave((k - 0.93) / 0.07));
  const q = faixa(0, 1, n);
  const linha = ks.map((k) =>
    q.map((u): P3 => {
      const f = a.fora.p(u * a.fora.fim);
      const d = a.dentro.p(u * a.dentro.fim);
      const [z, y] = [misturar(f[0], d[0], k), misturar(f[1], d[1], k)];
      const ponta = suave((Math.min(u, 1 - u) - 0.02) / 0.09);
      return fundo(corpo, ...lado(z, y), k < 0 ? 0.0006 : -alt(k) * misturar(0.35, 1, ponta));
    }),
  );
  const borda = linha[linha.length - 1]!;
  const centro: P2 = [borda.reduce((s, b) => s + b[2], 0) / borda.length, 0.36];
  const vira = (dx: number, dr: number) =>
    borda.map((b): P3 => {
      const l = Math.hypot(b[2] - centro[0], b[1] - centro[1]);
      return [b[0] - dx, b[1] + ((b[1] - centro[1]) / l) * dr, b[2] + ((b[2] - centro[0]) / l) * dr];
    });
  if (!m.leve) linha.push(vira(0.005, -0.002));
  linha.push(vira(0.034, 0.005));
  const fim = linha.length;
  m.grade(linha, { fora: [1, 0, 0], limiar: 24, ao: (i) => (i >= fim - 1 ? 0.12 : i === fim - 2 && !m.leve ? 0.45 : i === 0 ? 0.55 : 1) });
}

/** Frestas que cruzam a moldura do arco: para-choques e porta de trás. */
function emendasDoArco(m: Malha) {
  m.tinta(T.vazio, 0.05);
  const cruza = (a: typeof ARCO_D, s: number) => {
    const u = s / a.fora.fim;
    const [f, d] = [a.fora.p(s), a.dentro.p(u * a.dentro.fim)];
    m.grade(
      faixa(0, 1, 5).map((k): P3[] => {
        const g = faixa(-1, 1, 1).map((w) => lado(misturar(f[0], d[0], k) + w * 0.0021, misturar(f[1], d[1], k)));
        const h = k < 0.2 ? 0.013 * (k / 0.2) : misturar(0.013, 0.025, (k - 0.2) / 0.8);
        return g.map((e) => fundo(corpo, ...e, -h - 0.0009));
      }),
      { fora: [1, 0, 0], limiar: 80 },
    );
  };
  if (m.leve) return;
  cruza(ARCO_T, CORTE_C);
}

// ------------------------------------------------------------ capô

const zBeiraCapo = (x: number) => raiz((z) => alturaCapo(x, z) - yFrenteCapo.em(x), zFrenteCapo(x) - 0.1, zFrenteCapo(x) + 0.012);

function construirCapo(m: Malha) {
  // o vinco anda na diagonal: a coordenada lateral relativa a ele mantém a linha limpa
  const k = 0.52;
  // e as linhas de z acompanham a beirada curva da frente
  const zDe = (x: number, w: number) => misturar(zFrenteCapo(x), zFundoCapo.em(Math.min(x, 0.8)), w);
  const relativo: Mapa = {
    sinal: 1,
    p(a, w) {
      const b = Math.abs(a);
      let x = b;
      for (let i = 0; i < 3; i++) x = (b * xVinco(zDe(x, w))) / k;
      const z = zDe(x, w);
      return [Math.sign(a) * x, alturaCapo(x, z), z];
    },
  };
  const de = (x: number, z: number): P2 => [(x * k) / xVinco(z), (z - zFrenteCapo(x)) / (zFundoCapo.em(Math.min(x, 0.8)) - zFrenteCapo(x))];
  const xCanto = xEmendaCapo(Z_CAPO_D);
  const frente = [0, 0.1, 0.2, 0.3, 0.38, 0.46, 0.53, 0.59, 0.63, 0.665, 0.7, xCanto].map((x): P2 => (x === xCanto ? de(x, Z_CAPO_D) : de(x, zBeiraCapo(x))));
  const beira = faixa(Z_CAPO_D, Z_CAPO_T, 9).slice(1).map((z) => de(xEmendaCapo(z), z));
  const tras = faixa(xEmendaCapo(Z_CAPO_T), 0, 8).slice(1).map((x): P2 => de(x, zFundoCapo.em(x)));
  const { c, fixo } = contornar([...frente, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] });
  chapa(m, relativo, c, [0, 0.18, 0.36, 0.47, k - 0.018, k, k + 0.018, 0.6, 0.7], [0.008, 0.022, 0.045, 0.085, 0.15, 0.26, 0.42, 0.65], fixo);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const xm = xEmendaCapo(Z_CAPO_T);
  const pts = faixa(0, 1, m.leve ? 5 : 12).map((k): P3[] => {
    const x = k * (xm - 0.004);
    const zc = zFundoCapo.em(x);
    const yc = alturaCapo(x, zc);
    const w = parabrisa.p(k * 0.99, 0.016);
    const w0 = parabrisa.p(k * 0.99, -0.03);
    return [[x, yc - 0.03, zc + 0.012], [x, yc - 0.01, zc + 0.002], [x, yc - 0.008, zc - 0.01], [misturar(x, w0[0], 0.6), misturar(yc, w0[1], 0.6) - 0.008, misturar(zc, w0[2], 0.6)], [w[0], w[1] + 0.001, w[2] + 0.001]];
  });
  m.grade(m.leve ? pts.map((l) => [l[0]!, l[2]!, l[4]!]) : pts, { fora: [0, 1, 0.3], limiar: 40 });
  if (m.leve) return;
  // forro escuro por baixo: tapa a fresta entre o painel e o pé do vidro, vista de dentro
  m.tinta(T.vazio, 0.2);
  m.grade(pts.filter((_, i) => i % 3 === 0).map((l): P3[] => [soma(l[4]!, [0, -0.012, -0.03]), soma(l[1]!, [0, -0.016, 0.02])]), { fora: [0, 1, 0], limiar: 80 });
  for (let i = 0; i < 10; i++) {
    const l = pts[1 + i]!;
    const q = misturar3(l[2]!, l[3]!, 0.55);
    m.retangulo([q[0], q[1] + 0.0012, q[2]], 0.036, 0.022, [-Math.PI / 2 + 0.25, 0, 0]);
  }
}

// ------------------------------------------------------------ parte preta de cima: colunas, teto e aerofólio

/** Lateral preta entre o friso cromado e o teto, do pé da coluna A até a fresta da tampa. */
function colunas(m: Malha) {
  m.tinta(T.pretoBrilho);
  const topo = [...faixa(1.08, Z_COLA_TOPO, 8), ...faixa(0.2, -1.86, 14)].map((z) => lado(z, calha(z)));
  const fresta = FRESTA_D.slice(1).map(([y, z]) => lado(z, y));
  const baixo: P2[] = [...L([[-2.0, 1.283], [-1.93, 1.283], [Z_COTOVELO, 1.284], [-1.858, 1.289]]), ...faixa(-1.844, 0.862, 20).map((z) => lado(z, cromado.em(z) - 0.004))];
  const trechos: Trecho[] = [{ fixo: topo }, [topo[topo.length - 1]!, ...[...fresta].reverse()], { fixo: [fresta[0]!, ...baixo] }, [baixo[baixo.length - 1]!, ...L([[0.95, 1.172], [1.03, 1.1665], [1.075, 1.144]]), topo[0]!]];
  const { c, fixo } = contornar(...trechos);
  chapa(m, corpo, c, linhas(S_LINHAS, faixa(sZ(0.8), sZ(-1.6), 8)), [1.2, 1.3, 1.4, 1.5, 1.56, 1.59, 1.605, 1.614], fixo);
}

function construirTeto(m: Malha) {
  m.tinta(T.pretoBrilho);
  const ws = m.leve ? [0, 0.03, 0.1, 0.35, 0.68, 1] : [0, 0.015, 0.035, 0.06, ...faixa(0.13, 0.94, 7), 1];
  const as = m.leve ? [0, 0.36, 0.7, 0.9, 1] : LADOS;
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
  if (m.leve) return;
  // teto solar: contorno do vidro grande, quase invisível no preto
  m.tinta(T.vazio, 0.1);
  const z0 = 0.12;
  const z1 = -1.18;
  const linhaZ = (z: number) => faixa(-0.44, 0.44, 8).map((x): P3[] => [[x, alturaTeto(x, z) + 0.0008, z + 0.0025], [x, alturaTeto(x, z) + 0.0008, z - 0.0025]]);
  for (const z of [z0, -0.52, z1]) m.grade(linhaZ(z), { fora: [0, 1, 0], limiar: 80 });
  m.grade(faixa(z0, z1, 10).map((z): P3[] => [0.4375, 0.4425].map((x) => [x, alturaTeto(x, z) + 0.0008, z])), { fora: [0, 1, 0], limiar: 80 });
}

/** Ponta de trás do aerofólio. */
export const pontaAerofolio = (a: number): P3 => [a * 0.612, 1.582 - 0.03 * a * a - 0.006 * a ** 6, -2.142 + 0.04 * a * a + 0.082 * a ** 5];
export const Y_SOB_AEROFOLIO = 1.496;
function construirAerofolio(m: Malha) {
  m.tinta(T.pretoBrilho);
  const as = m.leve ? [0, 0.4, 0.8, 1] : [0, 0.2, 0.4, 0.6, 0.76, 0.88, 0.95, 1];
  const js = m.leve ? [1, 2, 4, 6, 7, 9, 11] : faixa(0, 11, 11);
  const zb = (a: number) => corpo.p(...deTras(a * 0.6, Y_SOB_AEROFOLIO));
  const secao = (a: number): P3[] => {
    const r = soma(teto.p(a, 1), [0, -0.0008, -0.0052]);
    const q = pontaAerofolio(a);
    const b = zb(a);
    const meio = (k: number, sobe: number): P3 => [misturar(r[0], q[0], k), misturar(r[1], q[1], k) + sobe, misturar(r[2], q[2], k)];
    return [soma(r, [0, -0.014, 0.001]), soma(r, [0, -0.003, 0]), soma(r, [0, 0, -0.003]), meio(0.35, 0.003), meio(0.7, 0.004), soma(q, [0, 0.002, 0.012]), soma(q, [0, 0.0004, 0.003]), soma(q, [0, -0.005, 0]), soma(q, [0, -0.024, 0.006]), soma(q, [0, -0.034, 0.02]), [b[0], misturar(q[1] - 0.05, Y_SOB_AEROFOLIO, 0.5), misturar(q[2] + 0.04, b[2], 0.7)], [b[0], Y_SOB_AEROFOLIO, b[2] + 0.004]];
  };
  const fim = secao(1);
  // orelha: a ponta do aerofólio desce pela coluna, rente à fresta da tampa
  const yOrelha = [1.585, 1.584, 1.583, 1.58, 1.572, 1.562, 1.556, 1.548, 1.53, 1.518, 1.506, 1.496];
  const zFresta = new Curva(FRESTA_D);
  const orelha = fim.map((_, j): P3 => {
    const y = yOrelha[j]!;
    const g = soma(noLado(zFresta.em(y) - 0.0045, y), [0.0005, 0, 0]);
    return j === 0 ? soma(g, [-0.012, 0, 0]) : g;
  });
  m.grade([...as.map(secao), orelha].map((l) => js.map((j) => l[j]!)), { fora: [0, 0.4, -1], limiar: 38, ao: (_i, j) => [0.05, 0.7, 1, 1, 1, 1, 1, 1, 0.9, 0.6, 0.4, 0.25][js[j]!]! });
}

/** Borracha que corre do pé do para-brisa até o aerofólio, entre a lateral e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE + 0.004, Z_COLA_TOPO, m.leve ? 4 : 7), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_TETO + 0.02, m.leve ? 5 : 9)];
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha(z));
      const n = normalDe(corpo, ...lado(z, calha(z)));
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraParabrisa(raiz((v) => z - beiraParabrisa(v)[2], -0.05, 1)) : beiraTeto(z);
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      if (m.leve) return [d(-0.1, -0.002), d(0.5, 0.001), d(1.25, -0.004)];
      return [d(-0.1, -0.006), d(0, 0.0009), d(0.5, 0.0003), d(1, 0.001), d(1.25, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: (_i, j) => (m.leve ? 0.7 : [0.2, 1, 0.45, 1, 0.2][j]!) },
  );
}

/** Barra do teto: base preta colada, filete prateado em cima. */
const topoTrilho = new Curva([[-1.86, 1.603], [-1.754, 1.638], [-1.61, 1.655], [-1.447, 1.667], [-1.244, 1.679], [-1.043, 1.689], [-0.845, 1.697], [-0.55, 1.7], [-0.355, 1.7], [-0.067, 1.687], [0.027, 1.671], [0.121, 1.64], [0.193, 1.606]]);
const xTrilho = new Curva([[-1.86, 0.489], [-1.62, 0.506], [-1.2, 0.522], [-0.6, 0.534], [-0.09, 0.536], [0.193, 0.53]]);
function trilho(p: Pecas) {
  const m = p.paleta;
  const zs = m.leve ? [0.193, 0.06, -0.09, -0.8, -1.62, -1.86] : [0.193, 0.15, 0.09, 0.02, -0.09, -0.4, -0.8, -1.2, -1.62, -1.72, -1.8, -1.86];
  const larg = (z: number) => 0.0145 * misturar(0.35, 1, suave(Math.min(0.193 - z, z + 1.86) / 0.12));
  const secao = (z: number): P3[] => {
    const [x, y, l] = [xTrilho.em(z), topoTrilho.em(z), larg(z)];
    const pe = (dx: number) => Math.min(alturaTeto(x + dx, z) - 0.002, y - 0.002);
    const e = 0.0065;
    return [[x + l + 0.004, pe(l + 0.004), z], [x + l + 0.001, misturar(pe(l), y, 0.6), z], [x + l * 0.82, y - e * 0.5, z], [x + l * 0.4, y - 0.0012, z], [x - l * 0.4, y - 0.0012, z], [x - l * 0.82, y - e * 0.5, z], [x - l - 0.001, misturar(pe(-l), y, 0.6), z], [x - l - 0.004, pe(-l - 0.004), z]];
  };
  m.tinta(T.pretoBrilho);
  const pretas = m.leve ? [0, 2, 5, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
  m.grade(zs.map((z) => { const s = secao(z); return pretas.map((j) => s[j]!); }), { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.ligaDiamante, 0.9);
  const meio = zs.filter((z) => z <= -0.089 && z >= -1.6201);
  if (m.leve) m.grade(meio.map((z) => { const s = secao(z); return [1, 3, 4, 6].map((j): P3 => soma(s[j]!, [j < 3.5 ? 0.0012 : -0.0012, 0.0012, 0])); }), { fora: [0, 1, 0], limiar: 60 });
  else m.grade(meio.map((z) => secao(z).slice(1, 7).map((q, j): P3 => [q[0] + (j < 3 ? 0.0012 : -0.0012), q[1] + 0.0012, q[2]])), { fora: [0, 1, 0], limiar: 60 });
  // alma da barra na cor da carroceria: só aparece por baixo, na sombra da barra
  p.pintura.tinta(0, 0.3);
  p.pintura.grade(meio.map((z): P3[] => { const y = topoTrilho.em(z) - 0.0035; return [[xTrilho.em(z) - 0.008, y, z], [xTrilho.em(z) + 0.008, y, z]]; }), { fora: [0, -1, 0], limiar: 80 });
  p.pintura.tinta(0);
}

// ------------------------------------------------------------ vidros laterais

function molduraLateral(p: Pecas) {
  const m = p.paleta;
  const v = contorno().vidros;
  if (m.leve) {
    // parado: vidro inteiriço com as colunas pretas por cima
    const cima = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => lado(z, sobFriso(z, 0.008)));
    const baixo = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => lado(z, z < -1.9 ? 1.2315 : baseVidro.em(z) + 0.004));
    p.vidro.painel(corpo, [...cima(0.84, -1.8, 9), ...baixo(-1.8, 0.84, 5)], { us: S_LINHAS, vs: [1.38, 1.5], prof: 0.003 });
    m.tinta(T.pretoBrilho);
    const faixaPreta = (a: (y: number) => number, b: (y: number) => number) => {
      const p4 = (f: (y: number) => number) => faixa(0, 1, 2).map((k) => { const y0 = baseVidro.em(f(1.19)); return lado(f(misturar(y0, 1.57, k)), misturar(y0, sobFriso(f(1.57), 0.008), k)); });
      m.painel(corpo, [...p4(a), ...p4(b).reverse()], { us: [], vs: [], prof: 0.001 });
    };
    faixaPreta(...VAO_B);
    faixaPreta(...VAO_C);
    m.painel(corpo, L([[-1.68, 1.2315], [-1.7, 1.24], [-1.822, 1.27], [-1.845, 1.294], [-1.862, 1.289], [Z_COTOVELO, 1.284], [-2.07, 1.284], [-2.1085, 1.236], [-1.95, 1.2315]]), { us: S_LINHAS, vs: [], prof: 0.0012 });
    m.painel(corpo, [...cima(0.84, -1.8, 9), ...faixa(-1.8, 0.8, 9).map((z) => lado(z, sobFriso(z, MOLDURA)))], { us: [], vs: [], prof: 0.0015 });
    return;
  }
  // fundo preto dos vidros, por dentro do friso, e a tira que segue até a tampa
  const fora = [
    lado(0.853, 1.149), ...faixa(0.848, -1.84, 20).map((z) => lado(z, cromado.em(z) - 0.004)), ...L([[-1.862, 1.289], [Z_COTOVELO, 1.284], [-2.07, 1.284], [-2.1085, 1.236]]),
    ...faixa(-2.0, 0.84, 10).map((z) => lado(z, z < -1.9 ? 1.2315 : baseVidro.em(z) + 0.0004)),
  ];
  m.tinta(T.pretoBrilho);
  const US = S_LINHAS;
  const VS = [1.28, 1.38, 1.48, 1.56];
  m.painel(corpo, deslocar(fora, -0.0012), { us: US, vs: VS, prof: 0.0012, furos: [v.frente, v.tras, v.fixo, v.vigia], borda: [[0, 0], [0.001, 0.001], [0.0012, 0.008]] });
  for (const vao of [v.frente, v.tras, v.fixo, v.vigia]) vidroCom(p, corpo, vao, US, VS, { largura: 0.006, prof: 0.005 });
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.83, -1.6, 16).map((z) => lado(z, baseVidro.em(z) + 0.0055)), 0.01, 0.0012);
  // emendas das portas nas colunas pretas
  m.tinta(T.vazio, 0.05);
  const sobe = (f: (y: number) => number, dz: number) => faixa(1.186, 1.56, 5).map((y) => lado(f(y) + dz, Math.min(y, sobFriso(f(y), 0.014))));
  risco(m, corpo, sobe(VAO_B[0], -0.036), 0.0045, -0.0002);
  risco(m, corpo, sobe(VAO_C[1], 0.049), 0.0045, -0.0002);
}

/** Friso acetinado que contorna os vidros e dobra para trás na coluna. */
function frisoCromado(m: Malha) {
  const linha: P2[] = [lado(0.8605, 1.152), ...faixa(0.852, -1.5, m.leve ? 8 : 22).map((z) => lado(z, sobFriso(z, 0.0075))), ...(m.leve ? [-1.6, -1.72] : [-1.54, -1.575, -1.615, -1.68, -1.75, -1.81]).map((z) => lado(z, sobFriso(z, 0.0085))), ...L(m.leve ? [[-1.845, 1.292], [-1.895, 1.2795], [-2.075, 1.281]] : [[-1.845, 1.292], [-1.866, 1.2815], [-1.895, 1.2795], [-1.98, 1.2795], [-2.075, 1.281]])];
  m.tinta(T.ligaDiamante);
  const n = linha.length;
  m.grade(
    linha.map((q, i) => {
      const a = linha[Math.max(0, i - 1)]!;
      const b = linha[Math.min(n - 1, i + 1)]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const w = 0.0068;
      const d: P2 = [(-(b[1] - a[1]) / l) * w, ((b[0] - a[0]) / l) * w];
      return ((m.leve ? [[1, -0.0004], [0, 0.0045], [-1, -0.0004]] : [[1, -0.0004], [0.6, 0.0042], [-0.6, 0.0042], [-1, -0.0004]]) as P2[]).map(([k, h]) => fundo(corpo, q[0] + d[0] * k, q[1] + d[1] * k, -h));
    }),
    { fora: [1, 0.2, 0], limiar: 60 },
  );
}

const espelhar = (l: P2[]) => [...l, ...[...l].reverse().map(([s, t]): P2 => [2 * S_FIM - s, t])];
/** Parte transparente do vidro de trás; em volta dela o vidro é pintado de preto. */
export const vaoTras = () => {
  const q = (x: number, y: number, r?: number) => [...deTras(x, y), r];
  return espelhar(macio([q(0.0004, 1.262), q(0.3, 1.262), q(0.622, 1.266, 0.02), q(0.612, 1.31, 0.02), q(0.6, 1.33, 0.02), q(0.575, 1.43), q(0.56, 1.478, 0.03), q(0.3, 1.482), q(0.0004, 1.482)]));
};
function vidroTraseiro(p: Pecas) {
  const m = p.paleta;
  const zF = new Curva(FRESTA_D);
  const borda = [1.238, 1.27, 1.3, 1.34, 1.38, 1.42, 1.46, 1.498].map((y): P2 => lado(zF.em(y) - 0.0045, y));
  const fora = espelhar([deTras(0.0004, 1.238), deTras(0.3, 1.238), deTras(0.5, 1.238), deTras(0.6, 1.238), ...borda, deTras(0.5, Y_SOB_AEROFOLIO + 0.004), deTras(0.3, Y_SOB_AEROFOLIO + 0.004), deTras(0.0004, Y_SOB_AEROFOLIO + 0.004)]);
  const vao = vaoTras();
  if (m.leve) {
    const [f, d] = [ralo(m, corpo, fora).c, ralo(m, corpo, vao, undefined, 0.02).c];
    const u = [S_CENTRO, S_FIM, 2 * S_FIM - S_CENTRO];
    m.tinta(T.pretoBrilho);
    m.painel(corpo, f, { us: u, vs: [1.38], furos: [d] });
    p.vidro.painel(corpo, d, { us: u, vs: [1.38], prof: 0.0008 });
    return;
  }
  const us = linhas(faixa(borda[7]![0], S_CENTRO, 6), faixa(S_CENTRO, 2 * S_FIM - S_CENTRO, 9), faixa(2 * S_FIM - S_CENTRO, 2 * S_FIM - borda[7]![0], 6));
  const vs = [1.2, 1.26, 1.32, 1.38, 1.44];
  m.tinta(T.pretoBrilho);
  m.painel(corpo, fora, { us, vs, furos: [vao], borda: [[0, 0], [0.0014, 0.0006], [0.002, 0.008]] });
  p.vidro.painel(corpo, vao, { us, vs, prof: 0.0008 });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const us = S_LINHAS.filter((_, i) => i % 2 === 0);
  const vs = [0.44, 0.5, 0.56, 0.66, 0.8, 1.0];
  const nz = m.leve ? 4 : 14;
  const arcoFora = (a: typeof ARCO_D, de: number, ate: number, n: number, k: number) => {
    const c: P2 = [a === ARCO_D ? 1.33 : -1.38, 0.4];
    return faixa(de, ate, n).map((q) => { const [z, y] = a.fora.p(q * a.fora.fim); return lado(c[0] + (z - c[0]) * k, c[1] + (y - c[1]) * k); });
  };
  const zs = (de: number, ate: number, y: (z: number) => number, n: number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  m.painel(
    corpo,
    [
      lado(1.79, 0.985), lado(1.7, 1.03), ...faixa(1.6, 1.2, 4).map((z): P2 => [emendaCapoST(z)[0], T_CINTURA - 0.012]), lado(1.05, 1.13), ...zs(0.95, -1.86, (z) => baseVidro.em(z) + 0.006, nz), lado(-1.98, 1.16), lado(-2.03, 1.1), lado(-2.03, 1.0),
      lado(-1.95, 0.93), ...arcoFora(ARCO_T, 0.66, 0.04, nz + 2, 1.03), [sZ(-0.8), 0.33], [sZ(0.8), 0.33], ...arcoFora(ARCO_D, 0.95, 0.3, nz + 2, 1.03), lado(1.72, 0.9),
    ],
    { us, vs, prof: 0.02 },
  );
  m.painel(corpo, [lado(1.13, 1.09), lado(0.84, 1.13), lado(0.84, 1.2), lado(1.0, 1.19), lado(1.08, 1.16)], { us, vs: [], prof: 0.012 });
  // sob o capô, em volta da tampa e na coluna de trás
  m.painel(capo, [[0, 1.33], ...faixa(0.1, 0.72, 5).map((x): P2 => [x, zFundoCapo.em(x) - 0.05]), [0.775, 1.2], [0.775, 1.55], [0.74, 1.76], [0.66, 1.95], [0.55, 2.07], [0.4, 2.15], [0, 2.235]], { us: faixa(0, 0.7, 5), vs: faixa(1.3, 2.1, 6), prof: 0.013 });
  const faixaTampa = R([[0.64, 1.228], [0.64, 0.918], [0.63, 0.832], [0.6, 0.78], [0.5, 0.77], [0, 0.775]]);
  const foraTampa = R([[0, 0.71], [0.5, 0.705], [0.64, 0.72], [0.69, 0.76], [0.715, 0.832], [0.72, 0.918], [0.72, 1.228]]);
  m.painel(corpo, [...faixaTampa, ...foraTampa], { us, vs, prof: 0.016 });
  const zF = new Curva(FRESTA_D);
  const ys = [1.225, 1.3, 1.38, 1.46, 1.54, 1.59];
  m.painel(corpo, [...ys.map((y) => lado(zF.em(y) + 0.03, y)), ...[...ys].reverse().map((y) => lado(zF.em(y) - 0.035, y))], { us, vs: [], prof: 0.012 });
}

export const zCentroTras = zCauda;
