/** Chapas, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, soma, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { Linha2, raiz } from '../comum/curva';
import { anelArco, chapa, contornar, linhaArco, macio, risco, vidroCom } from '../comum/lataria';
import type { Arco } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ANEL_ARCO, EIXO_D, EIXO_T, RAIO_ARCO, S_FIM, S_TAMPA, Y_ARCO, Y_DEGRAU, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_CALHA, Z_FIM_FRISO, Z_FIM_TRILHO, Z_PONTA_CAPO, Z_PONTA_FAROL,
  alturaCapo, arcoVidro, baseVidro, beiraParabrisa, beiraTeto, calha, capo, corpo, deFrente, deTras, lado, meioFriso, noLado, parabrisa, peTrilho, perfilLado, tDeY, teto, wTeto, xCapo,
  yEmendaCapo, yFrenteCapo, yFriso, zCapo, zFundoCapo,
} from './forma';
import { noTeto, vaosTeto } from './teto';

export const ARCO_D: Arco = { mapa: corpo, achar: lado, eixo: EIXO_D, y0: Y_ARCO, raio: RAIO_ARCO.d, anel: ANEL_ARCO, salto: 0.005, de: -21, ate: 199 };
export const ARCO_T: Arco = { ...ARCO_D, eixo: EIXO_T, raio: RAIO_ARCO.t, de: -21, ate: 197 };
const arco = (a: Arco, de: number, ate: number, n: number) => linhaArco(a, a.raio + a.anel, de, ate, n);
/** Ângulos do arco em que o para-lama encontra o para-choque e a soleira. */
const CORTE_D = 44.4;
const CORTE_T = 123.2;
const SOLEIRA = 184.5;
const Y_PORTA = 0.3;

/** Altura nominal na frente, onde ela só depende da altura real. */
export const tf = (y: number) => tDeY(y, 2);

const suavizar = (pts: P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, n).map((q) => l.p(q));
};
const L = (l: readonly P2[]) => l.map(([z, y]): P2 => lado(z, y));
const F = (l: readonly P2[]) => l.map(([x, y]): P2 => deFrente(x, y));
export const Fr = (x: number, y: number, r?: number) => [...deFrente(x, y), r];
export const Lr = (z: number, y: number, r?: number) => [...lado(z, y), r];
export const Rr = (x: number, y: number, r?: number) => [...deTras(x, y), r];

/** Emenda do capô, da coluna até a ponta do farol. */
const emendaCapo = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => (z > 1.85 ? deFrente(xCapo.em(z), yEmendaCapo.em(z)) : lado(z, yEmendaCapo.em(z))));

