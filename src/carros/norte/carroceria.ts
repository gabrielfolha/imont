/** Chapas, plásticos, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { arredondar, cruz, deslocar, faixa, fundo, linhas, misturar, normalDe, normalizar, soma, sub } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { chapa, contornar, macio, risco, vidroCom } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  CAIXA_D, CAIXA_T, S_FIM, Z_CANTO_CAPO, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_TETO, alturaCapo, alturaTeto, altoVidro, beiraParabrisa, beiraTeto, calha, capo, cintura, corpo, deFrente, deTras,
  lado, naCaixa, noLado, parabrisa, teto, xEmenda, xRessalto, yBorda, yEmenda, zBorda, zFundoCapo,
} from './forma';
import type { Caixa } from './forma';

export const L = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));
export const F = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
export const R = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deTras(x!, y!));
/** O mesmo com raio de canto no terceiro valor. */
export const Fr = (l: readonly (readonly number[])[]) => l.map(([x, y, r]) => [...deFrente(x!, y!), r]);
export const Rr = (l: readonly (readonly number[])[]) => l.map(([x, y, r]) => [...deTras(x!, y!), r]);
export const Lr = (l: readonly (readonly number[])[]) => l.map(([z, y, r]) => [...lado(z!, y!), r]);
/** Ângulos de `de` a `ate`, mais juntos nos dois cantos da caixa de roda, que não é redonda. */
export const graus = (de: number, ate: number, n: number) => {
  const peso = (g: number) => 1 + 2.4 * Math.exp(-(((g - 57) / 11) ** 2)) + 2.4 * Math.exp(-(((g - 125) / 11) ** 2));
  const passos = faixa(de, ate, 200);
  const soma = [0];
  passos.slice(1).forEach((g, i) => soma.push(soma[i]! + peso(g)));
  return faixa(0, soma[200]!, n).map((q) => {
    let k = 0;
    while (k < 199 && soma[k + 1]! < q) k++;
    return misturar(passos[k]!, passos[k + 1]!, (q - soma[k]!) / (soma[k + 1]! - soma[k]!));
  });
};
const arco = (c: Caixa, de: number, ate: number, n: number) => graus(de, ate, n).map((g) => lado(...naCaixa(c, c.vinco, g)));

export const Y_PLASTICO_D = 0.43;
export const Y_PLASTICO_T = 0.56;
const Y_PORTA = 0.42;
/** Ângulo em que a aba, a k do vinco ao plástico, cruza a altura y. */
function cruza(c: Caixa, k: number, y: number, frente: boolean) {
  let [a, b] = frente ? [-12, 60] : [192, 120];
  for (let i = 0; i < 40; i++) {
    const g = (a + b) / 2;
    if (misturar(naCaixa(c, c.vinco, g)[1], naCaixa(c, c.plastico, g)[1], k) < y) a = g;
    else b = g;
  }
  return (a + b) / 2;
}
/** Ângulos do vinco do para-lama em que cada emenda encontra a caixa de roda. */
export const CORTES = {
  baseD: cruza(CAIXA_D, 0, Y_PLASTICO_D, true), choqueD: 56.2, portaD: 140, soleiraD: cruza(CAIXA_D, 0, Y_PORTA, false),
  soleiraT: cruza(CAIXA_T, 0, Y_PORTA, true), portaT: 77, choqueT: 124, baseT: cruza(CAIXA_T, 0, Y_PLASTICO_T, false),
};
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
  canto: [[0.617, 1.028], [0.65, 1.004], [0.71, 0.985], [0.756, 0.9745]] as P2[],
  fundo: [[-1.865, 0.9705], [-1.82, 0.9775], [-1.772, 1.0]] as P2[],
};
/** Linha entre a cor do carro e o preto, da coluna de trás até a tampa, na vista de lado. */
export const DIVISA: P2[] = arredondar([[-1.262, 1.462, 0], [-1.36, 1.456, 0], [-1.45, 1.446, 0.04], [-1.545, 1.424, 0.07], [-1.65, 1.323, 0], [-1.765, 1.203, 0.04], [-1.8, 1.2065, 0]], 0, 3);
/** Beirada de trás da faixa dos vidros. */
const COLUNA_D: (readonly number[])[] = [[-1.262, 1.462, 0.012], [-1.292, 1.38], [-1.332, 1.275, 0.03], [-1.3, 1.236, 0.02], [-1.2, 1.2235]];

