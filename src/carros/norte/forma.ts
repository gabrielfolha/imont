/**
 * Forma do Trilha Norte: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única corpo(s, t). `s` anda pela planta: nariz (x = 0), lado esquerdo e
 * traseira (x = 0). `t` é a altura nominal: os vincos da lateral sobem para trás e `yDeT` acompanha.
 * A frente é polar em volta de (0, Z_FRENTE), a lateral é reta e a traseira é uma superelipse que
 * muda de tamanho com a altura.
 */
import { limitar, misturar, normalDe, Perfil, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.318;
export const EIXO_T = -1.318;
export const Y_RODA = 0.347;

// ------------------------------------------------------------ altura nominal

const zMole = (z: number) => (Math.abs(z) < 1.45 ? z : Math.sign(z) * (1.45 + 0.3 * Math.tanh((Math.abs(z) - 1.45) / 0.3)));
const peso = (t: number) => suave((t - 0.5) / 0.45) * (1 - suave((t - 1.17) / 0.33));
const SOBE = 0.052;
/** O vinco de baixo das portas desce nas pontas, junto com o plástico. */
const DESCE = 0.075;
const pesoBaixo = (t: number) => suave((t - 0.2) / 0.27) * (1 - suave((t - 0.5) / 0.2));
export const yDeT = (t: number, z: number) => t - SOBE * z * peso(t) - DESCE * Math.min(1, Math.abs(z) / 0.79) ** 4 * pesoBaixo(t);
export const tDeY = (y: number, z: number) => raiz((t) => yDeT(t, z) - y, y - 0.11, y + 0.11);

// ------------------------------------------------------------ lateral

const BAIXO: [number, number, number][] = [[0.2, -0.135, 0], [0.25, -0.082, 0.02], [0.335, -0.05, 0.02], [0.44, -0.033, 0.012], [0.497, -0.004, 0.014]];
/** Recuo da chapa a cada altura, no meio das portas. */
export const perfilPorta = new Perfil([
  ...BAIXO, [0.772, 0, 0.018], [0.9, -0.0125, 0.09], [1.013, -0.003, 0.013], [1.098, -0.042, 0.018], [1.138, -0.082, 0.014],
  [1.2, -0.106, 0.05], [1.3, -0.15, 0.08], [1.4, -0.188, 0.08], [1.5, -0.226, 0.045], [1.6, -0.285, 0],
]);
/** O mesmo no para-lama da frente, que dobra para dentro no ombro até encontrar o capô. */
const perfilFrente = new Perfil([...BAIXO, [0.772, 0, 0.018], [0.9, -0.005, 0.08], [1.0, -0.012, 0.05], [1.07, -0.034, 0.02], [1.104, -0.112, 0.02], [1.17, -0.27, 0]]);
const xLado = new Curva([[-1.4, 0.889], [-1.2, 0.889], [-0.8, 0.8885], [-0.3, 0.8875], [0.2, 0.8865], [0.7, 0.886], [1.0, 0.8865], [1.2, 0.8868], [1.35, 0.884]]);
const recuo = (t: number, z: number) => {
  const k = suave((z - 0.85) / 0.65);
  let r = perfilPorta.em(t);
  if (k > 0) {
    r = misturar(r, perfilFrente.em(t), k);
    // o pé da coluna acompanha a curva do para-brisa e a ponta do para-choque recolhe embaixo
    if (t > 1.12) r -= 0.05 * suave((z - 0.96) / 0.1) * suave((t - 1.12) / 0.06) * (1 - suave((z - 1.08) / 0.08));
    if (t < 0.48) r -= 0.03 * suave((0.48 - t) / 0.1) * suave((z - 1.5) / 0.25);
  }
  return r;
};

// ------------------------------------------------------------ frente

const Z_FRENTE = 1.2;
const polar = (pts: P2[]) => new Curva(pts.map(([x, z]): P2 => [Math.atan2(x, z - Z_FRENTE), Math.hypot(x, z - Z_FRENTE)]), { de: 0 });
/** Planta no nível do para-choque: [x, z]. */
const plantaChoque = polar([
  [0, 2.212], [0.15, 2.2095], [0.3, 2.199], [0.42, 2.181], [0.5, 2.159], [0.57, 2.124], [0.63, 2.079], [0.69, 2.017], [0.74, 1.951], [0.785, 1.873],
  [0.815, 1.8], [0.838, 1.72], [0.857, 1.625], [0.871, 1.525], [0.88, 1.42], [0.8845, 1.31], [0.8868, 1.2], [0.8865, 1.08], [0.886, 0.98],
]);
/** Planta no nível dos faróis, bem mais recuada nos cantos. */
const plantaFarol = polar([
  [0, 2.15], [0.15, 2.147], [0.3, 2.135], [0.42, 2.112], [0.5, 2.081], [0.56, 2.04], [0.62, 1.985], [0.68, 1.92], [0.73, 1.854], [0.77, 1.786],
  [0.8, 1.716], [0.824, 1.64], [0.845, 1.56], [0.864, 1.46], [0.878, 1.35], [0.8868, 1.2], [0.8865, 1.08], [0.886, 0.98],
]);
/** 0 no para-choque, 1 no alto da grade: a cara do carro cai para trás acima do vinco do farol. */
const deitaFrente = new Perfil([[0.2, 0, 0], [0.806, 0, 0.012], [0.951, 1, 0], [1.2, 2.72, 0]]);
/** Queixo: recuo da frente abaixo do para-choque. */
const queixo = new Perfil([[0.2, -0.3, 0], [0.232, -0.13, 0.014], [0.275, -0.035, 0.03], [0.33, -0.01, 0.02], [0.43, -0.012, 0.03], [0.62, 0, 0.06], [1.2, 0, 0]]);

const MEIO = Math.PI / 2;
/** Ângulo da planta para cada comprimento andado a partir do nariz. */
const [anguloDeS, S_LADO] = (() => {
  const n = 600;
  const pts: P2[] = [[0, 0]];
  let s = 0;
  const em = (a: number): P2 => [plantaChoque.em(a) * Math.sin(a), plantaChoque.em(a) * Math.cos(a)];
  for (let i = 1; i <= n; i++) {
    const [p, q] = [em(((i - 1) / n) * MEIO), em((i / n) * MEIO)];
    s += Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (i % 12 === 0) pts.push([s, (i / n) * MEIO]);
  }
  return [new Curva(pts), s] as const;
})();

function pontoFrente(s: number, t: number, y: number): P2 {
  const a = anguloDeS.em(s);
  const rb = plantaChoque.em(a);
  const zb = Z_FRENTE + rb * Math.cos(a);
  const k = deitaFrente.em(y);
  const r = (k === 0 ? rb : rb + (plantaFarol.em(a) - rb) * k) + misturar(queixo.em(y), recuo(t, zb), suave((1.95 - zb) / 0.42));
  return [r * Math.sin(a), Z_FRENTE + r * Math.cos(a)];
}

// ------------------------------------------------------------ traseira

const Z_CURVA = -1.2;
const S_CURVA = S_LADO + (Z_FRENTE - Z_CURVA);
const EXPOENTE = 3.5;
/** Ângulo da superelipse para cada comprimento andado. A forma sai da conta exata, só o passo vem da tabela. */
const [anguloDoCanto, S_CANTO] = (() => {
  const n = 1500;
  const em = (f: number): P2 => [Math.max(0, Math.cos(f)) ** (2 / EXPOENTE), Math.sin(f) ** (2 / EXPOENTE)];
  const passos = [0];
  for (let i = 1; i <= n; i++) {
    const [p, q] = [em(((i - 1) / n) * MEIO), em((i / n) * MEIO)];
    passos.push(passos[i - 1]! + Math.hypot((p[0] - q[0]) * 0.88, (p[1] - q[1]) * 0.94));
  }
  const total = passos[n]!;
  const achar = (s: number) => {
    let [a, b] = [0, n];
    while (b - a > 1) {
      const k = (a + b) >> 1;
      if (passos[k]! <= s) a = k;
      else b = k;
    }
    return ((a + limitar((s - passos[a]!) / (passos[b]! - passos[a]!))) / n) * MEIO;
  };
  return [achar, total] as const;
})();
const fracaoX = (s: number) => Math.max(0, Math.cos(anguloDoCanto(s))) ** (2 / EXPOENTE);
/** Com um pouco de barriga no meio, que a superelipse deixa reto demais. */
const fracaoZ = (s: number) => {
  const f = Math.sin(anguloDoCanto(s)) ** (2 / EXPOENTE);
  return f - 0.009 * fracaoX(s) ** 2 * suave((f - 0.6) / 0.35);
};
export const S_FIM = S_CURVA + S_CANTO;

/** Perfil do meio da traseira. Em cima: tampa, quebra e vidro. Embaixo: para-choque. */
const caudaAlta = new Perfil([[0.5, -2.126, 0], [0.848, -2.13, 0.012], [0.892, -2.112, 0.02], [1.106, -2.113, 0.018], [1.193, -2.041, 0.02], [1.31, -1.913, 0.1], [1.56, -1.65, 0]]);
const caudaBaixa = new Curva([[0.28, -1.86], [0.31, -1.945], [0.345, -2.03], [0.385, -2.1], [0.425, -2.14], [0.465, -2.158], [0.52, -2.163], [0.6, -2.158], [0.7, -2.149], [0.85, -2.14]]);
/** Altura do degrau do para-choque: reto embaixo da tampa, mais alto no canto. */
export const yDegrau = (x: number) => 0.7 + 0.138 * suave((Math.abs(x) - 0.545) / 0.11);
const xCanto = tabelar((y) => xLado.em(Z_CURVA) + recuo(tDeY(y, Z_CURVA), Z_CURVA), 0.15, 1.6, 900);

function pontoTras(s: number, y: number): P2 {
  const u = s - S_CURVA;
  const x = xCanto(y) * fracaoX(u);
  const zc = misturar(caudaBaixa.em(Math.min(y, 0.87)), caudaAlta.em(y), suave((y - yDegrau(x) + 0.006) / 0.012));
  return [x, Z_CURVA + (zc - Z_CURVA) * fracaoZ(u)];
}

// ------------------------------------------------------------ corpo

const zNominal = (s: number) => {
  if (s >= S_CURVA) return Z_CURVA;
  if (s >= S_LADO) return Z_FRENTE - (s - S_LADO);
  const a = anguloDeS.em(s);
  return zMole(Z_FRENTE + plantaChoque.em(a) * Math.cos(a));
};

function pontoCorpo(s: number, t: number, y: number): P3 {
  if (s < 0 || s > S_FIM) {
    const p = pontoCorpo(s < 0 ? -s : 2 * S_FIM - s, t, y);
    return [-p[0], p[1], p[2]];
  }
  if (s > S_CURVA) {
    const [x, z] = pontoTras(s, y);
    return [x, y, z];
  }
  if (s < S_LADO) {
    const [x, z] = pontoFrente(s, t, y);
    return [x, y, z];
  }
  const z = Z_FRENTE - (s - S_LADO);
  return [xLado.em(z) + recuo(t, z), y, z];
}

export const corpo: Mapa = {
  sinal: 1,
  p(s, t) {
    return pontoCorpo(s, t, yDeT(t, zNominal(Math.min(Math.abs(s), 2 * S_FIM - s))));
  },
};
export const normalCorpo = (s: number, t: number) => normalDe(corpo, s, t);

const emY = (s: number, y: number) => {
  const t = tDeY(y, zNominal(s));
  return { t, p: pontoCorpo(s, t, y) };
};
/** (s, t) do ponto da lateral que está em (z, y) na vista de lado. */
export const lado = (z: number, y: number): P2 => {
  const s = z < Z_FRENTE && z > Z_CURVA ? S_LADO + Z_FRENTE - z : raiz((q) => emY(q, y).p[2] - z, 0.02, S_FIM - 0.02);
  return [s, tDeY(y, zNominal(s))];
};
/** (s, t) do ponto que está em (x, y) na vista de frente. */
export const deFrente = (x: number, y: number): P2 => {
  const s = x <= 0 ? 0 : raiz((q) => emY(q, y).p[0] - x, 0, S_LADO - 0.25);
  return [s, tDeY(y, zNominal(s))];
};
/** (s, t) do ponto que está em (x, y) na vista de trás. */
export const deTras = (x: number, y: number): P2 => {
  const s = x <= 0 ? S_FIM : raiz((q) => emY(q, y).p[0] - x, S_CURVA + 0.3, S_FIM);
  return [s, tDeY(y, zNominal(s))];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));

