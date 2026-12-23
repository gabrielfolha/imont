/**
 * Forma do Quadradinho: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t): `s` anda pela planta, da ponta do nariz (x = 0) pelo lado
 * esquerdo até a traseira (x = 0); `t` é a altura nominal. As janelas e o teto são quase retas de `t`
 * constante, porque a linha de cintura e a calha sobem e descem junto com `yDeT`.
 */
import { Curva, raiz } from '../comum/curva';
import { limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';

export const EIXO_D = 1.1805;
export const EIXO_T = -1.1805;
export const Y_ARCO = 0.312;
export const RAIO_ARCO = 0.34;
export const ANEL_ARCO = 0.043;

/** Alturas nominais: vinco da porta, canaleta sob os vidros, base dos vidros e calha do teto. */
export const FRISO = 0.565;
export const VINCO = 0.902;
export const CINTURA = 0.975;
export const TOPO = 1.42;
/** Dobra da tampa traseira, logo abaixo do vidro. */
export const T_DOBRA = 0.972;

// ------------------------------------------------------------ altura

const ladeira = (t: number) => (t <= 0.57 ? 0 : t <= VINCO ? (0.0225 * (t - 0.57)) / (VINCO - 0.57) : misturar(0.0225, 0.03, limitar((t - VINCO) / (CINTURA - VINCO))));
/** Beirada do teto vista de lado. */
export const yTopo = (z: number) => 1.424 - (z > -0.45 ? 0.056 : 0.012) * (z + 0.45) ** 2;
const yBase = (z: number) => CINTURA - 0.03 * z;
export const yDeT = (t: number, z: number) =>
  t <= CINTURA ? t - ladeira(t) * z : yBase(z) + ((t - CINTURA) / (TOPO - CINTURA)) * (yTopo(z) - yBase(z));
export const tDeY = (y: number, z: number) => {
  const b = yBase(z);
  if (y > b) return CINTURA + ((y - b) / (yTopo(z) - b)) * (TOPO - CINTURA);
  let t = y;
  for (let i = 0; i < 6; i++) t = y + ladeira(t) * z;
  return t;
};

// ------------------------------------------------------------ planta

const LARGO = 0.7695;
const meiaLargura = (z: number) => LARGO - 0.022 * (Math.abs(z + 0.05) / 1.55) ** 3;
const narizZ = (x: number) => 1.83 - 0.044 * (x / 0.7) ** 2;
const caudaZ = (x: number) => -1.67 + 0.036 * (x / 0.7) ** 2;

interface Amostra {
  x: number;
  z: number;
  nx: number;
  nz: number;
  s: number;
}

const planta: Amostra[] = (() => {
  const pts: P2[] = [];
  const canto = (a: P2, ta: P2, b: P2, tb: P2) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.4;
    for (let i = 1; i < 60; i++) {
      const t = i / 60;
      const u = 1 - t;
      const f = (k: 0 | 1) => u ** 3 * a[k] + 3 * u * u * t * (a[k] + ta[k] * d) + 3 * u * t * t * (b[k] - tb[k] * d) + t ** 3 * b[k];
      pts.push([f(0), f(1)]);
    }
  };
  const e = 1e-3;
  const [X1, Z1, X2, Z2] = [0.66, 1.728, 0.672, -1.578];
  for (let i = 0; i <= 160; i++) pts.push([(X1 * i) / 160, narizZ((X1 * i) / 160)]);
  canto([X1, narizZ(X1)], [1, (narizZ(X1) - narizZ(X1 - e)) / e], [meiaLargura(Z1), Z1], [(meiaLargura(Z1 - e) - meiaLargura(Z1)) / e, -1]);
  for (let i = 0; i <= 700; i++) {
    const z = misturar(Z1, Z2, i / 700);
    pts.push([meiaLargura(z), z]);
  }
  canto([meiaLargura(Z2), Z2], [(meiaLargura(Z2) - meiaLargura(Z2 + e)) / e, -1], [X2, caudaZ(X2)], [-1, (caudaZ(X2 - e) - caudaZ(X2)) / e]);
  for (let i = 0; i <= 160; i++) pts.push([X2 * (1 - i / 160), caudaZ(X2 * (1 - i / 160))]);
  let s = 0;
  const l = pts.map(([x, z], i): Amostra => {
    if (i) s += Math.hypot(x - pts[i - 1]![0], z - pts[i - 1]![1]);
    const a = pts[Math.max(0, i - 2)]!;
    const b = pts[Math.min(pts.length - 1, i + 2)]!;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const h = Math.hypot(dx, dz);
    return { x, z, nx: -dz / h, nz: dx / h, s };
  });
  // no plano de simetria a normal não pode ter componente lateral
  for (const p of [l[0]!, l[l.length - 1]!]) {
    p.nx = 0;
    p.nz = Math.sign(p.nz);
  }
  return l;
})();

