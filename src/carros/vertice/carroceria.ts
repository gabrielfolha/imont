/** Chapas, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, fundo, linhas, misturar, normalDe, soma, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { Linha2, raiz } from '../comum/curva';
import { anelArco, contornar, linhaArco, macio, RECUO, risco, vidroCom } from '../comum/lataria';
import type { Arco } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ANEL_ARCO, EIXO_D, EIXO_T, RAIO_ARCO, S_FIM, Y_ARCO, Z_BICO, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_TETO, Z_PE_VIDRO, Z_PONTA_FAROL,
  alturaCapo, alturaCostas, arcoVidro, baseVidro, beiraParabrisa, beiraTeto, beiraVigia, calha, capo, corpo, corpoCom, costas, deFrente, deTras, lado, noLado, parabrisa, perfilLado,
  quinaTampa, tDeY, teto, vigia, xVinco, yDeT, yEmendaCapo, zCapo, zFundoCapo,
} from './forma';

/** Chapa com fresta em volta e a beirada dobrada para dentro, em duas tiras (uma no carro parado). */
function chapa(m: Malha, mapa: Mapa, contorno: readonly P2[], us: number[], vs: number[], parado?: AoLongo, furos?: P2[][]) {
  const borda: P2[] = m.leve ? [[0, 0], [0.0024, 0.011]] : [[0, 0], [0.0018, 0.0011], [0.0024, 0.013]];
  m.painel(mapa, deslocar(contorno, -RECUO, parado), { us, vs, parado, borda, furos: furos?.map((f) => deslocar(f, 0.0024)) });
}

/** Anel do arco de roda; no carro parado, só a aba e a dobra. */
export function anel(m: Malha, a: Arco) {
  if (!m.leve) return anelArco(m, a);
  const n = Math.max(3, Math.round((a.ate - a.de) / 14));
  const linha = [1.04, 0.45, 0].map((k, i) => linhaArco(a, a.raio + a.anel * k, a.de, a.ate, n).map(([s, t]) => fundo(a.mapa, s, t, i ? -a.salto : 0.0004)));
  m.grade([...linha, linha[2]!.map((p): P3 => [p[0] - 0.03, p[1], p[2]])], { fora: [1, 0, 0], limiar: 60, ao: (i) => (i === 3 ? 0.2 : 1) });
}

/** Onde a parte preta de baixo do para-choque traseiro encontra o arco. */
export const PRETO_T = 167.6;
export const ARCO_D: Arco = { mapa: corpo, achar: lado, eixo: EIXO_D, y0: Y_ARCO, raio: RAIO_ARCO.d, anel: ANEL_ARCO, salto: 0.006, de: -9.5, ate: 188.5 };
export const ARCO_T: Arco = { ...ARCO_D, eixo: EIXO_T, raio: RAIO_ARCO.t, de: 3, ate: PRETO_T };
export const arco = (a: Arco, de: number, ate: number, n: number) => linhaArco(a, a.raio + a.anel, de, ate, n);
/** Ângulos do arco em que o para-lama encontra o para-choque. */
const CORTE_D = 50.6;
const CORTE_T = 127.5;

/** Altura nominal na frente e na traseira, onde ela só depende da altura real. */
export const tf = (y: number) => tDeY(y, 2);
export const tr = (y: number) => tDeY(y, -2.2);

/** Quantos pontos os contornos levam: 1 no carro dirigido, menos no parado. */
let fartura = 1;
const N = (n: number) => Math.max(1, Math.round(n * fartura));
/** Passa uma curva lisa pelos pontos. */
export const alisar = (pts: readonly P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, N(n)).map((q) => l.p(q));
};
export const naLateral = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));
export const naFrente = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
export const atras = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deTras(x!, y!));

/** Contorno do farol: canto de dentro, beirada de baixo até a ponta, e a de cima, junto do capô. */
const contornoFarol = () => ({
  dentro: alisar([[0.431, 0.763], [0.4345, 0.738], [0.442, 0.708], [0.454, 0.682]], 3),
  baixo: [...alisar([[0.454, 0.682], [0.466, 0.6675], [0.483, 0.6585], [0.508, 0.656], [0.54, 0.6605]], 6).slice(0, -1), ...alisar([[0.54, 0.6605], [0.65, 0.688], [0.74, 0.716]], 5)],
  lado: alisar([[1.8, 0.737], [1.745, 0.7575], [1.68, 0.789], [1.625, 0.819], [Z_PONTA_FAROL, 0.846]], 6),
  cima: alisar([[0.77, 0.837], [0.71, 0.8265], [0.63, 0.812], [0.55, 0.795], [0.48, 0.778], [0.431, 0.763]], 8),
});
type Farol = ReturnType<typeof contornoFarol>;
/** Corte entre o para-lama de trás e o para-choque, com o canto redondo embaixo da lanterna. */
const corteChoque = () => alisar([[-1.8925, 0.86], [-1.9, 0.825], [-1.9015, 0.792], [-1.893, 0.768], [-1.872, 0.7495], [-1.827, 0.731], [-1.727, 0.701], [-1.64, 0.6725]], 12);
/** Beirada da frente do capô, em cima da grade. */
export const Y_CAPO = 0.752;
export const X_GRADE = 0.362;