function contornos() {
  const c0 = (y: number): P2 => [0, tf(y)];
  const c1 = (y: number): P2 => [S_FIM, y];

  // farol: ponta colada no friso, corte em diagonal por baixo e nariz fino junto da grade
  const baixoFarol = [...F(suavizar([[0.503, 0.806], [0.532, 0.782], [0.572, 0.757], [0.632, 0.743], [0.74, 0.7385], [0.835, 0.737]], 9)), ...macio([Lr(1.88, 0.7362), Lr(1.815, 0.7355, 0.022), Lr(1.72, 0.786), Lr(1.62, 0.845)], 4)];
  const farol: P2[] = [...baixoFarol, ...emendaCapo(Z_PONTA_FAROL, Z_PONTA_CAPO, 12)];

  const frentePorta: P2[] = [[0.884, Y_PORTA], [0.892, 0.42], [0.924, 0.55], [0.947, 0.69], [0.955, 0.83], [0.95, 0.93], [0.932, 1.03]];
  const colunaB: P2[] = [[-0.15, Y_PORTA], [-0.15, 0.6], [-0.149, 0.78], [-0.154, 0.92], [-0.168, 1.01], [-0.189, 1.076]];
  const trasPorta: P2[] = suavizar([[-0.862, 0.335], [-0.878, 0.41], [-0.904, 0.505], [-0.945, 0.6], [-1.006, 0.69], [-1.1, 0.79], [-1.195, 0.878], [-1.255, 0.95], [-1.277, 1.012], [-1.256, 1.067], [-1.19, 1.118]], 14);
  const topoPorta = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z): P2 => lado(z, baseVidro.em(z) - 0.003));

  const paralama = contornar(
    { fixo: arco(ARCO_D, CORTE_D, SOLEIRA, 22) },
    [...L(frentePorta), ...[1.0, 1.08, 1.16].map((z) => lado(z, yFriso(z) - 0.006)), ...emendaCapo(1.22, Z_PONTA_FAROL, 5), ...[...baixoFarol].reverse().slice(0, 6)],
  );
  const portaD = contornar([...L([...frentePorta].reverse()), ...L(colunaB), ...topoPorta(-0.24, 0.86, 7)]);
  const portaT = contornar([...L([...colunaB].reverse()), lado(-0.838, Y_PORTA), ...L(trasPorta), ...topoPorta(-1.13, -0.25, 9)]);

  const lanterna = contornoLanterna();
  const lateral = contornar(
    { fixo: arco(ARCO_D, 199, SOLEIRA, 2) },
    [lado(0.884, Y_PORTA - 0.004), lado(-0.838, Y_PORTA - 0.004), ...L(trasPorta), ...faixa(-1.24, -1.78, 8).map((z) => lado(z, baseVidro.em(z) - 0.002)), [S_TAMPA, 1.096], ...lanterna.cima, ...lanterna.baixo.slice(0, 1)],
    { fixo: arco(ARCO_T, CORTE_T, -21, 22) },
    [lado(-0.92, 0.186), lado(0, 0.186), lado(0.92, 0.186)],
  );
  const choqueD = contornar(
    [[0, tf(0.2)], ...F([[0.25, 0.2], [0.5, 0.199], [0.7, 0.193]]), lado(1.95, 0.183), lado(1.84, 0.176)],
    { fixo: arco(ARCO_D, -21, CORTE_D, 9) },
    [...[...baixoFarol].reverse().slice(5), ...faixa(0.46, 0, 8).map((x) => deFrente(x, yFrenteCapo(x)))],
    { fixo: [c0(0.777), c0(0.735)] },
    contornoGrade(),
    { fixo: [c0(0.452), c0(0.412)] },
    contornoBoca(),
    { fixo: [c0(0.302), c0(0.2)] },
  );
  const choqueT = contornar(
    { fixo: arco(ARCO_T, 197, CORTE_T, 10) },
    [...lanterna.baixo, [S_TAMPA, 0.86], [S_TAMPA, Y_DEGRAU], [S_TAMPA + 0.01, Y_DEGRAU - 0.004], c1(Y_DEGRAU - 0.004)],
    { fixo: [c1(Y_DEGRAU - 0.004), c1(0.622)] },
    macio([c1(0.622), Rr(0.288, 0.622, 0.016), Rr(0.352, 0.466, 0.008), Rr(0.5, 0.464), Rr(0.655, 0.46, 0.04), Rr(0.742, 0.405), Rr(0.79, 0.345, 0.03), Lr(-1.93, 0.272), Lr(-1.8, 0.236)]),
  );
  const tampa = contornar({ fixo: [c1(Y_DEGRAU), c1(1.089)] }, [c1(1.089), [S_TAMPA, 1.096], [S_TAMPA, 1.032], ...lanterna.tampa, [S_TAMPA, 0.884], [S_TAMPA, 0.8], [S_TAMPA, Y_DEGRAU], c1(Y_DEGRAU)]);
  return { farol, paralama, portaD, portaT, lateral, lanterna, choqueD, choqueT, tampa, grade: contornoGrade(), boca: contornoBoca(), tomada: contornoTomada(), vidros: vaosLaterais() };
}

/** Boca da grade: trapézio de cantos redondos, mais largo no meio. */
const contornoGrade = (): P2[] =>
  macio([[0, tf(0.735)], Fr(0.2, 0.735), Fr(0.405, 0.734, 0.02), Fr(0.478, 0.676), Fr(0.551, 0.56, 0.05), Fr(0.546, 0.5, 0.03), Fr(0.492, 0.461, 0.04), Fr(0.25, 0.453), [0, tf(0.452)]]);
