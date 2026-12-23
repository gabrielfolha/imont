/**
 * Forma do Cerrado: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * Duas voltas completas de chapa, da ponta do nariz (x = 0) pelo lado esquerdo até a traseira (x = 0):
 * `corpo` é a lataria pintada e, acima da cintura, os vidros; `baixo` é o plástico preto dos
 * para-choques e das soleiras. Em cada uma, `s` anda pela planta e `t` é a própria altura.
 */
import { limitar, misturar, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.335;
export const EIXO_T = -1.335;
export const Y_ARCO = 0.368;
/** Boca da caixa de roda e largura da moldura preta em volta dela. */
export const RAIO_BOCA = 0.458;
export const MOLDURA = 0.074;
export const RAIO_MOLDURA = RAIO_BOCA + MOLDURA;

// ------------------------------------------------------------ volta de chapa

interface Recuos {
  /** Quanto a chapa fica para dentro da planta em cada altura: na frente, atrás e do lado. */
  frente(y: number): number;
  tras(y: number): number;
  lado(y: number, z: number): number;
}

/** Superfície que segue uma planta (vista de cima) e recua pela normal dela conforme a altura. */
export class Volta implements Mapa {
  readonly sinal = 1;
  readonly fim: number;
  private readonly x: (s: number) => number;
  private readonly z: (s: number) => number;
  private readonly nx: (s: number) => number;
  private readonly nz: (s: number) => number;
  /** s do ponto mais largo da frente e do mais largo de trás. */
  private readonly largo: P2;

  constructor(
    planta: P2[],
    private readonly recuos: Recuos,
    private readonly relevo?: (s: number, t: number, p: P3) => number,
  ) {
    const n = planta.length;
    const linha = new Linha2([...planta, ...planta.slice(n - 4, n - 1).reverse().map(([x, z]): P2 => [-x, z])], true);
    this.fim = linha.sDe(0, 0, linha.sDe(0, planta[n - 2]![0], linha.fim * 0.7, linha.fim * 0.96), linha.fim);
    const passo = 1500;
    const e = 2e-3;
    const normal = (s: number): P2 => {
      const [a, b] = [linha.p(s - e), linha.p(s + e)];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dz);
      return [-dz / l, dx / l];
    };
    this.x = tabelar((s) => linha.p(s)[0], 0, this.fim, passo);
    this.z = tabelar((s) => linha.p(s)[1], 0, this.fim, passo);
    this.nx = tabelar((s) => normal(s)[0], 0, this.fim, passo);
    this.nz = tabelar((s) => normal(s)[1], 0, this.fim, passo);
    this.largo = [linha.sDe(1, 1.2, 0, this.fim), linha.sDe(1, -1.3, 0, this.fim)];
  }

  p(s: number, t: number): P3 {
    const p = this.liso(s, t);
    if (!this.relevo) return p;
    const h = this.relevo(Math.min(Math.abs(s), 2 * this.fim - s), t, [Math.abs(p[0]), p[1], p[2]]);
    if (h === 0) return p;
    return soma(p, this.normalPlana(s), h);
  }

  /** Normal da planta, sem a inclinação da chapa. */
  private normalPlana(s: number): P3 {
    if (s < 0) return [-this.nx(-s), 0, this.nz(-s)];
    if (s > this.fim) return [-this.nx(2 * this.fim - s), 0, this.nz(2 * this.fim - s)];
    return [this.nx(s), 0, this.nz(s)];
  }

  private liso(s: number, y: number): P3 {
    if (s < 0 || s > this.fim) {
      const p = this.liso(s < 0 ? -s : 2 * this.fim - s, y);
      return [-p[0], p[1], p[2]];
    }
    const [z0, nx, nz] = [this.z(s), this.nx(s), this.nz(s)];
    return [this.x(s) - this.recuos.lado(y, z0) * nx, y, z0 - (nz > 0 ? this.recuos.frente(y) : this.recuos.tras(y)) * nz];
  }

  /** (s, t) do ponto da lateral que está em (z, y) na vista de lado. */
  lado = (z: number, y: number): P2 => [raiz((s) => this.liso(s, y)[2] - z, 0.02, this.fim - 0.02), y];
  /** (s, t) do ponto que está em (x, y) na vista de frente. */
  deFrente = (x: number, y: number): P2 => [x <= 0 ? 0 : raiz((s) => this.liso(s, y)[0] - x, 0, this.largo[0]), y];
  /** (s, t) do ponto que está em (x, y) na vista de trás. */
  deTras = (x: number, y: number): P2 => [x <= 0 ? this.fim : raiz((s) => this.liso(s, y)[0] - x, this.largo[1], this.fim), y];
}