// ------------------------------------------------------------ caixas de roda

/** As três linhas de cada caixa de roda, em volta do eixo: vão, borda do plástico e vinco do para-lama. */
export interface Caixa {
  eixo: number;
  vao: Curva;
  plastico: Curva;
  vinco: Curva;
}
const emVolta = (eixo: number, pts: P2[]) => {
  const l = pts.map(([z, y]): P2 => [(Math.atan2(y - Y_RODA, z - eixo) * 180) / Math.PI, Math.hypot(y - Y_RODA, z - eixo)]).map(([a, r]): P2 => [a < -90 ? a + 360 : a, r]);
  return new Curva(l.sort((a, b) => a[0] - b[0]));
};
export const CAIXA_D: Caixa = {
  eixo: EIXO_D,
  vao: emVolta(EIXO_D, [
    [1.742, 0.225], [1.728, 0.32], [1.71, 0.41], [1.688, 0.5], [1.655, 0.6], [1.612, 0.69], [1.565, 0.742], [1.49, 0.768], [1.4, 0.777], [1.3, 0.779], [1.2, 0.776], [1.12, 0.766],
    [1.06, 0.742], [1.01, 0.695], [0.973, 0.625], [0.943, 0.54], [0.915, 0.44], [0.894, 0.33], [0.88, 0.225],
  ]),
  plastico: emVolta(EIXO_D, [
    [1.805, 0.225], [1.798, 0.33], [1.782, 0.42], [1.758, 0.51], [1.72, 0.61], [1.675, 0.7], [1.625, 0.772], [1.575, 0.807], [1.49, 0.829], [1.4, 0.837], [1.3, 0.839], [1.2, 0.836], [1.11, 0.825],
    [1.045, 0.8], [0.99, 0.752], [0.948, 0.685], [0.912, 0.6], [0.88, 0.51], [0.855, 0.42], [0.838, 0.33], [0.826, 0.225],
  ]),
  vinco: emVolta(EIXO_D, [
    [1.905, 0.33], [1.888, 0.42], [1.862, 0.51], [1.825, 0.605], [1.778, 0.7], [1.73, 0.782], [1.678, 0.845], [1.61, 0.885], [1.5, 0.903], [1.35, 0.911], [1.2, 0.909], [1.08, 0.896],
    [1.0, 0.872], [0.93, 0.822], [0.875, 0.75], [0.836, 0.67], [0.8, 0.585], [0.77, 0.5], [0.747, 0.42], [0.728, 0.33],
  ]),
};
export const CAIXA_T: Caixa = {
  eixo: EIXO_T,
  vao: emVolta(EIXO_T, [
    [-0.89, 0.225], [-0.905, 0.33], [-0.933, 0.44], [-0.965, 0.55], [-1.005, 0.648], [-1.058, 0.717], [-1.13, 0.752], [-1.22, 0.765], [-1.32, 0.768], [-1.42, 0.765], [-1.5, 0.753], [-1.568, 0.72],
    [-1.618, 0.66], [-1.658, 0.575], [-1.69, 0.48], [-1.715, 0.385], [-1.735, 0.28],
  ]),
  plastico: emVolta(EIXO_T, [
    [-0.83, 0.225], [-0.848, 0.34], [-0.868, 0.43], [-0.895, 0.54], [-0.927, 0.64], [-0.967, 0.72], [-1.02, 0.781], [-1.09, 0.812], [-1.2, 0.824], [-1.32, 0.828], [-1.44, 0.824], [-1.53, 0.811],
    [-1.602, 0.782], [-1.658, 0.722], [-1.702, 0.64], [-1.74, 0.545], [-1.768, 0.45], [-1.788, 0.36], [-1.803, 0.27],
  ]),
  vinco: emVolta(EIXO_T, [
    [-0.73, 0.33], [-0.75, 0.42], [-0.775, 0.5], [-0.805, 0.59], [-0.842, 0.68], [-0.887, 0.765], [-0.942, 0.83], [-1.012, 0.872], [-1.1, 0.893], [-1.22, 0.903], [-1.35, 0.905], [-1.48, 0.899],
    [-1.58, 0.884], [-1.67, 0.848], [-1.737, 0.783], [-1.787, 0.69], [-1.822, 0.6], [-1.848, 0.51], [-1.868, 0.42],
  ]),
};
/** Ponto (z, y) de uma das linhas da caixa, no ângulo dado em graus (0 = frente, 90 = cima). */
export const naCaixa = (c: Caixa, l: Curva, grau: number, mais = 0): P2 => {
  const a = (grau * Math.PI) / 180;
  const r = l.em(grau) + mais;
  return [c.eixo + r * Math.cos(a), Y_RODA + r * Math.sin(a)];
};

