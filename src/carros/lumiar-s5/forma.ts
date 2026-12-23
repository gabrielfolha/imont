/**
 * Forma do Lumiar S5: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t). `s` anda pela planta, da ponta do nariz (x = 0)
 * pelo lado esquerdo até a traseira (x = 0). `t` é a altura nominal: na frente a linha de
 * ombro mergulha para os faróis e `yDeT` acompanha. O capô encosta na lateral numa linha
 * que abre da ponta do farol até a coluna, e é sobre ela que corre o friso cromado.
 */
import { limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.3635;
export const EIXO_T = -1.3635;
export const Y_ARCO = 0.334;
export const RAIO_ARCO = { d: 0.383, t: 0.378 };
export const ANEL_ARCO = 0.05;

// ------------------------------------------------------------ planta

const N0 = 2.3595;
/** Altura em que o nariz chega mais longe. */
const YB = 0.53;
const MEIA = 0.9355;
/** Onde a lateral passa a fazer a curva da traseira. */
const Z_CURVA = -1.3;

/** Nível do para-choque visto de cima: [x, z]. */
const planta = new Linha2(
  [
    [0, N0], [0.17, 2.356], [0.32, 2.336], [0.435, 2.302], [0.54, 2.245], [0.645, 2.178], [0.728, 2.112], [0.792, 2.035], [0.84, 1.94], [0.881, 1.84],
    [0.908, 1.74], [0.925, 1.62], [0.9335, 1.48], [MEIA, 1.34], [0.9325, 1.12], [0.928, 0.88], [0.9245, 0.5], [0.923, 0], [0.9245, -0.5], [0.9295, -0.9],
    [0.9345, -1.2], [MEIA, -1.42],
  ],
  true,
);
const S_CURVA = planta.sDe(1, Z_CURVA);
const S_LARGO = planta.sDe(1, 1.4);
/** Quanto a planta recua do nariz a cada distância do centro. */
const recuoPlanta = tabelar((x) => N0 - planta.p(planta.sDe(0, x, 0, S_LARGO))[1], 0, 0.934, 900);

// ------------------------------------------------------------ altura nominal

const cunha = (z: number) => 0.0222 * Math.max(0, Math.min(z, 1.65) + 0.3) ** 2;
const peso = (t: number) => suave((t - 0.55) / 0.45);
export const yDeT = (t: number, z: number) => t - cunha(z) * peso(t);
export const tDeY = (y: number, z: number) => {
  const c = cunha(z);
  return c === 0 ? y : raiz((t) => t - c * peso(t) - y, y, y + c + 1e-6);
};

// ------------------------------------------------------------ linhas da vista de lado

const porZ = (pts: P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));
/** Arco de cima dos vidros laterais, que é a beirada de baixo do trilho pintado. */
export const arcoVidro = porZ([
  [1.23, 1.028], [1.1, 1.096], [0.94, 1.177], [0.8, 1.244], [0.64, 1.312], [0.5, 1.361], [0.35, 1.4], [0.19, 1.428], [0, 1.446], [-0.26, 1.454], [-0.5, 1.449], [-0.75, 1.431], [-1.05, 1.396], [-1.25, 1.364], [-1.42, 1.333], [-1.58, 1.302],
]);
/** Emenda entre a lateral e o para-brisa, depois entre a lateral e o teto. */
export const calha = porZ([
  [1.23, 1.05], [1.1, 1.118], [0.9, 1.219], [0.7, 1.312], [0.5, 1.391], [0.34, 1.434], [0.17, 1.462], [0, 1.479], [-0.26, 1.489], [-0.5, 1.483], [-0.75, 1.463], [-1.05, 1.424], [-1.25, 1.388], [-1.42, 1.35], [-1.58, 1.311],
]);
/** Base dos vidros. Sobe um degrau na coluna de trás. */
export const baseVidro = porZ([
  [1.3, 1.01], [1.1, 1.022], [0.9, 1.032], [0.7, 1.041], [0.46, 1.052], [0.2, 1.065], [-0.05, 1.073], [-0.5, 1.079], [-0.9, 1.083], [-1.03, 1.089], [-1.12, 1.106], [-1.2, 1.119], [-1.34, 1.1235], [-1.55, 1.121], [-1.7, 1.114], [-1.86, 1.098], [-2.0, 1.08],
]);
export const Z_COLA_BASE = 1.225;
export const Z_COLA_TOPO = 0.34;
export const Z_FIM_CALHA = -1.575;
/** Onde o trilho pintado some no vidro preto. */
export const Z_FIM_TRILHO = -1.44;
/** Beirada de baixo do trilho: a do vidro, até ele afinar em ponta contra a calha. */
export const peTrilho = (z: number) => misturar(arcoVidro.em(z), calha.em(z), 0.86 * (1 - suave((z - Z_FIM_TRILHO) / 0.16)));

