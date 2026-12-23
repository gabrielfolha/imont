/** Chapas, vidros e borrachas de fora. Tudo desenhado no lado esquerdo e espelhado. */
import { chapa, contornar, linhaArco, macio, risco, vidroCom } from '../comum/lataria';
import type { Arco } from '../comum/lataria';
import { cruz, faixa, linhas, misturar, normalDe, normalizar, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { anel, angulos, arcoEm } from './arcos';
import {
  ANEL_ARCO, CINTURA, EIXO_D, EIXO_T, RAIO_ARCO, S_FIM, TOPO, VINCO, T_COLC_TOPO, T_DOBRA, Y_ARCO,
  alturaCapo, beiraCapo, capo, corpo, deFrente, deTras, emT, lado, normalCorpo, parabrisa, perfilLado, sDeZ, sFrente, sTras, tDeY, tOmbro, tampa,
  teto, xVinco, yOmbro, zColunaA, zFilete, zFundoCapo, zTampa, naPlanta,
} from './forma';

/** Emendas vistas de lado. */
export const Z_PORTA = 0.703;
export const Y_PORTA = 0.372;
export const Y_SOLEIRA = 0.26;
export const Z_PISCA = 1.7;
export const Z_LANTERNA = -1.567;
export const X_LANTERNA = 0.502;
export const Y_LANTERNA = [0.65, 0.89] as const;
const R_FORA = RAIO_ARCO + ANEL_ARCO;
const R_PORTA = R_FORA + 0.014;

const zMeio = (t: number) => (t <= CINTURA ? misturar(-0.207, -0.243, Math.max(0, t - 0.45) / (CINTURA - 0.45)) : misturar(-0.243, -0.262, (t - CINTURA) / (TOPO - CINTURA)));
const zPortaT = (t: number) => misturar(-1.088, -0.985, (t - CINTURA) / (TOPO - CINTURA));
const zPortaA = (t: number) => zColunaA(t) - 0.022;
const T_CALHA = TOPO - 0.003;

type Canto = readonly [number, number, number?];
const em = (z: number, t: number, r?: number): Canto => [sDeZ(z), t, r];
const L = (z: number, y: number, r?: number): Canto => [...lado(z, y), r];

// ------------------------------------------------------------ linhas da malha

export const S_LINHAS = linhas(
  faixa(0, sFrente(0.6), 7),
  faixa(sFrente(0.6), sDeZ(1.71), 8),
  faixa(sDeZ(1.71), sDeZ(-1.57), 25),
  faixa(sDeZ(-1.57), sTras(0.62), 8),
  faixa(sTras(0.62), S_FIM, 7),
);
export const T_LINHAS = linhas(perfilLado.linhas(0.085, 0.255, TOPO));
const T_TRAS = linhas([0.66, 0.72, 0.799, 0.803, 0.807, 0.811, 0.815, 0.86, 0.9, 0.93, 0.96, 0.98]);

export const ARCO_D: Arco = { mapa: corpo, achar: lado, eixo: EIXO_D, y0: Y_ARCO, raio: RAIO_ARCO, anel: ANEL_ARCO, salto: 0.0045, de: 41, ate: 187.8 };
export const ARCO_T: Arco = { ...ARCO_D, eixo: EIXO_T, de: -7.8, ate: 127 };

// ------------------------------------------------------------ contornos

/** Linhas que sobem pela lateral ganham um ponto em cada dobra da chapa, senão a beirada corta caminho por dentro. */
const DOBRAS_LEVE = [0.5565, 0.5735, CINTURA, 1.374];
const DOBRAS_CHEIO = [0.54, 0.5565, 0.5735, 0.65, 0.73, 0.815, VINCO, CINTURA, 1.1, 1.24, 1.374, 1.4];
let dobras = DOBRAS_CHEIO;
const subida = (z: (t: number) => number, de = CINTURA, ate = T_CALHA): P2[] => [de, ...dobras.filter((t) => t > de + 0.004 && t < ate - 0.004), ate].map((t): P2 => [sDeZ(z(t)), t]);
const descida = (z: (t: number) => number, de = CINTURA, ate = T_CALHA) => subida(z, de, ate).reverse();
const naPorta = () => Z_PORTA;

const n = (m: Malha, cheio: number, leve: number) => (m.leve ? leve : cheio);

/** Beirada de trás da porta traseira: contorna o arco e sobe até a calha. */
const fundoPortaT = (q: number): P2[] => [
  ...arcoEm(ARCO_T, R_PORTA, angulos(8.7, 48, q < 9)),
  ...macio([em(-0.922, 0.61), L(-0.998, 0.712, 0.05), L(-1.062, 0.85, 0.05), em(-1.088, CINTURA, 0.03), ...subida(zPortaT).slice(1)]).slice(1),
];

const contornoPortaD = () =>
  macio([
    L(Z_PORTA, Y_PORTA, 0.012), em(zMeio(Y_PORTA), Y_PORTA, 0.016), ...subida(zMeio, 0.5),
    ...faixa(-0.12, 0.16, 3).map((z) => em(z, T_CALHA)), ...descida(zPortaA), ...descida(naPorta, 0.46, lado(Z_PORTA, yOmbro(Z_PORTA))[1]),
  ]);
const contornoPortaT = (q: number): P2[] => [
  ...macio([...descida(zMeio, 0.5), em(zMeio(Y_PORTA), Y_PORTA, 0.016), em(-0.7, Y_PORTA)]),
  ...fundoPortaT(q),
  ...faixa(-0.8, -0.45, 2).map((z): P2 => [sDeZ(z), T_CALHA]),
];

const T_JAN = 1.366;
const T_PEITORIL = CINTURA + 0.004;
export const vaoD = macio([
  em(zMeio(1) + 0.037, T_PEITORIL, 0.012), em(zMeio(T_JAN) + 0.04, T_JAN, 0.02), em(0.05, T_JAN), em(zPortaA(T_JAN) - 0.052, T_JAN, 0.02),
  ...[1.24, 1.1].map((t) => em(zPortaA(t) - 0.054, t)), em(zPortaA(T_PEITORIL) - 0.056, T_PEITORIL, 0.014),
], 2);
export const vaoT = macio([
  em(zPortaT(T_PEITORIL) + 0.036, T_PEITORIL, 0.012), em(zPortaT(T_JAN) + 0.034, T_JAN, 0.02), em(-0.6, T_JAN), em(zMeio(T_JAN) - 0.04, T_JAN, 0.02), em(zMeio(1) - 0.037, T_PEITORIL, 0.012),
], 2);
export const vaoQ = macio([
  em(-1.366, T_PEITORIL + 0.002, 0.045), em(-1.172, T_JAN - 0.002, 0.035), em(zPortaT(T_JAN) - 0.026, T_JAN - 0.002, 0.018), em(zPortaT(T_PEITORIL) - 0.028, T_PEITORIL + 0.002, 0.018),
], 3);

/** Furo redondo na chapa, para a concha da maçaneta. */
export const MACANETAS: readonly P2[] = [[-0.143, 0.892], [-0.99, 0.905]];
export const discoNaChapa = (z: number, y: number, r: number, q: number): P2[] => {
  const [s, t] = lado(z, y);
  return faixa(0, 1, q).slice(0, q).map((k): P2 => [s + r * Math.cos(k * 2 * Math.PI), t + r * Math.sin(k * 2 * Math.PI)]);
};

/** Pé do para-lama e ponta da soleira: a chapa curva para baixo do carro. */
const soleira = () => [Y_SOLEIRA, 0.275, 0.29, 0.32, Y_PORTA].map((y): P2 => lado(Z_PORTA, y));

const contornoLateral = (q: number) =>
  contornar(
    [...soleira(), lado(-0.7, Y_PORTA)],
    fundoPortaT(q),
    [
      ...macio([em(zPortaT(T_CALHA), T_CALHA), ...[T_CALHA, 1.4, 1.374, 1.24, 1.12].map((t) => em(zTampa(t), t)), em(zTampa(1.0), 1.0, 0.03), L(Z_LANTERNA, Y_LANTERNA[1]), L(Z_LANTERNA, Y_LANTERNA[0])]),
      deTras(X_LANTERNA, Y_LANTERNA[0]), deTras(X_LANTERNA, 0.6),
    ],
    { fixo: arcoEm(ARCO_T, R_FORA, angulos(-7.8, 131, q < 9)).reverse() },
  );

const contornoParalama = (q: number) =>
  contornar(
    [...soleira(), ...subida(naPorta, 0.46, tOmbro(Z_PORTA)), ...faixa(Z_PORTA, Z_PISCA, 9).slice(1).map((z) => lado(z, yOmbro(z))), lado(Z_PISCA, 0.54)],
    { fixo: arcoEm(ARCO_D, R_FORA, angulos(36.5, 187.8, q < 9)) },
  );

/** Painel da frente: moldura da grade e a faixa que passa por baixo dos faróis. */
export const X_FAROL = 0.362;
const noMeio = (y: number): P2 => [0, deFrente(0, y)[1]];
export const FENDA = macio([noMeio(0.711), [...deFrente(0.292, 0.711), 0.02], [...deFrente(0.262, 0.634), 0.03], noMeio(0.634)]);
const contornoFrente = () =>
  contornar(
    { fixo: [FENDA[FENDA.length - 1]!, [0, 0.53]] },
    [[0, 0.53], deFrente(0.55, 0.53), ...faixa(sFrente(0.55), sDeZ(Z_PISCA), 7).slice(1).map((s): P2 => [s, 0.53]), L(Z_PISCA, 0.603), ...faixa(sDeZ(Z_PISCA), sFrente(0.55), 7).slice(1).map((s): P2 => [s, tComY(s, 0.603)]), deFrente(X_FAROL, 0.603), deFrente(X_FAROL, 0.7325), noMeio(0.7325)].map((p): P2 => [p[0]!, p[1]!]),
    { fixo: [noMeio(0.7325), FENDA[0]!] },
    [...FENDA],
  );
/** t que dá a altura y nesse ponto da planta. */
export const tComY = (s: number, y: number) => tDeY(y, naPlanta(s).z);

/** Arrecada de vidro: contorno em (a, v) da metade esquerda, de baixo para cima. */
const metade = (l: readonly (readonly [number, number, number?])[], seg = 5) => macio([[0, l[0]![1]], ...l, [0, l[l.length - 1]![1]]], seg).filter(([a]) => a > 1e-6);
export const vaoParabrisa = metade([[0.5, 0.006], [0.982, 0.006, 0.045], [0.982, 0.5], [0.978, 0.984, 0.05], [0.5, 0.984]]);
export const vaoVidroTras = metade([[0.4, 0.045], [0.785, 0.045, 0.07], [0.835, 0.5], [0.895, 0.885, 0.06], [0.45, 0.885]]);

// ------------------------------------------------------------ montagem

const LADOS = [0, 0.18, 0.36, 0.54, 0.68, 0.8, 0.88, 0.94, 1];
/** Vidro escurecido só de leve: carro de firma não tem película. */
export const tintaVidro = (m: Malha) => m.corVertice(0.011, 0.017, 0.016, 0.24);

export function construirCarroceria(p: Pecas) {
  const { pintura, paleta, vidro } = p;
  const q = n(pintura, 9, 4);
  dobras = pintura.leve ? DOBRAS_LEVE : DOBRAS_CHEIO;
  pintura.tinta(0);
  tintaVidro(vidro);
  const lateral = contornoLateral(q);
  const paralama = contornoParalama(q);
  const frente = contornoFrente();
  const conchas = MACANETAS.map(([z, y]) => discoNaChapa(z, y, 0.036, 18));
  const SF = [0, 0.1, 0.2, 0.3, 0.45].map(sFrente).concat(S_LINHAS.filter((s) => s > sFrente(0.5)));
  ambos(p, () => {
    chapa(pintura, corpo, paralama.c, S_LINHAS, T_LINHAS, paralama.fixo);
    chapa(pintura, corpo, contornoPortaD(), S_LINHAS, T_LINHAS, undefined, pintura.leve ? [vaoD] : [vaoD, conchas[0]!]);
    chapa(pintura, corpo, contornoPortaT(q), S_LINHAS, T_LINHAS, undefined, pintura.leve ? [vaoT] : [vaoT, conchas[1]!]);
    chapa(pintura, corpo, lateral.c, S_LINHAS, T_LINHAS, lateral.fixo, [vaoQ]);
    chapa(pintura, corpo, frente.c, SF, [0.545, 0.565, 0.6, 0.65, 0.7], frente.fixo);
    for (const a of [ARCO_D, ARCO_T]) anel(pintura, a);
    emendas(paleta, q);
    colunaA(pintura);
    construirCapo(pintura);
    construirTeto(pintura);
    construirTampa(pintura);
    calha(paleta);
    fundoDasFrestas(paleta);
    vidroCom(p, corpo, vaoD, S_LINHAS, T_LINHAS, { largura: 0.017 });
    vidroCom(p, corpo, vaoT, S_LINHAS, T_LINHAS, { largura: 0.017 });
    vidroCom(p, corpo, vaoQ, S_LINHAS, T_LINHAS, { largura: 0.021 });
  });

  // para-brisa e vidro traseiro: inteiros, sem emenda no centro
  const inteiro = (mapa: Mapa, m: readonly P2[], largura: number) => {
    const direita = [...m].reverse().map(([a, v]): P2 => [-a, v]);
    const as = pintura.leve ? [0, 0.4, 0.75, 0.95] : LADOS;
    vidroCom(p, mapa, [...m, ...direita], linhas(as, as.map((a) => -a)), faixa(0, 1, 6), { largura, prof: 0.007 });
  };
  inteiro(parabrisa, vaoParabrisa, 0.02);
  inteiro(tampa, vaoVidroTras, 0.03);
}

/** Sombra das emendas das portas: um risco escuro por cima da fresta, que de viés some no branco da chapa. */
function emendas(m: Malha, q: number) {
  m.tinta(T.vazio, 0.25);
  const linha = (c: P2[], l = 0.0036) => risco(m, corpo, c, l, 0.0003);
  linha(subida(zMeio, Y_PORTA));
  linha(subida(naPorta, Y_SOLEIRA + 0.02, tOmbro(Z_PORTA)));
  linha(subida(zPortaA, 0.905));
  linha(fundoPortaT(q));
  if (!m.leve) linha(faixa(Z_PORTA, -0.74, 6).map((z): P2 => [sDeZ(z), Y_PORTA]));
}

// ------------------------------------------------------------ capô

/** O capô abraça o carro: a emenda corre pela lateral, na altura do vinco das portas. */
function construirCapo(m: Malha) {
  // o vinco macio anda na diagonal: um mapa relativo a ele mantém a linha limpa
  const rel: Mapa = {
    sinal: -1,
    p(a, z) {
      const x = a * (xVinco(z) / 0.52);
      return [x, alturaCapo(Math.abs(x), z), z];
    },
  };
  const aDe = (x: number, z: number): P2 => [(x * 0.52) / xVinco(z), z];
  const ss = linhas(faixa(0, sFrente(0.62), n(m, 9, 4)), faixa(sFrente(0.62), sDeZ(1.7), n(m, 9, 4)), faixa(sDeZ(1.7), sDeZ(0.708), n(m, 12, 4)));
  const beira = ss.map(beiraCapo);
  const { c, fixo } = contornar(
    { fixo: beira.map((b) => aDe(b[0], b[2])) },
    faixa(0.655, 0, n(m, 9, 5)).map((x) => aDe(x, zFundoCapo(x))),
    { fixo: [aDe(0, zFundoCapo(0)), aDe(beira[0]![0], beira[0]![2])] },
  );
  chapa(m, rel, c, [0.13, 0.26, 0.39, 0.46, 0.485, 0.505, 0.52, 0.535, 0.555, 0.58, 0.64, 0.7], faixa(0.72, 1.8, n(m, 12, 6)), fixo);

  // cunha entre a ponta de trás do capô e o pé da coluna
  m.painel(capo, [[0.6, 0.664], [0.705, 0.664], [0.705, 0.745], [0.6, 0.745]], { us: [], vs: [], prof: 0.004 });

  // aba: do canto do capô até a emenda, com a beirada dobrada para dentro
  const a = ss.map((s) => corpo.p(s, tOmbro(naPlanta(s).z)));
  const na = ss.map((s) => normalCorpo(s, tOmbro(naPlanta(s).z) + 0.004));
  const meio = a.map((q, i): P3 => {
    const o = naPlanta(ss[i]!);
    const h = beira[i]![1] - q[1];
    const frente = Math.max(0, o.nz) ** 2;
    const d = misturar(0.4, 0.12, frente) * h;
    return [q[0] - o.nx * d, beira[i]![1] - 0.001, q[2] - o.nz * d];
  });
  m.filete(a.map((q) => soma(q, [0, 0.0021, 0])), meio, beira, n(m, 6, 3), [1, 2, 1], (i) => na[i]!, (i) => normalDe(capo, beira[i]![0] || 1e-4, beira[i]![2]));
  // fita na cor do carro por cima da emenda, um fio acima da chapa: sem ela aparecem pontinhos pretos
  if (!m.leve) {
    const normal = (_i: number, j: number) => normalDe(capo, beira[j]![0] || 1e-4, beira[j]![2]);
    const paraFora = beira.map((b, i) => normalizar([0, 1, 2].map((k) => meio[i]![k]! - b[k]!) as unknown as P3));
    const paraDentro = beira.map((b, i): P3 => { const o = naPlanta(ss[i]!); const [x, z] = [b[0] - o.nx * 0.004, b[2] - o.nz * 0.004]; return [x, alturaCapo(Math.abs(x), z) + 0.0002, z]; });
    m.grade([paraDentro, beira.map((b) => soma(b, [0, 0.0004, 0])), beira.map((b, i) => soma(soma(b, paraFora[i]!, 0.004), [0, 0.0002, 0]))], { fora: [0, 1, 0], limiar: 180, normal });
  }
  const dobra = [[0, 0.0021], [0.0015, 0.0006], [0.004, 0.0002], [0.016, 0.001]].map(([d, y]) => a.map((q, i) => soma([q[0], q[1] + y!, q[2]], na[i]!, -d!)));
  if (!m.leve) m.grade(dobra, { fora: [0, -1, 0], limiar: 60, ao: (i) => [1, 0.6, 0.15, 0.03][i]! });
}

// ------------------------------------------------------------ colunas, teto e tampa

function colunaA(m: Malha) {
  const { c, fixo } = contornar(
    [em(Z_PORTA + 0.004, 0.892).slice(0, 2) as unknown as P2, ...subida(zPortaA)],
    { fixo: [...descida(zColunaA), ...[0.945, 0.915, 0.895].map((t): P2 => [sDeZ(zColunaA(t)), t])] },
  );
  chapa(m, corpo, c, [], T_LINHAS, fixo);
  // quina da coluna para o vidro
  // no alto a chapa vira depressa para dentro: pontos a mais ali, senão a corda abre um buraco sob o teto
  const vDe = (t: number) => (t - CINTURA + 0.02) / (T_CALHA - CINTURA + 0.02);
  const vs = [-0.13, ...(m.leve ? [0, 0.45] : faixa(0, 0.82, 7)), ...(m.leve ? [1.35, 1.385, 1.405] : [1.35, 1.37, 1.385, 1.398, 1.408]).map(vDe), 1];
  const tA = (v: number) => (v < 0 ? 0.895 : misturar(CINTURA - 0.02, T_CALHA, v));
  const a = vs.map((v) => emT(zColunaA(tA(v)), tA(v)));
  const b = vs.map((v) => soma(parabrisa.p(0.984, v), [0, 0.002, 0.002]));
  const k = a.map((q, i): P3 => [q[0] - 0.012, q[1] + 0.004, misturar(q[2], b[i]![2], 0.85) + 0.003]);
  m.filete(a, k, b, 4, [1, 0.4, 1], (i) => normalCorpo(sDeZ(a[i]![2]), tA(vs[i]!)));
}

function construirTeto(m: Malha) {
  const as = m.leve ? [0, 0.45, 0.8, 1] : LADOS;
  const ws = m.leve ? [0, 0.08, 0.35, 0.7, 1] : [0, 0.02, 0.05, 0.09, ...faixa(0.16, 0.92, 8), 0.97, 1];
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]! || 1e-3, Math.min(0.999, ws[i]!)) });
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
  const tras = as.map((a) => teto.p(a, 1));
  m.grade([tras, tras.map((q) => soma(q, [0, -0.003, -0.0015])), tras.map((q) => soma(q, [0, -0.016, -0.0015]))], { fora: [0, 0.2, -1], limiar: 60, ao: (i) => [1, 0.7, 0.08][i]! });
}