function contornos() {
  const FAROL: Farol = contornoFarol();
  // o lado do farol encosta no para-lama até o corte do para-choque, e daí em diante no para-choque
  const ladoFarol = [...FAROL.lado].reverse();
  const noChoque = ladoFarol.findIndex(([z]) => z > 1.7) - 1;
  const CORTE_TAMPA = corteTampa();
  const LADO_TAMPA = ladoTampa();
  const L = naLateral;
  const F = naFrente;
  const R = atras;
  const c0 = (y: number): P2 => [0, tf(y)];
  const c1 = (y: number): P2 => [S_FIM, tr(y)];

  const emendaCapo = faixa(Z_COLA_BASE, Z_PONTA_FAROL, N(8)).map((z) => lado(z, yEmendaCapo.em(z)));
  const farol: P2[] = [...F(FAROL.dentro), ...F(FAROL.baixo).slice(1), ...L(FAROL.lado), ...F(FAROL.cima)].slice(0, -1);

  // cortes das portas, de baixo para cima
  const frentePorta = alisar([[0.833, 0.266], [0.853, 0.4], [0.868, 0.5], [0.878, 0.6], [0.8835, 0.7], [0.882, 0.8], [0.868, 0.86], [0.83, 0.9165]], 12);
  const colunaB = alisar([[-0.217, 0.306], [-0.222, 0.4], [-0.216, 0.5], [-0.208, 0.6], [-0.206, 0.8], [-0.212, 0.9], [-0.226, 1.001]], 7);
  const trasPorta = alisar([[-0.785, 0.3435], [-0.827, 0.4], [-0.927, 0.53], [-1.027, 0.655], [-1.107, 0.76], [-1.15, 0.83], [-1.1725, 0.87], [-1.189, 0.93], [-1.1925, 0.995], [-1.178, 1.035], [-1.149, 1.082]], 13);
  const topoPorta = (de: number, ate: number, n: number) => faixa(de, ate, N(n)).map((z): P2 => lado(z, baseVidro.em(z) - 0.004));
  const soleira = (de: number, ate: number, n: number) => faixa(de, ate, N(n)).map((z): P2 => lado(z, ySoleira(z)));

  const paralama = contornar(
    { fixo: arco(ARCO_D, CORTE_D, 188.5, N(22)) },
    [lado(0.9, 0.262), ...L(frentePorta), lado(0.95, 0.904), lado(1.05, 0.8925), lado(1.083, 0.8895), lado(1.125, 0.8875), ...emendaCapo, ...L(ladoFarol.slice(1, noChoque + 1)), ...L([[1.7, 0.722], [1.65, 0.69]])],
  );
  const portaD = contornar([...L([...frentePorta].reverse()), ...soleira(0.8, -0.18, 5), ...L(colunaB), ...topoPorta(-0.23, 0.8, 7)]);
  const portaT = contornar([...L([...colunaB].reverse()), ...soleira(-0.26, -0.74, 4), ...L(trasPorta), ...topoPorta(-1.12, -0.24, 6)]);
  const lanterna = contornoLanterna();
  const lateral = contornar(
    { fixo: arco(ARCO_T, 0.5, 3, 1) },
    [...L(trasPorta), ...faixa(-1.17, -1.4, 3).map((z) => lado(z, baseVidro.em(z) - 0.002)), lado(Z_BICO - 0.004, 1.147)],
    faixa(Z_BICO, 1.083, N(20)).map((z) => lado(z, arcoVidro.em(z))),
    [lado(1.083, 0.8895), lado(1.125, 0.8875), lado(Z_COLA_BASE, 0.885), lado(Z_COLA_BASE, 0.92), lado(Z_COLA_BASE, calha.em(Z_COLA_BASE))],
    { fixo: [...faixa(Z_COLA_BASE, Z_FIM_TETO, N(18)).map((z) => lado(z, calha.em(z))), ...faixa(Z_FIM_TETO, Z_PE_VIDRO, N(8)).slice(1).map((z) => lado(z, calha.em(z)))] },
    [...L(CORTE_TAMPA), ...[...lanterna.cimaLado].reverse(), ...lanterna.frente],
    L(corteChoque()),
    { fixo: arco(ARCO_T, CORTE_T, 3, N(22)) },
  );

  const boca = contornosFrente();
  const queixo = [...F([[0.2, 0.25], [0.4, 0.25], [0.55, 0.25], [0.68, 0.251], [0.77, 0.253]]), lado(1.79, 0.255)];
  const choqueD = contornar(
    [c0(0.25), ...queixo],
    { fixo: arco(ARCO_D, -9.5, CORTE_D, N(11)) },
    [...L([[1.65, 0.69], [1.7, 0.722]]), ...L(ladoFarol.slice(noChoque)), ...F([...FAROL.baixo].reverse()), ...F([...FAROL.dentro].reverse()).slice(1), ...F([[0.4, 0.757]])],
    boca.cima,
    { fixo: [c0(0.662), c0(0.61)] },
    boca.meio,
    { fixo: [c0(0.326), c0(0.299)] },
    boca.baixo,
    { fixo: [c0(0.277), c0(0.25)] },
  );
  const cortePorta = R(LADO_TAMPA);
  const choqueT = contornar(
    { fixo: arco(ARCO_T, PRETO_T, CORTE_T, N(10)) },
    [...L(corteChoque().reverse()), ...lanterna.baixoFora, ...cortePorta, ...R([[0.4, 0.7095], [0.2, 0.7095]]), c1(0.7095)],
    { fixo: [c1(0.7095), c1(0.517)] },
    pretoTraseiro(),
  );
  const quina = quinaTampa(N(9));
  const tampa = contornar(
    { fixo: [c1(0.7095), [S_FIM, quina[quina.length - 1]![1]]] },
    { fixo: [...quina].reverse() },
    [...L(CORTE_TAMPA), ...[...lanterna.cimaTampa], ...lanterna.dentro, ...cortePorta, ...R([[0.4, 0.7095], [0.2, 0.7095]])],
  );
  return { farol, paralama, portaD, portaT, lateral, lanterna, choqueD, choqueT, tampa, quina, emendaCapo, vidrosLaterais: vaosLaterais(), boca };
}