const REBAIXO: (readonly number[])[] = [[0, 1.112], [0.15, 1.112], [0.294, 1.112, 0.012], [0.33, 1.045], [0.392, 0.945, 0.03], [0.2, 0.935], [0, 0.935]];
/** Contorno do rebaixo da placa na tampa. */
export const vaoDaPlaca = () => macio(Rr(REBAIXO));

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
  const beiraTampa: P2[] = arredondar([[0.617, 1.028], [0.6175, 0.93], [0.6155, 0.85, 0.05], [0.586, 0.745, 0.05], [0.53, 0.704, 0.05], [0.4, 0.7025]], 0, 3).slice(0, -1);
  const tampa = contornar(
    { fixo: [c1(0.7025), ...vaoDaPlaca().reverse(), c1(1.2)] },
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
  return { farol, paralama, portaD, portaT, lateral, choqueD, choqueT, tampa, lanterna, fenda, boca, vidros: vaosLaterais(), linhas: { frentePorta, colunaB, trasPorta, seamD, seamT, tampa: R([...beiraTampa, [0.2, 0.7025], [0, 0.7025]]) } };
}

function vaosLaterais() {
  const baixo = (z: number, r = 0.012) => [...lado(z, cintura.em(z) + 0.016), r];
  const cima = (z: number, r = 0) => [...lado(z, altoVidro.em(z) - 0.012), r];
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], 3).slice(0, -1);
  return {
    frente: fecha([baixo(0.3, 0), baixo(-0.135), cima(-0.2, 0.018), ...[-0.1, 0.05, 0.2, 0.35, 0.5, 0.62].map((z) => cima(z)), cima(0.735, 0.012), baixo(0.735)]),
    tras: fecha([baixo(-0.7, 0), baixo(-0.978), cima(-0.985, 0.03), ...[-0.85, -0.7, -0.55].map((z) => cima(z)), cima(-0.362, 0.018), baixo(-0.35)]),
    vigia: fecha([baixo(-1.18, 0), [...lado(-1.288, 1.258), 0.03], [...lado(-1.222, 1.438), 0.022], cima(-1.112, 0.016), baixo(-1.092)]),
  };
}

/** Linha com menos pontos: some com os que ficam a menos de `tol` da reta entre os vizinhos que restam. */
export function ralear(l: P2[], tol: number): P2[] {
  if (l.length < 3) return l;
  const [a, b] = [l[0]!, l[l.length - 1]!];
  const d: P2 = [b[0] - a[0], b[1] - a[1]];
  const c = Math.hypot(d[0], d[1]);
  let [pior, onde] = [0, 0];
  for (let i = 1; i < l.length - 1; i++) {
    const v: P2 = [l[i]![0] - a[0], l[i]![1] - a[1]];
    const h = c < 1e-6 ? Math.hypot(v[0], v[1]) : Math.abs(v[0] * d[1] - v[1] * d[0]) / c;
    if (h > pior) [pior, onde] = [h, i];
  }
  return pior <= tol ? [a, b] : [...ralear(l.slice(0, onde + 1), tol).slice(0, -1), ...ralear(l.slice(onde), tol)];
}
/** O mesmo num contorno fechado, sem mexer nas pontas dos trechos parados. */
function enxugar(k: ReturnType<typeof contornar>, tol: number): ReturnType<typeof contornar> {
  const n = k.c.length;
  const f = k.c.map((q, i) => k.fixo(q, k.c[(i + 1) % n]!, i));
  const quebras = f.flatMap((v, i) => (v !== f[(i + n - 1) % n] ? [i] : []));
  if (!quebras.length) quebras.push(0, n >> 1);
  const trechos = quebras.map((q, i) => {
    const fim = quebras[(i + 1) % quebras.length]! + (i === quebras.length - 1 ? n : 0);
    const l = ralear(Array.from({ length: fim - q + 1 }, (_, j) => k.c[(q + j) % n]!), tol);
    return f[q] ? { fixo: l } : l;
  });
  return contornar(...trechos);
}
function enxutos(tol: number) {
  const k = contornos();
  const chapas = { paralama: k.paralama, portaD: k.portaD, portaT: k.portaT, lateral: k.lateral, choqueD: k.choqueD, choqueT: k.choqueT, tampa: k.tampa };
  for (const n of Object.keys(chapas) as (keyof typeof chapas)[]) k[n] = enxugar(k[n], tol);
  for (const n of ['farol', 'lanterna', 'fenda', 'boca'] as const) k[n] = ralear(k[n], tol);
  for (const n of ['frente', 'tras', 'vigia'] as const) k.vidros[n] = ralear(k.vidros[n], tol);
  for (const n of Object.keys(k.linhas) as (keyof typeof k.linhas)[]) k.linhas[n] = ralear(k.linhas[n], tol);
  return k;
}
const memo: { cheio?: ReturnType<typeof contornos>; leve?: ReturnType<typeof contornos> } = {};
/** Desvio aceito nas linhas da versão parada, em metros. */
export const FOLGA_LEVE = 0.0018;
export const contorno = (leve = false) => (leve ? (memo.leve ??= enxutos(FOLGA_LEVE)) : (memo.cheio ??= enxutos(0.00035)));