/** Entrada de ar de baixo. */
const contornoBoca = (): P2[] => macio([[0, tf(0.412)], Fr(0.25, 0.412), Fr(0.488, 0.41, 0.015), Fr(0.46, 0.345, 0.03), Fr(0.395, 0.304, 0.04), Fr(0.2, 0.302), [0, tf(0.302)]]);
/** Nicho em C do para-choque: luz diurna em cima, fenda por fora e neblina embaixo. */
const contornoTomada = (): P2[] =>
  macio([
    Fr(0.632, 0.655, 0.008), Fr(0.74, 0.658), Fr(0.846, 0.655, 0.02), Fr(0.876, 0.585, 0.03), Fr(0.886, 0.5, 0.03), Fr(0.872, 0.42, 0.03), Fr(0.835, 0.368, 0.03), Fr(0.7, 0.338, 0.02), Fr(0.6, 0.336, 0.012), Fr(0.586, 0.375, 0.02), Fr(0.62, 0.403, 0.02),
    Fr(0.72, 0.398), Fr(0.8, 0.42, 0.03), Fr(0.838, 0.475, 0.03), Fr(0.843, 0.55, 0.03), Fr(0.826, 0.605, 0.02), Fr(0.8, 0.622), Fr(0.7, 0.624), Fr(0.632, 0.624, 0.006),
  ], 3);

/** Lanterna em bumerangue deitado: ponta na lateral, bloco que desce no canto e braço que entra na tampa. */
function contornoLanterna() {
  // da emenda da tampa pela lateral até a ponta
  const cima: P2[] = [[S_TAMPA, 1.032], ...macio([lado(-1.86, 1.034), lado(-1.79, 1.031), Lr(-1.71, 1.018, 0.02), Lr(-1.655, 0.982, 0.016), lado(-1.7, 0.94)], 3)];
  // da ponta para o canto, em diagonal, e o bloco vertical
  const baixo: P2[] = [lado(-1.735, 0.913), lado(-1.785, 0.872), lado(-1.835, 0.832), ...macio([lado(-1.862, 0.808), Rr(0.792, 0.777, 0.014), Rr(0.735, 0.775, 0.02), Rr(0.708, 0.815), Rr(0.697, 0.862, 0.02), [S_TAMPA, 0.884]], 3)];
  const tampa: P2[] = macio([Rr(0.55, 1.012), Rr(0.424, 0.986, 0.014), Rr(0.432, 0.93, 0.02), Rr(0.47, 0.9, 0.02), Rr(0.56, 0.892)], 3);
  return { cima, baixo, tampa };
}

/** Altura abaixo do arco dos vidros, com a folga medida na perpendicular. */
const sobArco = (z: number, folga: number) => {
  const incl = (arcoVidro.em(z + 0.01) - arcoVidro.em(z - 0.01)) / 0.02;
  return arcoVidro.em(z) - folga * Math.hypot(1, incl);
};
function vaosLaterais() {
  const b = 0.016;
  const cima = (de: number, ate: number, n: number, folga: number) => faixa(de, ate, n).map((z) => Lr(z, sobArco(z, folga)));
  const canto = (z: number, r: number, folga: number) => Lr(z, sobArco(z, folga), r);
  const pe = (z: number, r: number) => Lr(z, baseVidro.em(z) + b, r);
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], 3).slice(0, -1);
  return {
    // triângulo entre o friso e a coluna
    quebra: fecha([Lr(0.9, yFriso(0.9) + 0.031), Lr(0.8, yFriso(0.8) + 0.034, 0.02), Lr(0.67, 1.205, 0.012), canto(0.445, 0.02, 0.024), ...cima(0.55, 0.98, 4, 0.022), canto(1.085, 0.01, 0.022), Lr(1.0, yFriso(1.0) + 0.03)]),
    frente: fecha([Lr(0.2, baseVidro.em(0.2) + b), pe(-0.098, 0.012), canto(-0.158, 0.026, 0.05), ...cima(-0.05, 0.25, 4, 0.05), canto(0.375, 0.05, 0.05), Lr(0.49, 1.235, 0.03), Lr(0.5, 1.15), pe(0.478, 0.02)]),
    tras: fecha([Lr(-0.6, baseVidro.em(-0.6) + b), pe(-0.985, 0.03), Lr(-0.975, 1.23, 0.02), canto(-0.87, 0.05, 0.05), ...cima(-0.75, -0.45, 4, 0.05), canto(-0.337, 0.026, 0.05), pe(-0.284, 0.012)]),
    vigia: fecha([Lr(-1.4, baseVidro.em(-1.4) + b), Lr(-1.592, 1.142, 0.03), Lr(-1.53, 1.225), canto(-1.43, 0.06, 0.036), ...cima(-1.33, -1.2, 2, 0.03), canto(-1.06, 0.022, 0.03), pe(-1.232, 0.012)]),
  };
}