/** Altura em que a pintura encontra a soleira preta. */
export const ySoleira = (z: number) => yDeT(0.293, z);

/** Corte da tampa no ombro, do pé do vidro até a lanterna. */
const corteTampa = (): P2[] => alisar([[Z_PE_VIDRO - 0.004, 1.1435], [-1.757, 1.122], [-1.785, 1.092], [-1.806, 1.0505]], 5);
/** Lado da tampa abaixo da lanterna, visto de trás. */
const ladoTampa = (): P2[] => [...alisar([[0.578, 0.889], [0.5625, 0.83], [0.542, 0.775], [0.516, 0.735]], 4), [0.493, 0.7155], [0.465, 0.7095]];
/** Divisa entre a lanterna do para-lama e a da tampa. */
const DIVISA: P2[] = [[0.632, 1.047], [0.622, 1.0], [0.604, 0.945], [0.578, 0.889]];

/** Contorno das lanternas: uma peça no para-lama e outra na tampa. */
function contornoLanterna() {
  const cimaLado = naLateral(alisar([[-1.637, 1.0355], [-1.72, 1.0445], [-1.806, 1.0505]], 4));
  const cimaTampa = [...naLateral(alisar([[-1.806, 1.0505], [-1.88, 1.0525], [-1.96, 1.0515], [-2.03, 1.049]], 4)), deTras(0.632, 1.047)];
  const frente = naLateral(alisar([[-1.637, 1.0355], [-1.667, 1.012], [-1.727, 0.976], [-1.79, 0.949], [-1.838, 0.922], [-1.868, 0.8895]], 8));
  const divisa = atras(DIVISA);
  // da divisa, por cima, até a ponta de dentro, e volta por baixo
  const dentro = [
    ...atras(alisar([[0.632, 1.047], [0.56, 1.0335], [0.47, 1.0115], [0.385, 0.985]], 6)),
    ...atras([[0.356, 0.974], [0.347, 0.966], [0.351, 0.956]]),
    ...atras([[0.392, 0.923], [0.424, 0.897], [0.436, 0.8905], [0.45, 0.8885], [0.578, 0.889]]),
  ];
  const baixoFora = [lado(-1.868, 0.8895), ...atras([[0.76, 0.888], [0.68, 0.888], [0.578, 0.889]])];
  const fora = [...frente, ...baixoFora.slice(1), ...[...divisa].reverse().slice(1), ...[...cimaTampa].reverse().slice(1), ...[...cimaLado].reverse().slice(1, -1)];
  const tampa = [...dentro, ...[...divisa].reverse().slice(1, -1)];
  return { cimaLado, cimaTampa, frente, dentro, baixoFora, fora, tampa };
}