// ------------------------------------------------------------ lataria

/** Base dos vidros. Atrás da porta traseira ela sobe um degrau. */
export const cintura = (z: number) => 1.176 + 0.046 * suave((-1.0 - z) / 0.15);
export const Y_VINCO = 1.114;
export const Y_TETO = 1.603;

const plantaCorpo: P2[] = [
  [0, 2.155], [0.2, 2.152], [0.4, 2.135], [0.5, 2.115], [0.6, 2.079], [0.7, 2.016], [0.78, 1.943], [0.84, 1.862], [0.878, 1.77], [0.899, 1.66],
  [0.908, 1.5], [0.912, 1.3], [0.916, 1.0], [0.92, 0.5], [0.922, 0], [0.922, -0.6], [0.919, -1.2], [0.912, -1.55], [0.898, -1.76], [0.868, -1.91],
  [0.815, -2.022], [0.745, -2.084], [0.66, -2.106], [0.5, -2.116], [0.3, -2.122], [0, -2.125],
];
/** Seção da lateral: porta quase reta, vinco no ombro, chanfro até o vidro e cabine deitada. */
export const perfilLado = new Perfil([
  [0.44, 0.03, 0], [0.5, 0.016, 0.02], [0.565, 0.004, 0.03], [0.72, 0, 0.06], [0.9, 0.004, 0.07], [1.045, 0.022, 0.05], [Y_VINCO, 0.045, 0.011], [1.176, 0.098, 0.006], [1.4, 0.156, 0.12], [1.603, 0.216, 0.02], [1.72, 0.262, 0],
]);
/** Acima do vinco a seção acompanha a cintura, que sobe na traseira. */
const altura = (y: number, z: number) => {
  if (y <= Y_VINCO) return y;
  const c = cintura(z);
  return y < c ? misturar(Y_VINCO, 1.176, (y - Y_VINCO) / (c - Y_VINCO)) : misturar(1.176, Y_TETO, (y - c) / (Y_TETO - c));
};
const frenteCorpo = new Perfil([[0.6, 0.008, 0], [0.7, 0, 0.03], [0.785, 0.004, 0.01], [0.8, 0.018, 0.008], [0.92, 0.022, 0.1], [1.05, 0.045, 0.02], [1.2, 0.1, 0]]);
const trasCorpo = new Perfil([[0.66, 0.03, 0], [0.72, 0.022, 0.03], [0.8, 0.002, 0.03], [0.95, 0, 0.08], [1.115, 0.006, 0.03], [1.2, 0.024, 0.03], [1.232, 0.052, 0.02], [1.6, 0.196, 0.05], [1.72, 0.25, 0]]);
const recuosCorpo: Recuos = { frente: (y) => frenteCorpo.em(y), tras: (y) => trasCorpo.em(y), lado: (y, z) => perfilLado.em(altura(y, z)) };

export const corpoCom = (relevo?: (s: number, t: number, p: P3) => number) => new Volta(plantaCorpo, recuosCorpo, relevo);
export const corpo = corpoCom();
export const { lado, deFrente, deTras } = corpo;
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));
export const S_FIM = corpo.fim;
/** Emenda entre a tampa traseira e a lateral. */
export const S_TAMPA = deTras(0.692, 0.95)[0];

