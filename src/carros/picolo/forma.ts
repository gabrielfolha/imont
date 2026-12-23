/**
 * Forma do Pícolo: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t). `s` anda pela planta, da ponta do nariz (x = 0)
 * pelo lado esquerdo até a traseira (x = 0). `t` é a altura nominal: na frente a linha de
 * ombro mergulha para os faróis, atrás sobe com a cintura, e `yDeT` acompanha.
 * Os quatro para-lamas saltam em volta das rodas por cima dessa superfície (`salto`).
 */
import { limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.2715;
export const EIXO_T = -1.2715;
export const Y_ARCO = 0.302;
export const RAIO_ARCO = 0.383;
export const ANEL_ARCO = 0.06;
/** Altura nominal da cintura (base dos vidros). */
export const CINTURA = 1.0;

// ------------------------------------------------------------ planta

const N0 = 2.1015;
/** Altura em que o nariz chega mais longe. */
const YB = 0.42;
const MEIA = 0.8125;
/** Onde a lateral passa a fazer a curva da traseira. */
const Z_CURVA = -1.1;

/** Nível do para-choque visto de cima: [x, z], sem o salto dos para-lamas. */
const planta = new Linha2(
  [
    [0, N0], [0.17, 2.0885], [0.32, 2.057], [0.45, 2.009], [0.56, 1.946], [0.645, 1.872], [0.7, 1.785], [0.738, 1.69],
    [0.768, 1.575], [0.79, 1.45], [0.804, 1.3], [0.809, 1.12], [0.8095, 0.85], [0.8095, 0.4], [0.8095, 0], [0.81, -0.4], [0.811, -0.8],
    [0.8122, -1.1], [MEIA, -1.35],
  ],
  true,
);
const S_CURVA = planta.sDe(1, Z_CURVA);
const S_LARGO = planta.sDe(1, 1.13);
const X_LARGO = 0.8085;
/** Quanto a planta recua do nariz a cada distância do centro. */
const recuoPlanta = tabelar((x) => N0 - planta.p(planta.sDe(0, x, 0, S_LARGO))[1], 0, X_LARGO, 900);

/** Salto do para-lama: cheio na beirada do arco, some na porta e na cintura. */
const SALTO = 0.029;
const salto = (z: number, y: number) => {
  const d = Math.hypot(z - (z > 0 ? EIXO_D : EIXO_T), y - Y_ARCO) - (RAIO_ARCO + ANEL_ARCO);
  return SALTO * (1 - suave(d / 0.3));
};

// ------------------------------------------------------------ altura nominal

/** Quanto a linha de ombro desce (frente) ou sobe (trás, negativo) em cada z. */
const degrauOmbro = new Curva([[-1.1, -0.058], [-0.85, -0.05], [-0.6, -0.04], [-0.3, -0.021], [0, -0.003], [0.3, 0.012], [0.55, 0.019], [0.8, 0.021], [1.0, 0.032], [1.2, 0.064], [1.45, 0.12], [1.65, 0.175]]);
const cunha = (z: number) => degrauOmbro.em(limitar(z, -1.1, 1.65));
const peso = (t: number) => suave((t - 0.5) / 0.42) * (1 - suave((t - 1.08) / 0.3));
export const yDeT = (t: number, z: number) => t - cunha(z) * peso(t);
export const tDeY = (y: number, z: number) => {
  const c = cunha(z);
  return Math.abs(c) < 1e-9 ? y : raiz((t) => t - c * peso(t) - y, y - Math.max(0, -c) - 1e-6, y + Math.max(0, c) + 1e-6);
};

// ------------------------------------------------------------ lateral

/** Recuo da chapa a cada altura: soleira, barriga, ombro, cintura e vidro deitado. */
export const perfilLado = new Perfil([
  [0.17, -0.082, 0],
  [0.215, -0.048, 0.012],
  [0.292, -0.022, 0.01],
  [0.31, -0.01, 0.01],
  [0.4, -0.001, 0.05],
  [0.62, 0, 0.1],
  [0.8, -0.011, 0.07],
  [0.912, -0.033, 0.022],
  [CINTURA, -0.078, 0.02],
  [1.2, -0.137, 0.1],
  [1.5, -0.223, 0],
]);
/** Altura em que a lateral acaba: a emenda com o para-brisa e com o teto. */
export const calha = new Curva([
  [-1.4, 1.381], [-1.2, 1.3985], [-1.0, 1.4155], [-0.8, 1.434], [-0.6, 1.447], [-0.4, 1.452], [-0.2, 1.449], [0, 1.437], [0.1, 1.424], [0.2, 1.404], [0.3, 1.3745],
  [0.4, 1.334], [0.5, 1.282], [0.6, 1.223], [0.7, 1.163], [0.8, 1.106], [0.9, 1.057], [1.0, 1.017], [1.1, 0.985],
]);
const recuo = (t: number, y: number, z: number) => {
  let r = perfilLado.em(t);
  // a chapa vira para o teto perto da emenda, mais forte onde o teto é plano
  const falta = calha.em(limitar(z, -1.4, 1.1)) - y;
  const beira = misturar(0.046, 0.032, suave((z - 0.2) / 0.8));
  r -= beira * Math.max(0, 1 - falta / 0.11) ** 2;
  // pé da coluna mais para dentro, e cabine que afunila para trás
  r -= 0.016 * suave((z - 0.6) / 0.42) * suave((t - 0.9) / 0.12);
  if (z < -0.25) r -= (0.03 * suave((t - 0.95) / 0.12) - 0.004 * suave((t - 1.15) / 0.2)) * suave((-0.25 - z) / 0.95);
  return r;
};

// ------------------------------------------------------------ frente

/** Altura do perfil central em função da raiz da distância até o nariz: fica quase reta e lisa. */
const subida = new Curva([
  [0, 0], [0.1, 0.042], [0.186, 0.108], [0.245, 0.178], [0.31, 0.26], [0.381, 0.332], [0.45, 0.384], [0.552, 0.434], [0.64, 0.468], [0.787, 0.522], [0.911, 0.564], [1.022, 0.597], [1.1, 0.619],
]);
/** Perfil central abaixo da ponta do nariz. */
const queixo = new Curva([[0.15, 1.87], [0.2, 1.955], [0.235, 2.012], [0.262, 2.046], [0.3, 2.072], [0.36, 2.093], [YB, N0]], { ate: 0 });

/** Vinco do capô: nasce acima da grade e abre para trás. */
export const xVinco = (z: number) => misturar(0.6, 0.42, limitar((z - 1.1) / 0.72, -0.35, 1.05));

/** Nos cantos a frente sobe mais em pé: o farol para na ponta do capô e dali a chapa quase deita. */
const ganhoCanto = new Curva([[0, 0], [0.17, 0], [0.215, 0.004], [0.25, 0.034], [0.285, 0.112], [0.32, 0.192], [0.37, 0.212], [0.45, 0.197], [0.58, 0.165], [0.7, 0.142], [1.0, 0.1]]);

/** Altura do capô e do topo dos para-lamas. Na borda da planta encosta no nariz. */
export function alturaFrente(x: number, z: number): number {
  const a = Math.min(Math.abs(x), X_LARGO);
  const atras = Math.max(0, N0 - z - recuoPlanta(a));
  const base = subida.em(Math.sqrt(atras + ganhoCanto.em(atras) * suave((a - 0.4) / 0.27)));
  const d = a - xVinco(z);
  const w = 0.012;
  const queda = d <= -w ? 0 : d >= w ? d : (d + w) ** 2 / (4 * w);
  const coroa = 0.008 * (a / 0.62) ** 2 + 0.085 * queda;
  // o meio do capô é estufado, e é essa barriga que o motorista enxerga por cima do painel
  const barriga = 0.016 * suave((z - 1.22) / 0.24) * suave((1.79 - z) / 0.2) * Math.max(0, 1 - (a / 0.6) ** 2);
  return YB + base - coroa * suave(base / 0.34) + barriga;
}

const zFoco = (z: number) => (z < 1.1 ? z : 1.1 + 0.25 * (z - 1.1));
function pontoFrente(x0: number, z0: number, y: number, r: number): P2 {
  if (y <= YB) return [x0 * (1 + r / MEIA), EIXO_D + ((z0 - EIXO_D) * (queixo.em(y) - EIXO_D)) / (N0 - EIXO_D)];
  const zf = zFoco(z0);
  const k = raiz((l) => alturaFrente(x0 * (1 - l), misturar(z0, zf, l)) - y, 0, 1);
  return [x0 * (1 - k), misturar(z0, zf, k)];
}

// ------------------------------------------------------------ traseira

/** Perfil central da traseira: tampa, vidro e, embaixo, o para-choque. */
const caudaAlta = new Curva([[0.6, -1.812], [0.7, -1.8005], [0.8, -1.7905], [0.9, -1.7755], [0.965, -1.758], [1.0, -1.741], [1.06, -1.7065], [1.12, -1.664], [1.2, -1.599], [1.31, -1.494], [1.37, -1.428]]);
const caudaBaixa = new Curva([[0.15, -1.7], [0.2, -1.782], [0.24, -1.822], [0.29, -1.85], [0.38, -1.872], [0.46, -1.884], [0.54, -1.893], [0.6, -1.8925], [0.64, -1.878], [0.67, -1.851], [0.7, -1.813]]);
export const Y_DEGRAU = 0.691;
/** `sobe`: quanto a prateleira do para-choque está mais alta que no centro; `k`: quanto ela salta. */
function cauda(y: number, sobe = 0, k = 1): number {
  const alta = caudaAlta.em(Math.max(y, 0.62)) - 0.06 * Math.max(0, 0.62 - y);
  const y1 = y - sobe * suave((y - 0.45) / 0.24);
  const baixa = misturar(alta, caudaBaixa.em(Math.min(y1, 0.72)), k);
  return misturar(baixa, Math.min(alta, -1.39), suave((y - sobe - Y_DEGRAU + 0.006) / 0.012));
}
/** No canto a prateleira sobe, contornando a lanterna por baixo, e vai sumindo até a lateral. */
const sobeCanto = new Curva([[0.3, 0.148], [0.42, 0.148], [0.55, 0.148], [0.66, 0.14], [0.7, 0.121], [0.75, 0.08], [0.82, 0.038], [0.9, 0.012], [1, 0]], { de: 0, ate: 0 });
/** Altura da emenda de cima do para-choque de trás em cada s. */
export const yPrateleira = (s: number) => Y_DEGRAU + 0.007 + sobeCanto.em(limitar((s - S_TAMPA) / C_CANTO + 1, 0.3, 1));
const flecha = new Curva([[0.2, 0.05], [0.7, 0.046], [0.95, 0.042], [1.1, 0.042], [1.3, 0.028], [1.45, 0.024]]);
/** Meia largura da tampa traseira a cada altura: é também a beirada de dentro da lanterna. */
export const xTampa = new Curva([[0.2, 0.456], [0.68, 0.457], [0.745, 0.474], [0.85, 0.505], [0.95, 0.538], [1.0, 0.563], [1.06, 0.59], [1.12, 0.588], [1.22, 0.561], [1.32, 0.527], [1.44, 0.485]]);

const C_CANTO = 0.94;
export const S_TAMPA = S_CURVA + C_CANTO;
export const S_FIM = S_TAMPA + 0.46;
const xLado = (z: number, y: number) => planta.p(planta.sDe(1, z))[0] + recuo(tDeY(y, z), y, z) + salto(z, y);
const pe = tabelar((y) => xLado(Z_CURVA, y), 0.13, 1.5, 700);
const incl = tabelar((y) => (xLado(Z_CURVA + 2e-3, y) - xLado(Z_CURVA - 2e-3, y)) / 4e-3, 0.13, 1.5, 700);

function canto(u: number, y: number): P2 {
  const zt = cauda(y, sobeCanto.em(Math.max(u, 0.3)), misturar(0.3, 1, suave((u - 0.2) / 0.6))) + flecha.em(y);
  const xt = xTampa.em(y);
  const x0 = pe(y);
  const L1 = 0.66 * (Z_CURVA - zt);
  const L2 = 0.56 * (x0 - xt) + 0.012;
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
    const [a, b] = [canto((i - 1) / n, 0.87), canto(i / n, 0.87)];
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
/** Altura nominal na traseira, onde ela só depende da altura real. */
export const tt = (y: number) => tDeY(y, Z_CURVA);
/** Altura nominal na frente, pela mesma razão. */
export const tf = (y: number) => tDeY(y, 2);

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
  const r = recuo(t, y, z0);
  const k = suave((z0 - 1.02) / 0.42);
  if (k === 0) return [x0 + r + salto(z0, y), y, z0];
  const [fx, fz] = pontoFrente(x0, z0, y, r);
  const z = misturar(z0, fz, k);
  return [misturar(x0 + r, fx, k) + salto(z, y) * suave(x0 / 0.5), y, z];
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
  return [s, tt(y)];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));

