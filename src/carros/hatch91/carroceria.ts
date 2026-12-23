/** Chapas, vidros e borrachas de fora. Tudo desenhado no lado esquerdo e espelhado. */
import type { Matrix4 } from 'three';
import {
  ANEL_ARCO,
  CINTURA,
  EIXO_D,
  EIXO_T,
  RAIO_ARCO,
  S_FIM,
  Y_ARCO,
  alturaCapo,
  beiraCapo,
  capo,
  corpo,
  corpoCom,
  lateral,
  naLateral,
  normalCorpo,
  parabrisa,
  perfilLado,
  sDeZ,
  sFrente,
  sTras,
  tCalha,
  tDeY,
  tOmbro,
  tampa,
  teto,
  xVinco,
  yCalha,
  zColunaA,
  zColunaC,
  zDeS,
} from './forma';
import { arredondar, cruz, deslocar, faixa, fundo, linhas, misturar, normalDe, normalizar, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';
import { ambos, base } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';

/** Meia fresta entre chapas mais a dobra da beirada. */
const FRESTA = 0.0019;
const DOBRA: P2[] = [[0, 0], [0.0013, 0.0005], [0.0022, 0.002], [0.0024, 0.013]];
const RECUO = FRESTA + 0.0024;

const Z_PORTA_D = 0.607;
const Z_PORTA_T = -0.585;
export const X_LANTERNA = 0.44;
export const Z_LANTERNA = -1.618;
export const Z_PISCA = 1.712;
const X_CAPO = 0.66;
const xFrestaCapo = (z: number) => misturar(0.672, 0.655, (z - 0.62) / 1.2);

// ------------------------------------------------------------ linhas da malha

const S_LINHAS = linhas(
  faixa(0, sFrente(0.6), 8),
  faixa(sFrente(0.6), sDeZ(1.73), 9),
  faixa(sDeZ(1.73), sDeZ(-1.64), 28),
  faixa(sDeZ(-1.64), sTras(0.62), 9),
  faixa(sTras(0.62), S_FIM, 8),
);
const T_LINHAS = linhas(perfilLado.linhas(0.075, 0.15, CINTURA + 0.008), faixa(CINTURA + 0.008, 1.32, 8));

/** Trecho do arco de roda em (s, t). Ângulo 0 aponta para a frente do carro. */
function arco(eixo: number, raio: number, de: number, ate: number, n: number): P2[] {
  return faixa(de, ate, n).map((g) => {
    const a = (g * Math.PI) / 180;
    const z = eixo + raio * Math.cos(a);
    return [sDeZ(z), tDeY(Y_ARCO + raio * Math.sin(a), z)] as P2;
  });
}
const R_FORA = RAIO_ARCO + ANEL_ARCO;
const noArco = (eixo: number) => (a: P2, b: P2) =>
  [a, b].every(([s, t]) => {
    const z = zDeS(s);
    const y = corpo.p(s, t)[1];
    return Math.abs(Math.hypot(z - eixo, y - Y_ARCO) - R_FORA) < 1.5e-3;
  });

// ------------------------------------------------------------ contornos

type Canto = readonly [number, number, number?];
const lat = (z: number, t: number, r?: number): Canto => [sDeZ(z), t, r];

/** Emenda da porta, do canto de baixo na frente, passando por trás e pelo teto, até o pé da coluna. */
const T_TOPO_PORTA = (z: number) => tCalha(z) - 0.03;
const zPortaColuna = (t: number) => zColunaA(t) - 0.044;
const Z_TOPO_PORTA = 0.058;
const emendaPorta: Canto[] = [
  lat(Z_PORTA_D, 0.247, 0.02),
  lat(Z_PORTA_T + 0.004, 0.247, 0.03),
  lat(Z_PORTA_T, 0.6),
  lat(Z_PORTA_T - 0.002, CINTURA),
  lat(Z_PORTA_T + 0.008, T_TOPO_PORTA(Z_PORTA_T), 0.03),
  ...faixa(-0.45, -0.02, 4).map((z) => lat(z, T_TOPO_PORTA(z))),
  lat(Z_TOPO_PORTA, T_TOPO_PORTA(Z_TOPO_PORTA), 0.03),
  ...faixa(1.2, 0.95, 4).map((t) => lat(zPortaColuna(t), t)),
  lat(zPortaColuna(CINTURA + 0.006), CINTURA + 0.006, 0.01),
];
const contornoPorta = arredondar([...emendaPorta, lat(Z_PORTA_D, 0.857, 0.012)]);

/** Abertura do vidro da porta e do vidro lateral traseiro. */
const zVidro = (t: number) => zPortaColuna(t) - 0.04;
export const vaoPorta = arredondar(
  [
    lat(Z_PORTA_T + 0.036, CINTURA + 0.012, 0.018),
    lat(Z_PORTA_T + 0.043, T_TOPO_PORTA(-0.55) - 0.034, 0.03),
    ...faixa(-0.4, -0.12, 2).map((z) => lat(z, T_TOPO_PORTA(z) - 0.034)),
    lat(zVidro(T_TOPO_PORTA(0.0) - 0.034), T_TOPO_PORTA(0.0) - 0.034, 0.035),
    ...faixa(1.15, 0.95, 3).map((t) => lat(zVidro(t), t)),
    lat(zVidro(CINTURA + 0.012), CINTURA + 0.012, 0.016),
  ],
  0,
  5,
);
const zFimVidro = (t: number) => misturar(-1.3, -1.052, (t - CINTURA) / (1.24 - CINTURA));
export const vaoTraseiro = arredondar(
  [
    lat(zFimVidro(CINTURA + 0.014), CINTURA + 0.014, 0.03),
    lat(zFimVidro(1.05), 1.05),
    lat(zFimVidro(T_TOPO_PORTA(-1.05) - 0.03), T_TOPO_PORTA(-1.05) - 0.03, 0.05),
    lat(-0.85, T_TOPO_PORTA(-0.85) - 0.032),
    lat(-0.652, T_TOPO_PORTA(-0.65) - 0.034, 0.025),
    lat(-0.66, CINTURA + 0.014, 0.018),
  ],
  0,
  5,
);

const contornoLateral = arredondar([
  lat(Z_PORTA_D + 0.001, 0.198),
  ...emendaPorta,
  lat(Z_PORTA_D - 0.006, CINTURA + 0.006, 0.004),
  ...faixa(0.92, 1.24, 5).map((t) => lat(zColunaA(t), t)),
  ...faixa(0.098, -1.215, 10).map((z) => lat(z, tCalha(z))),
  ...faixa(1.2, 0.92, 4).map((t) => lat(zColunaC(t), t)),
  lat(-1.664, CINTURA - 0.006),
  [sTras(X_LANTERNA), CINTURA - 0.006],
  [sTras(X_LANTERNA), 0.779, 0.006],
  lat(Z_LANTERNA, 0.779, 0.012),
  lat(Z_LANTERNA, 0.586, 0.012),
  [sTras(X_LANTERNA), 0.586, 0.004],
  [sTras(X_LANTERNA), 0.42],
  ...arco(EIXO_T, R_FORA, 164.8, -15.7, 30),
]);

const contornoParalama = arredondar([
  lat(Z_PORTA_D + 0.001, 0.198),
  ...faixa(0.608, Z_PISCA, 12).map((z) => lat(z, tOmbro(z) - 0.014)),
  lat(Z_PISCA, 0.58),
  lat(Z_PISCA, 0.42),
  ...arco(EIXO_D, R_FORA, 15.2, 195.7, 30),
]);

/** Coluna C vista de fora: linha para o filete com a tampa. */
const vC = (v: number) => {
  const p = tampa.p(1, v);
  return { z: p[2], t: tDeY(p[1], p[2]) };
};

// ------------------------------------------------------------ chapas

function chapa(m: Malha, mapa: Mapa, contorno: readonly P2[], us: number[], vs: number[], parado?: (a: P2, b: P2) => boolean, furos?: P2[][]) {
  m.painel(mapa, deslocar(contorno, -RECUO, parado), {
    us,
    vs,
    parado,
    borda: DOBRA,
    furos: furos?.map((f) => deslocar(f, 0.0024)),
  });
}

/** Anel do arco de roda: alarga o para-lama e dobra a chapa para dentro. */
function anelArco(m: Malha, eixo: number) {
  const relevo = (z: number, y: number) => {
    const r = Math.hypot(z - eixo, y - Y_ARCO);
    return 0.0075 * suave((R_FORA - r) / (ANEL_ARCO * 0.75));
  };
  const mapa = corpoCom(relevo);
  const raios = [R_FORA, R_FORA - 0.01, R_FORA - 0.02, R_FORA - 0.03, RAIO_ARCO + 0.012, RAIO_ARCO + 0.003, RAIO_ARCO];
  const n = 34;
  const linha = raios.map((r, j) => {
    const sobra = (j / (raios.length - 1)) * 2.6;
    return faixa(-15.7 - sobra, 195.7 + sobra, n).map((g): P3 => {
      const a = (g * Math.PI) / 180;
      const z = eixo + r * Math.cos(a);
      const y = Y_ARCO + r * Math.sin(a);
      return mapa.p(sDeZ(z), tDeY(y, z));
    });
  });
  // a chapa vira para dentro da caixa de roda
  const borda = linha[linha.length - 1]!;
  const vira = (dx: number, dr: number) =>
    borda.map((p): P3 => {
      const d = Math.hypot(p[2] - eixo, p[1] - Y_ARCO);
      return [p[0] - dx, p[1] + ((p[1] - Y_ARCO) / d) * dr, p[2] + ((p[2] - eixo) / d) * dr];
    });
  linha.push(vira(0.003, -0.002), vira(0.012, -0.002), vira(0.028, 0.004));
  m.grade(linha, {
    fora: [1, 0, 0],
    limiar: 60,
    normal: (i, j) => (i === 0 ? normalCorpo(sDeZ(linha[0]![j]![2]), tDeY(linha[0]![j]![1], linha[0]![j]![2])) : undefined),
    ao: (i) => (i >= 9 ? 0.15 : i === 8 ? 0.5 : 1),
  });
}

function vidroCom(p: Pecas, mapa: Mapa, vao: readonly P2[], us: number[], vs: number[], o: { largura: number; prof?: number }) {
  const prof = o.prof ?? 0.011;
  // borracha: sobe um pouco sobre a chapa e desce até o vidro
  p.paleta.tinta(T.borracha);
  p.paleta.beirada(
    mapa,
    vao,
    [[-0.004, 0.0005], [-0.003, -0.0016], [0.002, -0.0022], [o.largura * 0.55, 0.002], [o.largura, prof - 0.001], [o.largura + 0.001, prof + 0.004]],
    { paraDentro: true, escurecer: false },
  );
  p.vidro.painel(mapa, deslocar(vao, -(o.largura - 0.002)), { us, vs, prof });
}

/** Tinta do vidro: esverdeado escuro, deixa ver o interior. */
const tintaVidro = (m: Malha) => m.corVertice(0.012, 0.02, 0.017, 0.3);

const LADOS = [0, 0.18, 0.36, 0.54, 0.68, 0.8, 0.89, 0.95, 1];
const noCentroS = (a: P2, b: P2) => (a[0] < 1e-6 && b[0] < 1e-6) || (a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6);

export function construirCarroceria(p: Pecas) {
  const { pintura, paleta, vidro } = p;
  pintura.tinta(0);
  tintaVidro(vidro);
  ambos(p, () => {
    chapa(pintura, corpo, contornoParalama, S_LINHAS, T_LINHAS, (a, b) => noArco(EIXO_D)(a, b) || topoParalama(a, b));
    chapa(pintura, corpo, contornoPorta, S_LINHAS, T_LINHAS, undefined, [vaoPorta]);
    chapa(pintura, corpo, contornoLateral, S_LINHAS, T_LINHAS, (a, b) => noArco(EIXO_T)(a, b) || dobraTampa(a, b), [vaoTraseiro]);
    anelArco(pintura, EIXO_D);
    anelArco(pintura, EIXO_T);
    construirOmbro(pintura);
    construirCapo(pintura);
    construirTeto(pintura, LADOS);
    construirTampa(pintura, LADOS);
    construirSaias(pintura);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
    vidroCom(p, corpo, vaoPorta, S_LINHAS, T_LINHAS, { largura: 0.013 });
    vidroCom(p, corpo, vaoTraseiro, S_LINHAS, T_LINHAS, { largura: 0.017 });
  });

  // para-brisa e vidro traseiro: inteiros, sem emenda no centro
  const inteiro = (mapa: Mapa, metade: readonly P2[], vs: number[], largura: number) => {
    const direita = [...metade].reverse().map(([a, v]): P2 => [-a, v]);
    vidroCom(p, mapa, [...metade, ...direita], linhas(LADOS, LADOS.map((a) => -a)), vs, { largura, prof: 0.008 });
  };
  inteiro(parabrisa, vaoParabrisa, faixa(0, 1, 6), 0.02);
  inteiro(tampa, vaoVidroTras, faixa(0, 1, 6), 0.022);
}

const topoParalama = (a: P2, b: P2) => [a, b].every(([s, t]) => Math.abs(t - (tOmbro(zDeS(s)) - 0.014)) < 2e-3 && t > 0.7);
const dobraTampa = (a: P2, b: P2) =>
  Math.abs(a[1] - (CINTURA - 0.006)) < 1e-6 && Math.abs(b[1] - (CINTURA - 0.006)) < 1e-6 && a[0] > sDeZ(-1.6) && b[0] > sDeZ(-1.6);

// O vão do vidro vai de x>0 para x<0: a metade começa embaixo no centro e termina em cima no centro.
const vaoParabrisa: P2[] = (() => {
  const l = arredondar([[0, 0.012], [0.5, 0.012], [0.985, 0.012, 0.03], [0.985, 0.5], [0.985, 0.985, 0.04], [0.5, 0.985], [0, 0.985]], 0, 5);
  return l.filter(([a]) => a > 1e-6);
})();
export const vaoVidroTras: P2[] = (() => {
  const l = arredondar([[0, 0.185], [0.45, 0.185], [0.845, 0.185, 0.05], [0.838, 0.55], [0.83, 0.925, 0.055], [0.45, 0.925], [0, 0.925]], 0, 5);
  return l.filter(([a]) => a > 1e-6);
})();

// ------------------------------------------------------------ capô e ombro do para-lama

const zFundoCapo = (x: number) => parabrisa.p(Math.min(1, x / 0.715), 0)[2] + 0.05;

function construirOmbro(m: Malha) {
  const tira = (ss: number[]) => {
    const a = ss.map((s) => corpo.p(s, tOmbro(zDeS(s)) - 0.014));
    const b = ss.map(beiraCapo);
    const c = a.map((q, i): P3 => {
      const n = normalCorpo(ss[i]!, tOmbro(zDeS(ss[i]!)) - 0.014);
      const sobe = b[i]![1] + 0.001 - q[1];
      return [q[0] - n[0] * 0.003, q[1] + sobe, q[2] - n[2] * 0.003];
    });
    m.filete(a, c, b, 5, [1, 2, 1], (i) => normalCorpo(ss[i]!, tOmbro(zDeS(ss[i]!)) - 0.014), (i) => normalDe(capo, b[i]![0], b[i]![2]));
  };
  tira(linhas(faixa(sFrente(X_CAPO) + 0.0025, sDeZ(1.72), 12), faixa(sDeZ(1.72), sDeZ(0.602), 16)));
  tira(faixa(0, sFrente(X_CAPO) - 0.0025, 12));
}

const Z_CAPO = faixa(0.6, 1.86, 15);
const X_CAPO_LINHAS = [0, 0.1, 0.2, 0.3, 0.36, 0.39, 0.42, 0.45, 0.48, 0.52, 0.6, 0.66, 0.7, 0.74];

function construirCapo(m: Malha) {
  // O vinco anda na diagonal: um mapa com a coordenada lateral relativa ao vinco mantém a linha limpa.
  const relativo: Mapa = {
    sinal: -1,
    p(a, z) {
      const x = a * (xVinco(z) / 0.42);
      return [x, alturaCapo(x, z), z];
    },
  };
  const aDe = (x: number, z: number): P2 => [(x * 0.42) / xVinco(z), z];
  const frente = faixa(0, sFrente(X_CAPO), 10).map((s) => beiraCapo(s));
  const contorno: P2[] = [
    ...frente.map((q) => aDe(q[0], q[2])),
    ...faixa(1.78, 0.72, 8).map((z) => aDe(xFrestaCapo(z), z)),
    ...faixa(0.668, 0, 8).map((x) => aDe(x, zFundoCapo(x))),
  ];
  const fixo = (a: P2, b: P2) => (a[0] < 1e-6 && b[0] < 1e-6) || (a[1] > 1.795 && b[1] > 1.795 && Math.abs(a[0] - b[0]) > 0.02);
  const va = [0, 0.1, 0.2, 0.3, 0.38, 0.4, 0.41, 0.42, 0.43, 0.44, 0.46, 0.55, 0.65, 0.75, 0.85];
  chapa(m, relativo, contorno, va, Z_CAPO, fixo);

  // tira de cima do para-lama, entre o capô e o ombro
  const beira = linhas(faixa(sFrente(X_CAPO) + 0.002, sDeZ(1.72), 8), faixa(sDeZ(1.72), sDeZ(0.602), 14)).map(beiraCapo);
  const tira: P2[] = [...beira.map((q): P2 => [q[0], q[2]]), ...faixa(0.63, 1.8, 10).map((z): P2 => [xFrestaCapo(z), z])];
  const deFora = (a: P2, b: P2) => [a, b].every(([x, z]) => x > xFrestaCapo(z) + 0.012 || z > 1.803);
  chapa(m, capo, tira, X_CAPO_LINHAS, Z_CAPO, deFora);
}

// ------------------------------------------------------------ teto, colunas e tampa

function construirTeto(m: Malha, as: number[]) {
  const ws = [0, 0.02, 0.05, 0.09, ...faixa(0.16, 0.92, 9), 0.97, 1];
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), {
    fora: [0, 1, 0],
    limiar: 180,
    normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)),
  });
  // beirada de trás dobrada para a fresta da tampa
  const tras = as.map((a) => teto.p(a, 1));
  m.grade([tras, tras.map((q) => soma(q, [0, -0.004, -0.0045])), tras.map((q) => soma(q, [0, -0.016, -0.0045]))], { fora: [0, 0.2, -1], limiar: 60, ao: (i) => [1, 0.8, 0.1][i]! });
  // testa do teto sobre a borracha do para-brisa
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });

  // filete da coluna A para o para-brisa
  const vs = faixa(0, 1, 10);
  const tA = (v: number) => misturar(CINTURA + 0.004, tCalha(0.098) - 0.004, v);
  const aA = vs.map((v) => naLateral(zColunaA(tA(v)), tA(v)));
  const bA = vs.map((v) => soma(parabrisa.p(0.985, v), [0, 0.002, 0.002]));
  const cA = aA.map((q, i): P3 => [q[0] - 0.004, q[1] + 0.003, misturar(q[2], bA[i]![2], 0.9) + 0.004]);
  m.filete(aA, cA, bA, 4, [1, 0.4, 1], (i) => normalCorpo(sDeZ(aA[i]![2]), tA(vs[i]!)));

  // calha: um U estreito que nasce no pé da coluna A, corre o teto e morre na coluna C
  const linha: { p: P3; n: P3 }[] = [
    ...faixa(CINTURA + 0.02, tCalha(0.098) - 0.03, 8).map((t) => ({ p: naLateral(zColunaA(t) - 0.004, t), n: normalCorpo(sDeZ(zColunaA(t)), t) })),
    ...faixa(0.07, -1.2, 14).map((z) => ({ p: naLateral(z, tCalha(z)), n: normalCorpo(sDeZ(z), tCalha(z)) })),
    ...faixa(tCalha(-1.2) - 0.025, 1.17, 2).map((t) => ({ p: naLateral(zColunaC(t) + 0.004, t), n: normalCorpo(sDeZ(zColunaC(t)), t) })),
  ];
  const perfil: P2[] = [[-0.002, -0.009], [0.0085, -0.0075], [0.0105, -0.004], [0.0105, 0.003], [0.008, 0.0045], [0.0055, 0.003], [0.0045, -0.001], [-0.001, -0.001], [-0.013, 0.0035]];
  const n = linha.length;
  m.grade(
    linha.map((l, i) => {
      const t = normalizar([0, 1, 2].map((k) => linha[Math.min(n - 1, i + 1)]!.p[k]! - linha[Math.max(0, i - 1)]!.p[k]!) as unknown as P3);
      const e = cruz(t, l.n);
      const f = e[1] + e[2] * 0.3 >= 0 ? 1 : -1;
      const afina = i === 0 || i === n - 1 ? 0.2 : 1;
      return perfil.map(([a, b]) => soma(soma(l.p, l.n, a * afina), e, b * f * afina));
    }),
    { fora: [1, 0.5, 0], limiar: 40, ao: (_i, j) => [0.35, 0.7, 1, 1, 1, 0.8, 0.3, 0.25, 0.8][j]! },
  );
}

