/**
 * Forma do Tufão 4x4: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t), da ponta do nariz (x = 0) pelo lado esquerdo até a
 * coluna da tampa traseira. `s` anda pela planta e `t` é a altura nominal: a picape inteira
 * sobe 1,8 cm por metro para trás, e `yDeT` leva os vincos junto. Capô, teto, costas da cabine
 * e tampa da caçamba são mapas próprios.
 */
import { faixa, limitar, misturar, normalDe, normalizar, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.565;
export const EIXO_T = -1.565;
export const Y_RODA = 0.388;
const RAMPA = 0.018;

export const porZ = (pts: readonly P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));

// ------------------------------------------------------------ planta

/** Contorno visto de cima no nível da grade: [x, z]. */
const planta = new Linha2(
  [
    [0, 2.445], [0.2, 2.441], [0.38, 2.427], [0.5, 2.397], [0.61, 2.348], [0.72, 2.274], [0.815, 2.18], [0.872, 2.085], [0.902, 1.98], [0.92, 1.86], [0.929, 1.73],
    [0.9325, 1.58], [0.931, 1.4], [0.9245, 1.2], [0.918, 1.0], [0.915, 0.6], [0.915, 0], [0.915, -0.6], [0.918, -1.0], [0.9255, -1.25], [0.932, -1.58], [0.9315, -2.0], [0.926, -2.35], [0.922, -2.5],
  ],
  true,
);
export const Z_CANTO = -2.5;
const S_CANTO = planta.sDe(1, Z_CANTO);
const S_FRENTE = planta.sDe(1, 1.85);
const zPlanta = tabelar((s) => planta.p(s)[1], 0, S_CANTO, 900);
const xPlanta = tabelar((s) => planta.p(s)[0], 0, S_CANTO, 900);
/** 0 no nariz, 1 na lateral: por onde passa a troca do perfil da frente pelo do lado. */
const S_W0 = planta.sDe(1, 2.36);
const S_W1 = planta.sDe(1, 1.99);

const zNominal = (s: number) => (s <= 0 ? zPlanta(-s) : s >= S_CANTO ? Z_CANTO : zPlanta(s));
export const yDeT = (t: number, s: number) => t - RAMPA * zNominal(s);
const tDeYs = (y: number, s: number) => y + RAMPA * zNominal(s);
/** Altura nominal de um ponto da lateral. */
export const tDeY = (y: number, z: number) => y + RAMPA * z;

// ------------------------------------------------------------ perfis

/** Recuo da frente a cada altura, medido do ponto mais avançado. */
const recuoFrente = new Curva([
  [0.34, 0.4], [0.38, 0.3], [0.42, 0.21], [0.46, 0.14], [0.5, 0.09], [0.55, 0.046], [0.6, 0.018], [0.66, 0.004], [0.72, 0.004], [0.8, 0.005], [0.9, 0.009], [0.97, 0.02], [1.02, 0.043], [1.06, 0.075], [1.1, 0.115], [1.14, 0.17], [1.2, 0.26],
]);

/** Vidro e coluna, iguais no carro inteiro. */
const ALTO = [[1.302, -0.096, 0.012], [1.5, -0.164, 0.1], [1.68, -0.243, 0.06], [1.755, -0.288, 0.02], [1.84, -0.37, 0]] as const;
export const T_VINCO = 0.795;
export const T_QUINA = 0.672;
export const perfilPorta = new Perfil([
  [0.34, -0.135, 0], [0.43, -0.098, 0.02], [0.5, -0.058, 0.03], [0.6, -0.018, 0.03], [T_QUINA, 0, 0.012], [1.0, -0.002, 0.12], [1.14, -0.016, 0.06], [1.262, -0.07, 0.035], ...ALTO,
]);
const perfilParalama = new Perfil([
  [0.34, -0.12, 0], [0.45, -0.055, 0.04], [0.6, -0.012, 0.06], [0.8, 0, 0.1], [1.0, -0.003, 0.06], [1.11, -0.02, 0.02], [1.18, -0.082, 0.014], ...ALTO,
]);
const perfilCacamba = new Perfil([
  [0.34, -0.14, 0], [0.5, -0.058, 0.03], [0.62, -0.02, 0.03], [0.702, -0.002, 0.014], [0.9, 0, 0.1], [1.08, -0.005, 0.08], [1.17, -0.026, 0.05], ...ALTO,
]);