// ------------------------------------------------------------ linhas da malha

const xF = (x: number) => deFrente(x, 0.7)[0];
const zS = (z: number) => lado(z, 0.7)[0];
const xT = (x: number) => deTras(x, 0.7)[0];
export const S_LINHAS = linhas(
  faixa(0, xF(0.45), 3), faixa(xF(0.45), xF(0.8), 7), faixa(xF(0.8), zS(1.2), 6), faixa(zS(1.2), zS(-1.2), 11), faixa(zS(-1.2), zS(-1.7), 4), faixa(zS(-1.7), xT(0.5), 9), faixa(xT(0.5), S_FIM, 3),
);
const tT = (ys: number[]) => ys.map((y) => deTras(0.6, y)[1]);
/** Alturas da malha por região: só onde a chapa dobra. */
export const T_LADO = [0.483, 0.497, 0.511, 0.64, 0.754, 0.772, 0.79, 0.85, 0.92, 0.998, 1.013, 1.028, 1.06, 1.08, 1.0985];
const T_FRENTE = [0.5, 0.6, 0.7, 0.796, 0.81, 0.824, 0.86, 0.91].map((y) => deFrente(0.6, y)[1]);
const T_CHOQUE = tT([0.63, 0.68, 0.725, 0.75, 0.775, 0.8, 0.825, 0.838, 0.85, 0.9, 0.95]);
const T_TAMPA = tT([0.77, 0.84, 0.855, 0.875, 0.892, 0.94, 1.02, 1.088, 1.105, 1.122, 1.165]);
const T_CANTO = [...T_LADO.slice(6), ...tT([1.11, 1.17, 1.24, 1.33])];
/** Versão parada: malha rala, a normal vem da superfície e segura o brilho. */
export const S_LEVE = linhas(
  faixa(0, xF(0.45), 2), faixa(xF(0.45), xF(0.8), 5), faixa(xF(0.8), zS(1.2), 4), faixa(zS(1.2), zS(-1.2), 7), faixa(zS(-1.2), zS(-1.7), 3), faixa(zS(-1.7), xT(0.5), 6), faixa(xT(0.5), S_FIM, 2),
);
const T_LEVE = [0.5, 0.64, 0.754, 0.772, 0.79, 0.88, 0.96, 1.0, 1.026, 1.08];
const T_FUNDO_LEVE = tT([0.68, 0.75, 0.8, 0.838, 0.87, 0.93, 1.02, 1.09, 1.12]);
export const linhasS = (m: Malha) => (m.leve ? S_LEVE : S_LINHAS);
const S_CHOQUE = linhas(S_LINHAS, [0.55, 0.585, 0.62, 0.655].map(xT));