function construirTampa(m: Malha, as: number[]) {
  const vs = faixa(0, 1, 12);
  // folha de cima (moldura do vidro); o meio é feito de x=0 até a fresta lateral
  const meia: P2[] = [[0, 0], [0.3, 0], [0.6, 0], ...arredondar([[0.6, 0], [0.925, 0, 0.008], [0.918, 0.978, 0.03], [0.6, 0.978]], 0, 4).filter(([a]) => a > 0.601), [0.6, 0.978], [0, 0.978]];
  const vao: P2[] = [[0, 0.925], ...[...vaoVidroTras].reverse(), [0, 0.185]];
  // sem furo encostado no centro: o contorno contorna o vidro
  const contorno: P2[] = [...meia, ...vao];
  const fixo = (a: P2, b: P2) => (a[0] < 1e-6 && b[0] < 1e-6) || (a[1] < 1e-6 && b[1] < 1e-6);
  chapa(m, tampa, contorno, as, vs, fixo);

  // parte de baixo, entre as lanternas, com o nicho da placa
  const s0 = sTras(X_LANTERNA);
  const baixo: P2[] = arredondar([
    [s0, CINTURA - 0.006],
    [s0, 0.5, 0.02],
    [S_FIM, 0.5],
    [S_FIM, 0.6],
    [sTras(0.262), 0.6, 0.012],
    [sTras(0.25), 0.752, 0.012],
    [S_FIM, 0.752],
    [S_FIM, CINTURA - 0.006],
  ]);
  chapa(m, corpo, baixo, S_LINHAS, linhas([0.52, 0.56, 0.6, 0.65, 0.7, 0.75, 0.8], [0.828, 0.836, 0.844, 0.852]), (a, b) => (a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6) || (a[1] > CINTURA - 0.0065 && b[1] > CINTURA - 0.0065));

  // coluna C: filete com a lateral e tira fixa ao lado da tampa
  const v2 = faixa(0, 1, 12);
  const a = v2.map((v) => {
    const q = vC(v);
    return { s: sDeZ(q.z + 0.012), t: q.t };
  });
  const pa = a.map((q) => corpo.p(q.s, q.t));
  const pb = v2.map((v) => tampa.p(0.97, v));
  const pc = v2.map((v) => tampa.p(1.0, v));
  m.filete(pa, pc, pb, 4, [1, 0.5, -1], (i) => normalCorpo(a[i]!.s, a[i]!.t), (i) => normalDe(tampa, 0.97, v2[i]!));
  const tira: P2[] = [[0.927, 0], [0.97, 0], ...faixa(0.1, 0.9, 6).map((v): P2 => [0.97, v]), [0.97, 0.995], [0.92, 0.995]];
  chapa(m, tampa, tira, as, vs, (p1, p2) => p1[1] < 1e-6 && p2[1] < 1e-6 || (p1[0] > 0.969 && p2[0] > 0.969));
}