export const S_FIM = planta[planta.length - 1]!.s;

export function naPlanta(s: number): Amostra {
  if (s < 0) {
    // continua espelhado para a diferença finita não quebrar em x = 0
    const p = naPlanta(-s);
    return { ...p, x: -p.x, nx: -p.nx };
  }
  if (s > S_FIM) {
    const p = naPlanta(2 * S_FIM - s);
    return { ...p, x: -p.x, nx: -p.nx };
  }
  let a = 0;
  let b = planta.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (planta[m]!.s <= s) a = m;
    else b = m;
  }
  const p = planta[a]!;
  const q = planta[b]!;
  const k = (s - p.s) / (q.s - p.s);
  return { x: misturar(p.x, q.x, k), z: misturar(p.z, q.z, k), nx: misturar(p.nx, q.nx, k), nz: misturar(p.nz, q.nz, k), s };
}

const busca = (ok: (a: Amostra) => boolean, de: number, ate: number) => {
  let [a, b] = [de, ate];
  for (let i = 0; i < 34; i++) {
    const m = (a + b) / 2;
    if (ok(naPlanta(m))) a = m;
    else b = m;
  }
  return a;
};
/** `s` na lateral pela distância longitudinal, na frente e atrás pela distância do centro. */
export const sDeZ = (z: number) => busca((p) => p.z > z, 0, S_FIM);
export const sFrente = (x: number) => busca((p) => p.x < x, 0, 0.73);
export const sTras = (x: number) => busca((p) => p.x > x, S_FIM - 0.73, S_FIM);

// ------------------------------------------------------------ seções

/** Recuo da lateral em cada altura: soleira, porta, vinco, canaleta, vidro deitado e a virada para a calha. */
export const perfilLado = new Perfil([
  [0.255, -0.07, 0],
  [0.29, -0.032, 0.014],
  [0.372, -0.0125, 0.012],
  [0.54, 0, 0.012],
  [0.5565, 0.0002, 0.0035],
  [0.5735, -0.0125, 0.0045],
  [0.73, -0.0205, 0.06],
  [VINCO, -0.047, 0.012],
  [CINTURA, -0.0765, 0.01],
  [1.374, -0.2335, 0.013],
  [1.4005, -0.2585, 0.011],
  [1.4125, -0.288, 0.005],
  [TOPO, -0.322, 0],
]);
/** Raque da frente e da traseira. */
const perfilFrente = new Perfil([[0.255, -0.06, 0], [0.56, 0, 0.03], [0.76, -0.018, 0]]);
const perfilTras = new Perfil([[0.255, -0.05, 0], [0.62, 0, 0.03], [0.803, -0.004, 0.004], [0.811, -0.0085, 0.004], [0.925, -0.016, 0.03], [T_DOBRA, -0.034, 0]]);

