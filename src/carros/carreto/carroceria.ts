/** Chapas, vidros, molduras pretas e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, soma, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { Linha2, raiz } from '../comum/curva';
import { contornar, linhaArco, macio, RECUO, risco, vidroCom } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ARCO, CINTURA, EIXO_D, EIXO_T, N0, S_FIM, S_TAMPA, X_CAPO, X_TAMPA, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_CALHA, Z_PONTA_FAROL,
  alturaCapo, arcoVidro, baseVidro, beiraParabrisa, beiraTeto, calha, capo, corpo, corpoCom, deFrente, deTras, lado, noLado, parabrisa, tDeY, teto, VINCO,
  xVinco, yEmendaCapo, zCapo, zFundoCapo,
} from './forma';

/** Chapa com fresta em volta e a beirada dobrada em dois passos. */
const DOBRA: P2[] = [[0, 0], [0.0017, 0.0009], [0.0024, 0.013]];

/** Parte o trecho a-b onde ele cruza as linhas da malha e se afasta da corda: a beirada acompanha a chapa. */
function quebrar(mapa: Mapa, a: P2, b: P2, us: readonly number[], vs: readonly number[], tol: number): P2[] {
  const ks: number[] = [];
  for (const [l, e] of [[us, 0], [vs, 1]] as const) for (const v of l) if ((v - a[e]) * (v - b[e]) < -1e-12) ks.push((v - a[e]) / (b[e] - a[e]));
  ks.sort((p, q) => p - q);
  const em = (k: number): P2 => [misturar(a[0], b[0], k), misturar(a[1], b[1], k)];
  const P = (k: number) => mapa.p(...em(k));
  const r: P2[] = [];
  const partir = (k0: number, k1: number, l: number[]) => {
    const [p0, p1] = [P(k0), P(k1)];
    let pior = tol;
    let onde = -1;
    l.forEach((k, i) => {
      const [q, c] = [P(k), misturar3(p0, p1, (k - k0) / (k1 - k0))];
      const d = Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]);
      if (d > pior) [pior, onde] = [d, i];
    });
    if (onde < 0) return;
    partir(k0, l[onde]!, l.slice(0, onde));
    r.push(em(l[onde]!));
    partir(l[onde]!, k1, l.slice(onde + 1));
  };
  partir(0, 1, ks);
  return r;
}
/** Linha aberta com os pontos que faltam para ela seguir a chapa. */
export const colar = (mapa: Mapa, l: readonly P2[], tol = 0.0006): P2[] => l.flatMap((q, i) => (i + 1 < l.length ? [q, ...quebrar(mapa, q, l[i + 1]!, S_LINHAS, T_LINHAS, tol)] : [q]));

/** Índices dos pontos que bastam para o contorno fechado, com erro de até `tol` metros. */
function essenciais(mapa: Mapa, c: readonly P2[], tol: number, presos: (i: number) => boolean = () => false): number[] {
  const p = c.map((q) => mapa.p(...q));
  const n = p.length;
  const longe = (i: number, a: P3, b: P3) => {
    const q = p[i]!;
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    const k = l < 1e-12 ? 0 : Math.min(1, Math.max(0, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / l));
    return Math.hypot(q[0] - a[0] - d[0] * k, q[1] - a[1] - d[1] * k, q[2] - a[2] - d[2] * k);
  };
  const r: number[] = [];
  const partir = (i0: number, i1: number) => {
    let pior = tol;
    let onde = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = longe(i, p[i0]!, p[i1 % n]!) + (presos(i) ? 1 : 0);
      if (d > pior) [pior, onde] = [d, i];
    }
    if (onde < 0) return;
    partir(i0, onde);
    r.push(onde);
    partir(onde, i1);
  };
  let meio = 1;
  for (let i = 1; i < n; i++) if (longe(i, p[0]!, p[0]!) > longe(meio, p[0]!, p[0]!)) meio = i;
  r.push(0);
  partir(0, meio);
  r.push(meio);
  partir(meio, n);
  return r;
}
/** Contorno do carro parado: só os pontos que fazem falta. No dirigido passa inteiro. */
export const ralo = (m: Malha, mapa: Mapa, c: readonly P2[], tol = 0.0035): P2[] => (m.leve ? essenciais(mapa, c, tol).map((i) => c[i]!) : [...c]);

function chapa(m: Malha, mapa: Mapa, bruto: readonly P2[], us: number[], vs: number[], fixo?: AoLongo, furos?: P2[][]) {
  const contorno: P2[] = [];
  const parados: boolean[] = [];
  const n = bruto.length;
  const f = (i: number) => fixo?.(bruto[i % n]!, bruto[(i + 1) % n]!, i % n) ?? false;
  const usados = m.leve ? essenciais(mapa, bruto, 0.003, (i) => f(i) !== f(i + n - 1)) : bruto.map((_, i) => i);
  usados.forEach((i, j) => {
    const q = bruto[i]!;
    for (const p of [q, ...quebrar(mapa, q, bruto[usados[(j + 1) % usados.length]!]!, us, vs, m.leve ? 0.008 : 0.0006)]) {
      contorno.push(p);
      parados.push(f(i));
    }
  });
  const parado: AoLongo = (_a, _b, i) => parados[i] ?? false;
  m.painel(mapa, deslocar(contorno, -RECUO, parado), { us, vs, parado, borda: m.leve ? [DOBRA[0]!, DOBRA[2]!] : DOBRA, furos: furos?.map((f) => deslocar(f, 0.0024)) });
}

