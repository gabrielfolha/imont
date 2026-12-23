/**
 * Forma do carro: só funções, nenhuma malha. Medidas de projeto em metros.
 *
 * O corpo inteiro é uma superfície única M(s, t):
 *  - `s` anda pela planta do carro, da ponta do nariz (x=0) pelo lado esquerdo até a traseira (x=0);
 *  - `t` é a altura nominal; a linha de cintura sobe de leve para trás, então y sai de `yDeT`.
 * Portas, para-lamas, faróis e para-choques são recortes nesse plano (s, t).
 */
import { limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';

export const EIXO_D = 1.18;
export const EIXO_T = -1.18;
export const RAIO_ARCO = 0.332;
export const ANEL_ARCO = 0.052;
export const Y_ARCO = 0.302;
/** Altura nominal da cintura (base dos vidros). */
export const CINTURA = 0.866;

const CUNHA = 0.0136;
export const yDeT = (t: number, z: number) => t - CUNHA * z * limitar((t - 0.2) / 0.5);
export const tDeY = (y: number, z: number) => {
  let t = y;
  for (let i = 0; i < 5; i++) t = y + CUNHA * z * limitar((t - 0.2) / 0.5);
  return t;
};

// ------------------------------------------------------------ planta

const meiaLargura = (z: number) => 0.79 - 0.0172 * ((z + 0.15) / 1.45) ** 2;
const narizZ = (x: number) => 1.874 - 0.04 * (x / 0.76) ** 2;
const caudaZ = (x: number) => -1.778 + 0.03 * (x / 0.76) ** 2;

interface Amostra {
  x: number;
  z: number;
  nx: number;
  nz: number;
  s: number;
}

const planta: Amostra[] = (() => {
  const pts: [number, number][] = [];
  const canto = (a: P2, ta: P2, b: P2, tb: P2) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.42;
    for (let i = 1; i < 60; i++) {
      const t = i / 60;
      const u = 1 - t;
      const f = (k: 0 | 1) =>
        u ** 3 * a[k] + 3 * u * u * t * (a[k] + ta[k] * d) + 3 * u * t * t * (b[k] - tb[k] * d) + t ** 3 * b[k];
      pts.push([f(0), f(1)]);
    }
  };
  const X1 = 0.65;
  const Z1 = 1.752;
  const X2 = 0.68;
  const Z2 = -1.672;
  const e = 1e-3;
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
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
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

function amostra(s: number): Amostra {
  if (s <= 0) {
    // continua espelhado para a diferença finita não quebrar em x=0
    const p = s < 0 ? amostra(-s) : planta[0]!;
    return s < 0 ? { ...p, x: -p.x, nx: -p.nx } : p;
  }
  if (s >= S_FIM) {
    if (s === S_FIM) return planta[planta.length - 1]!;
    const p = amostra(2 * S_FIM - s);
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
  return {
    x: misturar(p.x, q.x, k),
    z: misturar(p.z, q.z, k),
    nx: misturar(p.nx, q.nx, k),
    nz: misturar(p.nz, q.nz, k),
    s,
  };
}

const busca = (ok: (a: Amostra) => boolean, de: number, ate: number) => {
  let a = de;
  let b = ate;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    if (ok(amostra(m))) a = m;
    else b = m;
  }
  return a;
};

/** Posição `s` de um ponto da lateral pela distância longitudinal. */
export const sDeZ = (z: number) => busca((p) => p.z > z, 0, S_FIM);
/** Posição `s` de um ponto da frente pela distância do centro. */
export const sFrente = (x: number) => busca((p) => p.x < x, 0, 0.72);
/** Posição `s` de um ponto da traseira pela distância do centro. */
export const sTras = (x: number) => busca((p) => p.x > x, S_FIM - 0.72, S_FIM);
export const zDeS = (s: number) => amostra(s).z;

// ------------------------------------------------------------ seção vertical

/** Recuo da chapa em cada altura, na lateral: soleira, barriga, vinco e cintura. */
export const perfilLado = new Perfil([
  [0.14, -0.1, 0],
  [0.198, -0.056, 0.006],
  [0.24, -0.027, 0.012],
  [0.34, -0.011, 0.04],
  [0.53, -0.001, 0.06],
  [0.64, 0, 0.03],
  [0.704, -0.002, 0.005],
  [0.715, -0.0105, 0.005],
  [0.845, -0.02, 0.01],
  [CINTURA, -0.037, 0.007],
  [1.32, -0.037 - 0.27 * (1.32 - CINTURA), 0],
]);
const perfilFrente = new Perfil([
  [0.14, -0.11, 0],
  [0.235, -0.045, 0.02],
  [0.36, -0.01, 0.03],
  [0.585, 0, 0.02],
  [0.76, -0.04, 0],
]);
const perfilTras = new Perfil([
  [0.14, -0.1, 0],
  [0.25, -0.05, 0.03],
  [0.4, -0.008, 0.05],
  [0.6, 0, 0.05],
  [0.84, -0.01, 0.012],
  [0.9, -0.05, 0],
]);

const recuoLado = (t: number, z: number) => {
  const h = Math.max(0, t - CINTURA - 0.008);
  // a cabine estreita um pouco para a frente e para trás
  return perfilLado.em(t) - 0.12 * h * h - h * 0.05 * (z + 0.3) ** 2;
};

/** Superfície do corpo. Aceita um relevo extra (alargamento do para-lama). */
export const corpoCom = (relevo?: (z: number, y: number) => number): Mapa => ({
  sinal: 1,
  p(s, t) {
    const o = amostra(s);
    const y = yDeT(t, o.z);
    const w = suave((Math.abs(o.nz) - 0.12) / 0.8);
    const lado = recuoLado(t, o.z);
    const ponta = w > 0 ? (o.nz > 0 ? perfilFrente : perfilTras).em(t) : 0;
    const d = misturar(lado, ponta, w) + (relevo?.(o.z, y) ?? 0);
    return [o.x + o.nx * d, y, o.z + o.nz * d];
  },
});
export const corpo = corpoCom();

/** Ponto da lateral por (z, t). */
export const lateral = (z: number, t: number): P2 => [sDeZ(z), t];
export const naLateral = (z: number, t: number): P3 => corpo.p(sDeZ(z), t);

// ------------------------------------------------------------ linhas de caráter (vista lateral)

/** Altura da calha do teto. */
export const yCalha = (z: number) => 1.297 - (z > -0.35 ? 0.09 : 0.054) * (z + 0.35) ** 2;
export const tCalha = (z: number) => tDeY(yCalha(z), z);

export const Z_COLA_BASE = 0.592;
export const Z_COLA_TOPO = 0.098;
export const Z_COLC_BASE = -1.664;
export const Z_COLC_TOPO = -1.215;

/** z da coluna do para-brisa e da coluna traseira em cada altura nominal. */
export const zColunaA = (t: number) => {
  const k = (t - CINTURA) / (tCalha(Z_COLA_TOPO) - CINTURA);
  return misturar(Z_COLA_BASE, Z_COLA_TOPO, k) + 0.014 * 4 * k * (1 - k);
};
export const zColunaC = (t: number) => {
  const k = (t - CINTURA) / (tCalha(Z_COLC_TOPO) - CINTURA);
  return misturar(Z_COLC_BASE, Z_COLC_TOPO, k) - 0.012 * 4 * k * (1 - k);
};

/** Ombro: altura nominal em que a lateral vira para o capô. */
export const tOmbro = (z: number) => {
  const k = limitar((0.62 - z) / (0.62 - 1.86), -0.1, 1.05);
  return misturar(0.872, 0.744, k) + 0.013 * 4 * k * (1 - k);
};

// ------------------------------------------------------------ capô

const RECUO_OMBRO = 0.024;
/** Beirada do capô: a planta do carro encolhida. */
export const beiraCapo = (s: number): P3 => {
  const o = amostra(s);
  const t = tOmbro(o.z);
  const p = corpo.p(s, t - 0.014);
  const x = Math.max(0, p[0] - o.nx * RECUO_OMBRO);
  const z = p[2] - o.nz * RECUO_OMBRO;
  return [x, alturaCapo(x, z), z];
};
const meiaCapo = (z: number) => meiaLargura(z) - 0.046;
export const FRENTE_CAPO = (x: number) => narizZ(x) - 0.036 - RECUO_OMBRO;

export function alturaCapo(x: number, z: number): number {
  const beira = yDeT(tOmbro(z), z) + 0.004;
  const k = limitar((z - 0.62) / 1.2, -0.3, 1.1);
  const coroa = misturar(0.05, 0.014, k);
  const a = Math.abs(x) / meiaCapo(z);
  // ressalto central de poucos milímetros, com vinco que converge para o nariz
  const xv = misturar(0.47, 0.36, k);
  const vinco = 0.0065 * suave((xv - Math.abs(x)) / 0.03 + 0.5) * suave((1.82 - z) / 0.12);
  return beira + coroa * (1 - a ** 2.3) + vinco;
}
export const xVinco = (z: number) => misturar(0.47, 0.36, limitar((z - 0.62) / 1.2, -0.3, 1.1));
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };

// ------------------------------------------------------------ para-brisa

const BASE_PB: P3 = [0, 0.914, 0.75];
const TOPO_PB: P3 = [0, 1.31, 0.19];
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const t = misturar(CINTURA + 0.004, tCalha(Z_COLA_TOPO) - 0.008, v);
  const p = naLateral(zColunaA(t), t);
  return [p[0] - 0.03, p[1] + 0.005, p[2] + 0.013];
};
export const parabrisa: Mapa = {
  sinal: 1,
  p(a, v) {
    const e = beiraParabrisa(v);
    const abaula = 4 * v * (1 - v) * 0.012;
    const cy = misturar(BASE_PB[1], TOPO_PB[1], v) + abaula * 0.7;
    const cz = misturar(BASE_PB[2], TOPO_PB[2], v) + abaula * 0.7;
    const f = Math.abs(a) ** 2.2;
    return [a * e[0], misturar(cy, e[1], f), misturar(cz, e[2], f)];
  },
};