// ------------------------------------------------------------ linhas da vista de lado

const porZ = (pts: P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));
/** Beirada de cima do preto dos vidros: segue até a tampa de trás e faz o teto parecer solto. */
export const arcoVidro = porZ([
  [0.755, 0.988], [0.7, 1.05], [0.6, 1.137], [0.5, 1.207], [0.4, 1.263], [0.3, 1.306], [0.2, 1.337], [0.1, 1.357], [0, 1.369], [-0.12, 1.377], [-0.3, 1.377], [-0.5, 1.361], [-0.7, 1.328], [-0.85, 1.297],
  [-0.95, 1.275], [-1.05, 1.253], [-1.13, 1.231], [-1.22, 1.198], [-1.31, 1.157], [-1.385, 1.121], [-1.44, 1.106], [-1.52, 1.101], [-1.62, 1.098],
]);
/** Ponta da frente do vidro. */
export const Z_BICO = 0.755;
/** Base dos vidros. */
export const baseVidro = porZ([[0.76, 0.984], [0.65, 0.976], [0.5, 0.9735], [0.3, 0.98], [0.1, 0.995], [-0.1, 1.008], [-0.3, 1.021], [-0.6, 1.039], [-1.0, 1.055], [-1.2, 1.059], [-1.6, 1.061]]);
/** Corte de cima das portas, na chapa pintada. */
export const topoPorta = porZ([
  [0.755, 1.084], [0.7, 1.121], [0.6, 1.19], [0.5, 1.252], [0.4, 1.306], [0.3, 1.348], [0.2, 1.378], [0.1, 1.397], [0, 1.4075], [-0.12, 1.413], [-0.245, 1.414], [-0.4, 1.4085], [-0.55, 1.396], [-0.7, 1.375], [-0.85, 1.344], [-0.95, 1.317], [-1.02, 1.29],
]);
export const Z_COLA_BASE = 1.0;
export const Z_COLA_TOPO = 0.36;
export const Z_FIM_CALHA = -1.28;

