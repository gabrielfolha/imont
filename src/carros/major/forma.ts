/**
 * Forma do Trilha Major: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t). `s` anda pela planta, da ponta do nariz (x = 0)
 * pelo lado esquerdo até a traseira (x = 0). `t` é a altura nominal: os vincos da lateral
 * sobem para trás e o teto desce, e `yDeT` acompanha os dois, então cada vinco fica em um
 * `t` constante e a malha tem sempre uma linha em cima dele.
 */
import { limitar, misturar, normalDe, normalizar, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.397;
export const EIXO_T = -1.397;
/** Alturas nominais dos vincos: friso baixo da porta, ombro, cintura e quina do teto. */
export const T_FRISO = 0.49;
export const T_OMBRO = 1.056;
export const T_CINTURA = 1.172;
export const T_TETO = 1.618;

const porZ = (pts: readonly P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));

// ------------------------------------------------------------ planta

const MEIA = 0.902;
/** Onde a lateral passa a fazer a curva da traseira. */
const Z_CURVA = -1.62;

/** Contorno visto de cima na altura do para-choque: [x, z]. */
const planta = new Linha2(
  [
    [0, 2.327], [0.13, 2.32], [0.26, 2.294], [0.36, 2.265], [0.45, 2.234], [0.54, 2.194], [0.62, 2.147], [0.69, 2.092], [0.748, 2.025], [0.791, 1.945], [0.826, 1.85],
    [0.855, 1.74], [0.876, 1.62], [0.89, 1.48], [0.898, 1.3], [0.901, 1.1], [MEIA, 0.85], [MEIA, 0.4], [MEIA, 0], [MEIA, -0.45], [0.903, -0.9], [0.9035, -1.2], [0.902, -1.42], [0.897, Z_CURVA], [0.891, -1.75],
  ],
  true,
);
const S_CURVA = planta.sDe(1, Z_CURVA);
const S_LARGO = planta.sDe(1, 1.0);
const normalPlanta = (eixo: 0 | 1) =>
  tabelar((s) => {
    const [a, b] = [planta.p(s - 1e-3), planta.p(s + 1e-3)];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    return (eixo === 0 ? -dz : dx) / Math.hypot(dx, dz);
  }, 0, S_CURVA, 900);
const nxPlanta = normalPlanta(0);
const nzPlanta = normalPlanta(1);

// ------------------------------------------------------------ altura nominal

/** Quanto ombro e cintura sobem ou descem em cada z. */
const cunha = porZ([[2.4, -0.156], [2.1, -0.156], [2.0, -0.155], [1.9, -0.146], [1.8, -0.124], [1.7, -0.106], [1.5, -0.088], [1.2, -0.062], [0.9, -0.036], [0.4, -0.015], [0, 0], [-0.6, 0.022], [-1.2, 0.044], [-1.7, 0.06], [-1.9, 0.065]]);
/** O mesmo para a quina do teto. */
const cunhaTeto = porZ([[1.0, -0.06], [0.7, -0.055], [0.45, -0.04], [0.31, -0.027], [0.03, 0], [-0.25, 0.014], [-0.54, 0.017], [-0.83, 0.011], [-1.12, 0.001], [-1.42, -0.013], [-1.62, -0.022], [-1.9, -0.04]]);
/** O mesmo para o friso baixo das portas. */
const cunhaFriso = porZ([[1.3, 0], [1.1, -0.02], [0.865, -0.04], [0.764, -0.037], [0.628, -0.021], [0.457, -0.011], [0.11, 0], [-0.19, 0.011], [-0.5, 0.022], [-0.8, 0.021], [-0.95, 0.014], [-1.1, 0.006], [-1.3, 0]]);

const pesoFriso = (t: number) => suave((t - 0.3) / 0.19) * (1 - suave((t - 0.5) / 0.4));
export const yDeT = (t: number, z: number) => {
  let y = t;
  if (t > 0.3 && t < 0.9 && z < 1.3 && z > -1.3) y += cunhaFriso.em(z) * pesoFriso(t);
  if (t <= 0.5) return y;
  const c = cunha.em(z);
  if (t <= T_CINTURA) return y + c * suave((t - 0.5) / 0.5);
  return y + misturar(c, cunhaTeto.em(limitar(z, -1.9, 1)), limitar((t - T_CINTURA) / (T_TETO - T_CINTURA)));
};
export const tDeY = (y: number, z: number) => (y <= 0.3 ? y : raiz((t) => yDeT(t, z) - y, y - 0.12, y + 0.2));

