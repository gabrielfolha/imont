/** Chapas, plásticos, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { cruz, deslocar, faixa, fundo, linhas, misturar, normalDe, normalizar, soma, sub, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { chapa, contornar, macio, risco, vidroCom } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  CAIXA_D, CAIXA_T, S_FIM, Z_CANTO_CAPO, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_TETO, alturaCapo, alturaTeto, altoVidro, beiraParabrisa, beiraTeto, calha, capo, cintura, corpo, deFrente, deTras,
  lado, naCaixa, noLado, parabrisa, perfilPorta, teto, xEmenda, xRessalto, yBorda, yEmenda, zBorda, zFundoCapo,
} from './forma';
import type { Caixa } from './forma';

export const L = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));
export const F = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
export const R = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deTras(x!, y!));
/** O mesmo com raio de canto no terceiro valor. */
export const Fr = (l: readonly (readonly number[])[]) => l.map(([x, y, r]) => [...deFrente(x!, y!), r]);
export const Rr = (l: readonly (readonly number[])[]) => l.map(([x, y, r]) => [...deTras(x!, y!), r]);
export const Lr = (l: readonly (readonly number[])[]) => l.map(([z, y, r]) => [...lado(z!, y!), r]);
const arco = (c: Caixa, de: number, ate: number, n: number) => faixa(de, ate, n).map((g) => lado(...naCaixa(c, c.vinco, g)));

/** Ângulos do vinco do para-lama em que cada emenda encontra a caixa de roda. */
export const CORTES = { baseD: 8.6, choqueD: 56.2, portaD: 140, soleiraD: 172.7, soleiraT: 7.3, portaT: 77, choqueT: 124, baseT: 157.4 };
export const Y_PLASTICO_D = 0.43;
export const Y_PLASTICO_T = 0.56;
/** Alto do plástico das portas a cada z. */
export const PLASTICO_PORTA: P2[] = [[0.747, 0.42], [0.6, 0.437], [0.4, 0.445], [0.1, 0.448], [-0.2, 0.448], [-0.4, 0.447], [-0.6, 0.439], [-0.75, 0.42]];

export const GRADE = {
  lado: [[0.546, 0.945], [0.545, 0.9], [0.541, 0.872], [0.53, 0.835], [0.512, 0.802], [0.486, 0.787]] as P2[],
  baixo: 0.786,
};
export const FAROL = {
  /** De dentro para fora, por baixo (vista de frente), e a volta por fora (vista de lado). */
  baixo: [[0.549, 0.884], [0.582, 0.881], [0.606, 0.867], [0.638, 0.847], [0.69, 0.84], [0.745, 0.84]] as P2[],
  fora: [[1.84, 0.843], [1.79, 0.855], [1.745, 0.878], [1.702, 0.91], [1.672, 0.94], [1.66, 0.957], [1.668, 0.967], [1.72, 0.97], [Z_CANTO_CAPO, 0.9705]] as P2[],
};
export const FENDA: (readonly number[])[] = [[0, 0.738], [0.3, 0.738], [0.6, 0.738], [0.742, 0.728, 0.05], [0.795, 0.655, 0.05], [0.785, 0.557, 0.025], [0.605, 0.555, 0.025], [0.522, 0.655, 0.03], [0.3, 0.655], [0, 0.655]];
export const BOCA: (readonly number[])[] = [[0, 0.576], [0.25, 0.576], [0.475, 0.575, 0.03], [0.553, 0.47, 0.02], [0.566, Y_PLASTICO_D, 0]];
export const LANTERNA = {
  /** Vista de lado, da emenda do para-choque até o alto. */
  fora: [[-1.772, 1.0], [-1.72, 1.058], [-1.69, 1.098], [-1.687, 1.112], [-1.715, 1.135], [-1.79, 1.148], [-1.88, 1.152]] as P2[],
  cima: [[0.655, 1.155], [0.56, 1.156], [0.47, 1.154], [0.415, 1.146], [0.391, 1.132]] as P2[],
  baixo: [[0.391, 1.132], [0.408, 1.1], [0.447, 1.048], [0.48, 1.031], [0.617, 1.028]] as P2[],
  canto: [[0.617, 1.028], [0.65, 1.004], [0.71, 0.985], [0.76, 0.975]] as P2[],
  fundo: [[-1.9, 0.967], [-1.83, 0.975], [-1.772, 1.0]] as P2[],
};
/** Linha entre a cor do carro e o preto, da coluna de trás até a tampa, na vista de lado. */
export const DIVISA: P2[] = [[-1.262, 1.462], [-1.36, 1.456], [-1.45, 1.446], [-1.51, 1.432], [-1.57, 1.4], [-1.65, 1.323], [-1.74, 1.23], [-1.785, 1.207]];
/** Beirada de trás da faixa dos vidros. */
const COLUNA_D: (readonly number[])[] = [[-1.262, 1.462, 0.012], [-1.292, 1.38], [-1.332, 1.275, 0.03], [-1.3, 1.236, 0.02], [-1.2, 1.2235]];