/** Superfície do corpo. `relevo` empurra a chapa para fora. */
export const corpoCom = (relevo?: (z: number, y: number) => number): Mapa => ({
  sinal: 1,
  p(s, t) {
    const o = naPlanta(s);
    const y = yDeT(t, o.z);
    const w = suave((Math.abs(o.nz) - 0.12) / 0.8);
    const ponta = w > 0 ? (o.nz > 0 ? perfilFrente : perfilTras).em(t) : 0;
    const d = misturar(perfilLado.em(t), ponta, w) + (relevo?.(o.z, y) ?? 0);
    return [o.x + o.nx * d, y, o.z + o.nz * d];
  },
});
export const corpo = corpoCom();

/** (s, t) de um ponto visto de lado, de frente ou de trás. */
export const lado = (z: number, y: number): P2 => [sDeZ(z), tDeY(y, z)];
export const deFrente = (x: number, y: number): P2 => {
  const s = sFrente(x);
  return [s, tDeY(y, naPlanta(s).z)];
};
export const deTras = (x: number, y: number): P2 => {
  const s = sTras(x);
  return [s, tDeY(y, naPlanta(s).z)];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));
export const emT = (z: number, t: number): P3 => corpo.p(sDeZ(z), t);

// ------------------------------------------------------------ linhas da vista de lado

/** Coluna do para-brisa e quina da traseira, em altura nominal. */
export const zColunaA = (t: number) => {
  const k = (t - CINTURA) / (TOPO - CINTURA);
  return misturar(0.712, 0.262, k) + 0.012 * 4 * k * (1 - k);
};
export const Z_COLC_BASE = -1.6;
export const T_COLC_TOPO = 1.404;
export const zColunaC = (t: number) => {
  const k = (t - T_DOBRA) / (T_COLC_TOPO - T_DOBRA);
  return misturar(Z_COLC_BASE, -1.262, k) - 0.01 * 4 * k * (1 - k);
};
/** Onde a lateral começa a virar para a tampa. */
export const zFilete = (t: number) => zColunaC(t) + misturar(0.032, 0.014, (t - T_DOBRA) / (T_COLC_TOPO - T_DOBRA));
/** Corte da tampa traseira na lateral: desce da ponta do teto até a lanterna. */
export const zTampa = (t: number) => misturar(-1.546, -1.236, limitar((t - 1.0) / (TOPO - 1.0), -0.6, 1)) + (t < 1.0 ? (t - 1.0) * -0.555 : 0);

/** Emenda do capô com o para-lama. */
export const yOmbro = (z: number) => {
  const d = limitar(z - 0.703, -0.1, 1.06);
  return 0.886 - 0.118 * d - 0.0235 * d * d;
};
export const tOmbro = (z: number) => tDeY(yOmbro(z), z);

// ------------------------------------------------------------ capô

const recuoOmbro = (z: number) => misturar(0.044, 0.03, limitar((z - 0.7) / 1.05));
const saltoOmbro = (z: number) => misturar(0.042, 0.022, limitar((z - 0.7) / 1.05));
const meioCapo = new Curva([[0.7, 0.99], [0.95, 0.948], [1.2, 0.902], [1.5, 0.842], [1.7, 0.795], [1.83, 0.76]]);
/** Vinco macio do capô: meio quase plano, abas caindo para os lados. */
export const xVinco = (z: number) => misturar(0.575, 0.465, limitar((z - 0.7) / 1.1, -0.2, 1.1));
const meiaCapo = (z: number) => meiaLargura(z) + perfilLado.em(tOmbro(z)) - recuoOmbro(z);
export function alturaCapo(x: number, z: number): number {
  const xv = xVinco(z);
  const yc = meioCapo.em(z);
  const queda = yc - yOmbro(z) - saltoOmbro(z);
  const u = Math.abs(x) - xv;
  const r = 0.035;
  const aba = u <= -r ? 0 : u >= r ? u : (u + r) ** 2 / (4 * r);
  return yc - 0.01 * Math.min(1, x / xv) ** 2 - ((queda - 0.01) / (meiaCapo(Math.min(z, 1.72)) - xv)) * aba;
}
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(Math.abs(x), z), z] };
/** Beirada do capô: a planta do carro encolhida. */
export const beiraCapo = (s: number): P3 => {
  const o = naPlanta(s);
  const p = corpo.p(s, tOmbro(o.z));
  const r = recuoOmbro(o.z);
  const x = Math.max(0, p[0] - o.nx * r);
  const z = p[2] - o.nz * r;
  return [x, alturaCapo(x, z), z];
};