// ------------------------------------------------------------ lateral

/** Recuo da chapa a cada altura nominal, medido da meia largura. */
export const perfilLado = new Perfil([
  [0.17, -0.17, 0],
  [0.25, -0.072, 0.015],
  [0.3, -0.04, 0.015],
  [0.335, -0.019, 0.01],
  [0.38, -0.013, 0.01],
  [0.4, -0.003, 0.006],
  [T_FRISO - 0.004, -0.002, 0.006],
  [T_FRISO + 0.018, -0.028, 0.01],
  [0.56, -0.027, 0.03],
  [0.69, -0.01, 0.07],
  [0.9, 0, 0.09],
  [T_OMBRO, -0.018, 0.032],
  [T_CINTURA, -0.096, 0.02],
  [1.585, -0.269, 0.02],
  [T_TETO, -0.303, 0.014],
  [1.643, -0.352, 0.01],
  [1.66, -0.43, 0],
]);
/** Para-choques, na frente e atrás das rodas: sem friso, com a beirada de baixo mais cheia. */
const perfilChoque = new Perfil([
  [0.17, -0.17, 0],
  [0.25, -0.07, 0.015],
  [0.3, -0.03, 0.02],
  [0.36, -0.012, 0.03],
  [0.45, -0.006, 0.04],
  [0.6, -0.013, 0.06],
  [0.69, -0.01, 0.05],
  [0.9, 0, 0.09],
  [T_OMBRO, -0.018, 0.032],
  [T_CINTURA, -0.096, 0.02],
]);
const afunilaCintura = porZ([[-0.8, 0], [-1.0, -0.004], [-1.2, -0.013], [-1.55, -0.024], [-1.9, -0.032]]);
const afunilaTeto = porZ([[-0.8, 0], [-1.0, -0.005], [-1.2, -0.018], [-1.55, -0.046], [-1.9, -0.06]]);
const recuo = (t: number, z: number) => {
  let r = perfilLado.em(t);
  if (t < 1) {
    const k = suave((Math.abs(z) - 1.25) / 0.2);
    if (k > 0) r = misturar(r, perfilChoque.em(t), k);
  }
  if (z < -0.8 && t > 1) r += misturar(afunilaCintura.em(z), afunilaTeto.em(z), limitar((t - T_CINTURA) / 0.4)) * suave((t - 1) / 0.17);
  return r;
};

// ------------------------------------------------------------ frente

/** Quanto a cara do carro recua da planta em cada altura. */
const cara = new Curva([[0.2, -0.33], [0.25, -0.21], [0.3, -0.13], [0.356, -0.058], [0.395, -0.028], [0.444, -0.008], [0.52, -0.002], [0.6, 0], [0.68, -0.001], [0.745, -0.005], [0.797, -0.021], [0.85, -0.041], [0.9, -0.046], [0.945, -0.049], [0.985, -0.06], [1.03, -0.1], [1.1, -0.2]]);

// ------------------------------------------------------------ traseira

/** Beiral acima das lanternas, onde nasce o vidro. */
export const Y_BEIRAL = 1.236;
/** Perfil central da traseira, sem o ressalto do para-choque, que é relevo da chapa dele. */
const caudaTampa = new Curva([[0.2, -2.1], [0.24, -2.17], [0.3, -2.29], [0.36, -2.356], [0.41, -2.385], [0.45, -2.398], [0.535, -2.4115], [0.62, -2.4125], [0.74, -2.415], [0.85, -2.416], [0.92, -2.413], [0.98, -2.403], [1.05, -2.383], [1.11, -2.358], [1.14, -2.347], [1.19, -2.341], [1.25, -2.338]]);
const caudaVidro = new Curva([[1.2, -2.284], [1.24, -2.262], [1.298, -2.232], [1.379, -2.192], [1.44, -2.163], [1.502, -2.135], [1.6, -2.09]]);
const beiral = (y: number) => suave((y - Y_BEIRAL + 0.007) / 0.014);
const cauda = (y: number) => {
  const a = caudaTampa.em(y);
  const k = beiral(y);
  return k === 0 ? a : misturar(a, caudaVidro.em(y), k);
};
const flecha = (y: number) => misturar(misturar(0.067, 0.041, suave((y - 0.9) / 0.22)), 0.058, beiral(y));
/** Meia largura do trecho central da traseira. */
const X_CENTRO = 0.5;