function contornos() {
  const c0 = (y: number): P2 => deFrente(0, y);
  const c1 = (y: number): P2 => deTras(0, y);
  const cint = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => lado(z, cintura.em(z) - 0.002));

  const frentePorta = L([[0.863, 0.76], [0.866, 0.85], [0.862, 0.97], [0.854, 1.05], [0.85, 1.088]]);
  const colunaB = L([[-0.204, 0.447], [-0.195, 0.55], [-0.19, 0.68], [-0.195, 0.8], [-0.207, 0.95], [-0.222, 1.05], [-0.238, 1.146]]);
  const trasPorta = L([[-1.19, 0.94], [-1.187, 1.01], [-1.175, 1.1], [-1.156, 1.215]]);
  const plastico = L(PLASTICO_PORTA);
  const seamD = L([[1.681, 0.882], [1.702, 0.91]]);
  const seamT = L([[-1.685, 0.88], [-1.73, 0.94]]);

  const farolCima = faixa(0.745, 0.549, 8).map((x) => deFrente(x, yBorda.em(x) - 0.003));
  const farol: P2[] = [...F(FAROL.baixo), ...L(FAROL.fora), ...farolCima];

  const paralama = contornar(
    { fixo: arco(CAIXA_D, CORTES.choqueD, CORTES.portaD, 20) },
    frentePorta,
    cint(0.85, 1.05, 4).slice(1),
    faixa(1.055, Z_CANTO_CAPO, 11).map((z) => lado(z, yEmenda.em(z))),
    L([...FAROL.fora].reverse().slice(0, 6)),
    [...seamD].reverse(),
  );
  const portaD = contornar({ fixo: arco(CAIXA_D, CORTES.portaD, CORTES.soleiraD, 10) }, plastico.slice(0, 5), colunaB, cint(-0.238, 0.85, 7), [...frentePorta].reverse());
  const portaT = contornar([colunaB[0]!, ...plastico.slice(5)], { fixo: arco(CAIXA_T, CORTES.soleiraT, CORTES.portaT, 14) }, trasPorta, cint(-1.156, -0.238, 6), [...colunaB].reverse());
  const lateral = contornar(
    { fixo: arco(CAIXA_T, CORTES.portaT, CORTES.choqueT, 10) },
    seamT,
    L(LANTERNA.fora),
    R([[0.7, 1.154], [0.655, 1.155]]),
    R([[0.672, 1.18], [0.69, 1.203]]),
    L([...DIVISA].reverse()),
    macio(Lr(COLUNA_D)).slice(1),
    [...trasPorta].reverse(),
  );
  const fenda = macio(Fr(FENDA));
  const boca = macio(Fr(BOCA));
  const choqueD = contornar(
    boca,
    F([[0.65, Y_PLASTICO_D], [0.73, Y_PLASTICO_D], [0.79, Y_PLASTICO_D]]),
    { fixo: arco(CAIXA_D, CORTES.baseD, CORTES.choqueD, 12) },
    seamD,
    L([...FAROL.fora].reverse().slice(6)),
    F([...FAROL.baixo].reverse()),
    F([...GRADE.lado].slice(2)),
    F([[0.3, GRADE.baixo], [0, GRADE.baixo]]),
    { fixo: [c0(GRADE.baixo), c0(0.738)] },
    fenda,
    { fixo: [c0(0.655), c0(0.576)] },
  );
  const beiraTampa: P2[] = [[0.617, 1.028], [0.6175, 0.95], [0.6155, 0.86], [0.602, 0.79], [0.577, 0.738], [0.535, 0.708], [0.48, 0.7025]];
  const tampa = contornar(
    { fixo: [c1(0.7025), c1(1.2)] },
    R([[0, 1.2], [0.3, 1.2], [0.55, 1.2015], [0.69, 1.203]]),
    R([[0.672, 1.18], [0.655, 1.155]]),
    R(LANTERNA.cima),
    R(LANTERNA.baixo),
    R(beiraTampa),
    [c1(0.7025)],
  );
  const choqueT = contornar(
    { fixo: arco(CAIXA_T, CORTES.choqueT, CORTES.baseT, 9) },
    L([[-1.86, Y_PLASTICO_T], [-1.95, Y_PLASTICO_T]]),
    R([[0.68, Y_PLASTICO_T], [0.5, Y_PLASTICO_T], [0.25, Y_PLASTICO_T], [0, Y_PLASTICO_T]]),
    { fixo: [c1(Y_PLASTICO_T), c1(0.7)] },
    R([[0, 0.7], ...[...beiraTampa].reverse()]),
    R(LANTERNA.canto),
    L(LANTERNA.fundo),
    [...seamT].reverse(),
  );
  const lanterna: P2[] = [...L(LANTERNA.fora), ...R(LANTERNA.cima), ...R(LANTERNA.baixo).slice(1), ...R(LANTERNA.canto).slice(1), ...L(LANTERNA.fundo).slice(0, -1)];
  return { farol, paralama, portaD, portaT, lateral, choqueD, choqueT, tampa, lanterna, fenda, boca, vidros: vaosLaterais(), colunaB, trasPorta };
}