// ------------------------------------------------------------ lateral

/** Recuo da chapa a cada altura: soleira, barriga, ombro, cintura e vidro deitado. */
export const perfilLado = new Perfil([
  [0.14, -0.105, 0],
  [0.185, -0.058, 0.012],
  [0.23, -0.021, 0.02],
  [0.3, -0.009, 0.03],
  [0.42, -0.0125, 0.05],
  [0.57, 0, 0.09],
  [0.8, -0.0105, 0.07],
  [0.965, -0.034, 0.02],
  [1.08, -0.093, 0.04],
  [1.22, -0.158, 0.05],
  [1.33, -0.217, 0.05],
  [1.46, -0.298, 0.04],
  [1.58, -0.385, 0],
]);
/** O vinco do ombro desce da coluna de trás para a porta da frente e volta a subir no para-lama. */
const desce = porZ([[-1.5, 0], [-1.1, 0], [-0.8, 0.004], [-0.3, 0.021], [0.1, 0.035], [0.5, 0.053], [0.85, 0.064], [1.05, 0.05], [1.25, 0.022], [1.45, 0]]);
const janela = (t: number) => suave((t - 0.62) / 0.3) * suave((1.12 - t) / 0.2);
/** Beirada de cima do trilho: dali para dentro a chapa vira quase deitada. */
const tArco = tabelar((z) => tDeY(arcoVidro.em(z), z), -1.7, 1.4, 600);
const recuo = (t: number, z: number) => {
  const tt = t + (z > -1.1 && z < 1.45 ? desce.em(z) * janela(t) : 0);
  let r = perfilLado.em(tt);
  // a cabine afunila para trás enquanto o para-lama traseiro continua largo
  if (z < -0.4) {
    r -= 0.05 * ((-0.4 - z) / 0.9) ** 1.3 * suave((t - 0.95) / 0.14);
    r -= 0.092 * Math.max(0, (-0.7 - z) / 0.62) ** 1.8 * suave((t - 1.14) / 0.2);
  }
  // pé da coluna dianteira
  if (z > 0.6) r -= 0.045 * suave((z - 0.62) / 0.6) * suave((t - 1.078) / 0.03);
  const d = t - tArco(limitar(z, -1.7, 1.4));
  if (d > 0) r -= 1.75 * (d < 0.012 ? (d * d) / 0.024 : d - 0.006);
  return r;
};

// ------------------------------------------------------------ frente

/** Altura do perfil central em função da raiz da distância até o nariz: fica quase reta e lisa. */
const subida = new Curva([
  [0, 0], [0.08, 0.098], [0.15, 0.176], [0.2236, 0.247], [0.3, 0.295], [0.387, 0.333], [0.505, 0.379], [0.6, 0.418], [0.707, 0.466], [0.8185, 0.504], [0.9, 0.527], [0.972, 0.544], [1.08, 0.564],
]);
/** Perfil central abaixo da ponta do nariz. */
const queixo = new Curva([[0.13, 2.04], [0.165, 2.19], [0.19, 2.272], [0.22, 2.332], [0.27, 2.355], [0.34, 2.352], [0.43, 2.353], [YB, N0]], { ate: 0 });