// ------------------------------------------------------------ linhas da vista de lado

const porZ = (pts: P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));
/** Cintura: base da faixa preta dos vidros. */
export const cintura = porZ([[1.05, 1.125], [0.95, 1.1], [0.85, 1.092], [0.7, 1.098], [0.5, 1.111], [0.2, 1.128], [0, 1.138], [-0.3, 1.152], [-0.6, 1.17], [-0.9, 1.193], [-1.15, 1.217], [-1.32, 1.238]]);
/** Alto dos vidros laterais. */
export const altoVidro = porZ([[0.95, 1.14], [0.8, 1.215], [0.65, 1.283], [0.5, 1.346], [0.35, 1.405], [0.2, 1.45], [0.05, 1.476], [-0.1, 1.484], [-0.4, 1.485], [-0.7, 1.479], [-1.0, 1.466], [-1.3, 1.447]]);
/** Emenda da lateral com o para-brisa, depois com o teto. */
export const calha = porZ([
  [1.1, 1.107], [1.04, 1.138], [0.95, 1.186], [0.8, 1.264], [0.65, 1.343], [0.5, 1.42], [0.38, 1.479], [0.27, 1.522], [0.15, 1.55], [0, 1.568], [-0.2, 1.577], [-0.5, 1.579], [-0.8, 1.573], [-1.1, 1.558], [-1.35, 1.538], [-1.55, 1.516],
]);
export const Z_COLA_BASE = 1.05;
export const Z_COLA_TOPO = 0.31;
export const Z_FIM_TETO = -1.49;