function vaosLaterais() {
  const baixo = (z: number, r = 0.012) => [...lado(z, cintura.em(z) + 0.016), r];
  const cima = (z: number, r = 0) => [...lado(z, altoVidro.em(z) - 0.012), r];
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], 4).slice(0, -1);
  return {
    frente: fecha([baixo(0.3, 0), baixo(-0.135), cima(-0.2, 0.018), ...[-0.1, 0.05, 0.2, 0.35, 0.5, 0.62].map((z) => cima(z)), cima(0.735, 0.012), baixo(0.735)]),
    tras: fecha([baixo(-0.7, 0), baixo(-0.978), cima(-0.985, 0.03), ...[-0.85, -0.7, -0.55].map((z) => cima(z)), cima(-0.362, 0.018), baixo(-0.35)]),
    vigia: fecha([baixo(-1.18, 0), [...lado(-1.288, 1.258), 0.03], [...lado(-1.222, 1.438), 0.022], cima(-1.112, 0.016), baixo(-1.092)]),
  };
}

let memo: ReturnType<typeof contornos> | null = null;
export const contorno = () => (memo ??= contornos());

// ------------------------------------------------------------ linhas da malha

const xF = (x: number) => deFrente(x, 0.7)[0];
const zS = (z: number) => lado(z, 0.7)[0];
const xT = (x: number) => deTras(x, 0.7)[0];
export const S_LINHAS = linhas(
  faixa(0, xF(0.45), 4), faixa(xF(0.45), xF(0.8), 9), faixa(xF(0.8), zS(1.2), 7), faixa(zS(1.2), zS(-1.2), 13), faixa(zS(-1.2), zS(-1.7), 4), faixa(zS(-1.7), xT(0.5), 9), faixa(xT(0.5), S_FIM, 3),
);
export const T_LINHAS = linhas(
  perfilPorta.linhas(0.09, 0.22, 1.12), [0.8, 0.812], [1.02, 1.045, 1.06, 1.075, 1.0855, 1.104].map((t) => t + 0.0002),
  // traseira: beiço da tampa e degrau do canto
  [0.832, 0.838, 0.844].map((y) => deTras(0.75, y)[1]), [1.093, 1.105, 1.118, 1.16, 1.18, 1.2].map((y) => deTras(0.5, y)[1]), faixa(1.2, 1.44, 4),
);

const PRETO = [0.011, 0.012, 0.014, 1] as const;
const LADOS = [0, 0.2, 0.4, 0.58, 0.74, 0.86, 0.94, 1];

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno();
  m.tinta(0);
  m.corVertice(1, 1, 1, 1);
  vidro.corVertice(0.008, 0.01, 0.011, 0.5);
  const inteira = (k: { c: P2[]; fixo: AoLongo }) => chapa(m, corpo, k.c, S_LINHAS, T_LINHAS, k.fixo);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.portaT);
    inteira(c.lateral);
    inteira(c.choqueD);
    inteira(c.choqueT);
    inteira(c.tampa);
    anelCor(m, CAIXA_D, CORTES.baseD, CORTES.soleiraD);
    anelCor(m, CAIXA_T, CORTES.soleiraT, CORTES.baseT);
    construirCapo(m);
    anelPlastico(paleta, CAIXA_D, -15.5, 191);
    anelPlastico(paleta, CAIXA_T, -10, 187);
    emendasDoAnel(paleta);
    plasticosDeBaixo(paleta);
    m.corVertice(...PRETO);
    construirTeto(m);
    construirAerofolio(m);
    m.corVertice(1, 1, 1, 1);
    faixaDosVidros(p);
    canaleta(paleta);
    friso(paleta);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  vidroCom(p, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)], linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 6), { largura: 0.022, prof: 0.004 });
  vidroTraseiro(p);
}