function construirSaias(m: Malha) {
  // saia dianteira com tomada de ar
  const sArcoD = arco(EIXO_D, R_FORA, 15.2, -11, 5);
  const frente: P2[] = [
    [0, 0.255],
    [0, 0.232],
    [sFrente(0.62), 0.232],
    [sArcoD[sArcoD.length - 1]![0], 0.225],
    ...[...sArcoD].reverse(),
    [sFrente(0.62), 0.4],
    [0, 0.4],
    [0, 0.352],
    ...arredondar([[0.05, 0.352], [sFrente(0.36), 0.352, 0.015], [sFrente(0.33), 0.255, 0.015], [0.05, 0.255]]),
  ];
  chapa(m, corpo, frente, S_LINHAS, faixa(0.2, 0.4, 5), (a, b) => noCentroS(a, b) || noArco(EIXO_D)(a, b));
  const sArcoT = arco(EIXO_T, R_FORA, 164.8, 191, 5);
  const tras: P2[] = [[S_FIM, 0.262], [sTras(0.62), 0.262], [sArcoT[5]![0], 0.225], ...[...sArcoT].reverse(), [sTras(0.62), 0.42], [S_FIM, 0.42]];
  chapa(m, corpo, tras, S_LINHAS, faixa(0.2, 0.42, 5), (a, b) => noCentroS(a, b) || noArco(EIXO_T)(a, b));
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const parado = () => true;
  const meio: P2[] = [
    lat(1.7, 0.42),
    lat(1.7, 0.72),
    ...faixa(1.6, 0.62, 6).map((z) => lat(z, tOmbro(z) - 0.02)),
    lat(0.55, CINTURA - 0.002),
    lat(-1.6, CINTURA - 0.004),
    [sTras(0.5), CINTURA - 0.01],
    [sTras(0.5), 0.782],
    lat(Z_LANTERNA + 0.01, 0.782),
    lat(Z_LANTERNA + 0.01, 0.584),
    [sTras(0.5), 0.584],
    [sTras(0.5), 0.42],
    ...arco(EIXO_T, R_FORA + 0.01, 165, -10, 16),
    lat(0.74, 0.215),
    ...arco(EIXO_D, R_FORA + 0.01, 190, 15, 16),
  ].map((q) => [q[0]!, q[1]!] as P2);
  m.painel(corpo, meio, { us: S_LINHAS.filter((_, i) => i % 2 === 0), vs: [0.3, 0.45, 0.6, 0.7, 0.72, 0.8, 0.845], prof: 0.013, parado });
  // moldura das janelas
  const alto: P2[] = [
    ...faixa(CINTURA - 0.004, 1.25, 5).map((t) => lateral(zColunaA(t) - 0.01, t)),
    ...faixa(0.065, -1.19, 6).map((z) => lateral(z, tCalha(z) - 0.006)),
    ...faixa(1.2, CINTURA - 0.004, 5).map((t) => lateral(zColunaC(t) + 0.012, t)),
  ];
  m.painel(corpo, alto, { us: S_LINHAS.filter((_, i) => i % 2 === 0), vs: faixa(0.95, 1.25, 4), prof: 0.013, furos: [vaoPorta, vaoTraseiro].map((v) => deslocar(v, -0.002)) });
  // sob o capô e em volta da tampa
  m.painel(capo, [[0, 0.72], ...faixa(0, 0.7, 6).map((x): P2 => [x, 0.6 + (0.7 - x) * 0.2]), [0.725, 0.62], [0.7, 1.7], [0.66, 1.805], [0, 1.825]], { us: faixa(0, 0.7, 5), vs: faixa(0.7, 1.8, 7), prof: 0.013 });
  m.painel(tampa, [[0.88, -0.01], [0.985, -0.01], [0.985, 1.0], [0.88, 1.0]], { us: [], vs: faixa(0, 1, 6), prof: 0.012 });
  m.painel(tampa, [[0, 0.94], [0.9, 0.94], [0.97, 1.01], [0, 1.01]], { us: faixa(0, 1, 6), vs: [], prof: 0.012 });
  m.grade(faixa(0.35, 0.86, 3).map((t) => faixa(S_FIM, sTras(0.52), 6).map((s) => fundo(corpo, s, t, 0.03))), { fora: [0, 0, -1] });
}