// ------------------------------------------------------------ plástico preto

const plantaBaixo: P2[] = [
  [0, 2.186], [0.2, 2.185], [0.4, 2.177], [0.5, 2.167], [0.6, 2.145], [0.7, 2.096], [0.8, 2.012], [0.86, 1.935], [0.902, 1.855], [0.922, 1.78], [0.929, 1.68], [0.93, 1.5],
  [0.93, 0.9], [0.93, 0], [0.93, -0.9], [0.93, -1.5], [0.928, -1.68], [0.92, -1.78], [0.896, -1.875], [0.852, -1.965], [0.8, -2.043], [0.745, -2.103], [0.675, -2.15], [0.55, -2.178], [0.4, -2.19], [0.2, -2.193], [0, -2.194],
];
const frenteBaixo = new Perfil([[0.2, 0.34, 0], [0.275, 0.235, 0.02], [0.4, 0.105, 0.05], [0.505, 0.006, 0.02], [0.52, 0, 0.01], [0.648, 0.002, 0.008], [0.672, 0.02, 0.006], [0.69, 0.042, 0]]);
const trasBaixo = new Perfil([[0.24, 0.27, 0], [0.32, 0.2, 0.02], [0.36, 0.135, 0.03], [0.44, 0.045, 0.05], [0.5, 0.02, 0.02], [0.56, 0, 0.01], [0.675, 0, 0.012], [0.705, 0.075, 0]]);
const ladoBaixo = new Perfil([[0.24, 0.16, 0], [0.3, 0.085, 0.03], [0.36, 0.04, 0.03], [0.45, 0.01, 0.05], [0.53, 0, 0.03], [0.655, 0, 0.01], [0.69, 0.018, 0]]);
const ladoSoleira = new Perfil([[0.24, 0.12, 0], [0.31, 0.034, 0.008], [0.33, 0.018, 0.01], [0.4, 0.008, 0.02], [0.455, 0.004, 0.012], [0.486, 0.018, 0]]);
const recuosBaixo: Recuos = {
  frente: (y) => frenteBaixo.em(y),
  tras: (y) => trasBaixo.em(y),
  lado: (y, z) => (Math.abs(z) < 1.1 ? ladoSoleira : ladoBaixo).em(y),
};
export const baixoCom = (relevo?: (s: number, t: number, p: P3) => number) => new Volta(plantaBaixo, recuosBaixo, relevo);
export const baixo = baixoCom();

// ------------------------------------------------------------ linhas da vista de lado

const porZ = (pts: P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));
/** Emenda entre a lateral e a coluna do para-brisa, depois entre a lateral e o teto branco. */
export const calha = porZ([
  [0.86, 1.172], [0.8, 1.2], [0.7, 1.266], [0.6, 1.336], [0.5, 1.409], [0.42, 1.468], [0.35, 1.517], [0.3, 1.547], [0.24, 1.573], [0.15, 1.594], [0.05, 1.606], [-0.1, 1.613], [-0.5, 1.618], [-1.0, 1.619], [-1.45, 1.614], [-1.8, 1.604],
]);
export const Z_COLA_BASE = 0.84;
export const Z_COLA_TOPO = 0.315;
/** Onde o teto deixa de seguir a calha e vira a curva da traseira. */
export const Z_FIM_CALHA = -1.76;

// ------------------------------------------------------------ capô

