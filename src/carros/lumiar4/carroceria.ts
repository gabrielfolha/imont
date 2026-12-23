/** Chapas, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, fundo, linhas, misturar, normalDe, soma, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { Linha2, raiz } from '../comum/curva';
import { anelArco, chapa, contornar, linhaArco, macio, risco, vidroCom } from '../comum/lataria';
import type { Arco } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ANEL_ARCO, EIXO_D, EIXO_T, RAIO_ARCO, S_FIM, S_TAMPA, X_CAPO, Y_ARCO, Z_BICO, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_CALHA, Z_PONTA_FAROL,
  alturaCapo, arcoVidro, baseVidro, beiraParabrisa, beiraTeto, calha, capo, corpo, corpoCom, deFrente, deTras, lado, noLado, parabrisa, perfilLado, tDeY, teto, xTampa,
  xVinco, yEmendaCapo, zCapo, zFundoCapo,
} from './forma';

export const ARCO_D: Arco = { mapa: corpo, achar: lado, eixo: EIXO_D, y0: Y_ARCO, raio: RAIO_ARCO.d, anel: ANEL_ARCO, salto: 0.006, de: -14, ate: 194 };
export const ARCO_T: Arco = { ...ARCO_D, eixo: EIXO_T, raio: RAIO_ARCO.t };
const arco = (a: Arco, de: number, ate: number, n: number) => linhaArco(a, a.raio + a.anel, de, ate, n);
/** Ângulos do arco em que o para-lama encontra o para-choque e a soleira. */
const CORTE_D = 53.6;
const CORTE_T = 117;
const SOLEIRA = 183.4;

/** Altura nominal na frente, onde ela só depende da altura real. */
export const tf = (y: number) => tDeY(y, 2);

/** Contorno do farol, de baixo, junto da grade, dando a volta por fora até o canto de cima. */
const suavizar = (pts: P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, n).map((q) => l.p(q));
};
export const FAROL = {
  baixo: suavizar([[0.398, 0.652], [0.48, 0.656], [0.6, 0.664], [0.7, 0.673]], 8),
  lado: suavizar([[1.862, 0.68], [1.8, 0.735], [1.742, 0.78], [Z_PONTA_FAROL, yEmendaCapo.em(Z_PONTA_FAROL)]], 8).slice(0, -1),
  cima: suavizar([[X_CAPO, yEmendaCapo.em(Z_PONTA_FAROL)], [0.7, 0.834], [0.64, 0.818], [0.56, 0.797], [0.47, 0.771], [0.415, 0.745]], 11).slice(1),
};
const Y_CAPO = 0.752;