const PRETO = [0.011, 0.012, 0.014, 1] as const;
const LADOS = [0, 0.2, 0.4, 0.58, 0.74, 0.86, 0.94, 1];

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno(m.leve);
  m.tinta(0);
  m.corVertice(1, 1, 1, 1);
  vidro.corVertice(0.008, 0.01, 0.011, 0.5);
  // parada, a chapa não dobra na beirada: o fio escuro por cima já desenha a emenda
  const inteira = (k: { c: P2[]; fixo: AoLongo }, ts = T_LADO, ss = S_LINHAS) =>
    m.leve ? m.painel(corpo, k.c, { us: S_LEVE, vs: ts === T_CHOQUE || ts === T_TAMPA ? T_FUNDO_LEVE : ts === T_FRENTE ? T_FRENTE.filter((_, i) => i !== 3 && i !== 5) : T_LEVE }) : chapa(m, corpo, k.c, ss, ts, k.fixo);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.portaT);
    inteira(c.lateral, T_CANTO);
    inteira(c.choqueD, T_FRENTE);
    inteira(c.choqueT, T_CHOQUE, S_CHOQUE);
    inteira(c.tampa, T_TAMPA);
    anelCor(m, CAIXA_D, Y_PLASTICO_D, Y_PORTA);
    anelCor(m, CAIXA_T, Y_PORTA, Y_PLASTICO_T);
    construirCapo(m);
    anelPlastico(paleta, CAIXA_D, -15.5, 191);
    anelPlastico(paleta, CAIXA_T, -10, 187);
    emendasDoAnel(paleta);
    emendasDaChapa(paleta);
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
  const vaoPb = ralear(vaoParabrisa, m.leve ? 0.008 : 0.001);
  if (m.leve) vidro.painel(parabrisa, [...vaoPb, ...direita(vaoPb)], { us: [-0.8, -0.4, 0, 0.4, 0.8], vs: [0.5], prof: 0.0004 });
  else vidroCom(p, parabrisa, [...vaoPb, ...direita(vaoPb)], linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 6), { largura: 0.022, prof: 0.004 });
  const lados = m.leve ? [0, 0.4, 0.74, 1] : LADOS;
  const beira: P2[] = [...lados.map((a): P2 => [a, 0]), ...(m.leve ? [0.5] : [0.25, 0.5, 0.75]).map((v): P2 => [1, v]), ...[...lados].reverse().map((a): P2 => [a, 1])];
  paleta.tinta(T.pretoBrilho);
  paleta.painel(parabrisa, [...beira, ...direita(beira).filter(([a]) => a < -1e-6)], { us: [], vs: [], prof: 0.0012, furos: [[...vaoPb, ...direita(vaoPb)]] });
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
function anelCor(m: Malha, c: Caixa, yDe: number, yAte: number) {
  const n = m.leve ? 15 : 26;
  const ks = m.leve ? [0.3, 1.04] : [0, 0.16, 0.45, 1.04];
  const fila = (k: number, mais = 0) => graus(cruza(c, k, yDe, true), cruza(c, k, yAte, false), n).map((g) => naAba(c, g, k, mais).p);
  m.grade([fila(m.leve ? -0.02 : -0.05, m.leve ? 0.0004 : -0.0006), ...ks.map((k) => fila(k))], { fora: [1, 0, 0], limiar: 28, ao: (i) => (i === 0 ? 0.6 : 1) });
}
function anelPlastico(m: Malha, c: Caixa, de: number, ate: number) {
  const gs = graus(de, ate, m.leve ? 15 : 26);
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
    ? [em(0, 0.008), em(0.05, H), em(0.97, H - 0.002), em(0.99, H, 0.05)]
    : [em(0, 0.008), em(0.01, H - 0.002), em(0.06, H), em(0.92, H - 0.001), em(0.99, H - 0.005), em(1, H, 0.018), em(0.97, H, 0.055)];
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
  const desce: P2[] = [[139.6, -0.1], [140, 0], [146, 0.13], [153, 0.32], [161, 0.51], [167, 0.62], [172.5, 0.7]];
  fita(m, desce.map(([g, k]) => naAba(CAIXA_D, g, k, 0.0007)), 0.0042);
}