// ------------------------------------------------------------ caixas de roda

const SALTO_COR = 0.0165;
const SALTO_PLASTICO = 0.0225;
/** Ponto da aba do para-lama: k de 0 (vinco) a 1 (plástico). */
export function naAba(c: Caixa, grau: number, k: number, mais = 0): { p: P3; n: P3 } {
  const [z0, y0] = naCaixa(c, c.vinco, grau);
  const [z1, y1] = naCaixa(c, c.plastico, grau);
  const [s, t] = lado(misturar(z0, z1, k), misturar(y0, y1, k));
  const h = SALTO_COR * (1 - (1 - Math.max(0, Math.min(1, k))) ** 1.8);
  return { p: fundo(corpo, s, t, -h - mais), n: normalDe(corpo, s, t) };
}
function anelCor(m: Malha, c: Caixa, de: number, ate: number) {
  const n = m.leve ? 16 : 34;
  const gs = faixa(de, ate, n);
  const ks = m.leve ? [0, 0.3, 1.04] : [0, 0.14, 0.32, 0.6, 1.04];
  m.grade([gs.map((g) => naAba(c, g, -0.05, -0.0006).p), ...ks.map((k) => gs.map((g) => naAba(c, g, k).p))], { fora: [1, 0, 0], limiar: 7, ao: (i) => (i === 0 ? 0.6 : 1) });
}
function anelPlastico(m: Malha, c: Caixa, de: number, ate: number) {
  const n = m.leve ? 16 : 36;
  const gs = faixa(de, ate, n);
  const em = (k: number, h: number, dx = 0) =>
    gs.map((g): P3 => {
      const [z0, y0] = naCaixa(c, c.plastico, g);
      const [z1, y1] = naCaixa(c, c.vao, g);
      const [s, t] = lado(misturar(z0, z1, k), misturar(y0, y1, k));
      const q = fundo(corpo, s, t, -h);
      return [q[0] - dx, q[1], q[2]];
    });
  m.tinta(T.plasticoGasto);
  const H = SALTO_PLASTICO;
  const l = m.leve
    ? [em(0, 0.008), em(0.05, H), em(0.92, H - 0.001), em(1, H - 0.007), em(0.99, H, 0.05)]
    : [em(0, 0.008), em(0.01, H - 0.002), em(0.06, H), em(0.5, H + 0.0002), em(0.9, H - 0.001), em(0.98, H - 0.004), em(1, H - 0.009), em(1, H, 0.022), em(0.97, H, 0.055)];
  m.grade(l, { fora: [1, 0, 0], limiar: 40, ao: (i) => (i >= l.length - 1 ? 0.12 : i === 0 ? 0.3 : i === l.length - 2 ? 0.5 : 1) });
}

/** Tira fina por pontos com normal: emenda desenhada por cima de uma peça inteira. */
export function fita(m: Malha, l: { p: P3; n: P3 }[], largura: number) {
  m.grade(
    l.map(({ p, n }, i) => {
      const t = normalizar(sub(l[Math.min(l.length - 1, i + 1)]!.p, l[Math.max(0, i - 1)]!.p));
      const d = normalizar(cruz(n, t));
      return [soma(p, d, largura / 2), soma(p, d, -largura / 2)];
    }),
    { fora: l[l.length >> 1]!.n, limiar: 80 },
  );
}
function emendasDoAnel(m: Malha) {
  if (m.leve) return;
  m.tinta(T.vazio, 0.05);
  const reta = (c: Caixa, g0: number, g1: number, de = 0, ate = 1) => fita(m, faixa(de, ate, 5).map((k) => naAba(c, misturar(g0, g1, k), k, 0.0007)), 0.0042);
  reta(CAIXA_D, CORTES.choqueD, 58);
  reta(CAIXA_T, CORTES.choqueT, 122.6);
  reta(CAIXA_T, CORTES.portaT, 74.8);
  // corte da porta da frente: desce por dentro da aba até o plástico
  const desce: P2[] = [[140, 0], [146, 0.13], [153, 0.32], [161, 0.51], [167, 0.62], [172.5, 0.7]];
  fita(m, desce.map(([g, k]) => naAba(CAIXA_D, g, k, 0.0007)), 0.0042);
}