function contornos() {
  const L = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));
  const F = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
  const R = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deTras(x!, y!));
  const c0 = (y: number): P2 => [0, tf(y)];
  const c1 = (y: number): P2 => [S_FIM, y];

  const emendaCapo = faixa(Z_COLA_BASE, Z_PONTA_FAROL, 7).map((z) => lado(z, yEmendaCapo.em(z)));
  const pontaFarol = lado(Z_PONTA_FAROL, yEmendaCapo.em(Z_PONTA_FAROL));
  const farol: P2[] = [...F(FAROL.baixo), ...L(FAROL.lado), pontaFarol, ...F(FAROL.cima), deFrente(0.395, 0.7)];

  // porta da frente, de baixo para cima, e a coluna central
  const frentePorta: P2[] = [[0.852, 0.29], [0.858, 0.39], [0.888, 0.5], [0.91, 0.6], [0.916, 0.69], [0.925, 0.82], [0.927, 0.946]];
  const colunaB: P2[] = [[-0.129, 0.29], [-0.137, 0.5], [-0.15, 0.72], [-0.17, 0.87], [-0.192, 0.984]];
  const trasPorta: P2[] = [[-0.834, 0.29], [-0.84, 0.36], [-0.862, 0.44], [-0.908, 0.543], [-0.97, 0.63], [-1.035, 0.695], [-1.077, 0.765], [-1.098, 0.86], [-1.115, 0.984]];
  const topoPorta = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z): P2 => lado(z, baseVidro.em(z) - 0.004));

  const paralama = contornar(
    { fixo: arco(ARCO_D, CORTE_D, SOLEIRA, 22) },
    [...L(frentePorta), lado(1.0, 0.944), lado(1.075, 0.955), ...emendaCapo, ...L([...FAROL.lado].reverse()), lado(1.8, 0.66)],
  );
  const portaD = contornar([...L([...frentePorta].reverse()), ...L(colunaB), ...topoPorta(-0.2, 0.88, 7)]);
  const portaT = contornar([...L([...colunaB].reverse()), ...L(trasPorta), ...topoPorta(-1.1, -0.21, 6)]);
  const lanterna = contornoLanterna();
  const lateral = contornar(
    { fixo: arco(ARCO_D, 194, SOLEIRA, 2) },
    [lado(0.852, 0.286), lado(-0.838, 0.286), ...L(trasPorta), ...faixa(-1.12, -1.4, 3).map((z) => lado(z, baseVidro.em(z) - 0.002)), lado(Z_BICO, 1.05)],
    faixa(Z_BICO, 1.07, 20).map((z) => lado(z, arcoVidro.em(z))),
    { fixo: faixa(Z_COLA_BASE, Z_FIM_CALHA, 22).map((z) => lado(z, calha.em(z))) },
    // ombro por cima da lanterna, até sumir embaixo do aerofólio
    { fixo: [...[-1.3, -1.32, -1.34, -1.36].map((z) => lado(z, calha.em(z))), [S_TAMPA, 1.33], [S_TAMPA, 1.309]] },
    [[S_TAMPA, 1.309], [4.75, 1.309], ...lanterna.fora],
    { fixo: arco(ARCO_T, CORTE_T, -14, 22) },
    [lado(-0.7, 0.205), lado(0.7, 0.205)],
  );

  const choqueD = contornar(
    [[0, tf(0.205)], ...F([[0.2, 0.205], [0.4, 0.205], [0.56, 0.206], [0.68, 0.209]]), lado(1.88, 0.212)],
    { fixo: arco(ARCO_D, -14, CORTE_D, 10) },
    [lado(1.8, 0.66), ...L([FAROL.lado[0]!]), ...F([...FAROL.baixo].reverse()), ...F([[0.3, 0.648], [0.15, 0.648]]), c0(0.648)],
    { fixo: [c0(0.648), c0(0.612)] },
    macio([[0, tf(0.612)], [...deFrente(0.334, 0.612), 0.01], [...deFrente(0.32, 0.557), 0.012], [0, tf(0.557)]]),
    { fixo: [c0(0.557), c0(0.488)] },
    contornoBoca(),
    { fixo: [c0(0.335), c0(0.205)] },
  );
  const choqueT = contornar(
    { fixo: arco(ARCO_T, 194, CORTE_T, 10) },
    [...[...lanterna.fora].reverse().slice(0, 1), ...lanterna.baixo, [S_TAMPA, 0.72], [S_TAMPA, 0.647]],
    [[S_TAMPA + 0.01, 0.6435], c1(0.6435)],
    { fixo: [c1(0.6435), c1(0.598)] },
    macio([c1(0.598), [...deTras(0.286, 0.598), 0.014], [...deTras(0.274, 0.42), 0.014], c1(0.42)]),
    { fixo: [c1(0.42), c1(0.262)] },
    [...R([[0.3, 0.262], [0.55, 0.258], [0.66, 0.25]]), lado(-1.79, 0.235)],
  );
  const tampa = contornar(
    { fixo: [c1(0.647), c1(0.7)] },
    macio([c1(0.7), [...deTras(0.078, 0.7), 0.012], [...deTras(0.086, 0.772), 0.02], c1(0.772)]),
    { fixo: [c1(0.772), c1(0.992)] },
    [c1(0.992), [S_TAMPA, 0.992], [S_TAMPA, 0.85], [S_TAMPA, 0.647]],
  );
  const vidrosLaterais = vaosLaterais();
  return { farol, paralama, portaD, portaT, lateral, lanterna, choqueD, choqueT, tampa, emendaCapo, vidrosLaterais };
}

/** Boca do para-choque: larga no meio, desce em degrau e corre até os faróis de neblina. */
function contornoBoca(): P2[] {
  const F = (x: number, y: number, r?: number) => [...deFrente(x, y), r];
  return macio([
    [0, tf(0.488)], F(0.2, 0.488), F(0.41, 0.487, 0.03), F(0.5, 0.45, 0.03), F(0.62, 0.448), F(0.752, 0.446, 0.02), F(0.735, 0.345, 0.03), F(0.6, 0.327), F(0.46, 0.326, 0.02), F(0.37, 0.335, 0.03), F(0.2, 0.335), [0, tf(0.335)],
  ]);
}