/** Beirada da frente e dos lados do capô, na lateral do corpo. */
export const Y_BICO = 1.05;
export const Z_BICO = 1.788;
export const Z_FIM_CAPO = 1.0;
export const bordaCapo = (z: number) => Y_BICO + 0.02 * limitar((Z_BICO - z) / (Z_BICO - Z_FIM_CAPO));
/** Comprimento da beirada da frente: `b` anda por ela, do centro ao canto. */
export const B_CAPO = lado(Z_BICO, Y_BICO)[0];
const xBorda = tabelar((z) => noLado(z, bordaCapo(z))[0], 0.7, Z_BICO, 160);
const X_BICO = xBorda(Z_BICO);
const X_FIM_CAPO = xBorda(Z_FIM_CAPO);
const zBico = tabelar((x) => corpo.p(corpo.deFrente(x, Y_BICO)[0], Y_BICO)[2], 0, xBorda(Z_BICO), 240);
/** Beirada de trás do capô, na frente da churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.095], [0.3, 1.072], [0.5, 1.02], [0.6, 0.982], [0.7, 0.93], [0.79, 0.872], [0.835, 0.868], [0.87, 0.93], [X_FIM_CAPO, Z_FIM_CAPO]], { de: 0 });
const perfilCapo = new Curva([[0, 0], [0.012, 0.016], [0.04, 0.034], [0.09, 0.057], [0.16, 0.084], [0.26, 0.11], [0.4, 0.13], [0.6, 0.146], [0.8, 0.151], [0.95, 0.147], [1.12, 0.133]]);
/** Quanto a chapa já subiu a cada distância da beirada de fora: chanfro, vinco e ombro. */
const ombroCapo = new Perfil([[0, 0, 0], [0.02, 0.48, 0.009], [0.068, 0.93, 0.032], [0.13, 1, 0.03], [1, 1, 0]]);

export function alturaCapo(x: number, z: number): number {
  const a = Math.abs(x);
  const zl = Math.min(z, Z_BICO);
  const y0 = bordaCapo(zl);
  const xe = xBorda(zl);
  const sobe = Math.max(0, perfilCapo.em(Math.max(0, zBico(a) - z)));
  // miolo levemente mais alto que os lados, com a quina que abre do para-brisa para a frente
  const q = misturar(0.395, 0.315, limitar((z - 1.09) / 0.9));
  const miolo = 0.0085 * suave((q + 0.012 - a) / 0.03) * suave((zBico(a) - z - 0.09) / 0.09);
  const canaleta = 0.004 * Math.exp(-(((a - 0.575) / 0.02) ** 2)) * suave((zBico(a) - z - 0.16) / 0.1) * suave((z - 1.05) / 0.1);
  return y0 + (sobe * (1 - 0.18 * (a / 0.8) ** 2) + (Y_BICO - y0)) * ombroCapo.em(Math.max(0, xe - a)) + miolo - canaleta;
}
/** Capô: `b` da beirada (centro para fora) e `w` de 0, na frente, a 1, no para-brisa. */
export const capo: Mapa = {
  sinal: 1,
  p(b, w) {
    const l = Math.abs(b);
    const f = corpo.p(Math.min(l, B_CAPO), Y_BICO);
    const xf = f[0] + Math.max(0, l - B_CAPO);
    const k = l / B_CAPO;
    const xr = (xf * X_FIM_CAPO) / X_BICO;
    const z = misturar(f[2], zFundoCapo.em(Math.min(xr, X_FIM_CAPO)), w);
    const reta = misturar(xf, xr, w);
    const x = reta + (xBorda(Math.min(z, Z_BICO)) - misturar(X_BICO, X_FIM_CAPO, w)) * k ** 8;
    return [b < 0 ? -x : x, alturaCapo(x, z), z];
  },
};

// ------------------------------------------------------------ para-brisa e teto

const meioVidro = new Linha2([[1.0, 1.168], [0.9, 1.238], [0.8, 1.308], [0.7, 1.381], [0.6, 1.455], [0.5, 1.53], [0.462, 1.558]]);
const beiraVidro = new Linha2([[0.775, 1.198], [0.7, 1.256], [0.6, 1.332], [0.5, 1.41], [0.4, 1.488], [0.318, 1.549]]);
const xBeira = new Curva([[1.198, 0.788], [1.3, 0.759], [1.41, 0.722], [1.5, 0.689], [1.549, 0.668]]);
/** Beirada lateral do para-brisa. */
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beiraVidro.p(v * beiraVidro.fim);
  return [xBeira.em(y), y, z];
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