/** Linha em que o para-choque traseiro vira plástico preto, do meio até o arco. */
export function pretoTraseiro(): P2[] {
  return [
    [S_FIM, tr(0.517)], ...atras([[0.2, 0.517], [0.4, 0.516], [0.6, 0.514], [0.7, 0.5105], [0.752, 0.497], [0.778, 0.472]]),
    ...naLateral([[-1.95, 0.4365], [-1.85, 0.421], [-1.77, 0.4135]]), arco(ARCO_T, PRETO_T, PRETO_T, 1)[0]!,
  ];
}

/** Vãos da frente: grade de cima, boca central com a fresta debaixo, e as duas guelras. */
function contornosFrente() {
  const F = (x: number, y: number, r?: number) => [...deFrente(x, y), r];
  const c0 = (y: number) => [0, tf(y)];
  return {
    cima: macio([F(0.4, 0.757), F(X_GRADE, Y_CAPO, 0.004), F(0.347, 0.7), F(0.336, 0.666, 0.012), F(0.2, 0.662), c0(0.662)]),
    meio: macio([c0(0.61), F(0.2, 0.61), F(0.333, 0.609, 0.014), F(0.304, 0.47), F(0.271, 0.327, 0.018), F(0.15, 0.326), c0(0.326)]),
    baixo: macio([c0(0.299), F(0.15, 0.299), F(0.256, 0.2985, 0.006), F(0.249, 0.277, 0.006), F(0.15, 0.277), c0(0.277)]),
    guelra: macio([F(0.378, 0.572, 0.008), F(0.352, 0.45), F(0.323, 0.327, 0.012), F(0.44, 0.3275), F(0.552, 0.3365, 0.018), F(0.5315, 0.39), F(0.4935, 0.46), F(0.443, 0.531), F(0.396, 0.576, 0.008)]),
  };
}
/** Coluna saltada entre a boca e a guelra, do canto da grade de cima até o lábio. */
function pilarDaGrade(m: Malha) {
  const ys = m.leve ? [0.655, 0.58, 0.45, 0.32, 0.268] : [0.66, 0.635, 0.6, 0.55, 0.49, 0.43, 0.37, 0.32, 0.29, 0.264];
  m.grade(
    ys.map((y): P3[] => {
      const x = misturar(0.297, 0.3555, (y - 0.327) / 0.26);
      const h = 0.0062 * suave((0.672 - y) / 0.07) * suave((y - 0.255) / 0.05);
      return [[-0.0195, -0.0012], [-0.0145, 0.72 * h], [0, h], [0.0135, 0.8 * h], [0.0195, -0.0012]].map(([d, alto]) => {
        const [s, t] = deFrente(x + d!, y);
        return fundo(corpo, s, t, -alto!);
      });
    }),
    { fora: [0, 0, 1], limiar: 50 },
  );
}
export const NEBLINA = { x: 0.7, y: 0.392, r: 0.046 };
/** Rebaixo oval em volta do farol de neblina. */
export const rebaixoNeblina = (): P2[] => {
  const [s, t] = deFrente(NEBLINA.x, NEBLINA.y);
  return faixa(0, 1, 22).slice(0, 22).map((k): P2 => {
    const a = k * 2 * Math.PI;
    const c = Math.cos(a);
    return [s + 0.0045 + (c > 0 ? 0.082 : 0.064) * Math.sign(c) * Math.abs(c) ** 0.9, t + 0.0555 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.92];
  });
};

/** Altura do vão do vidro logo abaixo do arco, com a moldura medida na perpendicular. */
const sobArco = (z: number, folga: number) => {
  const incl = (arcoVidro.em(z + 0.01) - arcoVidro.em(z - 0.01)) / 0.02;
  return arcoVidro.em(z) - folga * Math.hypot(1, incl);
};
function vaosLaterais() {
  const m = 0.02;
  const b = 0.017;
  const P = (z: number, y: number, r?: number) => [...lado(z, y), r];
  const cima = (de: number, ate: number, n: number) => faixa(de, ate, N(n)).map((z) => P(z, sobArco(z, m)));
  const canto = (z: number, r: number) => P(z, sobArco(z, m), r);
  const pe = (z: number, r: number) => P(z, baseVidro.em(z) + b, r);
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], N(3)).slice(0, -1);
  return {
    frente: fecha([P(0.3, baseVidro.em(0.3) + b), pe(-0.145, 0.012), canto(-0.172, 0.022), ...cima(-0.05, 0.7, 7), canto(0.79, 0.02), pe(0.822, 0.012)]),
    tras: fecha([P(-0.6, baseVidro.em(-0.6) + b), pe(-0.966, 0.012), P(-0.958, 1.2), canto(-0.9, 0.03), ...cima(-0.8, -0.42, 4), canto(-0.325, 0.022), pe(-0.322, 0.012)]),
    vigia: fecha([P(-1.28, baseVidro.em(-1.28) + b), pe(-1.375, 0.02), P(-1.432, 1.1405, 0.012), ...cima(-1.36, -1.1, 3), canto(-1.012, 0.02), pe(-1.172, 0.012)]),
  };
}