/** Lanterna em bumerangue: bloco no canto e tira que sobe ao lado do vidro até o aerofólio. */
function contornoLanterna() {
  const fora: P2[] = [
    ...macio([[0.522, 1.305], [0.545, 1.25], [0.571, 1.18], [0.6, 1.1], [0.628, 1.03]].map(([x, y]) => deTras(x!, y!))),
    ...macio([deTras(0.633, 1.02), [...lado(-1.752, 0.99), 0.022], lado(-1.69, 0.955)]),
    ...macio([lado(-1.67, 0.944), [...lado(-1.617, 0.914), 0.012], lado(-1.655, 0.862)]),
    lado(-1.692, 0.812),
  ];
  const baixo: P2[] = [lado(-1.76, 0.81), deTras(0.69, 0.809), [S_TAMPA, 0.809]];
  const dentro: P2[] = [0.9, 1.0, 1.08, 1.16, 1.24, 1.305].map((y): P2 => [S_TAMPA, y]);
  return { fora, baixo, dentro };
}

/** Altura do vão do vidro logo abaixo do arco, com a moldura medida na perpendicular. */
const sobArco = (z: number, folga: number) => {
  const incl = (arcoVidro.em(z + 0.01) - arcoVidro.em(z - 0.01)) / 0.02;
  return arcoVidro.em(z) - folga * Math.hypot(1, incl);
};
function vaosLaterais() {
  // moldura preta mais fina na coluna da frente, para ela roubar menos vista de quem dirige
  const m = (z: number) => misturar(0.023, 0.006, suave((z - 0.05) / 0.35));
  const b = 0.015;
  const P = (z: number, y: number, r?: number) => [...lado(z, y), r];
  const cima = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => P(z, sobArco(z, m(z))));
  const canto = (z: number, r: number) => P(z, sobArco(z, m(z)), r);
  const pe = (z: number, r: number) => P(z, baseVidro.em(z) + b, r);
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], 4).slice(0, -1);
  return {
    frente: fecha([P(0.3, baseVidro.em(0.3) + b), pe(-0.122, 0.012), canto(-0.247, 0.022), ...cima(-0.12, 0.76, 9), canto(0.858, 0.02), pe(0.872, 0.012)]),
    tras: fecha([P(-0.7, baseVidro.em(-0.7) + b), pe(-1.05, 0.012), canto(-1.088, 0.022), ...cima(-0.98, -0.42, 5), canto(-0.334, 0.022), pe(-0.272, 0.012)]),
    vigia: fecha([P(-1.25, baseVidro.em(-1.25) + b), pe(-1.375, 0.05), P(-1.502, 1.058, 0.02), ...cima(-1.42, -1.22, 2), canto(-1.142, 0.022), pe(-1.106, 0.012)]),
  };
}

let memo: ReturnType<typeof contornos> | null = null;
export const contorno = () => (memo ??= contornos());

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.6)[0];
export const S_LINHAS = linhas(
  faixa(0, deFrente(0.42, 0.6)[0], 6),
  faixa(deFrente(0.42, 0.6)[0], sZ(1.88), 8),
  faixa(sZ(1.88), sZ(1.0), 10),
  faixa(sZ(1.0), sZ(-0.9), 10),
  faixa(sZ(-0.9), S_TAMPA, 15),
  faixa(S_TAMPA, S_FIM, 6),
);
export const T_LINHAS = linhas(perfilLado.linhas(0.075, 0.18, 1.0), faixa(1.0, 1.46, 9));

const degrau = (x: number, l: number) => suave(x / l + 0.5);
/** Bordão da cor do carro nos dois para-choques, com o começo e o fim marcados. */
const BORDAO_D = { de: tf(0.556), ate: tf(0.606), x: 0.342 };
/** Berço da placa: tablado em trapézio no queixo, e um sulco que segue dele até a caixa de roda. */
const berco = (p: P3) => 0.011 * degrau(0.318 - p[1], 0.014) * degrau(0.262 + (0.32 - p[1]) * 0.35 - Math.abs(p[0]), 0.02);
const queixada = (p: P3) => -0.0055 * suave((Math.abs(p[0]) - 0.32) / 0.05) * Math.exp(-(((p[1] - 0.288) / 0.0075) ** 2));
const relevoD = (_s: number, t: number, p: P3) =>
  p[1] < 0.34 ? berco(p) + queixada(p) : p[2] < 1.85 || p[0] < 0.3 ? 0 : 0.0105 * degrau(t - BORDAO_D.de, 0.007) * degrau(BORDAO_D.ate - t, 0.007) * degrau(p[0] - BORDAO_D.x, 0.008) * degrau(p[2] - 1.9, 0.03);