/** Dobra do ombro: nasce na porta de trás, sobe e corre pela caçamba até a lanterna. */
export const vincoOmbro = porZ([[-0.55, 1.135], [-0.65, 1.169], [-0.75, 1.196], [-0.9, 1.223], [-1.1, 1.231], [-1.6, 1.2335], [-2.3, 1.236], [-2.47, 1.236], [-2.6, 1.222]]);
/** Vinco em diagonal no começo da porta da frente: onde a face da porta encontra a aba do para-lama. */
export const VINCO_PORTA: readonly P2[] = [[0.945, 1.035], [0.72, T_VINCO], [-0.86, T_VINCO]];

const minimo = (a: number, b: number, r: number) => {
  const h = Math.max(0, r - Math.abs(a - b)) / r;
  return Math.min(a, b) - (h * h * r) / 4;
};
/** Fundo da porta: três planos que se encontram no vinco em diagonal. */
const fundoPorta = (t: number, z: number) => {
  const a = (t - T_QUINA) / (T_VINCO - T_QUINA);
  const b = (1.04 - t) / (1.04 - T_VINCO);
  const c = (0.945 - z) / 0.225;
  const m = minimo(minimo(a, b, 0.16), c, 0.12);
  return m <= 0 ? 0 : 0.03 * m;
};

function recuoLado(t: number, z: number): number {
  const f = suave((z - 0.98) / 0.2);
  const c = suave((-0.95 - z) / 0.16);
  let r = perfilPorta.em(t);
  if (f > 0) r = misturar(r, perfilParalama.em(t), f);
  if (c > 0) r = misturar(r, perfilCacamba.em(t), c);
  if (t < 1.06) r -= fundoPorta(t, z) * (1 - f) * suave((z + 0.97) / 0.12);
  if (z < -0.52) {
    const h = t - vincoOmbro.em(Math.max(z, -2.6));
    r -= 0.0105 * suave((-0.52 - z) / 0.3) * suave((z + 2.57) / 0.16) * suave(h / 0.009 + 0.5) * (1 - suave((h - 0.004) / 0.066));
  }
  // dobra que sai do pé da lanterna e corre até o alargador
  if (z < -2.02 && t < 0.83) r -= 0.009 * suave((-2.02 - z) / 0.12) * suave((0.808 - t) / 0.012 + 0.5) * (1 - suave((0.8 - t) / 0.13));
  // a cabine fecha um pouco para a frente e para trás
  if (t > 1.27) r -= suave((t - 1.27) / 0.16) * (0.014 * suave((z - 0.35) / 0.7) + 0.012 * suave((-0.3 - z) / 0.8));
  return r;
}

// ------------------------------------------------------------ traseira

/** Coluna da lanterna e chapa ao lado da tampa. */
const zTras = new Curva([[0.5, -2.735], [0.7, -2.75], [0.84, -2.762], [0.95, -2.769], [1.05, -2.77], [1.15, -2.766], [1.25, -2.756], [1.3, -2.739], [1.345, -2.713], [1.42, -2.66]]);
export const X_TAMPA = 0.7;
const X_CANTO = 0.8;
const C_CANTO = 0.33;
const S_POSTE = S_CANTO + C_CANTO;
export const S_FIM = S_POSTE + (X_CANTO - X_TAMPA);