let memo: ReturnType<typeof contornos> | null = null;
export const contorno = () => (memo ??= contornos());

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.6)[0];
export const S_LINHAS = linhas(
  faixa(0, deFrente(0.5, 0.6)[0], 6),
  faixa(deFrente(0.5, 0.6)[0], sZ(1.88), 9),
  faixa(sZ(1.88), sZ(1.0), 10),
  faixa(sZ(1.0), sZ(-1.05), 10),
  faixa(sZ(-1.05), S_TAMPA, 14),
  faixa(S_TAMPA, S_FIM, 5),
);
export const T_LINHAS = perfilLado.linhas(0.075, 0.18, 1.15);

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno();
  m.tinta(0);
  vidro.corVertice(0.01, 0.014, 0.014, 0.4);
  const inteira = (k: { c: P2[]; fixo: AoLongo }, mapa: Mapa = corpo, vs = T_LINHAS, us = S_LINHAS, furos?: P2[][]) => chapa(m, mapa, k.c, us, vs, k.fixo, furos);
  ambos(p, () => {
    m.tinta(0);
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.portaT);
    inteira(c.lateral);
    const vD = linhas([0.215, 0.235, 0.27, 0.33, 0.43, 0.5, 0.57, 0.64, 0.7], [0.755, 0.79, 0.82].map(tf));
    inteira(c.choqueD, corpo, vD, S_LINHAS, [c.tomada]);
    inteira(c.choqueT, corpo, [0.25, 0.32, 0.4, 0.5, 0.6, 0.68, 0.706, 0.716, 0.726, 0.735, 0.744, 0.78, 0.83]);
    inteira(c.tampa, corpo, [0.75, 0.8, 0.88, 0.95, 1.0, 1.04]);
    anelArco(m, ARCO_D);
    anelArco(m, ARCO_T);
    construirCapo(m);
    construirTrilho(m);
    friso(paleta);
    canaleta(paleta);
    molduraLateral(p);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
    // emenda do para-choque atravessa a dobra do arco
    paleta.tinta(T.vazio, 0.05);
    risco(paleta, corpo, [linhaArco(ARCO_D, 0.385, CORTE_D, CORTE_D, 1)[0]!, linhaArco(ARCO_D, 0.436, CORTE_D, CORTE_D, 1)[0]!], 0.004, 0.0058);
    risco(paleta, corpo, [linhaArco(ARCO_T, 0.38, CORTE_T, CORTE_T, 1)[0]!, linhaArco(ARCO_T, 0.431, CORTE_T, CORTE_T, 1)[0]!], 0.004, 0.0058);
  });
  construirTeto(p);
  construirAerofolio(paleta);
  vidroCom(p, parabrisa, vaoParabrisa, linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 7), { largura: 0.018, prof: 0.004 });
  vidroTraseiro(p);
}

const LADOS = [0, 0.2, 0.4, 0.58, 0.74, 0.87, 0.95, 1];
/** Vão do para-brisa, do centro de baixo pelo lado esquerdo e de volta pelo direito. */
export const vaoParabrisa: P2[] = (() => {
  const meio = macio([[0, -0.012], [0.5, -0.012], [0.8, -0.004], [0.988, 0.008, 0.03], [0.988, 0.5], [0.988, 0.99, 0.03], [0.5, 0.99], [0, 0.99]], 3);
  return [...meio, ...meio.slice(1, -1).reverse().map(([a, v]): P2 => [-a, v])];
})();

// ------------------------------------------------------------ capô e friso

const Z_CAPO = [1.27, 1.36, 1.46, 1.57, 1.68, 1.78, 1.87, 1.95, 2.03, 2.1, 2.16, 2.21, 2.255, 2.285];