/** Fio escuro no fundo das frestas da lataria: num carro claro a dobra da chapa pega luz e a emenda some. */
function emendasDaChapa(m: Malha) {
  m.tinta(T.vazio, 0.05);
  const c = contorno(m.leve);
  // a linha é reta em (s, t), mas a chapa estufa no meio: precisa de pontos no caminho
  const cheia = (l: P2[]) => l.flatMap((q, i): P2[] => {
    const a = l[i - 1];
    if (!a) return [q];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]) / 0.055));
    return faixa(0, 1, n).slice(1).map((k): P2 => [misturar(a[0], q[0], k), misturar(a[1], q[1], k)]);
  });
  const fio = (l: P2[]) => risco(m, corpo, cheia(l), m.leve ? 0.005 : 0.0042, m.leve ? 0.0022 : 0.0001);
  if (m.leve) fio(faixa(1.08, Z_CANTO_CAPO, 7).map((z) => lado(z, yEmenda.em(z))));
  fio(c.linhas.frentePorta);
  fio(c.linhas.colunaB);
  fio(c.linhas.trasPorta);
  fio(c.linhas.seamT);
  fio(c.linhas.seamD);
  fio(c.linhas.tampa);
  fita(m, [0, 0.25, 0.5, 0.75, 0.99].map((a) => ({ p: soma(teto.p(a, 1), [0, 0.0004, 0]), n: [0, 1, 0] as P3 })), 0.004);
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
  const zs = linhas(faixa(-0.875, 0.862, m.leve ? 4 : 6));
  const secao: [number, (a: number) => number][] = m.leve
    ? [[-0.002, (a) => a + 0.009], [0.013, (a) => a - 0.003], [0.013, () => 0.346], [0.001, () => 0.336], [0.013, () => 0.26], [-0.05, () => 0.247]]
    : [[-0.002, (a) => a + 0.009], [0.012, (a) => a - 0.003], [0.013, (a) => a - 0.03], [0.015, () => 0.35], [0.0, () => 0.3395], [0.0, () => 0.334], [0.016, () => 0.326], [0.013, () => 0.272], [0.002, () => 0.254], [-0.06, () => 0.247]];
  m.grade(zs.map((z) => secao.map(([h, y]) => fundo(corpo, ...lado(z, y(alto(z))), -h))), { fora: [1, 0, 0], limiar: 32, ao: (_i, j) => (secao[j]![0] <= 0.001 ? 0.35 : 1) });
  if (!m.leve) {
    m.tinta(T.vazio, 0.05);
    for (const [z, d] of [[0.822, 0.012], [-0.205, 0]] as const) fita(m, [0.448, 0.42, 0.39, 0.36, 0.345].map((y) => { const [s, t] = lado(z - d * (0.45 - y) * 10, y); return { p: fundo(corpo, s, t, -0.0155), n: normalDe(corpo, s, t) }; }), 0.0042);
    m.tinta(T.plasticoGasto);
  }
  const dobra: P2[] = m.leve ? [[0, 0], [0.004, 0.012]] : [[0, 0], [0.002, 0.0012], [0.0035, 0.004], [0.004, 0.016]];
  const us = linhasS(m);
  const plano = (a: P2, b: P2) => (Math.abs(a[0]) < 1e-6 && Math.abs(b[0]) < 1e-6) || (Math.abs(a[0] - S_FIM) < 1e-6 && Math.abs(b[0] - S_FIM) < 1e-6);
  const borda = (c: Caixa, de: number, ate: number, n: number) => faixa(de, ate, n).map((g) => lado(...naCaixa(c, c.plastico, g, -0.012)));
  // frente
  const bocaBaixo = contorno(m.leve).boca.slice(-1);
  m.painel(corpo, [deFrente(0, 0.374), deFrente(0.35, 0.374), deFrente(0.545, 0.374), ...bocaBaixo, ...F([[0.65, Y_PLASTICO_D - 0.002], [0.74, Y_PLASTICO_D - 0.002], [0.8, Y_PLASTICO_D - 0.002]]), ...borda(CAIXA_D, 9.5, -15, m.leve ? 2 : 5), ...F([[0.69, 0.228], [0.6, 0.227], [0.4, 0.226], [0.2, 0.226], [0, 0.226]])], {
    us, vs: m.leve ? [0.285] : [0.25, 0.285, 0.33, 0.38], prof: -0.005, borda: dobra, parado: plano,
  });
  // traseira
  m.painel(corpo, [...R([[0, Y_PLASTICO_T - 0.003], [0.25, Y_PLASTICO_T - 0.003], [0.5, Y_PLASTICO_T - 0.003], [0.7, Y_PLASTICO_T - 0.003]]), ...L([[-1.95, Y_PLASTICO_T - 0.003], [-1.85, Y_PLASTICO_T - 0.003]]), ...borda(CAIXA_T, 155, 189, m.leve ? 3 : 6), ...L([[-1.86, 0.3], [-1.95, 0.306]]), ...R([[0.6, 0.312], [0.5, 0.33], [0.25, 0.335], [0, 0.335]])], {
    us, vs: m.leve ? [0.44] : [0.38, 0.44, 0.5], prof: -0.005, borda: dobra, parado: plano,
  });
}

// ------------------------------------------------------------ capô