// ------------------------------------------------------------ teto

const Z_PICO = -0.35;
export const Z_FIM_TETO = -1.245;
const centroTeto = (z: number) => 1.35 - (z > Z_PICO ? 0.125 : 0.0735) * (z - Z_PICO) ** 2;
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => {
  const p = naLateral(z, tCalha(z));
  return [p[0] - 0.012, p[1] + 0.004, p[2]];
};
const frenteTeto = (a: number): P3 => {
  const p = parabrisa.p(a, 1);
  return [p[0], p[1], p[2] - 0.006];
};
const zFundoTeto = (a: number) => misturar(Z_FIM_TETO, Z_COLC_TOPO, Math.abs(a) ** 2.2);
/** Teto: a de -1 a 1 na largura, w de 0 (frente) a 1 (traseira). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = frenteTeto(a);
    const z = misturar(f0[2], zFundoTeto(a), w);
    const e = beiraTeto(limitar(z, Z_COLC_TOPO, Z_COLA_TOPO));
    const b = Math.abs(a);
    const f = 0.5 * b ** 2 + 0.5 * b ** 7;
    let y = misturar(centroTeto(z), e[1], f);
    // encosta na borracha do para-brisa sem degrau
    y = misturar(f0[1] + 0.004, y, suave(w / 0.1 + 0.35));
    return [a * e[0], y, z];
  },
};

// ------------------------------------------------------------ tampa traseira

/** Posição na planta da base da tampa: a=0 no centro, a=1 na coluna traseira. */
const sBaseTampa = (() => {
  const s1 = sDeZ(Z_COLC_BASE);
  return (a: number) => S_FIM - (S_FIM - s1) * a;
})();
/** Vidro e moldura da tampa: a na largura, v de 0 (dobra de baixo) a 1 (teto). */
export const tampa: Mapa = {
  sinal: -1,
  p(a, v) {
    const s = Math.sign(a) || 1;
    const b = Math.abs(a);
    const p0 = corpo.p(sBaseTampa(b), CINTURA - 0.006);
    const p1 = teto.p(b, 1);
    const r: P3 = [misturar(p0[0], p1[0], v), misturar(p0[1], p1[1] - 0.004, v), misturar(p0[2], p1[2] - 0.004, v)];
    const bojo = 4 * v * (1 - v) * 0.016;
    return [r[0] * s, r[1] + bojo * 0.72, r[2] - bojo * 0.68];
  },
};

export const normalCorpo = (s: number, t: number) => normalDe(corpo, s, t);

// ------------------------------------------------------------ para-choques

/** Envelope dos para-choques: quanto saltam da chapa na ponta e na lateral. */
export function choque(salto: number): Mapa {
  return {
    sinal: 1,
    p(s, t) {
      const o = amostra(s);
      const w = suave((Math.abs(o.nz) - 0.05) / 0.75);
      const y = yDeT(t, o.z);
      const d = misturar(0.026, salto, w);
      return [o.x + o.nx * d, y, o.z + o.nz * d];
    },
  };
}
export const plantaDe = (s: number) => {
  const o = amostra(s);
  return { p: [o.x, 0, o.z] as P3, n: [o.nx, 0, o.nz] as P3, ponta: suave((Math.abs(o.nz) - 0.05) / 0.75) };
};
export const deslocaPlanta = (s: number, d: number): P3 => {
  const q = plantaDe(s);
  return soma(q.p, q.n, d);
};