function construirCapo(m: Malha) {
  const rel = (x: number, z: number): P2 => [x / xCapo.em(z), z];
  const frente = faixa(0, 0.485, 9).map((x) => rel(x, zCapo(x, yFrenteCapo(x))));
  const beira = faixa(Z_PONTA_CAPO, 1.2, 13).map((z): P2 => [1, z]);
  const tras = faixa(0.826, 0, 9).map((x) => rel(x, zFundoCapo.em(x)));
  const { c, fixo } = contornar([...frente, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] });
  chapa(m, capo, c, [0, 0.13, 0.25, 0.32, 0.35, 0.38, 0.41, 0.48, 0.58, 0.69, 0.8, 0.9, 0.97], Z_CAPO, fixo);
}

/** Lâmina cromada que nasce na ponta do farol, corre na emenda do capô e sobe até a coluna. */
function friso(m: Malha) {
  const zs = [Z_PONTA_CAPO + 0.004, 2.17, 2.1, 2.0, 1.88, 1.75, 1.6, 1.45, 1.32, 1.22, 1.14, 1.06, 0.99, 0.93, 0.88, 0.83, 0.79, 0.75, 0.71, 0.67, 0.64, Z_FIM_FRISO];
  m.tinta(T.cromado);
  m.grade(
    zs.map((z): P3[] => {
      const w = meioFriso.em(z);
      const y = yFriso(z);
      const k = Math.min(1, w / 0.012);
      const zc = Math.min(z, Z_PONTA_CAPO);
      const baixo = (d: number, h: number) => fundo(corpo, ...lado(z, y - d * w), -h * k);
      const naChapa = suave((1.27 - z) / 0.13);
      const cima = (d: number, h: number): P3 => {
        const a = naChapa > 0 ? fundo(corpo, ...lado(z, y + d * w), -h * k) : null;
        const b = naChapa < 1 ? fundo(capo, 1 - (d * w) / xCapo.em(zc), zc, -h * k) : null;
        return a && b ? misturar3(b, a, naChapa) : (a ?? b)!;
      };
      return [baixo(0.95, -0.004), baixo(0.9, 0.002), baixo(0.55, 0.0078), cima(0.05, 0.0104), cima(0.6, 0.0078), cima(0.95, 0.002), cima(1, -0.004)];
    }),
    { fora: [1, 0.6, 0], limiar: 75 },
  );
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  m.grade(
    faixa(0, 0.8, 10).map((x): P3[] => {
      const w = parabrisa.p(Math.min(1.02, x / 0.752), misturar(-0.008, 0.012, suave((x - 0.35) / 0.4)));
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      return [[x, yc - 0.03, zc + 0.014], [x, yc - 0.01, zc + 0.003], [x, yc - 0.009, zc - 0.012], [misturar(x, w[0], 0.6), misturar(yc, w[1], 0.55) - 0.01, misturar(zc, w[2], 0.6)], [w[0], w[1] + 0.001, w[2] + 0.001]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
  if (m.leve) return;
  m.tinta(T.vazio, 0.2);
  for (let i = 0; i < 9; i++) {
    const x = 0.06 + i * 0.06;
    const w = parabrisa.p(x / 0.752, -0.006);
    const zc = zFundoCapo.em(x);
    m.retangulo([x, misturar(alturaCapo(x, zc), w[1], 0.35) - 0.0068, misturar(zc, w[2], 0.36)], 0.036, 0.02, [-Math.PI / 2 + 0.12, 0, 0]);
  }
}

// ------------------------------------------------------------ trilho, teto e aerofólio

/** Arco pintado que sobe do pé do para-brisa, corre sobre as portas e some no vidro de trás. */
function construirTrilho(m: Malha) {
  const zs = [...faixa(1.262, Z_COLA_TOPO, 9), ...faixa(0.2, -1.28, 11), -1.35, -1.4, Z_FIM_TRILHO];
  const ks: P2[] = [[0, 0.01], [0, 0.0012], [0.035, 0], [0.2, 0], [0.4, 0], [0.6, 0], [0.8, 0], [0.965, 0], [1, 0.0012], [1, 0.01]];
  const em = (z: number, k: number) => lado(z, misturar(peTrilho(z), calha.em(z), k));
  m.tinta(0);
  m.grade(zs.map((z) => ks.map(([k, d]) => fundo(corpo, ...em(z, k), d - 0.0008))), {
    fora: [1, 1, 0],
    limiar: 60,
    normal: (i, j) => (j > 1 && j < ks.length - 2 ? normalDe(corpo, ...em(zs[i]!, ks[j]![0])) : undefined),
    ao: (_i, j) => (j === 0 || j === ks.length - 1 ? 0.1 : 1),
  });
}

/** Teto de vidro preto em três partes, da coluna ao aerofólio. */
const W_TAMPA = wTeto(-1.33);
/** Vão transparente acima do aerofólio, em coordenada do teto. */
export const vaoAlto = (folga = 0): P2[] => {
  const [x, z0, z1] = [0.462 + folga, -1.385 + folga, -1.585 - folga];
  return arredondar([[-x, z0, 0.03], [x, z0, 0.03], [x - 0.018, z1, 0.03], [-x + 0.018, z1, 0.03]], 0, 3).map(([u, z]) => [u / 0.537, wTeto(z)]);
};
function construirTeto({ paleta: m, vidro }: Pecas) {
  const ws = [0, 0.02, 0.05, 0.09, ...faixa(0.17, W_TAMPA, 8)];
  const as = linhas(LADOS, LADOS.map((a) => -a));
  m.tinta(T.vidroTeto);
  const normal = (i: number, j: number) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!));
  if (m.leve) m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal });
  else {
    // três janelas de vidro escuro no preto, nos mesmos vãos que se veem de dentro
    const vaos = vaosTeto(0.004).map((c) => c.map(noTeto));
    m.painel(teto, [...as.map((a): P2 => [a, 0]), ...ws.slice(1, -1).map((w): P2 => [1, w]), ...[...as].reverse().map((a): P2 => [a, W_TAMPA]), ...ws.slice(1, -1).reverse().map((w): P2 => [-1, w])], { us: as, vs: ws.slice(1, -1), furos: vaos });
    vidro.corVertice(0.012, 0.014, 0.017, 0.62);
    for (const c of vaos) {
      m.beirada(teto, c, [[0, 0], [0.0004, 0.005]], { paraDentro: true });
      vidro.painel(teto, c, { us: as, vs: ws, prof: 0.0006 });
    }
    vidro.corVertice(0.01, 0.014, 0.014, 0.4);
    m.tinta(T.vidroTeto);
  }
  // o último pedaço é a metade de cima do vidro de trás: transparente, com a moldura pintada
  const vao = vaoAlto();
  const vs = faixa(W_TAMPA, 1, 4);
  m.painel(teto, [...as.map((a): P2 => [a, W_TAMPA]), ...vs.slice(1, -1).map((w): P2 => [1, w]), ...[...as].reverse().map((a): P2 => [a, 1]), ...vs.slice(1, -1).reverse().map((w): P2 => [-1, w])], { us: as, vs, furos: [vao] });
  m.beirada(teto, vao, [[0, 0], [0.0004, 0.006]], { paraDentro: true });
  vidro.painel(teto, vao, { us: as, vs, prof: 0.0008 });
  m.tinta(T.pretoBrilho);
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
  // emendas dos vidros: o último pedaço já é da tampa, acima do aerofólio
  m.tinta(T.vazio, 0.05);
  for (const [z, l] of [[-0.42, 0.004], [-1.33, 0.007]] as const) {
    const w = wTeto(z);
    m.grade([-l, l].map((d) => as.map((a) => soma(teto.p(a, w + d / 2.1), normalDe(teto, a, w), 0.0008))), { fora: [0, 1, 0], limiar: 180 });
  }
}