/** Raio em que a chapa pintada para, já embaixo da moldura preta. */
const SOB = 0.014;
type Aro = { mapa: Mapa; achar: typeof lado; eixo: number; y0: number };
const ARO_D: Aro = { mapa: corpo, achar: lado, eixo: EIXO_D, y0: ARCO.d.y0 };
const ARO_T: Aro = { mapa: corpo, achar: lado, eixo: EIXO_T, y0: ARCO.t.y0 };
export const arcoD = (de: number, ate: number, n: number, r: number = ARCO.d.fora - SOB) => linhaArco(ARO_D, r, de, ate, n);
export const arcoT = (de: number, ate: number, n: number, r: number = ARCO.t.fora - SOB) => linhaArco(ARO_T, r, de, ate, n);
/** Ângulos dos arcos (0 para a frente, 90 para cima) em que as chapas se encontram. */
const G = { choqueD: 46, soleiraD: 183.3, baixoD: 192.8, frenteD: -16, choqueT: 138.5, soleiraT: -10.5, fundoT: 184.5 };

/** Altura nominal no meio da frente e no meio da traseira. */
export const tf = (y: number) => tDeY(y, N0);
export const tt = (y: number) => tDeY(y, -1.72);

const L = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));
const F = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
const R = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deTras(x!, y!));
/** Cantos com raio, a partir de pontos já em (s, t). */
const r = (p: P2, raio: number) => [p[0], p[1], raio];

const suavizar = (pts: P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, n).map((q) => l.p(q));
};

// ------------------------------------------------------------ farol

export const Y_CAPO = 0.803;
const X_GRADE = 0.412;
export const FAROL = {
  /** De dentro para fora, em (x, y). */
  baixo: suavizar([[X_GRADE, 0.7], [0.48, 0.69], [0.56, 0.677], [0.62, 0.668]], 5),
  /** Dá a volta por baixo e sobe por trás, em (z, y). */
  lado: suavizar([[1.885, 0.667], [1.835, 0.683], [1.775, 0.722], [1.705, 0.788], [Z_PONTA_FAROL, yEmendaCapo.em(Z_PONTA_FAROL)]], 9).slice(0, -1),
  cima: suavizar([[X_CAPO, yEmendaCapo.em(Z_PONTA_FAROL)], [0.68, 0.8345], [0.6, 0.8195], [0.5, 0.8085], [X_GRADE + 0.006, Y_CAPO + 0.001]], 9).slice(1),
};

// ------------------------------------------------------------ linhas da lateral

/** Corte da frente e de baixo da porta. */
const Y_SOLEIRA = (z: number) => 0.336 + (0.933 - z) * 0.0515;
const CORTE_FRENTE: P2[] = [[0.937, 0.342], [0.954, 0.42], [0.968, 0.561], [0.971, 0.73], [0.957, 0.842], [0.931, 0.94]];
/** Moldura da porta em volta do vidro: sobe pela coluna e corre por baixo do teto. */
const CORTE_CIMA: P2[] = [[0.905, 1.018], [0.816, 1.133], [0.702, 1.224], [0.61, 1.283], [0.516, 1.333], [0.43, 1.371], [0.345, 1.398], [0.13, 1.427], [-0.02, 1.435], [-0.15, 1.438]];
const CORTE_TRAS: P2[] = [[-0.241, 1.054], [-0.27, 0.985], [-0.285, 0.91], [-0.29, 0.772], [-0.284, 0.62], [-0.27, 0.51]];
/** Fim da cabine: o vão entre a coluna e a barra, e depois a borda da caçamba. */
export const BORDA_VAO: P2[] = [[-0.945, 1.41], [-0.97, 1.332], [-1.0, 1.256], [-1.03, 1.19]];
export const yBorda = (z: number) => misturar(1.132, 1.157, suave((-1.12 - z) / 0.95));
/** Frente do pé da coluna: sobe em diagonal, colada na ponta de trás do capô. */
const PE_COLUNA = () => [lado(1.187, yEmendaCapo.em(1.187)), ...[0.727, 0.716, 0.703, 0.69].map((x) => { const z = zFundoCapo.em(x); return lado(z, alturaCapo(x, z)); })];
const LANT = { z: -2.012, y0: 0.798, y1: 1.056 };
/** Borda de cima da lateral, da coluna até a tampa. */
export const bordaCima = (n: number, m: number): P2[] => [...faixa(-1.3, -2.0, n).map((z) => lado(z, yBorda(z))), ...faixa(S_TAMPA - 0.42, S_TAMPA, m).map((s): P2 => [s, tt(1.158)])];