const xLado = (z: number, y: number) => xPlanta(planta.sDe(1, z)) + recuoLado(tDeY(y, z), z);
const pe = tabelar((y) => xLado(Z_CANTO, y), 0.34, 1.5, 500);
const incl = tabelar((y) => (xLado(Z_CANTO + 0.02, y) - xLado(Z_CANTO, y)) / 0.02, 0.34, 1.5, 200);
function canto(u: number, y: number): P2 {
  const x0 = pe(y);
  const zt = zTras.em(y);
  const L1 = 0.66 * (Z_CANTO - zt);
  const xt = Math.min(X_CANTO, x0 - 0.02);
  const L2 = 0.58 * (x0 - xt);
  const b: P2[] = [[x0, Z_CANTO], [x0 - incl(y) * L1, Z_CANTO - L1], [xt + L2, zt + 0.006], [xt, zt]];
  const v = 1 - u;
  const f = (k: 0 | 1) => v ** 3 * b[0]![k] + 3 * v * v * u * b[1]![k] + 3 * v * u * u * b[2]![k] + u ** 3 * b[3]![k];
  return [f(0), f(1)];
}
/** Passos iguais de comprimento na curva do canto. */
const passoCanto = (() => {
  const n = 160;
  const c = [0];
  for (let i = 1; i <= n; i++) {
    const [a, b] = [canto((i - 1) / n, 1), canto(i / n, 1)];
    c.push(c[i - 1]! + Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  return new Curva(
    Array.from({ length: 13 }, (_, k): P2 => {
      const alvo = (c[n]! * k) / 12;
      const i = Math.max(1, c.findIndex((q) => q >= alvo - 1e-9));
      return [k / 12, k === 0 ? 0 : (i - 1 + (alvo - c[i - 1]!) / (c[i]! - c[i - 1]!)) / n];
    }),
  );
})();

// ------------------------------------------------------------ corpo

function pontoCorpo(s: number, y: number): P3 {
  if (s < 0) {
    const p = pontoCorpo(-s, y);
    return [-p[0], p[1], p[2]];
  }
  if (s > S_POSTE) return [Math.min(X_CANTO, pe(y) - 0.02) - (s - S_POSTE), y, zTras.em(y)];
  if (s > S_CANTO) {
    const [x, z] = canto(passoCanto.em((s - S_CANTO) / C_CANTO), y);
    return [x, y, z];
  }
  const [x, z] = [xPlanta(s), zPlanta(s)];
  const w = suave((s - S_W0) / (S_W1 - S_W0));
  const lat = w > 0 ? -recuoLado(tDeY(y, z), z) : 0;
  const d = w < 1 ? misturar(recuoFrente.em(y), lat, w) : lat;
  // para onde a chapa recua: normal da planta na frente, só X na lateral
  const k = suave((z - 1.75) / 0.2);
  if (k === 0) return [x - d, y, z];
  const e = 0.004;
  const [ax, az, bx, bz] = [s > e ? xPlanta(s - e) : -xPlanta(e - s), zPlanta(Math.abs(s - e)), xPlanta(s + e), zPlanta(s + e)];
  const l = Math.hypot(bx - ax, bz - az);
  const n = normalizar([misturar(1, -(bz - az) / l, k), 0, misturar(0, (bx - ax) / l, k)]);
  return [x - n[0] * d, y, z - n[2] * d];
}

/** Superfície do corpo. Aceita um relevo extra, medido para fora da chapa. */
export const corpoCom = (relevo?: (s: number, t: number, p: P3) => number): Mapa => {
  const liso: Mapa = { sinal: 1, p: (s, t) => pontoCorpo(s, yDeT(t, s)) };
  if (!relevo) return liso;
  return {
    sinal: 1,
    p(s, t) {
      const p = liso.p(s, t);
      const h = relevo(s, t, p);
      return h === 0 ? p : soma(p, normalDe(liso, s, t), h);
    },
  };
};
export const corpo = corpoCom();
export const normalCorpo = (s: number, t: number) => normalDe(corpo, s, t);

/** (s, t) do ponto da lateral que está em (z, y) na vista de lado. */
export const lado = (z: number, y: number): P2 => {
  const s = raiz((q) => pontoCorpo(q, y)[2] - z, 0.02, S_POSTE);
  return [s, tDeYs(y, s)];
};
/** (s, t) do ponto que está em (x, y) na vista de frente. */
export const deFrente = (x: number, y: number): P2 => {
  const s = x <= 0 ? 0 : raiz((q) => pontoCorpo(q, y)[0] - x, 0, S_FRENTE);
  return [s, tDeYs(y, s)];
};
/** (s, t) do ponto que está em (x, y) na vista de trás, na coluna da lanterna. */
export const deTras = (x: number, y: number): P2 => {
  const s = raiz((q) => pontoCorpo(q, y)[0] - x, S_CANTO + 0.02, S_FIM);
  return [s, tDeYs(y, s)];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));

// ------------------------------------------------------------ linhas da vista de lado

/** Emenda do capô com o para-lama: da ponta do nariz até o pé do para-brisa. */
export const yCapo = porZ([[2.45, 1.09], [2.34, 1.0905], [2.2, 1.101], [2.1, 1.1105], [1.93, 1.1245], [1.7, 1.139], [1.45, 1.156], [1.4, 1.164], [1.35, 1.1795], [1.3, 1.203], [1.2, 1.254], [1.1, 1.303], [1.03, 1.332]]);
/** Emenda da lateral com o para-brisa e, depois, com o teto. */
export const calha = porZ([[1.06, 1.313], [0.9, 1.412], [0.7, 1.538], [0.56, 1.624], [0.46, 1.678], [0.38, 1.709], [0.28, 1.733], [0.15, 1.75], [0, 1.759], [-0.3, 1.768], [-0.6, 1.7705], [-0.85, 1.767], [-0.98, 1.756], [-1.06, 1.742]]);
export const Z_PE = 1.03;
export const Z_TOPO = 0.46;
export const Z_FIM_TETO = -1.085;
/** Moldura preta dos vidros laterais, de fora. */
export const cimaVidro = porZ([[0.87, 1.36], [0.74, 1.442], [0.6, 1.531], [0.5, 1.593], [0.4, 1.645], [0.3, 1.676], [0.2, 1.69], [0.05, 1.7], [-0.1, 1.706], [-0.4, 1.7105], [-0.7, 1.7105], [-0.87, 1.708], [-0.95, 1.7]]);
export const baseVidro = porZ([[0.95, 1.23], [0.62, 1.2455], [0.3, 1.261], [-0.1, 1.2805], [-0.3, 1.29], [-0.45, 1.2985], [-0.52, 1.306], [-0.6, 1.3215], [-0.7, 1.345], [-0.84, 1.3825], [-0.95, 1.416]]);
/** Beirada de trás da cabine e da frente da caçamba. */
export const FIM_CABINE: readonly P2[] = [[-1.062, 1.742], [-1.088, 1.705], [-1.106, 1.64], [-1.12, 1.55], [-1.132, 1.45], [-1.137, 1.35], [-1.13, 1.25], [-1.108, 1.13], [-1.055, 0.88], [-1.01, 0.66], [-0.985, 0.555], [-0.955, 0.49], [-0.93, 0.468]];
export const INICIO_CACAMBA: readonly P2[] = [[-1.157, 1.322], [-1.15, 1.235], [-1.128, 1.12], [-1.077, 0.88], [-1.034, 0.66], [-1.01, 0.53], [-1.004, 0.482]];
/** Borda de cima da caçamba. */
export const topoCacamba = porZ([[-1.1, 1.321], [-1.5, 1.33], [-2, 1.338], [-2.5, 1.344], [-2.72, 1.3465]]);

const zDe = (pts: readonly P2[]) => new Curva([...pts].map(([z, y]): P2 => [y, z]).sort((a, b) => a[0] - b[0]));
export const zFimCabine = zDe(FIM_CABINE);

// ------------------------------------------------------------ arcos de roda

/** Abertura e beirada de fora do alargador, de trás da roda da frente até a frente dela. */
const ABRE_D: P2[] = [[1.094, 0.44], [1.113, 0.52], [1.15, 0.65], [1.2, 0.77], [1.25, 0.829], [1.31, 0.868], [1.4, 0.89], [1.52, 0.897], [1.66, 0.893], [1.76, 0.883], [1.84, 0.861], [1.9, 0.815], [1.95, 0.732], [1.985, 0.628], [2.006, 0.535]];
const FORA_D: P2[] = [[1.05, 0.52], [1.056, 0.6], [1.073, 0.686], [1.12, 0.79], [1.178, 0.88], [1.24, 0.932], [1.33, 0.963], [1.5, 0.976], [1.68, 0.972], [1.8, 0.959], [1.89, 0.932], [1.955, 0.87], [2.012, 0.768], [2.05, 0.665], [2.036, 0.565]];
const ABRE_T: P2[] = [[-1.086, 0.475], [-1.097, 0.57], [-1.12, 0.692], [-1.165, 0.828], [-1.215, 0.886], [-1.28, 0.923], [-1.38, 0.943], [-1.52, 0.952], [-1.68, 0.951], [-1.79, 0.939], [-1.86, 0.905], [-1.915, 0.838], [-1.965, 0.745], [-2.003, 0.63], [-2.022, 0.53]];
const FORA_T: P2[] = [[-1.043, 0.56], [-1.05, 0.65], [-1.069, 0.755], [-1.11, 0.872], [-1.165, 0.963], [-1.235, 1.002], [-1.35, 1.021], [-1.52, 1.033], [-1.7, 1.0325], [-1.83, 1.015], [-1.915, 0.972], [-1.985, 0.877], [-2.035, 0.775], [-2.058, 0.69], [-2.046, 0.585]];
export interface ArcoRoda {
  abre: Linha2;
  fora: Linha2;
}
/** O alargador da versão de trilha é mais largo que o do desenho de base: a beirada de fora cresce por igual. */
const crescer = (l: P2[], eixo: number, d: number) =>
  l.map(([z, y]): P2 => {
    const [dz, dy] = [z - eixo, Math.max(0, y - 0.52)];
    const k = d / Math.hypot(dz, dy);
    return [z + dz * k, y + dy * k];
  });
const arco = (a: P2[], b: P2[], eixo: number): ArcoRoda => ({ abre: new Linha2(a), fora: new Linha2(crescer(b, eixo, 0.021)) });
export const ARCO_D = arco(ABRE_D, FORA_D, EIXO_D);
export const ARCO_T = arco(ABRE_T, FORA_T, EIXO_T);
/** Passos ao longo do arco, mais juntos onde ele dobra: sem isso o canto sai facetado. */
export function passosArco(a: ArcoRoda, n: number): number[] {
  const N = 160;
  const p = faixa(0, 1, N).map((k) => noArco(a, k, 0.5));
  const ang = p.map((q, i) => {
    const b = p[Math.min(N, i + 1)]!;
    const c = p[Math.max(0, i - 1)]!;
    return Math.atan2(b[1] - c[1], b[0] - c[0]);
  });
  const w = [0];
  for (let i = 1; i <= N; i++) {
    const d = Math.abs(((ang[i]! - ang[i - 1]! + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    w.push(w[i - 1]! + 1 / N + d / 2.6);
  }
  return faixa(0, w[N]!, n).map((v) => {
    const i = Math.max(1, w.findIndex((q) => q >= v - 1e-9));
    return (i - 1 + (v - w[i - 1]!) / (w[i]! - w[i - 1]!)) / N;
  });
}
/** Ponto (z, y) entre a beirada de fora (f = 0) e a abertura (f = 1). */
export const noArco = (a: ArcoRoda, k: number, f: number): P2 => {
  const p = a.fora.p(k * a.fora.fim);
  const q = a.abre.p(k * a.abre.fim);
  return [misturar(p[0], q[0], f), misturar(p[1], q[1], f)];
};

// ------------------------------------------------------------ capô

/** Beirada do capô no corpo, por s: dá x e z da emenda em toda a volta. */
export const bordaCapo = (s: number): P3 => {
  const y0 = yCapo.em(limitar(zPlanta(s), Z_PE, 2.45));
  // um passo de correção: o recuo muda o z da emenda
  const z = pontoCorpo(s, y0)[2];
  return pontoCorpo(s, yCapo.em(limitar(z, Z_PE, 2.45)));
};
const S_PE = lado(Z_PE, yCapo.em(Z_PE))[0];
/** Ponta do farol fino, onde a beirada deixa de ser frente e vira lado. */
export const Z_QUINA = 1.94;
const S_QUINA = lado(Z_QUINA, yCapo.em(Z_QUINA))[0];
export const X_QUINA = bordaCapo(S_QUINA)[0];
const xBorda = tabelar((z) => bordaCapo(raiz((s) => bordaCapo(s)[2] - z, S_QUINA - 0.05, S_PE + 0.05))[0], Z_PE - 0.03, Z_QUINA, 120);
/** Meia largura do capô a cada z. Da quina para a frente segue reta por baixo do farol fino. */
export const xCapo = (z: number) => (z < Z_QUINA ? xBorda(z) : X_QUINA - 0.06 * (z - Z_QUINA));
const sDaFrente = (x: number) => raiz((s) => bordaCapo(s)[0] - x, 0, S_QUINA);
const frenteCapo = tabelar((x) => bordaCapo(sDaFrente(x))[2], 0, X_QUINA, 160);
const yFrenteCapo = tabelar((x) => bordaCapo(sDaFrente(x))[1], 0, X_QUINA, 160);
/** z da beirada da frente do capô a cada x. */
export const zFrenteCapo = (x: number) => frenteCapo(Math.abs(x));
export const zFundoCapo = new Curva([[0, 1.238], [0.3, 1.218], [0.5, 1.166], [0.65, 1.102], [0.74, 1.054], [0.82, 1.006]], { de: 0 });

const centroCapo = porZ([[1.0, 1.312], [1.25, 1.306], [1.45, 1.2965], [1.6, 1.283], [1.8, 1.264], [2.0, 1.2395], [2.2, 1.209], [2.4, 1.17]]);
const quedaNervura = porZ([[1.25, 0.02], [1.6, 0.02], [2.0, 0.021], [2.4, 0.022]]);
const yPlato = porZ([[1.0, 1.285], [1.2, 1.262], [1.4, 1.246], [1.6, 1.2285], [1.8, 1.21], [2.0, 1.188], [2.2, 1.157], [2.4, 1.12]]);
const xNervura = porZ([[1.0, 0.505], [1.25, 0.49], [1.8, 0.462], [2.4, 0.43]]);
const xPlato = porZ([[1.0, 0.79], [1.2, 0.785], [1.4, 0.768], [1.6, 0.745], [1.8, 0.7], [2.0, 0.655], [2.2, 0.62], [2.4, 0.6]]);
/** Meia largura de cada vinco do capô num z: centro, nervura (duas quinas), platô e emenda. */
export const vincosCapo = (z: number) => {
  const xe = xCapo(z);
  const xn = xNervura.em(z);
  return [0, xn, xn + 0.03, Math.min(xPlato.em(z), xe - 0.02), xe] as const;
};
/** Seção do capô sem a queda do nariz: calombo central, nervura, platô e aba até a emenda. */
function secaoCapo(x: number, z: number): number {
  const xe = xCapo(z);
  const ye = yCapo.em(z < Z_QUINA ? z : Z_QUINA) - (z > Z_QUINA ? 0.05 * (z - Z_QUINA) : 0);
  const [c, n] = [centroCapo.em(z), quedaNervura.em(z)];
  const [, xn, , xp] = vincosCapo(z);
  const yp = Math.max(yPlato.em(z), ye + 0.004);
  const p = new Perfil([[-xn, c - n, 0], [0, c, 0.4], [xn, c - n, 0.012], [xn + 0.03, c - n - 0.0125, 0.012], [xp, yp, 0.03], [xe, ye, 0], [xe + 0.1, ye - 0.06, 0]]);
  return p.em(x);
}
const queda = tabelar((x) => secaoCapo(x, zFrenteCapo(x)) - yFrenteCapo(x), 0, X_QUINA, 120);
const NARIZ = 0.3;
export function alturaCapo(x0: number, z: number): number {
  const x = Math.abs(x0);
  const y = secaoCapo(x, z);
  if (x >= X_QUINA) return y;
  const v = zFrenteCapo(x) - z;
  return v >= NARIZ ? y : y - queda(x) * Math.max(0, 1 - v / NARIZ) ** 2.5;
}
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };

// ------------------------------------------------------------ para-brisa, teto e costas da cabine

const meioVidro = new Linha2([[1.19, 1.3], [1.0, 1.42], [0.8, 1.5425], [0.62, 1.647], [0.53, 1.695]]);
/** Beirada do para-brisa na coluna, de baixo para cima. */
const beira = new Linha2([[1.03, 1.336], [0.88, 1.431], [0.7, 1.543], [0.56, 1.629], [0.465, 1.685]]);
const xBeira = new Curva([[0, 0.742], [0.3, 0.7105], [0.6, 0.671], [1, 0.612]]);
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beira.p(v * beira.fim);
  return [xBeira.em(v), y, z];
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
/** Lado de fora da coluna dianteira, na mesma altura v do para-brisa. */
export const foraColuna = (v: number): P3 => {
  const z = misturar(Z_PE, Z_TOPO, v);
  return noLado(z, calha.em(z));
};

const centroTeto = porZ([[-1.085, 1.756], [-1.05, 1.7745], [-1.0, 1.787], [-0.9, 1.797], [-0.5, 1.8035], [0, 1.796], [0.2, 1.7785], [0.4, 1.741], [0.53, 1.698], [0.62, 1.66]]);
const xCalha = new Curva([-1.085, -1, -0.8, -0.5, -0.2, 0.05, 0.25, 0.4, 0.5].map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.004, calha.em(z) + 0.002, z];
/** Fração da largura da frente do teto que é para-brisa; o resto é a cabeça da coluna. */
export const A_VIDRO = 0.9;
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (costas). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const b = Math.abs(a);
    const s = Math.sign(a) || 1;
    const topo = foraColuna(1);
    const f0 = b <= A_VIDRO ? parabrisa.p(b / A_VIDRO, 1) : null;
    const canto1 = beiraParabrisa(1);
    const k = (b - A_VIDRO) / (1 - A_VIDRO);
    const [fx, fy, fz] = f0 ?? [misturar(canto1[0], topo[0], k), misturar(canto1[1], topo[1], k), misturar(canto1[2], topo[2], k)];
    const z = misturar(fz - 0.004, Z_FIM_TETO, w);
    const e = beiraTeto(Math.min(z, Z_TOPO));
    const f = 0.42 * b ** 2 + 0.58 * b ** 9;
    const y = misturar(centroTeto.em(z), e[1], f);
    const m = suave(w / 0.12);
    return [s * misturar(fx, b * e[0], m), misturar(fy + 0.002 + (fz - 0.004 - z) * 0.5, y, m), z];
  },
};
/** Parede de trás da cabine: [x, y]. */
const zCostas = new Curva([[0.4, -1.13], [1.2, -1.138], [1.35, -1.137], [1.5, -1.128], [1.62, -1.112], [1.7, -1.096], [1.76, -1.078]]);
export const costas: Mapa = { sinal: -1, p: (x, y) => [x, y, zCostas.em(y) - 0.012 * (1 - (x / 0.75) ** 2)] };

// ------------------------------------------------------------ tampa da caçamba

const zTampa = new Curva([[0.7, -2.765], [0.77, -2.771], [0.86, -2.785], [0.93, -2.79], [1.05, -2.7895], [1.15, -2.784], [1.23, -2.776], [1.29, -2.768], [1.32, -2.772]]);
const degrau = (x: number, l: number) => suave(x / l + 0.5);
/** Miolo da tampa um degrau para fora, com moldura em volta. */
const relevoTampa = (x: number, y: number) => 0.0065 * degrau(0.585 - Math.abs(x), 0.016) * degrau(1.243 - y, 0.016) * degrau(y - 0.868, 0.016);
export const tampa: Mapa = { sinal: -1, p: (x, y) => [x, y, zTampa.em(y) + 0.008 * (x / 0.7) ** 2 - relevoTampa(x, y)] };