// ------------------------------------------------------------ capô

/** Emenda lateral do capô vista de cima: [z, x]. */
export const xEmenda = porZ([[1.055, 0.7], [1.09, 0.733], [1.13, 0.765], [1.18, 0.781], [1.26, 0.781], [1.4, 0.773], [1.55, 0.764], [1.7, 0.758], [1.8, 0.75], [1.95, 0.74], [2.15, 0.73]]);
export const Z_CANTO_CAPO = 1.79;
const nosEmenda = [1.055, 1.09, 1.13, 1.18, 1.26, 1.35, 1.45, 1.55, 1.65, 1.73, 1.79].map((z): P2 => [z, raiz((y) => corpo.p(...lado(z, y))[0] - xEmenda.em(z), 0.95, 1.2)]);
/** Altura do para-lama na emenda do capô. */
export const yEmenda = new Curva(nosEmenda);
/** Beirada da frente do capô, sobre a grade e os faróis: altura a cada x. */
export const yBorda = new Curva([[0, 0.953], [0.3, 0.953], [0.5, 0.956], [0.6, 0.963], [0.68, 0.973], [xEmenda.em(Z_CANTO_CAPO), yEmenda.em(Z_CANTO_CAPO)]], { de: 0 });
export const zBorda = tabelar((x) => corpo.p(...deFrente(x, yBorda.em(x)))[2], 0, 0.8, 320);
const meioCapo = porZ([[2.16, 0.985], [2.08, 1.01], [2.0, 1.032], [1.9, 1.057], [1.8, 1.08], [1.7, 1.101], [1.6, 1.119], [1.5, 1.135], [1.4, 1.1495], [1.3, 1.162], [1.2, 1.172], [1.05, 1.184]]);
const ombroCapo = porZ([[2.15, 0.975], [2.0, 1.006], [1.9, 1.022], [1.7, 1.047], [1.5, 1.074], [1.3, 1.1], [1.1, 1.124]]);
const xOmbro = porZ([[2.15, 0.36], [2.05, 0.44], [2.0, 0.49], [1.9, 0.56], [1.8, 0.603], [1.7, 0.635], [1.5, 0.67], [1.3, 0.69], [1.2, 0.69], [1.06, 0.62]]);
/** Beirada do ressalto do meio do capô. */
export const xRessalto = porZ([[2.15, 0.33], [1.7, 0.362], [1.3, 0.392], [1.05, 0.4]]);