/** Grade plástica entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const xs = faixa(0, 0.725, 14);
  const pts = xs.map((x): P3[] => {
    const f = Math.min(1, x / 0.715);
    const w = parabrisa.p(f, 0.012);
    const w0 = parabrisa.p(f, -0.02);
    const zc = zFundoCapo(x);
    const yc = alturaCapo(x, zc);
    return [
      [x, yc - 0.03, zc + 0.012],
      [x, yc - 0.009, zc + 0.002],
      [x, yc - 0.007, zc - 0.012],
      [x, misturar(yc, w0[1], 0.7) - 0.006, misturar(zc, w0[2], 0.7)],
      [x, w[1] + 0.001, w[2] + 0.001],
    ];
  });
  m.grade(pts, { fora: [0, 1, 0.3], limiar: 40 });
  // aletas
  m.tinta(T.vazio, 0.2);
  for (let i = 0; i < 12; i++) {
    const x = 0.05 + i * 0.048;
    const f = Math.min(1, x / 0.715);
    const zc = zFundoCapo(x);
    const w0 = parabrisa.p(f, -0.02);
    m.retangulo([x, misturar(alturaCapo(x, zc), w0[1], 0.4) - 0.0035, misturar(zc, w0[2], 0.42)], 0.026, 0.016, [-Math.PI / 2 + 0.2, 0, 0]);
  }
}

/** Base de coordenadas presa na lateral: X para a frente, Y para cima, Z para fora. */
export function presoNoCorpo(s: number, t: number, prof = 0): Matrix4 {
  const p = fundo(corpo, s, t, prof);
  return base(p, normalDe(corpo, s, t));
}
export { S_LINHAS, T_LINHAS, chapa, arco, yCalha, zFundoCapo };