export const pontaAerofolio = (a: number): P3 => [a * 0.548, 1.337 - 0.03 * a * a, -1.876 + 0.165 * a * a];
/** Lâmina preta que parte o vidro de trás em dois. */
function construirAerofolio(m: Malha) {
  const meia = [0, 0.2, 0.4, 0.6, 0.78, 0.92, 1];
  const as = linhas(meia, meia.map((a) => -a));
  m.tinta(T.pretoBrilho);
  const secao = (a: number): P3[] => {
    const b = Math.abs(a);
    const r = soma(teto.p(a, 1), [0, -0.0004, 0.002]);
    const q = pontaAerofolio(a);
    const meio = (k: number, sobe: number): P3 => [misturar(r[0], q[0], k), misturar(r[1], q[1], k) + sobe, misturar(r[2], q[2], k)];
    const e = 1 - 0.55 * b ** 4;
    return [soma(r, [0, -0.02, 0.004]), r, meio(0.2, -0.0075 * e), meio(0.5, -0.0085 * e), meio(0.8, -0.003 * e), q, soma(q, [0, -0.0075 * e, 0.001]), meio(0.7, -0.021 * e), meio(0.42, -0.034 * e), meio(0.3, -0.055 * e)];
  };
  m.grade(as.map(secao), { fora: [0, 1, -0.5], limiar: 40, ao: (_i, j) => [0.05, 0.9, 1, 1, 1, 1, 0.9, 0.5, 0.3, 0.12][j]! });
  for (const a of [1, -1]) m.tampa(secao(a), [a, 0, 0]);
}

