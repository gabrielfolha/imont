/**
 * Forma do Lumiar 4: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t). `s` anda pela planta, da ponta do nariz (x = 0)
 * pelo lado esquerdo até a traseira (x = 0). `t` é a altura nominal: na frente a linha de
 * ombro mergulha para os faróis e `yDeT` acompanha. Cada nível de altura é uma curva de
 * planta inteira, tirada das três vistas (lado, frente e cima).
 */
import { limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.304;
export const EIXO_T = -1.304;
export const Y_ARCO = 0.316;
export const RAIO_ARCO = { d: 0.37, t: 0.362 };
export const ANEL_ARCO = 0.055;
/** Altura nominal da cintura (base dos vidros). */
export const CINTURA = 0.988;

// ------------------------------------------------------------ planta

const N0 = 2.239;
/** Altura em que o nariz chega mais longe. */
const YB = 0.53;
const MEIA = 0.8865;
/** Onde a lateral passa a fazer a curva da traseira. */
const Z_CURVA = -1.1;

/** Nível do para-choque visto de cima: [x, z]. */
const planta = new Linha2(
  [
    [0, N0], [0.17, 2.2325], [0.339, 2.2125], [0.45, 2.1885], [0.55, 2.157], [0.644, 2.108], [0.716, 2.04], [0.762, 1.945],
    [0.794, 1.83], [0.824, 1.71], [0.851, 1.58], [0.8725, 1.44], [0.883, 1.28], [0.8855, 1.1], [0.881, 0.85], [0.8745, 0.5], [0.872, 0], [0.874, -0.5], [0.88, -0.9],
    [0.8855, -1.2], [MEIA, -1.42],
  ],
  true,
);
const S_CURVA = planta.sDe(1, Z_CURVA);
const S_LARGO = planta.sDe(1, 1.12);
/** Quanto a planta recua do nariz a cada distância do centro. */
const recuoPlanta = tabelar((x) => N0 - planta.p(planta.sDe(0, x, 0, S_LARGO))[1], 0, 0.885, 900);

// ------------------------------------------------------------ altura nominal

const cunha = (z: number) => 0.0408 * Math.max(0, Math.min(z, 1.65) + 0.15) ** 2;
const peso = (t: number) => suave((t - 0.5) / 0.42);
export const yDeT = (t: number, z: number) => t - cunha(z) * peso(t);
export const tDeY = (y: number, z: number) => {
  const c = cunha(z);
  return c === 0 ? y : raiz((t) => t - c * peso(t) - y, y, y + c + 1e-6);
};

// ------------------------------------------------------------ lateral

/** Recuo da chapa a cada altura: soleira, barriga, ombro, cintura e vidro deitado. */
export const perfilLado = new Perfil([
  [0.17, -0.075, 0],
  [0.208, -0.04, 0.012],
  [0.25, -0.016, 0.02],
  [0.34, -0.005, 0.04],
  [0.53, 0, 0.09],
  [0.73, -0.011, 0.07],
  [0.905, -0.038, 0.016],
  [CINTURA, -0.09, 0.02],
  [1.2, -0.197, 0.13],
  [1.385, -0.302, 0.03],
  [1.5, -0.42, 0],
]);
const recuo = (t: number, z: number) => {
  let r = perfilLado.em(t);
  // a cabine afunila para trás enquanto o para-lama traseiro continua largo
  if (z < -0.4) {
    r -= 0.036 * Math.max(0, (-0.5 - z) / 0.6) ** 1.9 * suave((t - 0.88) / 0.1);
    r -= 0.036 * suave((-0.4 - z) / 0.6) * suave((t - 0.99) / 0.25) + 0.035 * suave((-0.4 - z) / 0.9) * suave((t - 1.27) / 0.1);
  }
  return r;
};

// ------------------------------------------------------------ frente

/** Altura do perfil central em função da raiz da distância até o nariz: fica quase reta e lisa. */
const subida = new Curva([
  [0, 0], [0.13, 0.076], [0.19, 0.111], [0.272, 0.17], [0.339, 0.223], [0.444, 0.297], [0.5376, 0.349], [0.64, 0.391], [0.772, 0.434], [0.86, 0.455], [0.95, 0.468], [1.06, 0.476],
]);
/** Perfil central abaixo da ponta do nariz. */
const queixo = new Curva([[0.13, 1.99], [0.19, 2.09], [0.235, 2.16], [0.285, 2.2], [0.36, 2.222], [0.45, 2.2345], [YB, N0]], { ate: 0 });

/** Vinco do capô: nasce no canto da grade e abre para trás. */
export const xVinco = (z: number) => misturar(0.574, 0.381, limitar((z - 1.368) / 0.752, -0.35, 1.05));

/** Altura do capô e do topo dos para-lamas. Na borda da planta encosta no nariz. */
export function alturaFrente(x: number, z: number): number {
  const a = Math.min(Math.abs(x), 0.885);
  const base = subida.em(Math.sqrt(Math.max(0, N0 - z - recuoPlanta(a))));
  const d = a - xVinco(z);
  const w = 0.011;
  const queda = d <= -w ? 0 : d >= w ? d : (d + w) ** 2 / (4 * w);
  const coroa = misturar(0.0285, 0.002, suave((z - 1.3) / 0.45)) * (a / 0.62) ** 2 + 0.11 * queda;
  return YB + base - coroa * suave(base / 0.34);
}

const zFoco = (z: number) => (z < 1.1 ? z : 1.1 + 0.25 * (z - 1.1));
function pontoFrente(x0: number, z0: number, y: number, r: number): P2 {
  if (y <= YB) return [x0 * (1 + r / MEIA), 1.28 + ((z0 - 1.28) * (queixo.em(y) - 1.28)) / (N0 - 1.28)];
  const zf = zFoco(z0);
  const k = raiz((l) => alturaFrente(x0 * (1 - l), misturar(z0, zf, l)) - y, 0, 1);
  return [x0 * (1 - k), misturar(z0, zf, k)];
}

// ------------------------------------------------------------ traseira

/** Perfil central da traseira: tampa, vidro e, embaixo, o para-choque. */
const caudaAlta = new Curva([[0.6, -1.968], [0.72, -1.957], [0.8, -1.931], [0.926, -1.873], [1.05, -1.773], [1.2, -1.571], [1.295, -1.405], [1.33, -1.35]]);
const caudaBaixa = new Curva([[0.13, -1.72], [0.2, -1.86], [0.235, -1.915], [0.28, -1.955], [0.35, -1.982], [0.46, -1.999], [0.56, -2.007], [0.66, -2.008]]);
export const Y_DEGRAU = 0.634;
const cauda = (y: number) => misturar(caudaBaixa.em(y), Math.min(caudaAlta.em(Math.max(y, 0.6)), -1.398), suave((y - Y_DEGRAU + 0.009) / 0.018));
const flecha = new Curva([[0.2, 0.064], [0.9, 0.06], [1.1, 0.045], [1.3, 0.03], [1.45, 0.028]]);
/** Meia largura da tampa traseira a cada altura. */
export const xTampa = new Curva([[0.2, 0.592], [0.64, 0.592], [0.85, 0.592], [1.0, 0.584], [1.1, 0.562], [1.2, 0.53], [1.3, 0.492], [1.42, 0.45]]);

const C_CANTO = 0.94;
export const S_TAMPA = S_CURVA + C_CANTO;
export const S_FIM = S_TAMPA + 0.6;
const xLado = (z: number, y: number) => planta.p(planta.sDe(1, z))[0] + recuo(y, z);
const pe = tabelar((y) => xLado(Z_CURVA, y), 0.13, 1.5, 700);
const incl = tabelar((y) => (xLado(Z_CURVA + 2e-3, y) - xLado(Z_CURVA - 2e-3, y)) / 4e-3, 0.13, 1.5, 700);

function canto(u: number, y: number): P2 {
  const zt = cauda(y) + flecha.em(y);
  const xt = xTampa.em(y);
  const x0 = pe(y);
  const L1 = 0.62 * (Z_CURVA - zt);
  const L2 = 0.5 * (x0 - xt) + 0.015;
  const b: P2[] = [[x0, Z_CURVA], [x0 - incl(y) * L1, Z_CURVA - L1], [xt + L2, zt + (2 * flecha.em(y) * L2) / xt], [xt, zt]];
  const v = 1 - u;
  const f = (k: 0 | 1) => v ** 3 * b[0]![k] + 3 * v * v * u * b[1]![k] + 3 * v * u * u * b[2]![k] + u ** 3 * b[3]![k];
  return [f(0), f(1)];
}
/** Parâmetro do canto em passos iguais de comprimento, medidos na altura da lanterna. */
const passoCanto = (() => {
  const n = 200;
  const c = [0];
  for (let i = 1; i <= n; i++) {
    const [a, b] = [canto((i - 1) / n, 0.75), canto(i / n, 0.75)];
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

const zNominal = (s: number) => (s <= S_CURVA ? planta.p(s)[1] : -1.1);

function pontoCorpo(s: number, t: number, y: number): P3 {
  if (s < 0 || s > S_FIM) {
    const p = pontoCorpo(s < 0 ? -s : 2 * S_FIM - s, t, y);
    return [-p[0], p[1], p[2]];
  }
  if (s > S_TAMPA) {
    const w = (S_FIM - s) / (S_FIM - S_TAMPA);
    return [xTampa.em(y) * w, y, cauda(y) + flecha.em(y) * w * w];
  }
  if (s > S_CURVA) {
    const [x, z] = canto(passoCanto.em((s - S_CURVA) / C_CANTO), y);
    return [x, y, z];
  }
  const [x0, z0] = planta.p(s);
  const r = recuo(t, z0);
  const k = suave((z0 - 1.2) / 0.42);
  if (k === 0) return [x0 + r, y, z0];
  const [fx, fz] = pontoFrente(x0, z0, y, r);
  return [misturar(x0 + r, fx, k), y, misturar(z0, fz, k)];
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
  const s = raiz((q) => emY(q, y).p[2] - z, 0.02, S_TAMPA);
  return [s, emY(s, y).t];
};
/** (s, t) do ponto que está em (x, y) na vista de frente. */
export const deFrente = (x: number, y: number): P2 => {
  const s = x <= 0 ? 0 : raiz((q) => emY(q, y).p[0] - x, 0, S_LARGO);
  return [s, emY(s, y).t];
};
/** (s, t) do ponto que está em (x, y) na vista de trás. */
export const deTras = (x: number, y: number): P2 => {
  const s = x <= 0 ? S_FIM : raiz((q) => emY(q, y).p[0] - x, S_CURVA + 0.25, S_FIM);
  return [s, y];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));

// ------------------------------------------------------------ linhas da vista de lado

const porZ = (pts: P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));
/** Arco de cima dos vidros laterais. */
export const arcoVidro = porZ([
  [1.063, 0.957], [0.879, 1.064], [0.64, 1.193], [0.4, 1.294], [0.162, 1.355], [-0.076, 1.382], [-0.315, 1.386], [-0.554, 1.37], [-0.793, 1.335], [-1.03, 1.281], [-1.27, 1.193], [-1.47, 1.099], [-1.545, 1.056],
]);
export const Z_BICO = -1.545;
/** Base dos vidros. */
export const baseVidro = porZ([[1.063, 0.94], [0.903, 0.948], [0.449, 0.976], [-0.148, 0.991], [-0.6, 0.994], [-1.1, 0.991], [-1.4, 0.976]]);
/** Emenda entre a lateral e o para-brisa, depois entre a lateral e o teto. */
export const calha = porZ([
  [1.177, 0.976], [0.974, 1.095], [0.76, 1.205], [0.55, 1.296], [0.33, 1.367], [0.162, 1.404], [-0.076, 1.43], [-0.315, 1.4365], [-0.793, 1.413], [-1.03, 1.388], [-1.33, 1.342],
]);
export const Z_COLA_BASE = 1.177;
export const Z_COLA_TOPO = 0.33;
export const Z_FIM_CALHA = -1.3;

// ------------------------------------------------------------ capô

/** Emenda lateral do capô: reta vista de cima, do pé da coluna à ponta do farol. */
export const X_CAPO = 0.748;
export const Z_PONTA_FAROL = 1.64;
/** Altura e (s, t) da emenda do capô no próprio corpo, a cada z. */
const emendaZ = (z: number) => {
  let y = alturaFrente(X_CAPO, z);
  for (let i = 0; i < 2; i++) y = raiz((q) => corpo.p(...lado(z, q))[0] - X_CAPO, y + 0.05, y - 0.06);
  return y;
};
const nosEmenda = [1.1, 1.18, 1.26, 1.34, 1.42, 1.5, 1.58, 1.66, 1.74].map((z): P2 => [z, emendaZ(z)]);
export const yEmendaCapo = new Curva(nosEmenda);
const acerto = new Curva([...nosEmenda.map(([z, y]): P2 => [z, y - alturaFrente(X_CAPO, z)]), [1.86, 0], [2.0, 0]]);
export const alturaCapo = (x: number, z: number) => alturaFrente(x, z) + acerto.em(limitar(z, 1.1, 2)) * (Math.abs(x) / X_CAPO) ** 4;
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };
/** Beirada de trás do capô, sobre a churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.4], [0.409, 1.357], [0.644, 1.262], [0.8, 1.13]], { de: 0 });
/** z do capô numa altura dada, para cada x: o contrário de `alturaCapo`. */
export const zCapo = (x: number, y: number) => raiz((z) => alturaCapo(x, z) - y, 1.3, N0 - recuoPlanta(Math.min(x, 0.885)));

// ------------------------------------------------------------ para-brisa e teto

const meioVidro = new Linha2([[1.275, 0.997], [1.19, 1.043], [0.974, 1.156], [0.76, 1.256], [0.545, 1.335], [0.345, 1.392]]);
const beiraVidro = new Linha2([1.165, 0.95, 0.74, 0.54, 0.335].map((z): P2 => [z, calha.em(z)]));
const xBeira = new Curva([1.165, 0.95, 0.74, 0.54, 0.335].map((z): P2 => [-z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beiraVidro.p(v * beiraVidro.fim);
  return [xBeira.em(-z) - 0.016, y + 0.006, z + 0.004];
};
export const parabrisa: Mapa = {
  sinal: 1,
  p(a, v) {
    const e = beiraParabrisa(v);
    const [cz, cy] = meioVidro.p(v * meioVidro.fim);
    const f = Math.abs(a) ** 2.2;
    return [a * e[0], misturar(cy, e[1], f), misturar(cz, e[2], f)];
  },
};

const centroTeto = porZ([[-1.42, 1.325], [-1.27, 1.363], [-1.032, 1.407], [-0.793, 1.435], [-0.554, 1.452], [-0.315, 1.458], [-0.076, 1.4525], [0.162, 1.43], [0.345, 1.393], [0.545, 1.336]]);
const xCalha = new Curva([-1.3, -1.1, -0.85, -0.6, -0.35, -0.1, 0.12, 0.33].map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.011, calha.em(z) + 0.004, z];
export const Z_FIM_TETO = -1.29;
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (aerofólio). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const b = Math.abs(a);
    const z = misturar(f0[2] - 0.005, Z_FIM_TETO + 0.01 * b * b, w);
    const e = beiraTeto(limitar(z, Z_FIM_CALHA, Z_COLA_TOPO));
    const f = 0.45 * b ** 2 + 0.55 * b ** 6;
    const y = misturar(centroTeto.em(z), e[1], f);
    return [a * e[0], misturar(f0[1] + 0.003, y, suave(w / 0.09 + 0.35)), z];
  },
};

export const zCauda = (y: number) => cauda(y);