/** Altura do capô e do topo dos para-lamas. Na borda da planta encosta no nariz. */
export function alturaFrente(x: number, z: number): number {
  const a = Math.min(Math.abs(x), 0.934);
  const base = subida.em(Math.sqrt(Math.max(0, N0 - z - recuoPlanta(a))));
  const coroa = 0.026 * (a / 0.8) ** 2 + 0.55 * Math.max(0, a - 0.84);
  return YB + base - coroa * suave(base / 0.34);
}

const zFoco = (z: number) => (z < 1.15 ? z : 1.15 + 0.25 * (z - 1.15));
function pontoFrente(x0: number, z0: number, y: number, r: number): P2 {
  if (y <= YB) return [x0 * (1 + r / MEIA), 1.34 + ((z0 - 1.34) * (queixo.em(y) - 1.34)) / (N0 - 1.34)];
  const zf = zFoco(z0);
  const k = raiz((l) => alturaFrente(x0 * (1 - l), misturar(z0, zf, l)) - y, 0, 1);
  return [x0 * (1 - k), misturar(z0, zf, k)];
}

// ------------------------------------------------------------ traseira

/** Perfil central da traseira: tampa, vidro e, embaixo, o para-choque que salta um degrau. */
const caudaAlta = new Curva([[0.7, -2.134], [0.8, -2.122], [0.9, -2.107], [0.97, -2.085], [1.03, -2.05], [1.094, -1.997], [1.15, -1.941], [1.22, -1.866], [1.3, -1.779], [1.36, -1.714]]);
const caudaBaixa = new Curva([[0.13, -1.86], [0.19, -2.0], [0.22, -2.075], [0.26, -2.126], [0.32, -2.15], [0.45, -2.163], [0.58, -2.1705], [0.66, -2.169], [0.75, -2.158]]);
export const Y_DEGRAU = 0.737;
const cauda = (y: number) => misturar(caudaBaixa.em(y), caudaAlta.em(Math.max(y, 0.7)), suave((y - Y_DEGRAU + 0.024) / 0.03));
const flecha = new Curva([[0.2, 0.09], [0.6, 0.094], [0.8, 0.108], [0.95, 0.14], [1.08, 0.168], [1.2, 0.166], [1.33, 0.158]]);
/** Meia largura da tampa traseira a cada altura. */
export const xTampa = new Curva([[0.2, 0.62], [0.6, 0.625], [0.78, 0.63], [0.92, 0.644], [1.06, 0.632], [1.15, 0.6], [1.25, 0.556], [1.33, 0.52]]);

const C_CANTO = 0.93;
export const S_TAMPA = S_CURVA + C_CANTO;
export const S_FIM = S_TAMPA + 0.64;
const xLado = (z: number, y: number) => planta.p(planta.sDe(1, z))[0] + recuo(y, z);
const pe = tabelar((y) => xLado(Z_CURVA, y), 0.12, 1.55, 700);
const incl = tabelar((y) => (xLado(Z_CURVA + 2e-3, y) - xLado(Z_CURVA - 2e-3, y)) / 4e-3, 0.12, 1.55, 700);