/** Meio do teto: a parte de trás é mais alta, com um degrau atrás das portas da frente. */
const centroTeto = porZ([[0.47, 1.562], [0.44, 1.582], [0.38, 1.617], [0.3, 1.65], [0.2, 1.676], [0.1, 1.691], [0, 1.7], [-0.25, 1.709], [-0.6, 1.711], [-1.2, 1.709], [-1.8, 1.7], [-1.95, 1.698]]);
const degrauTeto = (z: number) => 0.042 * suave((-0.585 - z) / 0.12);
/** Três nervuras largas na parte alta: centro e meia largura. */
export const NERVURAS: readonly P2[] = [[0, 0.06], [0.37, 0.065]];
export const NERVURA_Z: P2 = [-0.76, -1.66];
const nervura = (x: number, z: number) => {
  const k = suave((NERVURA_Z[0] - z) / 0.03) * suave((z - NERVURA_Z[1]) / 0.03);
  return k === 0 ? 0 : 0.0095 * k * NERVURAS.reduce((m, [c, l]) => Math.max(m, suave((l - Math.abs(x - c)) / 0.016)), 0);
};
/** Subida da chapa a cada distância da beirada do lado e da de trás. */
const ombroTeto = new Curva([[0, 0], [0.02, 0.29], [0.045, 0.55], [0.075, 0.77], [0.11, 0.92], [0.15, 0.985], [0.19, 1], [0.6, 1]]);
const testaTras = new Curva([[0, 0], [0.006, 0.17], [0.016, 0.38], [0.034, 0.61], [0.06, 0.8], [0.1, 0.94], [0.15, 1], [1, 1]]);
export const xCalha = tabelar((z) => noLado(z, calha.em(z))[0] - 0.004, -1.8, Z_COLA_TOPO, 200);
/** Altura do teto em (x, z). `dt` é a distância até a testa de trás. */
export function yTeto(x: number, z: number, dt = 1): number {
  const zc = limitar(z, Z_FIM_CALHA, Z_COLA_TOPO);
  const y0 = calha.em(zc);
  const topo = centroTeto.em(z) + degrauTeto(z) - 0.022 * (x / 0.6) ** 2;
  return y0 + (topo - y0) * ombroTeto.em(Math.max(0, xCalha(zc) - x)) * testaTras.em(Math.max(0, dt)) + nervura(x, z);
}
/** Largura do teto usada como coordenada: `a` vai de 0 a A_TETO, medido pela beirada de trás. */
const S_CANTO = lado(Z_FIM_CALHA, Y_TETO)[0];
export const A_TETO = S_FIM - S_CANTO;
export const L_TETO = 2.35;
/** Teto: `a` da metade para fora e `w` do para-brisa (0) até a testa de trás (L_TETO). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const l = Math.min(Math.abs(a), A_TETO);
    const k = l / A_TETO;
    const v = w / L_TETO;
    const f = parabrisa.p(k, 1);
    const t = corpo.p(S_FIM - l, Y_TETO);
    const z = misturar(f[2] - 0.004, t[2], v);
    const zc = limitar(z, Z_FIM_CALHA, Z_COLA_TOPO);
    const xe = xCalha(zc);
    const x = misturar(misturar(f[0], t[0], v), misturar(k, (t[0] / xCalha(Z_FIM_CALHA)), v) * xe, suave(v / 0.05) * suave((1 - v) / 0.05));
    const y = yTeto(x, z, z - t[2]);
    // na frente o teto nasce da beirada do vidro
    return [a < 0 ? -x : x, misturar(f[1] + 0.003, y, suave(v / 0.045 + 0.02)), z];
  },
};