const relevoT = (_s: number, t: number, p: P3) => (p[2] > -1.5 ? 0 : 0.016 * degrau(t - 0.567, 0.008) * degrau(0.6295 - t, 0.006) * degrau(-1.765 - p[2] - (0.6 - t) * 0.5, 0.02));
export const choqueD = corpoCom(relevoD);
export const choqueT = corpoCom(relevoT);

const LADOS = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93, 1];

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno();
  m.tinta(0);
  vidro.corVertice(0.01, 0.014, 0.014, 0.38);
  const inteira = (k: { c: P2[]; fixo: AoLongo }, mapa: Mapa = corpo, vs = T_LINHAS, us = S_LINHAS) => chapa(m, mapa, k.c, us, vs, k.fixo);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.portaT);
    inteira(c.lateral);
    const vD = linhas([0.2, 0.24, 0.272, 0.281, 0.288, 0.295, 0.304, 0.312, 0.325, 0.4, 0.47, 0.54], [BORDAO_D.de - 0.0035, BORDAO_D.de + 0.0035, (BORDAO_D.de + BORDAO_D.ate) / 2, BORDAO_D.ate - 0.0035, BORDAO_D.ate + 0.0035], [0.64, 0.68]);
    inteira(c.choqueD, choqueD, vD, linhas(S_LINHAS, [0.255, 0.268, 0.281, 0.295, BORDAO_D.x - 0.004, BORDAO_D.x + 0.004].map((x) => deFrente(x, 0.58)[0]), [1.89, 1.9, 1.91].map((z) => lado(z, 0.58)[0])));
    const vT = linhas([0.3, 0.37, 0.45, 0.52], [0.563, 0.571, 0.598, 0.6265, 0.6325, 0.638, 0.6435], [0.72, 0.78]);
    inteira(c.choqueT, choqueT, vT, linhas(S_LINHAS, [-1.752, -1.77, -1.79].map((z) => lado(z, 0.6)[0])));
    inteira(c.tampa, corpo, linhas([0.68, 0.74, 0.8, 0.86, 0.9, 0.92, 0.96]));
    anelArco(m, ARCO_D);
    anelArco(m, ARCO_T);
    construirCapo(m);
    construirTeto(m);
    construirAerofolio(m);
    puxadorTampa(m);
    m.tinta(0);
    canaleta(paleta);
    molduraLateral(p);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
    // emenda do para-choque atravessa a dobra do arco
    paleta.tinta(T.vazio, 0.05);
    risco(paleta, corpo, [linhaArco(ARCO_D, 0.372, CORTE_D, CORTE_D, 1)[0]!, linhaArco(ARCO_D, 0.428, CORTE_D, CORTE_D, 1)[0]!], 0.004, 0.0068);
    risco(paleta, corpo, [linhaArco(ARCO_T, 0.364, CORTE_T, CORTE_T, 1)[0]!, linhaArco(ARCO_T, 0.42, CORTE_T, CORTE_T, 1)[0]!], 0.004, 0.0068);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  vidroCom(p, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)], linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 7), { largura: 0.013, prof: 0.004 });
  vidroTraseiro(p);
}

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
export const vaoParabrisa: P2[] = macio([[0, 0.01], [0.5, 0.01], [0.988, 0.01, 0.03], [0.988, 0.5], [0.988, 0.988, 0.03], [0.5, 0.988], [0, 0.988]], 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ capô

const Z_CAPO = [1.15, 1.24, 1.33, 1.43, 1.53, 1.63, 1.73, 1.82, 1.9, 1.97, 2.03, 2.08, 2.115];

function construirCapo(m: Malha) {
  // o vinco anda na diagonal: a coordenada lateral relativa a ele mantém a linha limpa
  const k = 0.47;
  const relativo: Mapa = {
    sinal: -1,
    p(a, z) {
      const x = (a * xVinco(z)) / k;
      return [x, alturaCapo(x, z), z];
    },
  };
  const aDe = (x: number, z: number): P2 => [(x * k) / xVinco(z), z];
  const frente = [0, 0.08, 0.16, 0.24, 0.32, 0.38, 0.405].map((x): P2 => aDe(x, zCapo(x, Y_CAPO)));
  const sobreFarol = [...FAROL.cima].reverse().map(([x, y]) => aDe(x, zCapo(x, y)));
  const beira = faixa(Z_PONTA_FAROL, Z_COLA_BASE, 7).map((z) => aDe(X_CAPO, z));
  const tras = faixa(X_CAPO, 0, 8).map((x) => aDe(x, zFundoCapo.em(x)));
  const { c, fixo } = contornar([...frente, ...sobreFarol, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] });
  chapa(m, relativo, c, [0, 0.12, 0.24, 0.35, 0.43, k - 0.01, k, k + 0.01, 0.54, 0.63, 0.74, 0.88], Z_CAPO, fixo);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const xs = faixa(0, X_CAPO + 0.004, 12);
  m.grade(
    xs.map((x): P3[] => {
      const a = x / (X_CAPO + 0.004);
      const w = parabrisa.p(a, 0.012);
      const w0 = parabrisa.p(a, -0.02);
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      return [[x, yc - 0.03, zc + 0.012], [x, yc - 0.009, zc + 0.002], [x, yc - 0.007, zc - 0.01], [x, misturar(yc, w0[1], 0.6) - 0.008, misturar(zc, w0[2], 0.6)], [x, w[1] + 0.001, w[2] + 0.001]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
  m.tinta(T.vazio, 0.2);
  for (let i = 0; i < 10; i++) {
    const x = 0.06 + i * 0.056;
    const w0 = parabrisa.p(x / X_CAPO, -0.02);
    const zc = zFundoCapo.em(x);
    m.retangulo([x, misturar(alturaCapo(x, zc), w0[1], 0.35) - 0.0052, misturar(zc, w0[2], 0.36)], 0.034, 0.02, [-Math.PI / 2 + 0.1, 0, 0]);
  }
}

// ------------------------------------------------------------ teto, colunas e aerofólio

function construirTeto(m: Malha) {
  const ws = [0, 0.02, 0.05, 0.09, ...faixa(0.16, 0.93, 9), 1];
  const as = LADOS;
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
  const tras = as.map((a) => teto.p(a, 1));
  m.grade([tras, tras.map((q) => soma(q, [0, -0.003, -0.002])), tras.map((q) => soma(q, [0, -0.014, -0.002]))], { fora: [0, 0.2, -1], limiar: 60, ao: (i) => [1, 0.7, 0.05][i]! });
}

export const pontaAerofolio = (a: number): P3 => [a * 0.505, 1.3245 - 0.014 * a * a, -1.482 + 0.05 * a * a];
function construirAerofolio(m: Malha) {
  const as = [0, 0.2, 0.4, 0.6, 0.78, 0.9, 0.97];
  const secao = (a: number): P3[] => {
    const r = soma(teto.p(a, 1), [0, -0.0008, -0.0062]);
    const q = pontaAerofolio(a);
    const meio = (k: number, sobe: number): P3 => [misturar(r[0], q[0], k), misturar(r[1], q[1], k) + sobe, misturar(r[2], q[2], k)];
    return [soma(r, [0, -0.014, 0.001]), soma(r, [0, -0.003, 0]), soma(r, [0, 0, -0.003]), meio(0.35, 0.004), meio(0.7, 0.005), soma(q, [0, 0.0015, 0.008]), q, soma(q, [0, -0.007, 0]), soma(q, [0, -0.021, 0.008]), [q[0], 1.284, q[2] + 0.05]];
  };
  const fim = secao(1).map(([x, y, z]): P3 => [x + 0.004, misturar(y, 1.3, 0.55), misturar(z, -1.38, 0.12)]);
  m.grade([...as.map(secao), fim], { fora: [0, 0.4, -1], limiar: 45, ao: (_i, j) => [0.05, 0.7, 1, 1, 1, 1, 1, 0.95, 0.6, 0.3][j]! });
  // fecha a ponta
  const base0 = soma(fim[4]!, [0.004, -0.03, 0]);
  m.grade([fim, fim.map(() => base0)], { fora: [1, 0, 0], limiar: 60, ao: () => 0.7 });
}

/** Borracha que corre do pé do para-brisa até o aerofólio, entre a lateral e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE + 0.004, Z_COLA_TOPO, 9), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_CALHA, 12)];
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha.em(z));
      const n = normalDe(corpo, ...lado(z, calha.em(z)));
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraParabrisa(raiz((v) => z - beiraParabrisa(v)[2], -0.05, 1)) : beiraTeto(z);
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      return [d(-0.05, -0.006), d(-0.05, 0.001), d(0.15, 0.0022), d(0.5, 0.0004), d(0.85, 0.0022), d(1.12, 0.0016), d(1.2, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: (_i, j) => [0.2, 0.9, 1, 0.45, 1, 0.9, 0.2][j]! },
  );
}

// ------------------------------------------------------------ vidros laterais

function molduraLateral(p: Pecas) {
  const m = p.paleta;
  const v = contorno().vidrosLaterais;
  const fora = [
    lado(1.066, 0.948),
    ...[1.048, 1.024].map((z) => lado(z, arcoVidro.em(z))),
    ...faixa(1.0, Z_BICO + 0.03, 20).map((z) => lado(z, arcoVidro.em(z))),
    lado(Z_BICO, 1.053),
    ...faixa(-1.4, 1.0, 14).map((z) => lado(z, baseVidro.em(z))),
  ];
  const c = deslocar(fora, -0.0012);
  m.tinta(T.pretoBrilho);
  const US = S_LINHAS;
  const VS = faixa(1.05, 1.35, 3);
  m.painel(corpo, c, { us: US, vs: VS, prof: 0.0012, furos: [v.frente, v.tras, v.vigia], borda: [[0, 0], [0.001, 0.001], [0.0012, 0.008]] });
  for (const vao of [v.frente, v.tras, v.vigia]) vidroCom(p, corpo, vao, US, VS, { largura: 0.008, prof: 0.0055 });
  // borracha da pestana, emendas das portas na coluna preta e a barra do quebra-vento
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.92, -1.36, 16).map((z) => lado(z, baseVidro.em(z) + 0.006)), 0.011, 0.0012);
  m.tinta(T.vazio, 0.05);
  const linha = (de: P2, ate: P2) => faixa(0, 1, 4).map((k) => lado(misturar(de[0], ate[0], k), misturar(de[1], ate[1], k)));
  risco(m, corpo, linha([-0.193, 0.99], [-0.294, 1.384]), 0.0045, -0.0002);
  risco(m, corpo, linha([-1.084, 0.992], [-1.116, 1.25]), 0.0045, -0.0002);
  m.tinta(T.pretoBrilho);
  risco(m, corpo, linha([0.532, baseVidro.em(0.532) + 0.012], [0.532, arcoVidro.em(0.532) - 0.02]), 0.02, -0.0025);
}

const espelhar = (l: P2[]) => [...l, ...[...l].reverse().map(([s, t]): P2 => [2 * S_FIM - s, t])];
/** Parte transparente do vidro de trás; em volta dela o vidro é pintado de preto. */
export const vaoTras = () => {
  const R = (x: number, y: number, r?: number) => [...deTras(x, y), r];
  return espelhar(macio([R(0.0004, 1.015), R(0.3, 1.015), R(0.533, 1.015, 0.045), R(0.496, 1.15), R(0.456, 1.284, 0.036), R(0.2, 1.284), R(0.0004, 1.284)]));
};
function vidroTraseiro(p: Pecas) {
  const fora = espelhar([[S_FIM - 1e-4, 0.996], [S_TAMPA, 0.996], [S_TAMPA, 1.05], [S_TAMPA, 1.12], [S_TAMPA, 1.2], [S_TAMPA, 1.297], [S_FIM - 1e-4, 1.297]]);
  const vao = vaoTras();
  const us = linhas(faixa(S_TAMPA, S_FIM, 5), faixa(S_FIM, 2 * S_FIM - S_TAMPA, 5));
  const vs = [1.04, 1.09, 1.14, 1.19, 1.24, 1.27];
  p.paleta.tinta(T.pretoBrilho);
  p.paleta.painel(corpo, deslocar(fora, -0.0025), { us, vs, furos: [vao], borda: [[0, 0], [0.0014, 0.0006], [0.002, 0.008]] });
  p.vidro.painel(corpo, vao, { us, vs, prof: 0.0008 });
}

// ------------------------------------------------------------ tampa traseira

/** Concha do puxador: a mão entra por baixo. */
function puxadorTampa(m: Malha) {
  const R = (x: number, y: number): P2 => deTras(x, y);
  const xs = [0, 0.03, 0.06, 0.081];
  m.tinta(0, 0.75);
  m.grade(
    xs.map((x) => ([[0.696, 0.002], [0.7, 0.012], [0.716, 0.022], [0.742, 0.024], [0.764, 0.016], [0.776, 0.002]] as P2[]).map(([y, d]) => fundo(corpo, ...R(x, y), x > 0.08 ? 0.002 : d))),
    { fora: [0, 0, -1], limiar: 70, ao: (i, j) => (i === 3 ? 0.9 : [0.9, 0.7, 0.5, 0.35, 0.2, 0.1][j]!) },
  );
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const c = contorno();
  const us = S_LINHAS.filter((_, i) => i % 2 === 0);
  const vs = [0.3, 0.45, 0.6, 0.7, 0.76, 0.82, 0.88];
  const zs = (de: number, ate: number, y: (z: number) => number, n: number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  m.painel(
    corpo,
    [
      lado(1.75, 0.7), lado(1.69, 0.77), ...zs(1.57, 1.2, (z) => yEmendaCapo.em(z) - 0.012, 4), ...zs(1.0, -1.38, (z) => baseVidro.em(z) - 0.002, 12), lado(-1.6, 0.9), lado(-1.66, 0.8),
      [S_TAMPA + 0.03, 0.8], [S_TAMPA + 0.03, 0.675], lado(-1.76, 0.675), lado(-1.6, 0.64),
      ...arco({ ...ARCO_T, anel: ARCO_T.anel + 0.012 }, 130, -12, 14), lado(-0.8, 0.22), lado(0.8, 0.22), ...arco({ ...ARCO_D, anel: ARCO_D.anel + 0.012 }, 192, 45, 14),
    ],
    { us, vs, prof: 0.0145 },
  );
  // atrás da moldura dos vidros: pé da coluna e a linha da cintura
  m.painel(corpo, [lado(1.15, 0.935), lado(0.9, 0.93), lado(0.9, 0.975), lado(1.0, 1.0), lado(1.15, 0.985)], { us, vs, prof: 0.011 });
  const yb = (z: number) => baseVidro.em(z);
  m.painel(corpo, [...zs(0.92, -1.38, (z) => yb(z) - 0.012, 8), ...zs(-1.38, 0.92, (z) => yb(z) + 0.011, 8)], { us, vs: [], prof: 0.009 });
  // sob o capô, em volta do farol e sob a borda da tampa
  m.painel(capo, [[0, 1.33], ...faixa(0.1, 0.74, 5).map((x): P2 => [x, zFundoCapo.em(x) - 0.05]), [0.75, 1.2], [0.75, 1.6], [0.7, 1.74], [0.55, 1.93], [0.4, 2.03], [0, 2.1]], { us: faixa(0, 0.7, 5), vs: faixa(1.3, 2, 6), prof: 0.013 });
  m.painel(corpo, [[S_TAMPA - 0.05, 0.67], [S_TAMPA + 0.04, 0.67], [S_TAMPA + 0.04, 1.3], [S_TAMPA - 0.05, 1.3]], { us, vs, prof: 0.012 });
  // calha sob a tampa: desce por trás da beirada do para-choque
  m.grade(faixa(S_TAMPA - 0.05, S_FIM, 8).map((s): P3[] => [[0.7, 0.012], [0.655, 0.013], [0.62, 0.03]].map(([y, d]) => { const q = corpo.p(s, 0.7); const n = normalDe(corpo, s, 0.7); return [q[0] - n[0] * d!, y!, q[2] - n[2] * d!]; })), { fora: [0, 0, -1], limiar: 60 });
  m.painel(corpo, deslocar(c.lanterna.fora.slice(0, 5).concat([...c.lanterna.fora.slice(0, 5)].reverse().map(([s, t]): P2 => [s - 0.05, t])), 0.004), { us, vs: [], prof: 0.013 });
}

export const xTampaEm = (y: number) => xTampa.em(y);