// ------------------------------------------------------------ para-brisa

export const LARGURA_PB = [0.638, 0.446] as const;
/** Beirada lateral do para-brisa. */
export const beiraParabrisa = (v: number): P3 => {
  const k = 4 * v * (1 - v);
  return [misturar(LARGURA_PB[0], LARGURA_PB[1], v), misturar(0.994, 1.396, v) + 0.009 * k, misturar(0.716, 0.284, v) + 0.009 * k];
};
export const parabrisa: Mapa = {
  sinal: 1,
  p(a, v) {
    const e = beiraParabrisa(v);
    const k = 4 * v * (1 - v) * 0.013;
    const [cy, cz] = [misturar(1.004, 1.414, v) + k * 0.7, misturar(0.796, 0.302, v) + k * 0.7];
    const f = Math.abs(a) ** 2.1;
    return [a * e[0], misturar(cy, e[1], f), misturar(cz, e[2], f)];
  },
};
/** Beirada de trás do capô, paralela à base do vidro. */
export const zFundoCapo = (x: number) => parabrisa.p(Math.min(1, x / LARGURA_PB[0]), 0)[2] + 0.006;

// ------------------------------------------------------------ teto

export const Z_FIM_TETO = -1.248;
export const beiraTeto = (z: number): P3 => {
  const p = emT(z, TOPO);
  return [p[0] - 0.007, p[1] + 0.001, p[2]];
};
/** Teto entre as duas calhas: a de -1 a 1 na largura, w de 0 (frente) a 1 (traseira). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const z = misturar(f0[2] - 0.006, Z_FIM_TETO, w);
    const e = beiraTeto(z);
    const y = e[1] + 0.0205 * (1 - Math.abs(a) ** 2.4);
    return [a * misturar(f0[0] / (a || 1), e[0], suave(w / 0.05)), misturar(f0[1] + 0.003, y, suave(w / 0.08 + 0.3)), z];
  },
};

// ------------------------------------------------------------ tampa traseira

const sBaseTampa = (() => {
  const s1 = sDeZ(Z_COLC_BASE);
  return (a: number) => S_FIM - (S_FIM - s1) * a;
})();
/** Moldura e vidro da tampa: a na largura, v de 0 (dobra de baixo) a 1 (teto). */
export const tampa: Mapa = {
  sinal: -1,
  p(a, v) {
    const l = Math.sign(a) || 1;
    const b = Math.abs(a);
    const p0 = corpo.p(sBaseTampa(b), T_DOBRA);
    const e = emT(zColunaC(T_COLC_TOPO), T_COLC_TOPO);
    const f = b ** 2.6;
    const p1: P3 = [b * e[0], misturar(yTopo(-1.26) + 0.018, e[1], f), misturar(Z_FIM_TETO - 0.006, e[2], f)];
    const bojo = 4 * v * (1 - v) * 0.014;
    return [misturar(p0[0], p1[0], v) * l, misturar(p0[1], p1[1], v) + bojo * 0.66, misturar(p0[2], p1[2], v) - bojo * 0.75];
  },
};
/** v da tampa em que a altura no centro vale y. */
export const vTampa = (y: number) => raiz((v) => tampa.p(0, v)[1] - y, 0, 1);

export const normalCorpo = (s: number, t: number) => normalDe(corpo, s, t);

// ------------------------------------------------------------ para-choques

/** Quanto a planta aponta para a frente ou para trás: 0 na lateral, 1 nas pontas. */
export const pontaDe = (s: number) => suave((Math.abs(naPlanta(s).nz) - 0.05) / 0.75);
export const deslocaPlanta = (s: number, d: number, y: number): P3 => {
  const o = naPlanta(s);
  return soma([o.x, y, o.z], [o.nx, 0, o.nz], d);
};