function canto(u: number, y: number): P2 {
  const zt = cauda(y) + flecha.em(y);
  const xt = xTampa.em(y);
  const x0 = pe(y);
  const L1 = 0.68 * (Z_CURVA - zt);
  const L2 = 0.42 * (x0 - xt) + 0.02;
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
    const [a, b] = [canto((i - 1) / n, 0.85), canto(i / n, 0.85)];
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

/** Linha do friso cromado na vista de lado: um traço só, liso, da ponta do capô até a coluna. */
const linhaFriso = porZ([
  [2.0, 0.8697], [1.9, 0.8942], [1.8, 0.9155], [1.7, 0.9375], [1.6, 0.957], [1.5, 0.9735], [1.38, 0.9915], [1.25, 1.0105], [1.125, 1.0275], [1.0, 1.042], [0.9, 1.0555], [0.837, 1.073], [0.773, 1.102], [0.71, 1.138], [0.665, 1.165], [0.61, 1.2],
]);
/** Onde a lateral encontra a frente o ombro ondula alguns milímetros: aqui ele volta para baixo do friso. */
const ondulacao = porZ([
  [1.9, 0], [1.85, 0.003], [1.8, 0.0062], [1.75, 0.0075], [1.7, 0.0065], [1.65, 0.0086], [1.6, 0.0122], [1.55, 0.0153], [1.5, 0.0165], [1.45, 0.011], [1.42, 0.0038], [1.39, -0.0061], [1.36, -0.0007], [1.33, 0.0085], [1.3, 0.0209], [1.27, 0.0277], [1.24, 0.0238], [1.2, 0.0182], [1.15, 0.0117], [1.1, 0.0056], [1.05, 0.0015], [1.0, 0],
]);
const acertoOmbro = (z: number, y: number) => (z <= 1 || z >= 1.9 || y < 0.8 ? 0 : ondulacao.em(z) * suave((y - linhaFriso.em(z) + 0.07) / 0.07));

const zNominal = (s: number) => (s <= S_CURVA ? planta.p(s)[1] : Z_CURVA);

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
  if (k === 0) return [x0 + r - acertoOmbro(z0, y), y, z0];
  const [fx, fz] = pontoFrente(x0, z0, y, r);
  const z = misturar(z0, fz, k);
  return [misturar(x0 + r, fx, k) - acertoOmbro(z, y), y, z];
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
  const s = x <= 0 ? S_FIM : raiz((q) => emY(q, y).p[0] - x, S_CURVA + 0.3, S_FIM);
  return [s, y];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));

// ------------------------------------------------------------ capô

/** Emenda lateral do capô vista de cima, da ponta do farol ao pé da coluna: é a linha do friso cromado. */
export const Z_PONTA_CAPO = 2.195;
export const xCapo = new Curva([[1.1, 0.834], [1.2, 0.827], [1.3, 0.8175], [1.4, 0.8045], [1.6, 0.767], [1.8, 0.707], [2.0, 0.617], [2.1, 0.561], [Z_PONTA_CAPO, 0.5], [2.32, 0.41]]);
/** Ponta de trás do farol, colada no friso. */
export const Z_PONTA_FAROL = 1.55;
/** Altura da emenda do capô no próprio corpo, a cada z. */
const emendaZ = (z: number) => {
  const x = xCapo.em(z);
  let y = alturaFrente(x, z);
  for (let i = 0; i < 2; i++) y = raiz((q) => corpo.p(...lado(z, q))[0] - x, y + 0.05, y - 0.07);
  return y;
};
const nosEmenda = [1.18, 1.26, 1.34, 1.42, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 2.1, Z_PONTA_CAPO].map((z): P2 => [z, emendaZ(z)]);
export const yEmendaCapo = new Curva(nosEmenda);
const acerto = new Curva([...nosEmenda.map(([z, y]): P2 => [z, y - alturaFrente(xCapo.em(z), z)]), [2.26, 0], [2.4, 0]]);
/** O meio do capô é abaulado e a beirada de trás cai um pouco: é a parte que o motorista enxerga. */
const peito = new Curva([[1.18, -0.004], [1.42, -0.004], [1.52, 0.003], [1.66, 0.009], [1.78, 0.0085], [1.92, 0.003], [2.05, 0], [2.4, 0]]);
export const alturaCapo = (x: number, z: number) => {
  const a = Math.abs(x);
  // duas nervuras largas, que abrem do nariz para o para-brisa
  const nervura = 0.0042 * (1 - suave((a - misturar(0.215, 0.285, limitar((2.1 - z) / 0.7))) / 0.022 + 0.5)) * suave((2.12 - z) / 0.25);
  const borda = (a / xCapo.em(limitar(z, 1.18, 2.3))) ** 4;
  return alturaFrente(x, z) + acerto.em(limitar(z, 1.18, 2.4)) * borda + nervura + peito.em(limitar(z, 1.18, 2.4)) * Math.max(0, 1 - borda);
};
/** Capô em coordenada relativa: u = 1 é a emenda do friso. */
export const capo: Mapa = {
  sinal: -1,
  p(u, z) {
    const x = u * xCapo.em(z);
    return [x, alturaCapo(x, z), z];
  },
};
/** Beirada de trás do capô, sobre a churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.425], [0.3, 1.415], [0.5, 1.383], [0.66, 1.33], [0.77, 1.262], [0.83, 1.2]], { de: 0 });
/** Altura da beirada da frente do capô, acima da grade. */
export const yFrenteCapo = (x: number) => misturar(0.777, yEmendaCapo.em(Z_PONTA_CAPO), limitar(Math.abs(x) / xCapo.em(Z_PONTA_CAPO)) ** 2);
/** z do capô numa altura dada, para cada x: o contrário de `alturaCapo`. */
export const zCapo = (x: number, y: number) => raiz((z) => alturaCapo(x, z) - y, 1.35, N0 - recuoPlanta(Math.min(x, 0.934)));