// ------------------------------------------------------------ capô

/** Emenda lateral do capô: reta vista de cima, do pé da coluna à ponta do farol. */
export const X_CAPO = 0.69;
export const Z_PONTA_FAROL = 1.462;
/** Altura e (s, t) da emenda do capô no próprio corpo, a cada z. */
const emendaZ = (z: number) => {
  let y = alturaFrente(X_CAPO, z);
  for (let i = 0; i < 2; i++) y = raiz((q) => corpo.p(...lado(z, q))[0] - X_CAPO, y + 0.05, y - 0.08);
  return y;
};
const nosEmenda = [0.98, 1.05, 1.12, 1.2, 1.28, 1.36, 1.44, 1.52, 1.6].map((z): P2 => [z, emendaZ(z)]);
export const yEmendaCapo = new Curva(nosEmenda);
const acerto = new Curva([...nosEmenda.map(([z, y]): P2 => [z, y - alturaFrente(X_CAPO, z)]), [1.72, 0], [1.9, 0]]);
export const alturaCapo = (x: number, z: number) => alturaFrente(x, z) + acerto.em(limitar(z, 0.98, 1.9)) * (Math.abs(x) / X_CAPO) ** 4;
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };
/** Beirada de trás do capô, sobre a churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.185], [0.25, 1.172], [0.45, 1.132], [0.6, 1.07], [0.69, 1.005]], { de: 0 });
/** z do capô numa altura dada, para cada x: o contrário de `alturaCapo`. */
export const zCapo = (x: number, y: number) => raiz((z) => alturaCapo(x, z) - y, 1.2, N0 - recuoPlanta(Math.min(x, X_LARGO)));