const xLado = (z: number, y: number) => planta.p(planta.sDe(1, z))[0] + recuo(tDeY(y, Z_CURVA), z);
const pe = tabelar((y) => xLado(Z_CURVA, y), 0.17, 1.62, 900);
const incl = tabelar((y) => (xLado(Z_CURVA + 0.01, y) - xLado(Z_CURVA - 0.01, y)) / 0.02, 0.17, 1.62, 900);

function canto(u: number, y: number): P2 {
  const f = flecha(y);
  const zt = cauda(y) + f;
  const x0 = pe(y);
  const k = beiral(y);
  const L1 = misturar(0.61, 0.77, k) * (Z_CURVA - zt);
  const L2 = misturar(0.26, 0.16, k);
  const b: P2[] = [[x0, Z_CURVA], [x0 - incl(y) * L1, Z_CURVA - L1], [X_CENTRO + L2, zt + (2 * f * L2) / X_CENTRO], [X_CENTRO, zt]];
  const v = 1 - u;
  const g = (i: 0 | 1) => v ** 3 * b[0]![i] + 3 * v * v * u * b[1]![i] + 3 * v * u * u * b[2]![i] + u ** 3 * b[3]![i];
  return [g(0), g(1)];
}
const C_CANTO = 0.95;
export const S_CENTRO = S_CURVA + C_CANTO;
export const S_FIM = S_CENTRO + X_CENTRO;
/** Parâmetro do canto em passos iguais de comprimento, medidos na altura da lanterna. */
const passoCanto = (() => {
  const n = 200;
  const c = [0];
  for (let i = 1; i <= n; i++) {
    const [a, b] = [canto((i - 1) / n, 1.0), canto(i / n, 1.0)];
    c.push(c[i - 1]! + Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  const pts = Array.from({ length: 13 }, (_, k): P2 => {
    const alvo = (c[n]! * k) / 12;
    const i = Math.max(1, c.findIndex((q) => q >= alvo - 1e-9));
    return [k / 12, k === 0 ? 0 : (i - 1 + (alvo - c[i - 1]!) / (c[i]! - c[i - 1]!)) / n];
  });
  return new Curva(pts);
})();

// ------------------------------------------------------------ corpo

const zNominal = (s: number) => (s <= S_CURVA ? planta.p(s)[1] : Z_CURVA);

function pontoCorpo(s: number, t: number, y: number): P3 {
  if (s < 0 || s > S_FIM) {
    const p = pontoCorpo(s < 0 ? -s : 2 * S_FIM - s, t, y);
    return [-p[0], p[1], p[2]];
  }
  if (s > S_CENTRO) {
    const w = (S_FIM - s) / X_CENTRO;
    return [X_CENTRO * w, y, cauda(y) + flecha(y) * w * w];
  }
  if (s > S_CURVA) {
    const [x, z] = canto(passoCanto.em((s - S_CURVA) / C_CANTO), y);
    return [x, y, z];
  }
  const [x0, z0] = planta.p(s);
  if (z0 < 1.05) return [x0 + recuo(t, z0), y, z0];
  const [nx, nz] = [nxPlanta(s), nzPlanta(s)];
  const k = suave((nx - 0.42) / 0.5);
  const d = k === 0 ? cara.em(y) : k === 1 ? recuo(t, z0) : misturar(cara.em(y), recuo(t, z0), k);
  const w = suave((z0 - 1.05) / 0.3);
  return [x0 + d * misturar(1, nx, w), y, z0 + d * nz * w];
}

/** Superfície do corpo. Aceita um relevo extra, medido para fora da chapa. */
export const corpoCom = (relevo?: (s: number, t: number, p: P3) => number): Mapa => {
  const liso: Mapa = {
    sinal: 1,
    p(s, t) {
      const z = zNominal(Math.min(Math.abs(s), 2 * S_FIM - s));
      return pontoCorpo(s, t, yDeT(t, z));
    },
  };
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

const emY = (s: number, y: number) => {
  const t = tDeY(y, zNominal(s));
  return { t, p: pontoCorpo(s, t, y) };
};
/** (s, t) do ponto da lateral que está em (z, y) na vista de lado. */
export const lado = (z: number, y: number): P2 => {
  const s = raiz((q) => emY(q, y).p[2] - z, 0.02, S_CENTRO);
  return [s, emY(s, y).t];
};
/** (s, t) do ponto que está em (x, y) na vista de frente. */
export const deFrente = (x: number, y: number): P2 => {
  const s = x <= 0 ? 0 : raiz((q) => emY(q, y).p[0] - x, 0, S_LARGO);
  return [s, emY(s, y).t];
};
/** (s, t) do ponto que está em (x, y) na vista de trás. */
export const deTras = (x: number, y: number): P2 => {
  const s = x <= 0 ? S_FIM : raiz((q) => emY(q, y).p[0] - x, S_CURVA + 0.3, S_FIM);
  return [s, emY(s, y).t];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));
/** Altura nominal na frente e atrás, onde ela só depende da altura real. */
export const tf = (y: number) => tDeY(y, 2.3);
export const tt = (y: number) => tDeY(y, Z_CURVA);

// ------------------------------------------------------------ capô

/** Canto da frente do capô, junto da ponta do farol, e o pé da coluna. */
export const Z_CAPO_D = 1.845;
export const Z_CAPO_T = 1.16;
/** Emenda do capô com o para-lama: corre na altura nominal da cintura. */
export const emendaCapo = (z: number): P3 => {
  const s = raiz((q) => corpo.p(q, T_CINTURA)[2] - z, 0.02, S_LARGO + 0.6);
  return corpo.p(s, T_CINTURA);
};
export const emendaCapoST = (z: number): P2 => [raiz((q) => corpo.p(q, T_CINTURA)[2] - z, 0.02, S_LARGO + 0.6), T_CINTURA];

const Y_LABIO = 0.985;
/** z da beirada da frente do capô, para cada x. */
const labio = tabelar((x) => corpo.p(...deFrente(x, Y_LABIO))[2], 0, 0.8, 400);
const zLabio = (x: number) => labio(Math.min(Math.abs(x), 0.8));
/** Altura do capô no meio, pela distância até a beirada da frente. */
const subida = new Curva([[0, 0.985], [0.02, 1.0045], [0.045, 1.026], [0.072, 1.045], [0.12, 1.069], [0.168, 1.086], [0.265, 1.109], [0.363, 1.128], [0.461, 1.143], [0.559, 1.158], [0.658, 1.169], [0.757, 1.181], [0.856, 1.194], [0.93, 1.205], [1.1, 1.226]]);
/** Quanto a lateral do capô fica abaixo do meio, na mesma distância. */
const queda = new Curva([[0, 0], [0.05, 0.002], [0.1, 0.01], [0.2, 0.026], [0.364, 0.044], [0.53, 0.054], [0.67, 0.06], [0.9, 0.066]]);
/** Vinco do capô: sai do canto da grade e abre até o pé da coluna. */
export const xVinco = (z: number) => misturar(0.6, 0.46, limitar((z - 1.2) / 0.9, -0.3, 1.1));
const capoBruto = (x: number, z: number) => {
  const a = Math.abs(x);
  const u = Math.max(-0.02, zLabio(a) - z);
  const v = xVinco(z);
  const w = 0.02;
  const d = a - v;
  const fora = d <= -w ? 0 : d >= w ? d : (d + w) ** 2 / (4 * w);
  const forma = 0.16 * (a / v) ** 2 + (0.84 * fora) / (0.78 - v);
  return subida.em(u) - queda.em(Math.max(0, u)) * forma;
};
const nosCapo = [1.1, 1.16, 1.25, 1.35, 1.45, 1.55, 1.65, 1.74, 1.8, Z_CAPO_D].map((z) => {
  const [x, y] = emendaCapo(z);
  return { z, x, d: y - capoBruto(x, z) };
});
const xEmenda = porZ(nosCapo.map(({ z, x }): P2 => [z, x]));
const acerto = porZ([...nosCapo.map(({ z, d }): P2 => [z, d]), [1.93, 0], [2.05, 0], [2.4, 0]]);
export const xEmendaCapo = (z: number) => xEmenda.em(limitar(z, 1.05, Z_CAPO_D));
export const alturaCapo = (x: number, z: number) => capoBruto(x, z) + acerto.em(limitar(z, 1.05, 2.4)) * Math.min(1.2, Math.abs(x) / xEmendaCapo(z)) ** 5;
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };
/** Beirada de trás do capô, sobre a churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.345], [0.3, 1.33], [0.55, 1.275], [0.7, 1.21], [0.8, 1.15]], { de: 0 });
export const zFrenteCapo = (x: number) => zLabio(x);

// ------------------------------------------------------------ vidros da frente e teto

/** Emenda entre a lateral e o para-brisa, depois entre a lateral e o teto. */
export const Z_COLA_BASE = 1.075;
export const Z_COLA_TOPO = 0.32;
export const Z_FIM_TETO = -1.93;
const calhaVidro = porZ([[1.13, 1.112], [1.017, 1.176], [0.9, 1.246], [0.75, 1.334], [0.576, 1.431], [0.45, 1.495], [0.32, 1.555], [0.2, 1.6]]);
/** Altura da calha na lateral. No teto ela corre na altura nominal logo acima da quina. */
const T_CALHA = 1.632;
export const calha = (z: number) => {
  if (z >= Z_COLA_TOPO) return calhaVidro.em(z);
  return misturar(yDeT(T_CALHA, z), calhaVidro.em(z), suave((z - 0.12) / (Z_COLA_TOPO - 0.12)));
};

const meioVidro = new Linha2([[1.2, 1.2], [1.173, 1.217], [1.113, 1.248], [1.013, 1.315], [0.913, 1.379], [0.812, 1.443], [0.711, 1.498], [0.609, 1.543], [0.507, 1.587], [0.404, 1.622], [0.31, 1.6465]]);
const zsBeira = [1.075, 0.95, 0.82, 0.69, 0.56, 0.44, 0.33];
const beiraVidro = new Linha2(zsBeira.map((z): P2 => [z, calha(z)]));
const xBeira = new Curva(zsBeira.map((z): P2 => [-z, noLado(z, calha(z))[0]]));
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beiraVidro.p(v * beiraVidro.fim);
  return [xBeira.em(-z) - 0.02, y + 0.008, z + 0.008];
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

const centroTeto = porZ([[0.4, 1.6235], [0.3, 1.6485], [0.1, 1.667], [-0.1, 1.675], [-0.4, 1.678], [-0.8, 1.673], [-1.2, 1.66], [-1.6, 1.638], [-1.9, 1.613], [-2.06, 1.595], [-2.13, 1.584]]);
const zsTeto = [-1.93, -1.75, -1.5, -1.2, -0.9, -0.6, -0.3, -0.05, 0.12, 0.22, 0.32];
const xCalha = porZ(zsTeto.map((z): P2 => [z, noLado(z, calha(z))[0]]));
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.007, calha(z) + 0.003, z];
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (aerofólio). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const b = Math.abs(a);
    const z = misturar(f0[2] - 0.005, Z_FIM_TETO, w);
    const e = beiraTeto(limitar(z, Z_FIM_TETO, Z_COLA_TOPO));
    const f = 0.6 * b ** 2 + 0.4 * b ** 7;
    const y = misturar(centroTeto.em(z), e[1], f);
    return [a * e[0], misturar(f0[1] + 0.003, y, suave(w / 0.06 + 0.35)), z];
  },
};
export const alturaTeto = (x: number, z: number) => {
  const e = beiraTeto(limitar(z, Z_FIM_TETO, Z_COLA_TOPO));
  const b = Math.min(1, Math.abs(x) / e[0]);
  return misturar(centroTeto.em(z), e[1], 0.6 * b ** 2 + 0.4 * b ** 7);
};
export const zCauda = (y: number) => cauda(y);
export const direcao = (a: P3, b: P3): P3 => normalizar([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);

// ------------------------------------------------------------ linhas da vista de lado

/** Borda de fora do friso cromado que contorna os vidros, da coluna A ao cotovelo de trás. */
export const cromado = porZ([
  [0.862, 1.17], [0.82, 1.216], [0.75, 1.281], [0.663, 1.336], [0.576, 1.387], [0.488, 1.437], [0.399, 1.485], [0.31, 1.525], [0.22, 1.554], [0.13, 1.572], [0.039, 1.581], [-0.145, 1.587], [-0.276, 1.591], [-0.517, 1.594], [-0.801, 1.588], [-1.12, 1.578], [-1.283, 1.567], [-1.44, 1.554], [-1.519, 1.543], [-1.579, 1.523], [-1.659, 1.468], [-1.762, 1.377], [-1.844, 1.305],
]);
export const Z_COTOVELO = -1.876;
/** Base dos vidros, onde a porta termina. */
export const baseVidro = porZ([[0.9, 1.146], [0.825, 1.149], [0.478, 1.16], [-0.235, 1.182], [-0.973, 1.203], [-1.218, 1.21], [-1.737, 1.223], [-1.9, 1.228]]);

/** Curvas do arco de roda em (z, y), de trás para a frente do carro ao contrário: da ponta dianteira à traseira. */
export const ARCO_D = {
  fora: new Linha2([[1.775, 0.292], [1.797, 0.375], [1.8, 0.463], [1.78, 0.543], [1.75, 0.652], [1.713, 0.745], [1.666, 0.812], [1.611, 0.843], [1.531, 0.864], [1.385, 0.88], [1.221, 0.88], [1.122, 0.869], [1.055, 0.842], [0.995, 0.775], [0.951, 0.699], [0.907, 0.598], [0.87, 0.474], [0.856, 0.38], [0.852, 0.292]]),
  dentro: new Linha2([[1.722, 0.282], [1.719, 0.346], [1.71, 0.463], [1.681, 0.58], [1.651, 0.663], [1.621, 0.739], [1.587, 0.781], [1.526, 0.803], [1.381, 0.819], [1.218, 0.82], [1.119, 0.811], [1.06, 0.783], [1.017, 0.716], [0.973, 0.615], [0.936, 0.488], [0.908, 0.37], [0.89, 0.282]]),
};
export const ARCO_T = {
  fora: new Linha2([[-0.918, 0.292], [-0.922, 0.4], [-0.944, 0.508], [-0.974, 0.58], [-1.008, 0.67], [-1.042, 0.749], [-1.087, 0.811], [-1.141, 0.844], [-1.242, 0.862], [-1.409, 0.874], [-1.578, 0.872], [-1.654, 0.858], [-1.716, 0.819], [-1.762, 0.751], [-1.794, 0.664], [-1.812, 0.58], [-1.812, 0.47], [-1.79, 0.36]]),
  dentro: new Linha2([[-0.96, 0.282], [-0.969, 0.341], [-1.003, 0.44], [-1.045, 0.565], [-1.087, 0.673], [-1.131, 0.741], [-1.176, 0.778], [-1.248, 0.791], [-1.407, 0.811], [-1.576, 0.81], [-1.642, 0.79], [-1.692, 0.727], [-1.723, 0.646], [-1.745, 0.556], [-1.757, 0.465], [-1.741, 0.383], [-1.73, 0.34]]),
};

/** Meia largura da carroceria ao longo da traseira, na altura do para-choque. */
export const S_CANTO = S_CURVA;
export const xNaTraseira = tabelar((q) => corpo.p(q, tDeY(0.75, Z_CURVA))[0], S_CURVA, S_FIM, 400);
export const yTraseira = (t: number) => yDeT(t, Z_CURVA);