// ------------------------------------------------------------ para-brisa e teto

/** O vidro desce até quase o capô: do banco se vê o capô por cima do painel. */
const meioVidro = new Linha2([[1.385, 1.061], [1.15, 1.174], [0.98, 1.254], [0.8, 1.333], [0.62, 1.404], [0.455, 1.46]]);
const nosBeira = [Z_COLA_BASE, 1.0, 0.8, 0.6, Z_COLA_TOPO];
const beiraVidro = new Linha2(nosBeira.map((z): P2 => [z, calha.em(z)]));
const xBeira = new Curva(nosBeira.map((z): P2 => [-z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beiraVidro.p(v * beiraVidro.fim);
  return [xBeira.em(-z) - 0.012, y + 0.005, z + 0.004];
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

const centroTeto = porZ([[-1.8, 1.297], [-1.66, 1.334], [-1.47, 1.383], [-1.264, 1.434], [-1.03, 1.4785], [-0.78, 1.5115], [-0.52, 1.5325], [-0.26, 1.539], [0, 1.531], [0.2, 1.5135], [0.33, 1.493], [0.455, 1.461], [0.62, 1.404]]);
const xCalha = new Curva([Z_FIM_CALHA, -1.42, -1.2, -0.95, -0.7, -0.45, -0.2, 0.05, 0.2, 0.33].map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.009, calha.em(z) + 0.003, z];
export const Z_FIM_TETO = -1.64;
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (aerofólio). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const b = Math.abs(a);
    const z = misturar(f0[2] - 0.005, Z_FIM_TETO + 0.075 * b * b, w);
    const e = beiraTeto(limitar(z, Z_FIM_CALHA, Z_COLA_TOPO));
    const f = 0.55 * b ** 2 + 0.45 * b ** 5;
    const y = misturar(centroTeto.em(z), e[1], f);
    return [a * e[0], misturar(f0[1] + 0.002, y, suave(w / 0.09 + 0.35)), z];
  },
};
/** w do teto em que a linha de centro passa por z. */
export const wTeto = (z: number) => limitar((0.45 - z) / (0.45 - Z_FIM_TETO));

// ------------------------------------------------------------ friso cromado

/** Linha do meio do friso: segue a emenda do capô e continua sozinha até a coluna. */
export const yFriso = (z: number) => misturar(linhaFriso.em(Math.min(z, 2)), yEmendaCapo.em(Math.max(z, 1.18)), suave((z - 1.2) / 0.2));
export const Z_FIM_FRISO = 0.612;
/** Meia largura do friso. */
export const meioFriso = porZ([[2.195, 0.004], [2.12, 0.009], [1.95, 0.0135], [1.6, 0.0175], [1.2, 0.021], [0.95, 0.0225], [0.84, 0.0225], [0.74, 0.016], [0.66, 0.0075], [0.612, 0.0015]]);

export const zCauda = (y: number) => cauda(y);