/** Contorno do vidro fixo de trás, por fora da serigrafia. */
const vigiaFora = () =>
  macio(
    [r(lado(-0.2485, baseVidro.em(-0.2485) + 0.002), 0.006), ...L(faixa(-0.36, -0.66, 3).map((z) => [z, baseVidro.em(z)])), r(lado(-0.775, 1.106), 0.05), r(lado(-0.802, 1.19), 0.03), r(lado(-0.768, 1.33), 0.05), r(lado(-0.728, 1.391), 0.045), ...L(faixa(-0.62, -0.36, 2).map((z) => [z, arcoVidro.em(z)])), r(lado(-0.2485, 1.4005), 0.006)],
    4,
  );

function contornos() {
  const c0 = (y: number): P2 => [0, tf(y)];
  const c1 = (y: number): P2 => [S_FIM, tt(y)];
  const q1 = (y: number): P2 => [S_TAMPA, tt(y)];
  const emendaCapo = faixa(1.187, Z_PONTA_FAROL, 5).map((z) => lado(z, yEmendaCapo.em(z)));
  const pontaFarol = lado(Z_PONTA_FAROL, yEmendaCapo.em(Z_PONTA_FAROL));
  const farol: P2[] = [...F(FAROL.baixo), ...L(FAROL.lado), pontaFarol, ...F(FAROL.cima)];
  /** Emenda do para-lama com o para-choque: do farol até a moldura do arco. */
  const emendaChoque = L([[1.768, 0.705], [1.72, 0.686]]);

  const quinaBaixo = macio([lado(0.2, Y_SOLEIRA(0.2)), r(lado(-0.262, Y_SOLEIRA(-0.262)), 0.075), lado(-0.27, 0.51)]).slice(1, -1);
  const baixoPorta = faixa(0.93, 0.05, 5).map((z) => lado(z, Y_SOLEIRA(z)));
  const quinaCima = macio([lado(-0.1, 1.437), r(lado(-0.234, 1.438), 0.03), lado(-0.24, 1.3)]).slice(1, -1);
  const vigia = vigiaFora();

  const paralama = contornar(
    { fixo: arcoD(G.choqueD, G.soleiraD, 16) },
    [...L(CORTE_FRENTE), ...L([[1.05, 0.9395]]), ...emendaCapo, ...L([...FAROL.lado].reverse().slice(0, -3)), ...emendaChoque],
  );
  // a porta é um C: a coluna do meio e o vidro ficam de fora
  const porta = contornar(
    [...baixoPorta, ...quinaBaixo, ...L([...CORTE_TRAS].reverse())],
    faixa(-0.2, 0.84, 8).map((z) => lado(z, baseVidro.em(z) - 0.0005)),
    [lado(0.892, 0.957), ...faixa(0.82, -0.12, 12).map((z) => lado(z, arcoVidro.em(z))), lado(-0.234, 1.4005)],
    [...[...quinaCima].reverse(), ...L([...CORTE_CIMA].reverse()), ...L([...CORTE_FRENTE].reverse())],
  );
  const lanterna = macio([r(q1(LANT.y0 - 0.002), 0.006), lado(-2.12, LANT.y0 + 0.002), r(lado(LANT.z - 0.018, LANT.y0 + 0.004), 0.03), r(lado(LANT.z, 0.86), 0.05), r(lado(LANT.z, 1.0), 0.03), r(lado(LANT.z - 0.006, LANT.y1 - 0.002), 0.018), lado(-2.12, LANT.y1 + 0.002), r(q1(LANT.y1 + 0.004), 0.006)], 4);
  const topoChoqueT = [arcoT(G.choqueT, G.choqueT, 1)[0]!, ...L([[-1.8, 0.7], [-1.95, 0.7095], [-2.08, 0.718]]), q1(0.7275)];
  const descida = [lado(Z_FIM_CALHA, calha.em(Z_FIM_CALHA)), ...L(BORDA_VAO), ...macio([lado(-1.03, 1.19), r(lado(-1.068, 1.132), 0.045), lado(-1.17, yBorda(-1.17))]).slice(1)];
  const lateral = contornar(
    { fixo: arcoD(G.baixoD, G.soleiraD, 3) },
    [...baixoPorta, ...quinaBaixo, ...L([...CORTE_TRAS].reverse()), lado(-0.2455, 1.053), ...vigia, lado(-0.2455, 1.41), ...[...quinaCima].reverse(), ...L([...CORTE_CIMA].reverse()), lado(0.931, 0.94), lado(1.05, 0.9395), lado(1.187, yEmendaCapo.em(1.187))],
    PE_COLUNA(),
    { fixo: [Z_COLA_BASE, ...faixa(1.06, Z_FIM_CALHA, 20)].map((z) => lado(z, calha.em(z))) },
    { fixo: [...descida, ...bordaCima(5, 4)] },
    [q1(1.158), q1(LANT.y1 + 0.004), ...[...lanterna].reverse().slice(1, -1), q1(LANT.y0 - 0.002)],
    [q1(LANT.y0 - 0.002), ...[...topoChoqueT].reverse()],
    { fixo: arcoT(G.choqueT, G.soleiraT, 16) },
    L([[-0.7, 0.319], [0, 0.297], [0.7, 0.276]]),
  );

  const boca = contornoBoca();
  const choqueD = contornar(
    [c0(0.302), ...F([[0.16, 0.302], [0.32, 0.301], [0.46, 0.297], [0.57, 0.288], [0.65, 0.274]]), lado(1.86, 0.256)],
    { fixo: arcoD(G.frenteD, G.choqueD, 7) },
    [...[...emendaChoque].reverse(), ...L([...FAROL.lado].slice(0, 3).reverse()), ...F([...FAROL.baixo].reverse().slice(0, -2))],
    baixoGrade(),
    { fixo: [c0(0.606), c0(0.527)] },
    boca,
    { fixo: [c0(0.336), c0(0.302)] },
  );
  const choqueT = contornar(
    { fixo: arcoT(G.fundoT, G.choqueT, 6) },
    [...topoChoqueT.slice(1), ...macio([q1(0.7275), r(deTras(0.5, 0.7165), 0.03), deTras(0.4, 0.716)]).slice(1), c1(0.716)],
    { fixo: [c1(0.716), c1(0.43)] },
    [c1(0.43), ...R([[0.2, 0.43], [0.4, 0.43], [0.55, 0.425], [0.66, 0.415]]), lado(-2.08, 0.402), lado(-1.92, 0.382)],
  );
  const tampa = contornar(
    { fixo: [c1(0.72), c1(1.158)] },
    [c1(1.158), ...faixa(S_FIM - 0.15, S_TAMPA, 3).map((s): P2 => [s, tt(1.158)]), q1(1.0), q1(0.86), q1(0.732), ...macio([q1(0.732), r(deTras(0.5, 0.7205), 0.03), deTras(0.4, 0.72)]).slice(1)],
  );
  return { farol, paralama, porta, lateral, lanterna, choqueD, choqueT, tampa, vigia, topoChoqueT };
}