// ------------------------------------------------------------ para-brisa e teto

const meioVidro = new Linha2([[1.115, 1.032], [1.02, 1.0835], [0.86, 1.166], [0.7, 1.24], [0.54, 1.307], [0.395, 1.36]]);
const beiraVidro = new Linha2([1.0, 0.86, 0.7, 0.53, 0.36].map((z): P2 => [z, calha.em(z)]));
const xBeira = new Curva([1.0, 0.86, 0.7, 0.53, 0.36].map((z): P2 => [-z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beiraVidro.p(v * beiraVidro.fim);
  return [xBeira.em(-z) - 0.014, y + 0.005, z + 0.004];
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

/** Pé do vidro: no meio desce até quase encostar no capô e sobe para os cantos. */
export const peVidro = (a: number) => -0.075 + 0.085 * Math.abs(a) ** 4;

const centroTeto = porZ([[-1.4, 1.396], [-1.2, 1.418], [-1.0, 1.4385], [-0.8, 1.456], [-0.6, 1.4685], [-0.4, 1.474], [-0.2, 1.4695], [0, 1.455], [0.2, 1.4265], [0.395, 1.363], [0.54, 1.309]]);
const xCalha = new Curva([-1.28, -1.1, -0.85, -0.6, -0.35, -0.1, 0.12, 0.36].map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.009, calha.em(z) + 0.002, z];
export const Z_FIM_TETO = -1.262;
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (aerofólio). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const b = Math.abs(a);
    const z = misturar(f0[2] - 0.005, Z_FIM_TETO - 0.012 * b * b, w);
    const e = beiraTeto(limitar(z, Z_FIM_CALHA, Z_COLA_TOPO));
    const f = 0.62 * b ** 2 + 0.38 * b ** 6;
    const y = misturar(centroTeto.em(z), e[1], f);
    return [a * e[0], misturar(f0[1] + 0.003, y, suave(w / 0.09 + 0.35)), z];
  },
};

export const zCauda = (y: number) => cauda(y);