/** Borracha que corre do pé do para-brisa até o aerofólio, entre o trilho e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE + 0.004, Z_COLA_TOPO, 8), ...faixa(Z_COLA_TOPO - 0.08, Z_FIM_CALHA, 11)];
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha.em(z));
      const n = normalDe(corpo, ...lado(z, calha.em(z)));
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraParabrisa(raiz((v) => z - beiraParabrisa(v)[2], -0.05, 1)) : beiraTeto(z);
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      return [d(-0.05, -0.008), d(-0.05, 0.0008), d(0.3, -0.0012), d(0.7, -0.0008), d(1.12, 0.0014), d(1.2, -0.007)];
    }),
    { fora: [0.6, 1, 0], limiar: 50, ao: (_i, j) => [0.2, 0.9, 0.5, 0.5, 0.9, 0.2][j]! },
  );
}

// ------------------------------------------------------------ vidros laterais

function molduraLateral(p: Pecas) {
  const m = p.paleta;
  const v = contorno().vidros;
  const furos = [v.quebra, v.frente, v.tras, v.vigia];
  const fora: P2[] = [
    ...faixa(1.262, Z_FIM_TRILHO, 27).map((z) => lado(z, peTrilho(z) + (z < -1.2 ? 0.004 : 0))),
    ...[-1.48, -1.53, Z_FIM_CALHA].map((z) => lado(z, calha.em(z) - 0.001)),
    [S_TAMPA, 1.303], [S_TAMPA, 1.2], [S_TAMPA, 1.0975],
    ...faixa(-1.8, 0.92, 20).map((z) => lado(z, baseVidro.em(z))),
    ...[1.0, 1.1, 1.18, 1.25].map((z) => lado(z, yFriso(z) - 0.004)),
  ];
  const VS = [1.12, 1.18, 1.24, 1.3, 1.36, 1.42];
  m.tinta(T.pretoBrilho);
  m.painel(corpo, deslocar(fora, -0.0012), { us: S_LINHAS, vs: VS, prof: 0.0012, furos, borda: [[0, 0], [0.001, 0.001], [0.0012, 0.008]] });
  for (const vao of furos) vidroCom(p, corpo, vao, S_LINHAS, VS, { largura: 0.008, prof: 0.0045 });
  // borracha da pestana e emendas das portas na faixa preta
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.86, -1.13, 14).map((z) => lado(z, baseVidro.em(z) + 0.005)), 0.01, 0.0012);
  m.tinta(T.vazio, 0.05);
  const linha = (de: P2, ate: P2) => faixa(0, 1, 4).map((k) => lado(misturar(de[0], ate[0], k), misturar(de[1], ate[1], k)));
  risco(m, corpo, linha([-0.19, 1.076], [-0.262, 1.452]), 0.005, -0.0002);
  risco(m, corpo, linha([-1.185, 1.119], [-0.955, 1.404]), 0.005, -0.0002);
  risco(m, corpo, linha([0.6, 1.215], [0.365, 1.394]), 0.005, -0.0002);
}

const espelhar = (l: P2[]) => [...l, ...[...l].reverse().map(([s, t]): P2 => [2 * S_FIM - s, t])];
/** Parte transparente do vidro de trás, abaixo do aerofólio; em volta dela o vidro é pintado de preto. */
export const vaoTras = () =>
  espelhar(macio([Rr(0.0004, 1.112), Rr(0.3, 1.112), Rr(0.578, 1.114, 0.04), Rr(0.548, 1.2), Rr(0.512, 1.278, 0.04), Rr(0.2, 1.284), Rr(0.0004, 1.284)]));