/** Beirada de baixo da grade, de fora para o centro: passa por baixo do farol. */
function baixoGrade(): P2[] {
  return [deFrente(0.53, 0.6815), ...macio([deFrente(0.53, 0.6815), r(deFrente(0.41, 0.617), 0.05), deFrente(0.25, 0.609)]).slice(1), deFrente(0.12, 0.6065), [0, tf(0.606)]];
}

/** Boca do para-choque: larga embaixo, com os cantos de cima cortados. */
export function contornoBoca(): P2[] {
  return macio([[0, tf(0.527)], deFrente(0.2, 0.527), r(deFrente(0.395, 0.525), 0.05), r(deFrente(0.535, 0.44), 0.03), r(deFrente(0.545, 0.366), 0.018), r(deFrente(0.4, 0.348), 0.05), deFrente(0.2, 0.337), [0, tf(0.336)]]);
}

/** Moldura do farol de neblina: cunha que aponta para dentro e desce na quina. */
export const contornoNeblina = (): P2[] =>
  macio([r(deFrente(0.548, 0.572), 0.012), r(deFrente(0.628, 0.488), 0.03), r(deFrente(0.632, 0.37), 0.02), r(deFrente(0.66, 0.338), 0.02), r(lado(1.888, 0.345), 0.022), r(lado(1.872, 0.45), 0.05), r(lado(1.89, 0.585), 0.035), r(deFrente(0.655, 0.603), 0.03)], 3);

/** Fundo da grade de cima, inteiro, por dentro do capô, dos faróis e do para-choque. */
export const contornoGrade = (): P2[] => [
  [0, tf(0.606)], deFrente(0.12, 0.6065), ...macio([deFrente(0.25, 0.609), r(deFrente(0.41, 0.617), 0.05), deFrente(0.53, 0.6815)]).slice(0), ...F([...FAROL.baixo].reverse().slice(3)), deFrente(X_GRADE, 0.75), deFrente(X_GRADE + 0.004, Y_CAPO), ...F([[0.28, Y_CAPO], [0.14, Y_CAPO]]), [0, tf(Y_CAPO)],
];

function vidrosLaterais() {
  // abaixo do arco, com a folga medida na perpendicular
  const sob = (z: number, folga: number) => {
    const inc = (arcoVidro.em(z + 0.01) - arcoVidro.em(z - 0.01)) / 0.02;
    return arcoVidro.em(z) - folga * Math.hypot(1, inc);
  };
  const b = 0.017;
  const frente = macio([
    lado(0.3, baseVidro.em(0.3) + b), r(lado(-0.143, baseVidro.em(-0.143) + b), 0.008), r(lado(-0.15, sob(-0.15, 0.019)), 0.012),
    ...faixa(-0.02, 0.72, 9).map((z) => lado(z, sob(z, 0.021))), r(lado(0.792, sob(0.792, 0.024)), 0.01), r(lado(0.792, baseVidro.em(0.792) + b), 0.01),
  ]);
  const tras = macio([
    lado(-0.45, baseVidro.em(-0.45) + 0.022), ...L([[-0.6, baseVidro.em(-0.6) + 0.024]]), r(lado(-0.752, 1.137), 0.045), r(lado(-0.768, 1.23), 0.03), r(lado(-0.728, 1.374), 0.04), lado(-0.5, 1.381), r(lado(-0.312, 1.382), 0.028), r(lado(-0.318, baseVidro.em(-0.318) + 0.022), 0.028),
  ]);
  return { frente, tras };
}