function topoCapo(x: number, z: number) {
  const a = Math.abs(x);
  const c = meioCapo.em(z);
  const xr = xRessalto.em(z);
  const xe = xEmenda.em(z);
  const ye = z > Z_CANTO_CAPO ? yEmenda.em(Z_CANTO_CAPO) - 0.14 * (z - Z_CANTO_CAPO) : yEmenda.em(z);
  const xo = Math.min(xOmbro.em(z), xe - 0.05);
  const yo = ombroCapo.em(z);
  const alivio = suave((2.12 - z) / 0.12) * suave((z - 1.2) / 0.1);
  return new Perfil([[-0.4, c - 0.004, 0], [0, c, 0.3], [xr, c - 0.007, 0.012], [xr + 0.028, misturar(c, yo, 0.1) - 0.007 - 0.009 * alivio, 0.014], [xo, yo, 0.045], [xe, ye, 0], [xe + 0.1, ye - 0.08, 0]]).em(a);
}
export function alturaCapo(x: number, z: number) {
  const a = Math.abs(x);
  const h = topoCapo(a, z);
  const alcance = 0.095 + 0.1 * suave((a - 0.35) / 0.4);
  const u = (zBorda(Math.min(a, 0.79)) - z) / alcance;
  if (u >= 1) return h;
  const yb = yBorda.em(a);
  return yb + (h - yb) * (u <= 0 ? 2.3 * u : 1 - (1 - u) ** 2.3);
}
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };
/** Beirada de trás do capô, sobre a churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.252], [0.2, 1.24], [0.35, 1.212], [0.48, 1.176], [0.6, 1.122], [0.7, 1.057]], { de: 0 });

// ------------------------------------------------------------ para-brisa e teto

const meioVidro = new Linha2([[1.12, 1.134], [0.95, 1.229], [0.8, 1.31], [0.65, 1.388], [0.5, 1.463], [0.408, 1.507]]);
const beiraVidro = new Linha2([1.045, 0.9, 0.75, 0.6, 0.45, 0.315].map((z): P2 => [z, calha.em(z)]));
const xBeira = new Curva([0.315, 0.45, 0.6, 0.75, 0.9, 1.045].map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beiraVidro.p(v * beiraVidro.fim);
  return [xBeira.em(z) - 0.014, y + 0.005, z + 0.003];
};
export const parabrisa: Mapa = {
  sinal: 1,
  p(a, v) {
    const e = beiraParabrisa(v);
    const [cz, cy] = meioVidro.p(v * meioVidro.fim);
    const f = Math.abs(a) ** 2.3;
    return [a * e[0], misturar(cy, e[1], f), misturar(cz, e[2], f)];
  },
};

const centroTeto = porZ([[0.5, 1.463], [0.4, 1.511], [0.3, 1.551], [0.2, 1.578], [0.1, 1.597], [0, 1.609], [-0.2, 1.6205], [-0.4, 1.6235], [-0.7, 1.619], [-1.0, 1.607], [-1.2, 1.594], [-1.4, 1.576], [-1.6, 1.553], [-1.8, 1.524]]);
const xCalha = new Curva([-1.5, -1.3, -1.1, -0.85, -0.6, -0.35, -0.1, 0.1, 0.31].map((z): P2 => [z, xLado.em(Math.max(z, -1.2)) + recuo(tDeY(calha.em(z), z), Math.max(z, -1.2)) - 0.03 * suave((-0.9 - z) / 0.7)]));
export const xTeto = (z: number) => xCalha.em(z);
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.008, calha.em(z) + 0.004, z];
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (aerofólio). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const b = Math.abs(a);
    const z = misturar(f0[2] - 0.004, Z_FIM_TETO, w);
    const e = beiraTeto(limitar(z, Z_FIM_TETO, Z_COLA_TOPO));
    const f = 0.32 * b ** 2.2 + 0.68 * b ** 9;
    const y = misturar(centroTeto.em(z), e[1], f);
    return [a * e[0], misturar(f0[1] + 0.003, y, suave(w / 0.07 + 0.35)), z];
  },
};
export const alturaTeto = (z: number) => centroTeto.em(z);
export const zCauda = (y: number) => caudaAlta.em(y);