function vidroTraseiro(p: Pecas) {
  const fora = espelhar([[S_FIM - 1e-4, 1.092], [S_TAMPA, 1.0985], [S_TAMPA, 1.15], [S_TAMPA, 1.2], [S_TAMPA, 1.25], [S_TAMPA, 1.31], [S_FIM - 1e-4, 1.31]]);
  const vao = vaoTras();
  const us = linhas(faixa(S_TAMPA, S_FIM, 5), faixa(S_FIM, 2 * S_FIM - S_TAMPA, 5));
  const vs = [1.12, 1.16, 1.2, 1.24, 1.28];
  p.paleta.tinta(T.pretoBrilho);
  p.paleta.painel(corpo, deslocar(fora, -0.002), { us, vs, furos: [vao], borda: [[0, 0], [0.0014, 0.0006], [0.002, 0.008]] });
  p.vidro.painel(corpo, vao, { us, vs, prof: 0.0008 });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const us = S_LINHAS.filter((_, i) => i % 2 === 0);
  const vs = [0.3, 0.45, 0.6, 0.7, 0.8, 0.9, 1.0];
  const zs = (de: number, ate: number, y: (z: number) => number, n: number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  m.painel(
    corpo,
    [
      lado(1.79, 0.75), lado(1.66, 0.835), ...zs(1.5, 1.24, (z) => yEmendaCapo.em(z) - 0.02, 3), ...zs(1.0, -1.7, (z) => baseVidro.em(z) - 0.004, 12), lado(-1.7, 0.985), lado(-1.672, 0.95),
      lado(-1.729, 0.919), lado(-1.78, 0.878), lado(-1.83, 0.838), lado(-1.857, 0.814), deTras(0.789, 0.784), deTras(0.737, 0.782), deTras(0.715, 0.818), deTras(0.704, 0.865), [S_TAMPA - 0.002, 0.891],
      [S_TAMPA + 0.03, 0.889], [S_TAMPA + 0.03, 0.75], lado(-1.88, 0.72), lado(-1.7, 0.72),
      ...arco({ ...ARCO_T, anel: ARCO_T.anel + 0.012 }, 134, -16, 13), lado(-0.86, 0.21), lado(0.86, 0.21), ...arco({ ...ARCO_D, anel: ARCO_D.anel + 0.012 }, 196, 36, 14),
    ],
    { us, vs, prof: 0.0145 },
  );
  // pé da coluna, linha da cintura e trilho
  m.painel(corpo, [lado(1.3, 0.97), lado(1.28, 1.02), lado(1.2, 1.05), lado(1.05, 1.1), lado(0.9, 1.06), lado(0.9, 1.0)], { us: S_LINHAS, vs, prof: 0.022 });
  const yb = (z: number) => baseVidro.em(z);
  m.painel(corpo, [...zs(0.92, -1.7, (z) => yb(z) - 0.012, 10), ...zs(-1.7, 0.92, (z) => yb(z) + 0.011, 10)], { us, vs: [], prof: 0.009 });
  m.painel(corpo, [...zs(1.2, -1.5, (z) => arcoVidro.em(z) - 0.012, 14), ...zs(-1.5, 1.2, (z) => arcoVidro.em(z) + 0.008, 14)], { us: S_LINHAS, vs: [], prof: 0.014 });
  // sob o capô e sob as bordas da tampa
  m.painel(capo, [[0, 1.36], [0.4, 1.35], [0.75, 1.29], [0.93, 1.2], [1.03, 1.2], [1.03, 1.5], [1.03, 1.9], [1.0, 2.15], [0.9, 2.215], [0.5, 2.28], [0, 2.295]], { us: faixa(0, 1, 5), vs: faixa(1.4, 2.2, 6), prof: 0.013 });
  for (const [y0, y1, prof] of [[0.75, 0.88, 0.012], [0.875, 1.037, 0.027], [1.034, 1.3, 0.012]] as const)
    m.painel(corpo, [[S_TAMPA - 0.05, y0], [S_TAMPA + 0.04, y0], [S_TAMPA + 0.04, y1], [S_TAMPA - 0.05, y1]], { us, vs, prof });
  m.painel(corpo, [[S_TAMPA - 0.05, 0.71], [S_TAMPA - 0.05, 0.77], [S_FIM, 0.77], [S_FIM, 0.71]], { us, vs: [], prof: 0.014 });
}