let memo: (ReturnType<typeof contornos> & { vidros: ReturnType<typeof vidrosLaterais> }) | null = null;
export const contorno = () => (memo ??= { ...contornos(), vidros: vidrosLaterais() });

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.6)[0];
export const S_LINHAS = linhas(
  faixa(0, deFrente(0.42, 0.6)[0], 4),
  faixa(deFrente(0.42, 0.6)[0], sZ(1.86), 8),
  faixa(sZ(1.86), sZ(0.98), 6),
  faixa(sZ(0.98), sZ(-0.9), 5),
  faixa(sZ(-0.9), sZ(-1.72), 3),
  faixa(sZ(-1.72), S_TAMPA, 10),
  faixa(S_TAMPA, S_FIM, 3),
);
export const T_LINHAS = [0.27, 0.34, 0.47, 0.58, 0.71, 0.838, VINCO - 0.011, VINCO - 0.001, VINCO + 0.006, 0.97, CINTURA - 0.016, CINTURA, CINTURA + 0.016, 1.15, 1.25, 1.35];

const degrau = (x: number, l: number) => suave(x / l + 0.5);

/** Para-choque da frente: borda saltada em volta da boca e lábio embaixo. */
const relevoD = (_s: number, _t: number, p: P3) => {
  const x = Math.abs(p[0]);
  // a prateleira acima da boca salta um pouco e morre nos cantos
  return 0.006 * degrau(p[1] - 0.535, 0.012) * degrau(0.596 - p[1], 0.02) * degrau(0.5 - x, 0.12);
};
export const choqueD = corpoCom(relevoD);

/** Altura da beirada de cima do rebaixo da placa, atrás. */
const yRebaixo = (x: number) => 0.586 - 0.092 * suave((x - 0.36) / 0.21);
const relevoT = (_s: number, _t: number, p: P3) => {
  const x = Math.abs(p[0]);
  let h = 0.007 * suave((-1.62 - p[2]) / 0.1);
  // dobra em pé na quina: dali para trás a peça salta
  h += 0.009 * degrau(-2.115 - p[2], 0.014) * degrau(0.69 - p[1], 0.03) * suave((x - 0.5) / 0.2);
  if (p[2] > -2.0) return h + 0.006 * degrau(0.655 - p[1], 0.01) * suave((-1.7 - p[2]) / 0.12);
  h += 0.006 * degrau(0.655 - p[1], 0.01);
  return h - 0.036 * degrau(yRebaixo(x) - p[1], 0.024) * degrau(0.6 - x, 0.05);
};
export const choqueT = corpoCom(relevoT);

/** Tampa da caçamba: aba de cima saltada e uma dobra embaixo. */
export const chapaTampa = corpoCom((_s, _t, p) => 0.007 * degrau(p[1] - 1.062, 0.012) - 0.009 * suave((0.79 - p[1]) / 0.035) + 0.0045 * suave((p[1] - 0.778) / 0.012) * suave((0.84 - p[1]) / 0.05));

const LADOS = [0, 0.2, 0.4, 0.58, 0.73, 0.85, 0.94, 1];

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno();
  m.tinta(0);
  vidro.corVertice(0.01, 0.014, 0.014, 0.38);
  const inteira = (k: { c: P2[]; fixo: AoLongo }, mapa: Mapa = corpo, vs = T_LINHAS, us = S_LINHAS, furos?: P2[][]) => chapa(m, mapa, k.c, us, vs, k.fixo, furos);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.porta);
    inteira(c.lateral);
    inteira(c.choqueD, choqueD, linhas(faixa(0.32, 0.5, 3), [0.528, 0.534, 0.541, 0.56, 0.586, 0.596, 0.606, 0.64, 0.68].map(tf)), S_LINHAS, m.leve ? undefined : [contornoNeblina()]);
    inteira(c.tampa, chapaTampa, m.leve ? [0.772, 0.772, 0.8, 0.8, 1.056, 1.056, 1.068, 1.068, 1.135].map(tt) : [0.755, 0.772, 0.782, 0.8, 0.84, 0.9, 0.98, 1.03, 1.056, 1.062, 1.068, 1.1, 1.135].map(tt));
    construirCapo(m);
    construirTeto(m);
    canaleta(paleta);
    vidroPorta(p);
    vidroVigia(p);
    molduras(paleta);
    faixaTampa(paleta);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  vidroCom(p, parabrisa, ralo(m, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)]), linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 6), { largura: 0.02, prof: 0.004 });
}

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
export const vaoParabrisa: P2[] = macio([[0, 0.01], [0.5, 0.01], [0.988, 0.01, 0.03], [0.988, 0.5], [0.988, 0.988, 0.03], [0.5, 0.988], [0, 0.988]], 4).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ capô

const Z_CAPO = [1.22, 1.38, 1.54, 1.68, 1.8, 1.89, 1.96, 2.005, 2.035];