/** Plástico da base: soleira com o pedaço preso nas portas, canto do para-choque da frente e para-choque de trás. */
function plasticosDeBaixo(m: Malha) {
  m.tinta(T.plasticoGasto);
  const alto = (z: number) => {
    const l = PLASTICO_PORTA;
    let i = 0;
    while (i < l.length - 2 && z < l[i + 1]![0]) i++;
    return misturar(l[i]![1], l[i + 1]![1], (z - l[i]![0]) / (l[i + 1]![0] - l[i]![0]));
  };
  const zs = linhas(faixa(-0.875, 0.862, m.leve ? 8 : 14));
  const secao: [number, (a: number) => number][] = m.leve
    ? [[0, (a) => a + 0.004], [0.013, (a) => a - 0.003], [0.013, () => 0.346], [0.001, () => 0.336], [0.014, () => 0.325], [0.01, () => 0.262], [-0.05, () => 0.247]]
    : [[0, (a) => a + 0.004], [0.0105, (a) => a - 0.001], [0.0135, (a) => a - 0.006], [0.012, (a) => a - 0.045], [0.015, () => 0.352], [0.013, () => 0.344], [0.0, () => 0.3395], [0.0, () => 0.334], [0.013, () => 0.33], [0.017, () => 0.322], [0.013, () => 0.272], [0.002, () => 0.254], [-0.06, () => 0.247]];
  m.grade(zs.map((z) => secao.map(([h, y]) => fundo(corpo, ...lado(z, y(alto(z))), -h))), { fora: [1, 0, 0], limiar: 32, ao: (_i, j) => (secao[j]![0] <= 0.001 ? 0.35 : 1) });
  if (!m.leve) {
    m.tinta(T.vazio, 0.05);
    for (const [z, d] of [[0.822, 0.012], [-0.205, 0]] as const) fita(m, [0.448, 0.42, 0.39, 0.36, 0.345].map((y) => { const [s, t] = lado(z - d * (0.45 - y) * 10, y); return { p: fundo(corpo, s, t, -0.0155), n: normalDe(corpo, s, t) }; }), 0.0042);
    m.tinta(T.plasticoGasto);
  }
  const dobra: P2[] = [[0, 0], [0.002, 0.0012], [0.0035, 0.004], [0.004, 0.016]];
  const plano = (a: P2, b: P2) => (Math.abs(a[0]) < 1e-6 && Math.abs(b[0]) < 1e-6) || (Math.abs(a[0] - S_FIM) < 1e-6 && Math.abs(b[0] - S_FIM) < 1e-6);
  const borda = (c: Caixa, de: number, ate: number, n: number) => faixa(de, ate, n).map((g) => lado(...naCaixa(c, c.plastico, g, -0.012)));
  // frente
  const bocaBaixo = contorno().boca.slice(-1);
  m.painel(corpo, [deFrente(0, 0.374), deFrente(0.35, 0.374), deFrente(0.545, 0.374), ...bocaBaixo, ...F([[0.65, Y_PLASTICO_D - 0.002], [0.74, Y_PLASTICO_D - 0.002], [0.8, Y_PLASTICO_D - 0.002]]), ...borda(CAIXA_D, 9.5, -15, 6), ...F([[0.74, 0.228], [0.6, 0.227], [0.4, 0.226], [0.2, 0.226], [0, 0.226]])], {
    us: S_LINHAS, vs: [0.24, 0.26, 0.285, 0.33, 0.38], prof: -0.005, borda: dobra, parado: plano,
  });
  // traseira
  m.painel(corpo, [...R([[0, Y_PLASTICO_T - 0.003], [0.25, Y_PLASTICO_T - 0.003], [0.5, Y_PLASTICO_T - 0.003], [0.7, Y_PLASTICO_T - 0.003]]), ...L([[-1.95, Y_PLASTICO_T - 0.003], [-1.85, Y_PLASTICO_T - 0.003]]), ...borda(CAIXA_T, 155, 189, 7), ...L([[-1.86, 0.3], [-1.95, 0.306]]), ...R([[0.6, 0.312], [0.5, 0.33], [0.25, 0.335], [0, 0.335]])], {
    us: S_LINHAS, vs: [0.36, 0.4, 0.44, 0.48, 0.52], prof: -0.005, borda: dobra, parado: plano,
  });
}