/** Calha: faixa preta de borracha entre o teto e as portas, do para-brisa à tampa. */
function calha(m: Malha) {
  m.tinta(T.borracha, 0.9);
  const zs = m.leve ? faixa(0.262, -1.243, 6) : linhas([0.262, 0.25], faixa(0.2, -1.243, 14)).reverse();
  const pts = zs.map((z) => emT(z, TOPO));
  m.grade(
    pts.map((p, i) => {
      const t = normalizar([0, 1, 2].map((k) => pts[Math.min(pts.length - 1, i + 1)]![k]! - pts[Math.max(0, i - 1)]![k]!) as unknown as P3);
      const cima: P3 = normalizar([0.35, 1, 0]);
      const fora = normalizar(cruz(cima, t));
      const f = fora[0] > 0 ? 1 : -1;
      return ([[0.0075, -0.006], [0.006, 0.0012], [0.002, 0.0026], [-0.004, 0.0026], [-0.0075, 0.0012], [-0.009, -0.006]] as P2[]).map(([x, y]) => soma(soma(p, fora, x * f), cima, y));
    }),
    { fora: [0.2, 1, 0], limiar: 50, ao: (_i, j) => [0.3, 1, 1, 1, 1, 0.3][j]! },
  );
}

function construirTampa(m: Malha) {
  const vs = m.leve ? [0.04, 0.3, 0.6, 0.9] : linhas(faixa(0, 1, 10), [0.03]);
  const B = 0.93;
  const as = m.leve ? [0, 0.5, 0.78, B] : [0, 0.18, 0.36, 0.54, 0.68, 0.78, 0.84, 0.88, B];
  const moldura = contornar(
    { fixo: [[0, 0], [0.45, 0], [0.75, 0], [B, 0], ...faixa(0.15, 0.97, 6).map((v): P2 => [B, v])] },
    [[B, 0.985], [0.6, 0.985], [0.3, 0.985], [0, 0.985]],
    { fixo: [[0, 0.985], [0, 0.885]] },
    [[0, 0.885], ...[...vaoVidroTras].reverse(), [0, 0.045]],
    { fixo: [[0, 0.045], [0, 0]] },
  );
  chapa(m, tampa, moldura.c, as, vs, moldura.fixo);

  // folha de baixo, com o recorte da lanterna
  const topo = faixa(S_FIM, sDeZ(zTampa(T_DOBRA)), n(m, 12, 5)).map((s): P2 => [s, T_DOBRA]);
  const [y0, y1] = Y_LANTERNA;
  const yBaixo = 0.644;
  const lant = faixa(sDeZ(Z_LANTERNA), sTras(X_LANTERNA + 0.02), n(m, 8, 3)).map((s): P2 => [s, tComY(s, y1)]);
  const baixo = contornar(
    { fixo: topo },
    [...macio([topo[topo.length - 1]!, em(zTampa(0.95), 0.95), [...lant[0]!, 0.012], lant[1]!]).slice(1), ...lant.slice(2), ...macio([lant[lant.length - 1]!, [sTras(X_LANTERNA), tComY(sTras(X_LANTERNA), y1), 0.01], deTras(X_LANTERNA, y0)]), deTras(X_LANTERNA, yBaixo), [S_FIM, tComY(S_FIM, yBaixo)]],
    { fixo: [[S_FIM, tComY(S_FIM, yBaixo)], [S_FIM, T_DOBRA]] },
  );
  chapa(m, corpo, baixo.c, S_LINHAS, T_TRAS, baixo.fixo);

  // quina da coluna: gomo entre a lateral e o plano do vidro, tudo na mesma peça da tampa
  const v2 = faixa(0, 0.985, n(m, 12, 4));
  const tC = v2.map((v) => misturar(T_DOBRA, T_COLC_TOPO, v));
  const pa = tC.map((t) => emT(zFilete(t), t));
  m.filete(pa, v2.map((v) => tampa.p(1, v)), v2.map((v) => tampa.p(B, v)), n(m, 5, 3), [1, 0.5, -1], (i) => normalCorpo(sDeZ(zFilete(tC[i]!)), tC[i]!), (i) => normalDe(tampa, B, v2[i]!));
  const tira = contornar(
    { fixo: [em(zTampa(T_DOBRA), T_DOBRA), em(zFilete(T_DOBRA), T_DOBRA), ...tC.slice(1).map((t) => em(zFilete(t), t))].map((p): P2 => [p[0], p[1]]) },
    [em(zFilete(tC[tC.length - 1]!), tC[tC.length - 1]!), ...[1.4, 1.374, 1.24, 1.12].map((t) => em(zTampa(t), t)), em(zTampa(T_DOBRA), T_DOBRA)].map((p): P2 => [p[0], p[1]]),
  );
  chapa(m, corpo, tira.c, [], T_LINHAS, tira.fixo);
  // canto do teto da tampa, virado para a fresta
  const alto = linhas(faixa(0, B, n(m, 8, 4)), [1]).map((a) => tampa.p(a, 0.985));
  m.grade([alto, alto.map((q) => soma(q, [0, -0.003, 0.003])), alto.map((q) => soma(q, [0, -0.015, 0.003]))], { fora: [0, 0.5, 1], limiar: 60, ao: (i) => [1, 0.6, 0.06][i]! });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const parado = () => true;
  const us = S_LINHAS.filter((_, i) => i % (m.leve ? 4 : 2) === 0);
  const P = (l: readonly Canto[]): P2[] => l.map((q): P2 => [q[0], q[1]]);
  const q = n(m, 14, 6);
  const meio: P2[] = [
    ...P([L(1.72, 0.55), L(1.72, 0.725), ...faixa(1.6, 0.74, 5).map((z) => L(z, yOmbro(z) - 0.006)), em(0.69, 0.93), em(-1.53, 0.95), L(-1.585, 0.87)]),
    deTras(0.55, 0.88), deTras(0.55, 0.61), L(-1.5, 0.61).slice(0, 2) as unknown as P2,
    ...linhaArco(ARCO_T, R_FORA + 0.012, 128, -5, q),
    ...linhaArco(ARCO_D, R_FORA + 0.012, 185, 40, q),
  ];
  m.painel(corpo, meio, { us, vs: [0.3, 0.38, 0.53, 0.58, 0.7, 0.8, 0.9], prof: 0.014, parado });
  const alto = P([
    ...faixa(0.93, 1.38, 5).map((t) => em(zColunaA(t) - 0.004, t)), ...faixa(0.262, -1.236, 5).map((z) => em(z, 1.4195)), ...faixa(1.4, 0.95, 4).map((t) => em(zTampa(t) - 0.01, t)),
  ]);
  m.painel(corpo, alto, { us, vs: [0.98, 1.1, 1.24, 1.374, 1.4, 1.41], prof: 0.0145, furos: [vaoD, vaoT, vaoQ] });
  if (m.leve) return;
  // sob o capô e em volta da tampa
  m.painel(capo, [[0, 0.75], [0.35, 0.72], [0.66, 0.66], [0.675, 1.7], [0.6, 1.76], [0, 1.78]], { us: faixa(0, 0.7, 5), vs: faixa(0.8, 1.7, 6), prof: 0.02 });
  m.grade([[0.62, 0.73], [0.62, 0.55]].map(([, y]) => faixa(0, sDeZ(1.69), 9).map((s) => { const c = corpo.p(s, y!); const o = naPlanta(s); return soma(c, [o.nx, 0, o.nz], -0.07); })), { fora: [0, 0, 1] });
  m.painel(tampa, [[0, 0.93], [0.93, 0.93], [0.99, 1.02], [0, 1.02]], { us: faixa(0, 1, 5), vs: [], prof: 0.013 });
  m.grade([[0.62], [0.95]].map(([y]) => faixa(S_FIM, sDeZ(-1.5), 8).map((s) => { const c = corpo.p(s, y!); const o = naPlanta(s); return soma(c, [o.nx, 0, o.nz], -0.03); })), { fora: [0.3, 0, -1] });
}