const memo = new Map<number, ReturnType<typeof contornos>>();
/** Escolhe a versão dos contornos antes de construir. */
export const usarContornos = (leve: boolean) => {
  fartura = leve ? 0.45 : 1;
};
export const contorno = () => {
  let c = memo.get(fartura);
  if (!c) memo.set(fartura, (c = contornos()));
  return c;
};

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.6)[0];
export const S_LINHAS = linhas(
  faixa(0, deFrente(0.45, 0.6)[0], 5),
  faixa(deFrente(0.45, 0.6)[0], sZ(1.85), 7),
  faixa(sZ(1.85), sZ(0.95), 10),
  faixa(sZ(0.95), sZ(-0.9), 7),
  faixa(sZ(-0.9), sZ(-1.85), 11),
  faixa(sZ(-1.85), deTras(0.5, 0.6)[0], 8),
  faixa(deTras(0.5, 0.6)[0], S_FIM, 5),
);
export const T_LINHAS = linhas(perfilLado.linhas(0.09, 0.16, 1.02), faixa(1.02, 1.46, 7));

/** Abaixo da linha das lanternas a tampa entra um dedo: é o nicho da placa. */
const nicho = (_s: number, _t: number, p: P3) => -0.0075 * suave((0.9655 - p[1]) / 0.011) * suave((p[1] - 0.735) / 0.13) * suave((0.5 - p[0]) / 0.13);
export const tampaDeTras = corpoCom(nicho);

const LADOS = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93, 1];

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  usarContornos(m.leve);
  const c = contorno();
  m.tinta(0);
  vidro.corVertice(0.01, 0.014, 0.014, 0.38);
  const inteira = (k: { c: P2[]; fixo: AoLongo }, mapa: Mapa = corpo, vs = T_LINHAS, us = S_LINHAS, furos?: P2[][]) => chapa(m, mapa, k.c, us, vs, k.fixo, furos);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.portaT);
    inteira(c.lateral);
    const vD = [0.27, 0.33, 0.4, 0.47, 0.53, 0.58, 0.62, 0.645, 0.67, 0.7, 0.73, 0.76].map(tf);
    inteira(c.choqueD, corpo, vD, S_LINHAS, [c.boca.guelra, rebaixoNeblina()]);
    const vT = [0.45, 0.52, 0.57, 0.62, 0.644, 0.65, 0.657, 0.664, 0.671, 0.678, 0.684, 0.7, 0.75, 0.82].map(tr);
    inteira(c.choqueT, corpo, vT);
    inteira(c.tampa, tampaDeTras, [0.735, 0.765, 0.8, 0.84, 0.89, 0.94, 0.9535, 0.957, 0.961, 0.9665, 0.99, 1.03, 1.06, 1.08, 1.095].map(tr));
    construirDeck(m);
    pilarDaGrade(m);
    anel(m, ARCO_D);
    anel(m, ARCO_T);
    construirCapo(m);
    construirTeto(m);
    m.tinta(0);
    soleiras(paleta);
    canaleta(paleta);
    molduraLateral(p);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
    // emenda do para-choque atravessa a dobra do arco
    paleta.tinta(T.vazio, 0.05);
    risco(paleta, corpo, [linhaArco(ARCO_D, 0.368, CORTE_D, CORTE_D, 1)[0]!, linhaArco(ARCO_D, 0.42, CORTE_D, CORTE_D, 1)[0]!], 0.004, 0.0068);
    risco(paleta, corpo, [linhaArco(ARCO_T, 0.376, CORTE_T, CORTE_T, 1)[0]!, linhaArco(ARCO_T, 0.428, CORTE_T, CORTE_T, 1)[0]!], 0.004, 0.0068);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  vidroCom(p, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)], linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 6), { largura: 0.02, prof: 0.004 });
  vidroTraseiro(p);
}

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
const vaoVidro = (r: number, seg = 4) => macio([[0, 0.01], [0.5, 0.01], [0.988, 0.01, r], [0.988, 0.5], [0.988, 0.988, r], [0.5, 0.988], [0, 0.988]], seg).filter(([a]) => a > 1e-6);
export const vaoParabrisa: P2[] = vaoVidro(0.03);