function construirCapo(m: Malha) {
  const xc = xEmenda.em(Z_CANTO_CAPO);
  const frente = linhas(faixa(0, 0.45, 4), faixa(0.45, xc, 8)).map((x): P2 => [x, zBorda(x)]);
  const beira = faixa(Z_CANTO_CAPO, 1.057, 13).map((z): P2 => [xEmenda.em(z), z]);
  const tras = [0.7, 0.66, 0.6, 0.54, 0.46, 0.36, 0.24, 0.12, 0].map((x): P2 => [x, zFundoCapo.em(x)]);
  const { c, fixo } = enxugar(contornar([...frente, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] }), m.leve ? FOLGA_LEVE : 0.0003);
  // a coordenada lateral relativa ao ressalto mantém a linha dele limpa
  const k = 0.37;
  const rel: Mapa = { sinal: -1, p: (a, z) => { const x = (a * xRessalto.em(z)) / k; return [x, alturaCapo(x, z), z]; } };
  const conv = ([x, z]: P2): P2 => [(x * k) / xRessalto.em(z), z];
  if (m.leve) {
    m.painel(rel, c.map(conv), { us: [0.2, 0.35, k - 0.006, k + 0.012, k + 0.032, 0.56, 0.66, 0.74], vs: [1.24, 1.5, 1.75, 1.9, 1.98, 2.04, 2.09] });
    return;
  }
  chapa(m, rel, c.map(conv), [0, 0.18, 0.33, k - 0.008, k + 0.006, k + 0.02, k + 0.035, 0.5, 0.6, 0.67, 0.74], [1.24, 1.42, 1.6, 1.75, 1.87, 1.96, 2.02, 2.06, 2.09, 2.113], fixo);
  // aba que desce na beirada de trás, à vista de quem dirige
  m.grade(tras.map(([x, z]) => { const y = alturaCapo(x, z); return [[x, y - 0.006, z + 0.003], [x, y - 0.036, z + 0.012]] as P3[]; }), { fora: [0, 0, -1], limiar: 60 });
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const xs = faixa(0, 0.7, m.leve ? 3 : 9);
  m.grade(
    xs.map((x): P3[] => {
      const a = x / 0.715;
      const w = parabrisa.p(a, 0.03);
      const w0 = parabrisa.p(a, -0.01);
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      return [[x, yc - 0.05, zc + 0.03], [x, yc - 0.042, zc + 0.006], [x, yc - 0.04, zc - 0.01], [x, misturar(yc, w0[1], 0.6) - 0.024, misturar(zc, w0[2], 0.6)], [x, w[1] + 0.002, w[2] + 0.002]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
}

// ------------------------------------------------------------ teto e aerofólio

function construirTeto(m: Malha) {
  const ws = m.leve ? [0, 0.05, 0.13, 0.3, 0.5, 0.7, 0.88, 1] : [0, 0.02, 0.05, 0.09, ...faixa(0.16, 0.93, 8), 1];
  const as = m.leve ? [0, 0.4, 0.74, 0.9, 1] : LADOS;
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  if (m.leve) return;
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
}

/** Ponta do aerofólio, a de 0 a 1 na largura. */
export const pontaAerofolio = (a: number): P3 => [a * 0.6, 1.5165 - 0.018 * a * a, -1.833 + 0.05 * a ** 2 + 0.09 * a ** 7];
function construirAerofolio(m: Malha) {
  const as = m.leve ? [0, 0.55, 0.9, 1] : [0, 0.2, 0.4, 0.6, 0.78, 0.9, 1];
  const secao = (a: number): P3[] => {
    const r = soma(teto.p(a, 1), [0, -0.0006, -0.0015]);
    const q = pontaAerofolio(a);
    const meio = (k: number): P3 => {
      const z = misturar(r[2], q[2], k);
      const reto = misturar(r[1], q[1], k);
      return [misturar(r[0], q[0], k), reto + (alturaTeto(z) - misturar(alturaTeto(r[2]), alturaTeto(q[2]), k)) + 0.006 * Math.sin(k * Math.PI), z];
    };
    const baixo = 1.462 + 0.004 * a;
    return [soma(r, [0, -0.014, 0.002]), soma(r, [0, -0.003, 0.001]), soma(r, [0, 0, -0.002]), meio(0.33), meio(0.68), soma(q, [0, 0.002, 0.012]), q, soma(q, [0, -0.011, 0.001]), soma(q, [0, -0.016, 0.01]), [q[0] * 0.985, misturar(q[1], baixo, 0.62), q[2] + 0.06], [q[0] * 0.97, baixo, q[2] + 0.125]];
  };
  const tira = m.leve ? [1, 2, 4, 6, 8, 10] : faixa(0, 10, 10);
  m.grade(as.map((a) => tira.map((j) => secao(a)[j]!)), { fora: [0, 0.4, -1], limiar: 45, ao: (_i, j) => [0.05, 0.7, 1, 1, 1, 1, 1, 0.95, 0.7, 0.4, 0.2][tira[j]!]! });
  // lateral: placa que desce da ponta e encosta no vidro
  const s = secao(1);
  const cima = s.slice(2, 8);
  const pes: P2[] = [[-1.5, 1.44], [-1.545, 1.43], [-1.6, 1.44], [-1.665, 1.46], [-1.69, 1.472], [-1.7, 1.476]];
  const baixo = cima.map((q, i): P3 => { const [z, y] = pes[i]!; const b = noLado(z, y); return [Math.min(b[0] + 0.004, q[0] + 0.012), b[1], b[2]]; });
  m.grade([cima, ...(m.leve ? [] : [cima.map((q, i): P3 => { const b = baixo[i]!; return [misturar(q[0], b[0], 0.35) + 0.012, misturar(q[1], b[1], 0.35), misturar(q[2], b[2], 0.35)]; })]), baixo], { fora: [1, 0, 0], limiar: 50, ao: (i) => [1, 0.95, 0.6][i]! });
}

/** Borracha que corre do pé do para-brisa até o aerofólio, entre a lateral e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE - 0.004, Z_COLA_TOPO, m.leve ? 3 : 8), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_TETO, m.leve ? 4 : 11)];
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
      return m.leve ? [d(-0.05, 0.001), d(1.12, 0.0016), d(1.2, -0.006)] : [d(-0.05, -0.006), d(-0.05, 0.001), d(0.5, 0.0004), d(1.12, 0.0016), d(1.2, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: (_i, j) => (m.leve ? [0.8, 0.8, 0.2] : [0.2, 0.9, 0.5, 0.9, 0.2])[j]! },
  );
}

/** Friso cromado: nasce no pé da coluna, corre em cima das portas, desce na coluna de trás e cruza embaixo do vidro da tampa. */
function friso(m: Malha) {
  m.tinta(T.cromado);
  // na frente ele segue reto a inclinação da coluna até morrer na cintura
  const alto = (z: number) => (z < 0.86 ? altoVidro.em(z) : altoVidro.em(0.86) - 0.48 * (z - 0.86)) + 0.011;
  const acima = faixa(0.995, -1.18, m.leve ? 9 : 18).map((z) => lado(z, alto(z)));
  const linha = [...acima, ...L(DIVISA.slice(0, -1).map(([z, y]) => [z, y + 0.004])), ...R([[0.692, 1.205], [0.66, 1.203], ...faixa(0.6, 0, m.leve ? 3 : 9).map((x) => [x, 1.2005])])];
  risco(m, corpo, linha, 0.0085, 0.0042);
  m.tinta(T.vazio, 0.2);
}

export const vaoParabrisa: P2[] = macio([[0, 0.03], [0.2, 0.03], [0.4, 0.03], [0.6, 0.03], [0.8, 0.03], [0.965, 0.03, 0.05], [0.972, 0.5], [0.965, 0.978, 0.05], [0.8, 0.982], [0.6, 0.984], [0.4, 0.984], [0.2, 0.984], [0, 0.984]], 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ vidros laterais e de trás

function faixaDosVidros(p: Pecas) {
  const m = p.paleta;
  const v = contorno(m.leve).vidros;
  const colD = macio(Lr(COLUNA_D));
  const inteiro: P2[] = [
    ...faixa(1.05, -1.2, 11).map((z) => lado(z, cintura.em(z) + 0.0005)),
    ...[...colD].reverse().slice(1),
    ...L(DIVISA.filter(([z]) => z < -1.3 && z > -1.57)),
    lado(-1.52, 1.512),
    ...faixa(-1.45, 1.045, 14).map((z) => lado(z, calha.em(z) - 0.001)),
  ];
  m.tinta(T.pretoBrilho);
  if (m.leve) {
    // parada: uma chapa preta furada, sem borracha, e o vidro rente
    m.painel(corpo, ralear(inteiro, FOLGA_LEVE), { us: S_LEVE, vs: [1.35], furos: [v.frente, v.tras, v.vigia] });
    for (const vao of [v.frente, v.tras, v.vigia]) p.vidro.painel(corpo, deslocar(vao, 0.003), { us: S_LEVE, vs: [1.35], prof: 0.004 });
    return;
  }
  const fora = ralear(inteiro, 0.0003);
  const US = S_LINHAS.filter((_, i) => i % 3 === 0);
  const VS = [1.25, 1.42];
  m.painel(corpo, deslocar(fora, -0.0012), { us: US, vs: VS, prof: 0.001, furos: [v.frente, v.tras, v.vigia], borda: [[0, 0], [0.001, 0.001], [0.0012, 0.008]] });
  m.tinta(T.borracha);
  for (const vao of [v.frente, v.tras, v.vigia]) {
    m.beirada(corpo, vao, [[-0.004, 0.0005], [-0.0015, -0.0018], [0.0065, -0.0005], [0.009, 0.009]], { paraDentro: true, escurecer: false });
    p.vidro.painel(corpo, deslocar(vao, -0.006), { us: US, vs: VS, prof: 0.005 });
  }
  // pestana e cortes das portas na parte preta
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.84, -1.28, 12).map((z) => lado(z, cintura.em(z) + 0.007)), 0.011, 0.0012);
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
  const total: P2[] = [deTras(0.0004, 1.2045), ...R([[0.3, 1.2045], [0.55, 1.206], [0.69, 1.2075]]), ...L([...DIVISA.filter(([z]) => z < -1.5)].reverse()), lado(-1.52, 1.512), ...R([[0.6, 1.512], [0.4, 1.512], [0.0004, 1.512]])];
  const tol = p.paleta.leve ? FOLGA_LEVE : 0.0003;
  const meia = ralear(total, tol);
  const vao = ralear(vaoTras(), tol);
  const S0 = lado(-1.5, 1.45)[0];
  const n = p.paleta.leve ? 4 : 8;
  const us = linhas(faixa(S0, S_FIM, n), faixa(S_FIM, 2 * S_FIM - S0, n));
  const vs = p.paleta.leve ? [1.35] : [1.2, 1.27, 1.34, 1.41, 1.47];
  p.paleta.tinta(T.pretoBrilho);
  p.paleta.painel(corpo, deslocar(espelhar(meia), -0.0014), { us, vs, furos: [vao], borda: p.paleta.leve ? null : [[0, 0], [0.0014, 0.0006], [0.002, 0.008]] });
  p.vidro.painel(corpo, vao, { us, vs, prof: 0.0008 });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const us = m.leve ? S_LEVE : S_LINHAS.filter((_, i) => i % 2 === 0);
  const vs = m.leve ? T_LEVE : [0.45, 0.6, 0.772, 0.9, 1.02, 1.09];
  const pol = (l: P2[]) => ralear(l, 0.005);
  const dentro = (c: Caixa, de: number, ate: number, n: number) => faixa(de, ate, n).map((g) => lado(...naCaixa(c, c.vinco, g, 0.012)));
  m.painel(
    corpo,
    pol([
      ...L([[1.72, 0.9], [1.7, 0.955], [1.72, 0.985]]), ...faixa(1.7, 1.1, 6).map((z) => lado(z, yEmenda.em(z) - 0.012)), ...faixa(1.0, -1.28, 12).map((z) => lado(z, cintura.em(z) - 0.004)),
      ...L([[-1.38, 1.24], [-1.6, 1.15], [-1.66, 1.105], [-1.75, 1.0], [-1.72, 0.9]]), ...dentro(CAIXA_T, 128, 7.3, 12), ...L([[-0.7, 0.44], [-0.2, 0.46], [0.7, 0.44]]), ...dentro(CAIXA_D, 172, 53, 12),
    ]),
    { us, vs, prof: m.leve ? 0.03 : 0.02 },
  );
  // sob o capô, em volta do farol, sob a beirada da tampa e atrás do para-choque
  m.painel(capo, [[0, 1.33], [0.3, 1.29], [0.5, 1.23], [0.62, 1.16], [0.745, 1.2], [0.74, 1.6], [0.72, 1.74], [0.66, 1.85], [0.55, 1.98], [0.4, 2.06], [0, 2.09]], { us: faixa(0, 0.7, 5), vs: faixa(1.3, 2, 6), prof: 0.014 });
  const T0 = (x: number, y: number) => deTras(x, y);
  m.painel(corpo, [T0(0.66, 0.68), T0(0.56, 0.66), T0(0, 0.66), T0(0, 0.74), T0(0.52, 0.74), T0(0.575, 0.82), T0(0.58, 1.04), T0(0.66, 1.06), T0(0.655, 0.8)], { us, vs, prof: 0.034 });
  m.painel(corpo, [T0(0.62, 1.14), T0(0.72, 1.14), T0(0.73, 1.215), T0(0.66, 1.215)], { us, vs: [], prof: 0.013 });
}