// ------------------------------------------------------------ capô

function construirCapo(m: Malha) {
  const xc = xEmenda.em(Z_CANTO_CAPO);
  const frente = linhas(faixa(0, 0.45, 4), faixa(0.45, xc, 8)).map((x): P2 => [x, zBorda(x)]);
  const beira = faixa(Z_CANTO_CAPO, 1.057, 13).map((z): P2 => [xEmenda.em(z), z]);
  const tras = [0.7, 0.66, 0.6, 0.54, 0.46, 0.36, 0.24, 0.12, 0].map((x): P2 => [x, zFundoCapo.em(x)]);
  const { c, fixo } = contornar([...frente, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] });
  // a coordenada lateral relativa ao ressalto mantém a linha dele limpa
  const k = 0.37;
  const rel: Mapa = { sinal: -1, p: (a, z) => { const x = (a * xRessalto.em(z)) / k; return [x, alturaCapo(x, z), z]; } };
  const conv = ([x, z]: P2): P2 => [(x * k) / xRessalto.em(z), z];
  chapa(m, rel, c.map(conv), [0, 0.15, 0.27, 0.35, k - 0.008, k + 0.006, k + 0.02, k + 0.035, 0.48, 0.56, 0.62, 0.66, 0.7, 0.76], [1.1, 1.18, 1.27, 1.38, 1.5, 1.62, 1.72, 1.8, 1.87, 1.93, 1.98, 2.02, 2.05, 2.075, 2.095, 2.112, 2.126, 2.138], fixo);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const xs = faixa(0, 0.7, m.leve ? 5 : 10);
  m.grade(
    xs.map((x): P3[] => {
      const a = x / 0.715;
      const w = parabrisa.p(a, 0.03);
      const w0 = parabrisa.p(a, -0.01);
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      return [[x, yc - 0.05, zc + 0.03], [x, yc - 0.03, zc + 0.004], [x, yc - 0.026, zc - 0.01], [x, misturar(yc, w0[1], 0.6) - 0.02, misturar(zc, w0[2], 0.6)], [x, w[1] + 0.002, w[2] + 0.002]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
}

// ------------------------------------------------------------ teto e aerofólio

function construirTeto(m: Malha) {
  const ws = m.leve ? [0, 0.04, 0.12, 0.3, 0.55, 0.8, 1] : [0, 0.02, 0.05, 0.09, ...faixa(0.16, 0.93, 8), 1];
  const as = LADOS;
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
}

/** Ponta do aerofólio, a de 0 a 1 na largura. */
export const pontaAerofolio = (a: number): P3 => [a * 0.6, 1.5165 - 0.018 * a * a, -1.833 + 0.05 * a ** 2 + 0.09 * a ** 7];
function construirAerofolio(m: Malha) {
  const as = m.leve ? [0, 0.4, 0.75, 1] : [0, 0.2, 0.4, 0.6, 0.78, 0.9, 1];
  const secao = (a: number): P3[] => {
    const r = soma(teto.p(a, 1), [0, -0.0008, -0.005]);
    const q = pontaAerofolio(a);
    const meio = (k: number): P3 => {
      const z = misturar(r[2], q[2], k);
      const reto = misturar(r[1], q[1], k);
      return [misturar(r[0], q[0], k), reto + (alturaTeto(z) - misturar(alturaTeto(r[2]), alturaTeto(q[2]), k)) + 0.006 * Math.sin(k * Math.PI), z];
    };
    const baixo = 1.462 + 0.004 * a;
    return [soma(r, [0, -0.014, 0.002]), soma(r, [0, -0.003, 0.001]), soma(r, [0, 0, -0.002]), meio(0.33), meio(0.68), soma(q, [0, 0.002, 0.012]), q, soma(q, [0, -0.011, 0.001]), soma(q, [0, -0.016, 0.01]), [q[0] * 0.985, misturar(q[1], baixo, 0.62), q[2] + 0.06], [q[0] * 0.97, baixo, q[2] + 0.125]];
  };
  m.grade(as.map(secao), { fora: [0, 0.4, -1], limiar: 45, ao: (_i, j) => [0.05, 0.7, 1, 1, 1, 1, 1, 0.95, 0.7, 0.4, 0.2][j]! });
  // lateral: placa que desce da ponta e encosta no vidro
  const s = secao(1);
  const cima = s.slice(2, 8);
  const pes: P2[] = [[-1.5, 1.44], [-1.545, 1.43], [-1.6, 1.44], [-1.665, 1.46], [-1.69, 1.472], [-1.7, 1.476]];
  const baixo = cima.map((q, i): P3 => { const [z, y] = pes[i]!; const b = noLado(z, y); return [Math.min(b[0] + 0.004, q[0] + 0.012), b[1], b[2]]; });
  m.grade([cima, cima.map((q, i): P3 => { const b = baixo[i]!; return [misturar(q[0], b[0], 0.35) + 0.012, misturar(q[1], b[1], 0.35), misturar(q[2], b[2], 0.35)]; }), baixo], { fora: [1, 0, 0], limiar: 50, ao: (i) => [1, 0.95, 0.6][i]! });
}

/** Borracha que corre do pé do para-brisa até o aerofólio, entre a lateral e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE - 0.004, Z_COLA_TOPO, m.leve ? 4 : 8), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_TETO, m.leve ? 5 : 11)];
  m.tinta(T.borracha);
  const beiraV = (z: number): P3 => {
    let [a, b] = [-0.05, 1];
    for (let i = 0; i < 30; i++) { const k = (a + b) / 2; if (beiraParabrisa(k)[2] > z) a = k; else b = k; }
    return beiraParabrisa((a + b) / 2);
  };
  m.grade(
    zs.map((z): P3[] => {
      const q = lado(z, calha.em(z));
      const a = corpo.p(...q);
      const n = normalDe(corpo, ...q);
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraV(z) : beiraTeto(z);
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      return [d(-0.05, -0.006), d(-0.05, 0.001), d(0.5, 0.0004), d(1.12, 0.0016), d(1.2, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: (_i, j) => [0.2, 0.9, 0.5, 0.9, 0.2][j]! },
  );
}

/** Friso cromado: nasce no pé da coluna, corre em cima das portas, desce na coluna de trás e cruza embaixo do vidro da tampa. */
function friso(m: Malha) {
  m.tinta(T.cromado);
  const acima = faixa(0.99, -1.18, m.leve ? 9 : 18).map((z) => lado(z, misturar(altoVidro.em(z) + 0.011, cintura.em(z) + 0.012, suave((z - 0.9) / 0.1))));
  const linha = [...acima, ...L(DIVISA.slice(0, -1).map(([z, y]) => [z, y + 0.004])), ...R([[0.692, 1.207], [0.6, 1.205], [0.4, 1.2035], [0.2, 1.2035], [0, 1.2035]])];
  risco(m, corpo, linha, 0.0085, 0.0034);
  m.tinta(T.vazio, 0.2);
}

export const vaoParabrisa: P2[] = macio([[0, 0.03], [0.2, 0.03], [0.4, 0.03], [0.6, 0.03], [0.8, 0.03], [0.965, 0.03, 0.05], [0.972, 0.5], [0.965, 0.978, 0.05], [0.8, 0.982], [0.6, 0.984], [0.4, 0.984], [0.2, 0.984], [0, 0.984]], 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ vidros laterais e de trás

function faixaDosVidros(p: Pecas) {
  const m = p.paleta;
  const v = contorno().vidros;
  const colD = macio(Lr(COLUNA_D));
  const fora: P2[] = [
    ...faixa(1.05, -1.2, 18).map((z) => lado(z, cintura.em(z) + 0.0005)),
    ...[...colD].reverse().slice(1),
    ...L(DIVISA.slice(1, 4)),
    lado(-1.52, 1.512),
    ...faixa(-1.45, 1.045, 22).map((z) => lado(z, calha.em(z) - 0.001)),
  ];
  m.tinta(T.pretoBrilho);
  const US = S_LINHAS;
  const VS = faixa(1.17, 1.5, 3);
  m.painel(corpo, deslocar(fora, -0.0012), { us: US, vs: VS, prof: 0.001, furos: [v.frente, v.tras, v.vigia], borda: [[0, 0], [0.001, 0.001], [0.0012, 0.008]] });
  for (const vao of [v.frente, v.tras, v.vigia]) vidroCom(p, corpo, vao, US, VS, { largura: 0.008, prof: 0.005 });
  // pestana e cortes das portas na parte preta
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.84, -1.28, m.leve ? 6 : 12).map((z) => lado(z, cintura.em(z) + 0.007)), 0.011, 0.0012);
  if (m.leve) return;
  m.tinta(T.vazio, 0.05);
  const linha = (de: P2, ate: P2) => faixa(0, 1, 4).map((k) => lado(misturar(de[0], ate[0], k), misturar(de[1], ate[1], k)));
  risco(m, corpo, linha([-0.238, 1.155], [-0.293, 1.515]), 0.0045, -0.0002);
  risco(m, corpo, linha([-1.155, 1.225], [-1.045, 1.5]), 0.0045, -0.0002);
  risco(m, corpo, [...linha([0.85, 1.1], [0.835, 1.165]), ...faixa(0.8, -1.0, 14).map((z) => lado(z, Math.min(altoVidro.em(z) + 0.028, calha.em(z) - 0.012)))], 0.0045, -0.0002);
}

const espelhar = (l: P2[]) => [...l, ...[...l].reverse().map(([s, t]): P2 => [2 * S_FIM - s, t])];
/** Parte transparente do vidro de trás; em volta dela o vidro é pintado de preto. */
export const vaoTras = () => espelhar(macio(Rr([[0.0004, 1.272], [0.1, 1.272, 0.03], [0.19, 1.24, 0.05], [0.41, 1.238, 0.05], [0.535, 1.3, 0.05], [0.522, 1.4, 0.05], [0.44, 1.488, 0.05], [0.2, 1.49], [0.0004, 1.49]])));
function vidroTraseiro(p: Pecas) {
  const meia: P2[] = [deTras(0.0004, 1.2045), ...R([[0.3, 1.2045], [0.55, 1.206], [0.69, 1.2075]]), ...L([...DIVISA.slice(3)].reverse()), lado(-1.52, 1.512), ...R([[0.6, 1.512], [0.4, 1.512], [0.0004, 1.512]])];
  const vao = vaoTras();
  const S0 = lado(-1.5, 1.45)[0];
  const us = linhas(faixa(S0, S_FIM, 9), faixa(S_FIM, 2 * S_FIM - S0, 9));
  const vs = [1.18, 1.24, 1.3, 1.36, 1.42, 1.47];
  p.paleta.tinta(T.pretoBrilho);
  p.paleta.painel(corpo, deslocar(espelhar(meia), -0.0014), { us, vs, furos: [vao], borda: [[0, 0], [0.0014, 0.0006], [0.002, 0.008]] });
  p.vidro.painel(corpo, vao, { us, vs, prof: 0.0008 });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const us = S_LINHAS.filter((_, i) => i % 2 === 0);
  const vs = [0.45, 0.6, 0.772, 0.9, 1.02, 1.09];
  const dentro = (c: Caixa, de: number, ate: number, n: number) => faixa(de, ate, n).map((g) => lado(...naCaixa(c, c.vinco, g, 0.012)));
  m.painel(
    corpo,
    [
      ...L([[1.72, 0.9], [1.7, 0.955], [1.72, 0.985]]), ...faixa(1.7, 1.1, 6).map((z) => lado(z, yEmenda.em(z) - 0.012)), ...faixa(1.0, -1.28, 12).map((z) => lado(z, cintura.em(z) - 0.004)),
      ...L([[-1.38, 1.24], [-1.6, 1.15], [-1.66, 1.105], [-1.75, 1.0], [-1.72, 0.9]]), ...dentro(CAIXA_T, 128, 7.3, 12), ...L([[-0.7, 0.44], [-0.2, 0.46], [0.7, 0.44]]), ...dentro(CAIXA_D, 172, 53, 12),
    ],
    { us, vs, prof: 0.0145 },
  );
  // sob o capô, em volta do farol, sob a beirada da tampa e atrás do para-choque
  m.painel(capo, [[0, 1.33], [0.3, 1.29], [0.5, 1.23], [0.62, 1.16], [0.745, 1.2], [0.74, 1.6], [0.72, 1.74], [0.66, 1.85], [0.55, 1.98], [0.4, 2.06], [0, 2.09]], { us: faixa(0, 0.7, 5), vs: faixa(1.3, 2, 6), prof: 0.014 });
  const T0 = (x: number, y: number) => deTras(x, y);
  m.painel(corpo, [T0(0.66, 0.68), T0(0.56, 0.66), T0(0, 0.66), T0(0, 0.74), T0(0.52, 0.74), T0(0.575, 0.82), T0(0.58, 1.04), T0(0.66, 1.06), T0(0.655, 0.8)], { us, vs, prof: 0.034 });
  m.painel(corpo, [T0(0.62, 1.14), T0(0.72, 1.14), T0(0.73, 1.215), T0(0.66, 1.215)], { us, vs: [], prof: 0.013 });
}