// ------------------------------------------------------------ capô

const Z_CAPO = [1.1, 1.18, 1.26, 1.34, 1.44, 1.54, 1.64, 1.74, 1.83, 1.91, 1.98, 2.04, 2.09, 2.13];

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
  const frente = [0, 0.08, 0.16, 0.24, 0.31, X_GRADE, 0.4].map((x): P2 => aDe(x, zCapo(x, x > X_GRADE + 0.01 ? 0.757 : Y_CAPO)));
  const sobreFarol = contornoFarol().cima.reverse().map(([x, y]) => aDe(x, zCapo(x, y)));
  const beira = faixa(Z_PONTA_FAROL, Z_COLA_BASE, N(9)).map((z) => aDe(noLado(z, yEmendaCapo.em(z))[0], z));
  const canto = noLado(Z_COLA_BASE, calha.em(Z_COLA_BASE) - 0.006)[0];
  const tras = faixa(1, 0, N(8)).map((f) => aDe(f * canto, zFundoCapo.em(f * 0.79)));
  const { c, fixo } = contornar([...frente, ...sobreFarol, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] });
  // dobra da beirada de trás, que o motorista vê por cima do painel
  m.grade(faixa(0, 0.62, N(6)).map((x): P3[] => {
    const z = zFundoCapo.em(x) + 0.006;
    const y = alturaCapo(x, z);
    return [[x, y - 0.003, z], [x, y - 0.034, z + 0.002]];
  }), { fora: [0, 0, -1], limiar: 60 });
  chapa(m, relativo, c, [0, 0.12, 0.24, 0.35, 0.43, k - 0.01, k, k + 0.01, 0.52, 0.58, 0.65, 0.74, 0.84], Z_CAPO, fixo);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const X = noLado(Z_COLA_BASE, calha.em(Z_COLA_BASE))[0] - 0.012;
  const xs = faixa(0, X, N(12));
  m.grade(
    xs.map((x): P3[] => {
      const a = x / X;
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      // no meio o vidro passa por baixo do capô; nas pontas sobra a grelha preta
      const v = Math.max(0.012, raiz((q) => zc + 0.003 - parabrisa.p(a, q)[2], -0.1, 0.3));
      const w = parabrisa.p(a, v);
      return [[x, Math.min(yc - 0.03, w[1] - 0.006), zc + 0.012], [x, misturar(yc - 0.024, w[1], 0.35), misturar(zc, w[2], 0.35)], [x, misturar(yc - 0.012, w[1], 0.75), misturar(zc, w[2], 0.75)], [x, w[1] + 0.001, w[2] + 0.001]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
}

// ------------------------------------------------------------ teto e colunas

function construirTeto(m: Malha) {
  const ws = m.leve ? [0, 0.05, 0.16, 0.35, 0.55, 0.75, 0.92, 1] : [0, 0.02, 0.05, 0.09, ...faixa(0.16, 0.92, 7), 0.97, 1];
  const as = m.leve ? [0, 0.35, 0.65, 0.87, 1] : LADOS;
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
  const tras = as.map((a) => teto.p(a, 1));
  m.grade([tras, tras.map((q) => soma(q, [0, -0.004, -0.003])), tras.map((q) => soma(q, [0, -0.014, -0.001]))], { fora: [0, 0.2, -1], limiar: 60 });
}

/** Tampa vista de cima, da beirada do vidro até a quina da aba. */
function construirDeck(m: Malha) {
  const quina = contorno().quina.map((q): P2 => {
    const c = corpo.p(...q);
    const r = 1 - 0.008 / Math.hypot(c[0], c[2] + 1.3);
    return [c[0] * r, -1.3 + (c[2] + 1.3) * r];
  });
  const frente = faixa(0, 1, 8).map((k): P2 => {
    const [x, , z] = vigia.p(k, -0.012);
    return [x, z];
  });
  const { c, fixo } = contornar(frente, { fixo: [frente[frente.length - 1]!, ...quina] }, { fixo: [quina[quina.length - 1]!, frente[0]!] });
  chapa(m, costas, c, [0.1, 0.22, 0.34, 0.45, 0.54, 0.59, 0.63, 0.67], [-1.76, -1.82, -1.88, -1.95, -2.02, -2.08, -2.13, -2.17, -2.2], fixo);
  // quina da aba: dobra pequena por cima das duas chapas
  m.grade(
    contorno().quina.map((q) => {
      const a = corpo.p(...q);
      const cima = (d: number, desce: number): P3 => {
        const r = 1 - d / Math.hypot(a[0], a[2] + 1.3);
        const [x, z] = [a[0] * r, -1.3 + (a[2] + 1.3) * r];
        return [x, alturaCostas(x, z) + 0.0003 - desce, z];
      };
      const tras = (d: number) => soma(corpo.p(q[0], q[1] - d), normalDe(corpo, q[0], q[1] - d), 0.0003);
      return [cima(0.016, 0), cima(0.009, 0.0003), cima(0.004, 0.0016), cima(0.0012, 0.0045), tras(0), tras(0.006)];
    }),
    { fora: [0, 0.6, -1], limiar: 180 },
  );
}

/** Soleira de plástico preto entre as rodas. */
function soleiras(m: Malha) {
  m.tinta(T.plastico, 0.9);
  const zs = faixa(0.909, -0.906, N(12));
  const perfil = (z: number) => {
    const y1 = ySoleira(z) - 0.002;
    const y0 = yDeT(0.165, z);
    const p = (y: number, d: number) => fundo(corpo, ...lado(z, y), d);
    return [p(y1, 0.012), p(y1, -0.002), p(y1 - 0.008, -0.0045), p(misturar(y1, y0, 0.45), -0.006), p(y0 + 0.012, -0.004), p(y0, 0.004), soma(p(y0, 0.004), [-0.09, 0.004, 0])];
  };
  m.grade(zs.map(perfil), { fora: [1, -0.1, 0], limiar: 40 });
  // pontas fechadas, viradas para as rodas
  for (const [z, l] of [[zs[0]!, 1], [zs[zs.length - 1]!, -1]] as const) m.grade([perfil(z), perfil(z).map((q): P3 => [0.76, q[1], q[2]])], { fora: [0, 0, l], limiar: 40 });
}

/** Borracha que corre do pé do para-brisa até o vidro de trás, entre a lateral e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE + 0.004, Z_COLA_TOPO, N(9)), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_TETO, N(11)), ...faixa(Z_FIM_TETO - 0.004, Z_PE_VIDRO, N(8))];
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha.em(z));
      const n = normalDe(corpo, ...lado(z, calha.em(z)));
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraParabrisa(raiz((v) => z - beiraParabrisa(v)[2], -0.05, 1)) : z >= Z_FIM_TETO - 1e-6 ? beiraTeto(z) : beiraVigia(raiz((v) => beiraVigia(v)[2] - z, -0.02, 1.02));
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      if (m.leve) return [d(-0.05, -0.001), d(0.5, 0.002), d(1.15, -0.001)];
      return [d(-0.05, -0.006), d(-0.05, 0.0008), d(0.15, 0.0016), d(0.5, 0.0002), d(0.85, 0.0016), d(1.12, 0.0012), d(1.2, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: m.leve ? undefined : (_i, j) => [0.2, 0.9, 1, 0.45, 1, 0.9, 0.2][j]! },
  );
}

// ------------------------------------------------------------ vidros laterais

function molduraLateral(p: Pecas) {
  const m = p.paleta;
  const v = contorno().vidrosLaterais;
  const fora = [
    lado(1.083, 0.8905),
    ...faixa(1.06, Z_BICO + 0.02, N(20)).map((z) => lado(z, arcoVidro.em(z))),
    lado(Z_BICO, 1.149),
    ...faixa(-1.41, 1.05, N(12)).map((z) => lado(z, baseVidro.em(z))),
  ];
  const c = deslocar(fora, -0.0012);
  m.tinta(T.pretoBrilho);
  const US = S_LINHAS.filter((_, i) => i % 2 === 0);
  const VS = [1.08, 1.17, 1.26, 1.34];
  m.painel(corpo, c, { us: US, vs: VS, prof: 0.0012, furos: [v.frente, v.tras, v.vigia], borda: [[0, 0], [0.0012, 0.008]] });
  for (const vao of [v.frente, v.tras, v.vigia]) vidroCom(p, corpo, vao, US, VS, { largura: 0.008, prof: 0.0055 });
  // friso cromado na base dos vidros, que sobe no bico do vidro de trás
  m.tinta(T.cromado);
  const base = [...faixa(1.078, -1.36, N(18)).map((z): P2 => [z, baseVidro.em(z) + 0.002]), [-1.405, 1.1165], [-1.436, 1.1305], [-1.458, 1.1465]] as P2[];
  m.grade(
    base.map(([z, y], i) => {
      const [s, t] = lado(z, y);
      const k = i === 0 || i === base.length - 1 ? 0.6 : 1;
      return ([[-0.0062, 0.002], [-0.0048, -0.0032], [0.0032, -0.0036], [0.0052, 0.0005]] as P2[]).map(([h, d]) => fundo(corpo, s, t + h * k, d));
    }),
    { fora: [1, 0, 0], limiar: 35 },
  );
  // emendas das portas na coluna preta
  m.tinta(T.vazio, 0.05);
  const linha = (de: P2, ate: P2) => faixa(0, 1, 4).map((k) => lado(misturar(de[0], ate[0], k), misturar(de[1], ate[1], k)));
  risco(m, corpo, linha([-0.226, 1.012], [-0.243, 1.39]), 0.0045, -0.0002);
  risco(m, corpo, linha([-1.147, 1.092], [-0.965, 1.33]), 0.0045, -0.0002);
}

// ------------------------------------------------------------ vidro de trás

/** Parte transparente do vidro de trás; em volta dela o vidro é pintado de preto. */
export const vaoVigia = (): P2[] => {
  const meio = macio([[0.0004, 0.045], [0.5, 0.045], [0.905, 0.045, 0.06], [0.9, 0.5], [0.875, 0.945, 0.06], [0.5, 0.945], [0.0004, 0.945]], N(5));
  return [...meio, ...[...meio].reverse().map(([a, v]): P2 => [-a, v])];
};
function vidroTraseiro(p: Pecas) {
  const fora = vaoVidro(0.03, N(4));
  const inteiro = [...fora, ...[...fora].reverse().map(([a, v]): P2 => [-a, v])];
  const us = linhas(LADOS, LADOS.map((a) => -a));
  const vs = faixa(0, 1, 6);
  p.paleta.tinta(T.pretoBrilho);
  p.paleta.painel(vigia, inteiro, { us, vs, furos: [vaoVigia()], borda: [[0, 0], [0.002, 0.008]] });
  p.vidro.painel(vigia, vaoVigia(), { us, vs, prof: 0.0008 });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const us = S_LINHAS.filter((_, i) => i % 2 === 0);
  const vs = [0.3, 0.45, 0.6, 0.7, 0.76, 0.82, 0.88];
  const zs = (de: number, ate: number, y: (z: number) => number, n: number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  m.painel(
    corpo,
    [
      lado(1.72, 0.7), lado(1.68, 0.76), ...zs(1.55, 1.2, (z) => yEmendaCapo.em(z) - 0.014, 4), ...zs(1.03, -1.38, (z) => baseVidro.em(z) - 0.004, 12), lado(-1.6, 1.0), lado(-1.8, 0.93),
      lado(-1.92, 0.88), lado(-1.92, 0.74), lado(-1.75, 0.685),
      ...arco({ ...ARCO_T, anel: ARCO_T.anel + 0.012 }, 130, 4, 14), lado(-0.8, 0.31), lado(0.8, 0.245), ...arco({ ...ARCO_D, anel: ARCO_D.anel + 0.012 }, 188, 45, 14),
    ],
    { us, vs, prof: 0.0145 },
  );
  m.painel(corpo, [lado(1.16, 0.88), lado(0.95, 0.89), lado(0.95, 0.93), lado(1.05, 0.95), lado(1.16, 0.97)], { us, vs, prof: 0.011 });
  const yb = (z: number) => baseVidro.em(z);
  m.painel(corpo, [...zs(1.1, -1.38, (z) => yb(z) - 0.012, N(9)), ...zs(-1.38, 1.1, (z) => yb(z) + 0.011, N(9))], { us, vs: [], prof: 0.007 });
  // sob o capô e em volta do farol
  m.painel(capo, [[0, 1.33], ...faixa(0.1, 0.72, 5).map((x): P2 => [x, zFundoCapo.em(x) - 0.05]), [0.79, 1.2], [0.8, 1.5], [0.74, 1.66], [0.55, 1.88], [0.4, 2.03], [0, 2.1]], { us: faixa(0, 0.7, 5), vs: faixa(1.3, 2, 6), prof: 0.02 });
  // em volta da tampa: ombro, lados e a linha de baixo
  const R = atras;
  m.painel(corpo, [...R([[0.61, 0.9], [0.6, 0.84], [0.575, 0.76], [0.54, 0.7], [0.48, 0.685], [0.2, 0.685]]), [S_FIM, tr(0.685)], [S_FIM, tr(0.735)], ...R([[0.2, 0.735], [0.46, 0.735], [0.5, 0.77], [0.53, 0.84], [0.545, 0.9]])], { us, vs, prof: 0.013 });
  m.painel(corpo, naLateral([[-1.7, 1.135], [-1.775, 1.04], [-1.84, 1.04], [-1.78, 1.12], [-1.745, 1.14]]), { us, vs: [], prof: 0.012 });
}