function construirCapo(m: Malha) {
  // a nervura anda na diagonal: a coordenada lateral relativa a ela mantém a linha limpa
  const k = 0.3;
  const relativo: Mapa = {
    sinal: -1,
    p(a, z) {
      // perto da nervura acompanha a diagonal, na borda volta a ser x puro
      const x = a <= k ? (a * xVinco(z)) / k : xVinco(z) + ((a - k) * (X_CAPO + 0.05 - xVinco(z))) / (X_CAPO + 0.05 - k);
      return [x, alturaCapo(x, z), z];
    },
  };
  const aDe = (x: number, z: number): P2 => {
    const v = xVinco(z);
    return [x <= v ? (x * k) / v : k + ((x - v) * (X_CAPO + 0.05 - k)) / (X_CAPO + 0.05 - v), z];
  };
  const frente = [0, 0.1, 0.2, 0.3, 0.36, X_GRADE].map((x): P2 => aDe(x, zCapo(x, Y_CAPO)));
  const sobreFarol = [...FAROL.cima].reverse().map(([x, y]) => aDe(x, zCapo(x, y)));
  const beira = faixa(Z_PONTA_FAROL, 1.187, 6).map((z) => aDe(X_CAPO, z));
  const tras = [0.727, 0.716, 0.703, 0.68, 0.64, 0.55, 0.4, 0.2, 0].map((x) => aDe(x, zFundoCapo.em(x)));
  const { c, fixo } = contornar([...frente, ...sobreFarol, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] });
  chapa(m, relativo, c, [0.13, 0.25, 0.28, 0.3, 0.32, 0.42, 0.55, 0.63, 0.69, 0.735], Z_CAPO, fixo);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const X = X_CAPO + 0.004;
  m.grade(
    linhas(faixa(0, X, 7), [0.6, 0.69]).map((x): P3[] => {
      const a = x / X;
      const w = parabrisa.p(a, 0.012);
      const w0 = parabrisa.p(a, -0.02);
      const zc = Math.max(zFundoCapo.em(x), w0[2] + 0.02);
      const yc = alturaCapo(x, zc);
      // na ponta a peça encolhe para não furar o para-lama
      return ([[yc - 0.03, zc + 0.012], [yc - 0.009, zc + 0.002], [yc - 0.012, zc - 0.012], [misturar(yc, w0[1], 0.6) - 0.012, misturar(zc, w0[2], 0.6)], [w[1] + 0.001, w[2] + 0.001]] as P2[]).map(([y, z]): P3 => [Math.min(x, noLado(z, y)[0] - 0.008), y, z]);
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
  if (m.leve) return;
  m.tinta(T.vazio, 0.2);
  for (let i = 0; i < 9; i++) {
    const x = 0.06 + i * 0.06;
    const w0 = parabrisa.p(x / X, -0.02);
    const zc = zFundoCapo.em(x);
    m.retangulo([x, misturar(alturaCapo(x, zc), w0[1], 0.35) - 0.0085, misturar(zc, w0[2], 0.4)], 0.036, 0.016, [-Math.PI / 2 + 0.12, 0, 0]);
  }
}

// ------------------------------------------------------------ teto

function construirTeto(m: Malha) {
  const ws = [0, 0.03, 0.08, 0.2, 0.36, 0.54, 0.74, 1];
  const as = LADOS;
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
}

/** Borracha que corre do pé do para-brisa até o fim da cabine, entre a lateral e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE + 0.004, Z_COLA_TOPO, m.leve ? 4 : 8), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_CALHA, m.leve ? 3 : 7)];
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha.em(z));
      const n = normalDe(corpo, ...lado(z, calha.em(z)));
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraParabrisa(raiz((v) => z - beiraParabrisa(v)[2], -0.05, 1)) : beiraTeto(z);
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      return m.leve ? [d(-0.05, -0.006), d(-0.05, 0.001), d(1.12, 0.0016), d(1.2, -0.006)] : [d(-0.05, -0.006), d(-0.05, 0.0016), d(0.5, 0.0002), d(1.12, 0.0018), d(1.2, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50 },
  );
}

// ------------------------------------------------------------ vidros laterais

function vidroPorta(p: Pecas) {
  const m = p.paleta;
  const v = ralo(m, corpo, contorno().vidros.frente);
  // moldura preta: triângulo do espelho na frente, coluna do meio atrás
  const fora = [
    lado(0.89, 0.9585), ...faixa(0.82, -0.12, 11).map((z) => lado(z, arcoVidro.em(z))), lado(-0.2385, 1.4), lado(-0.2425, 1.056),
    ...faixa(-0.14, 0.82, 4).map((z) => lado(z, baseVidro.em(z))),
  ];
  m.tinta(T.plastico);
  m.painel(corpo, deslocar(ralo(m, corpo, fora), -0.0008), { us: S_LINHAS, vs: faixa(1.05, 1.35, 3), prof: 0.0012, furos: [v], borda: m.leve ? undefined : [[0, 0], [0.0012, 0.008]] });
  vidroCom(p, corpo, v, S_LINHAS, faixa(1.05, 1.35, 3), { largura: 0.007, prof: 0.0055 });
  if (m.leve) return;
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.86, -0.143, 12).map((z) => lado(z, baseVidro.em(z) + 0.007)), 0.013, 0.0014);
  // emenda da coluna com o quadro do vidro
  m.tinta(T.vazio, 0.05);
  risco(m, corpo, [lado(-0.1525, 1.062), lado(-0.156, 1.23), lado(-0.158, 1.384)], 0.003, -0.0004);
}

function vidroVigia(p: Pecas) {
  const m = p.paleta;
  const c = contorno();
  const v = ralo(m, corpo, c.vidros.tras);
  m.tinta(T.pretoBrilho);
  m.painel(corpo, deslocar(ralo(m, corpo, c.vigia), -0.0022), { us: S_LINHAS, vs: faixa(1.05, 1.35, 3), prof: 0.0006, furos: [v], borda: m.leve ? undefined : [[0, 0], [0.0014, 0.008]] });
  p.vidro.painel(corpo, v, { us: S_LINHAS, vs: faixa(1.05, 1.35, 3), prof: 0.0008 });
}

// ------------------------------------------------------------ molduras de plástico preto

/** Plástico cinza das molduras e do para-choque de trás, mais claro que o preto dos trilhos e da caçamba. */
export const MOLDURA = T.painelMedio;
/** Beirada de peça de plástico encaixada por cima da chapa. */
const SALTO: P2[] = [[-0.0035, 0], [-0.0004, 0.002], [0.0002, 0.013]];

/** Moldura do arco: aba larga que salta da chapa e vira para dentro da caixa de roda. */
function molduraArco(m: Malha, a: Aro, medida: { y0: number; raio: number; fora: number }, de: number, ate: number) {
  const n = m.leve ? 14 : 24;
  const l = medida.fora - medida.raio;
  // [fração da largura a partir de dentro, salto]
  const perfil: P2[] = m.leve ? [[1, -0.002], [0.7, 0.018], [0.03, 0.0205]] : [[1.01, -0.004], [1.0, 0.006], [0.74, 0.0135], [0.67, 0.0188], [0.06, 0.0205], [0.015, 0.017]];
  const linhasP = perfil.map(([k, h]) => linhaArco(a, medida.raio + l * k, de, ate, n).map(([s, t]) => fundo(a.mapa, s, t, -h)));
  const borda = linhasP[linhasP.length - 1]!;
  const vira = (dx: number, dr: number) =>
    borda.map((p): P3 => {
      const d = Math.hypot(p[2] - a.eixo, p[1] - a.y0);
      return [p[0] - dx, p[1] + ((p[1] - a.y0) / d) * dr, p[2] + ((p[2] - a.eixo) / d) * dr];
    });
  if (!m.leve) linhasP.push(vira(0.005, -0.004));
  linhasP.push(vira(0.045, -0.001));
  const k = linhasP.length;
  m.tinta(MOLDURA);
  m.grade(linhasP, { fora: [1, 0, 0], limiar: 26, ao: (i) => (i === k - 1 ? 0.12 : i === k - 2 ? 0.6 : i === 0 ? 0.5 : 1) });
  // fecha as duas pontas de baixo
  for (const j of [0, n]) {
    const pts = linhasP.map((q) => q[j]!);
    const dentro = pts.map((q): P3 => [q[0] - 0.03, q[1], q[2]]);
    m.grade([pts, dentro], { fora: [0, -1, 0], limiar: 80 });
  }
}

function molduras(m: Malha) {
  molduraArco(m, ARO_D, ARCO.d, -16.5, 193);
  molduraArco(m, ARO_T, ARCO.t, -11, 184.5);
  const c = contorno();
  m.tinta(MOLDURA);
  const yCima = (z: number) => 0.5195 + (0.76 - z) * 0.0845;
  const yBaixo = (z: number) => 0.3805 + (0.76 - z) * 0.0535;
  // na porta: ponta redonda na frente, faixa chanfrada em cima
  const porta = macio([lado(0.2, yBaixo(0.2)), r(lado(0.842, yBaixo(0.842)), 0.03), r(lado(0.862, 0.425), 0.05), r(lado(0.79, yCima(0.79) + 0.002), 0.12), lado(0.5, yCima(0.5)), lado(0.1, yCima(0.1)), lado(-0.2855, yCima(-0.2855)), lado(-0.262, yBaixo(-0.262))], 5);
  const borda = m.leve ? [SALTO[0]!, SALTO[2]!] : SALTO;
  m.painel(corpo, ralo(m, corpo, porta), { us: S_LINHAS, vs: [0.45, 0.55], prof: -0.008, borda });
  const chanfro = macio([lado(0.2, yBaixo(0.2) + 0.012), r(lado(0.83, yBaixo(0.83) + 0.012), 0.025), r(lado(0.843, 0.425), 0.04), r(lado(0.772, yCima(0.77) - 0.028), 0.1), lado(0.5, yCima(0.5) - 0.034), lado(0.1, yCima(0.1) - 0.038), lado(-0.278, yCima(-0.278) - 0.04), lado(-0.262, yBaixo(-0.262) + 0.012)], 5);
  if (!m.leve) m.painel(corpo, chanfro, { us: S_LINHAS, vs: [0.45, 0.55], prof: -0.0125, borda: [[0, 0], [0.004, 0.0015], [0.006, 0.0055]] });
  // atrás da porta: desce até a soleira antes da roda
  const traseira = macio([lado(-0.268, yBaixo(-0.268)), lado(-0.293, yCima(-0.293)), lado(-0.6, yCima(-0.6) - 0.002), lado(-0.8, 0.632), lado(-0.965, 0.634), lado(-0.95, 0.326), r(lado(-0.79, 0.333), 0.03), r(lado(-0.62, 0.436), 0.08), lado(-0.45, 0.442)], 5);
  m.painel(corpo, ralo(m, corpo, traseira), { us: S_LINHAS, vs: [0.38, 0.45, 0.55], prof: -0.008, borda });
  const chanfroT = macio([lado(-0.274, yBaixo(-0.274) + 0.012), lado(-0.2905, yCima(-0.2905) - 0.04), lado(-0.6, yCima(-0.6) - 0.042), lado(-0.965, 0.592), lado(-0.95, 0.34), r(lado(-0.785, 0.347), 0.03), r(lado(-0.615, 0.45), 0.08), lado(-0.45, 0.455)], 5);
  if (!m.leve) m.painel(corpo, chanfroT, { us: S_LINHAS, vs: [0.38, 0.45, 0.55], prof: -0.0125, borda: [[0, 0], [0.004, 0.0015], [0.006, 0.0055]] });
  // para-choque de trás inteiro de plástico
  const vT = linhas([0.42, 0.47, 0.51, 0.55, 0.575, 0.597, 0.649, 0.661, 0.69, 0.704].map(tt));
  chapa(m, choqueT, c.choqueT.c, linhas(S_LINHAS, faixa(S_TAMPA, S_FIM, 6), m.leve ? [] : [-2.107, -2.123].map((z) => lado(z, 0.56)[0])), vT, c.choqueT.fixo);
  if (!m.leve) {
    // emenda entre o canto e o miolo
    m.tinta(T.vazio, 0.05);
    risco(m, choqueT, faixa(0.722, 0.43, 6).map((y): P2 => [S_TAMPA, tt(y)]), 0.003, 0.0004);
  }
}

/** Faixa preta fosca que liga as lanternas pela tampa: mais alta nas pontas. */
function faixaTampa(m: Malha) {
  m.tinta(T.plasticoGasto);
  const centro = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;
  const faixaP = macio([[S_FIM, tt(1.017)], [S_TAMPA + 0.006, tt(1.017)], [S_TAMPA + 0.006, tt(0.9)], r([S_TAMPA + 0.09, tt(0.932)], 0.05), [S_FIM, tt(0.934)]]);
  m.painel(chapaTampa, ralo(m, chapaTampa, faixaP), { us: S_LINHAS, vs: [tt(0.98)], prof: -0.0009, parado: centro, borda: [[0, 0], [0.0004, 0.0012]] });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const c = contorno();
  const us = S_LINHAS;
  const vs = [0.35, 0.58, 0.8, VINCO, 0.97];
  const zs = (de: number, ate: number, y: (z: number) => number, n: number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  const tira = (l: P2[], w: number, prof = 0.0135) => {
    const o = l.map((q, i): P2 => {
      const a = l[Math.max(0, i - 1)]!;
      const b = l[Math.min(l.length - 1, i + 1)]!;
      const k = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(-(b[1] - a[1]) / k) * w, ((b[0] - a[0]) / k) * w];
    });
    m.grade(l.map((q, i) => [1, -1].map((k) => fundo(corpo, q[0] + o[i]![0] * k, q[1] + o[i]![1] * k, prof))), { fora: normalDe(corpo, ...l[l.length >> 1]!), limiar: 90 });
  };
  // portas, soleira e coluna: uma chapa escura só
  m.painel(corpo, [lado(1.02, 0.31), lado(1.02, 0.93), ...zs(0.86, -0.7, (z) => baseVidro.em(z) - 0.004, 6), lado(-0.7, 0.36), lado(0, 0.33)], { us, vs, prof: m.leve ? 0.028 : 0.0145 });
  if (m.leve) return;
  tira([...L(CORTE_CIMA), lado(-0.234, 1.43), lado(-0.244, 1.3), lado(-0.244, 1.05)], 0.012);
  // pé da coluna, capô, farol e para-choque
  tira(L([[0.93, 0.94], [1.05, 0.9395], [1.187, yEmendaCapo.em(1.187)]]), 0.012);
  tira(faixa(1.15, 1.6, 5).map((z) => lado(z, yEmendaCapo.em(z) - 0.012)), 0.018);
  tira(L([[1.80, 0.70], [1.72, 0.686], [1.62, 0.65]]), 0.016);
  m.painel(capo, [[0, 1.22], ...[0.2, 0.45, 0.66, 0.72].map((x): P2 => [x, zFundoCapo.em(x) - 0.02]), [0.73, 1.3], [0.73, 1.6], [0.7, 1.72], [0.55, 1.88], [0.4, 1.99], [0, 2.045]], { us: faixa(0, 0.7, 4), vs: faixa(1.25, 2, 5), prof: 0.028 });
  // tampa e lanterna
  tira([1.158, 1.05, 0.95, 0.85, 0.75, 0.72].map((y): P2 => [S_TAMPA, tt(y)]), 0.011, 0.012);
  m.painel(corpo, deslocar(c.lanterna, 0.004), { us, vs: [], prof: 0.013 });
  tira([...c.topoChoqueT, deTras(0.4, 0.712), [S_FIM, tt(0.712)]], 0.014, 0.012);
}

export const xTampa = X_TAMPA;
