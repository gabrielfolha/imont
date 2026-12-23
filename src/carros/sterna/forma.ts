/**
 * Forma do Sterna Coupé: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t). `s` anda pela planta (vista de cima), da ponta do nariz
 * pelo lado esquerdo até o meio da traseira. Em cada altura a chapa fica `recuo(s, y)` para dentro da
 * planta. O recuo do lado sai das linhas do desenho (soleira, vinco, cintura, coluna); o das quinas e
 * das pontas sai de um perfil de cada quina. `t` é a altura nominal: o vinco fica sempre em T_VINCO.
 */
import { faixa, limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.42;
export const EIXO_T = -1.42;
export const Y_ARCO = 0.331;
export const RAIO_ARCO = { d: 0.372, t: 0.37 };
export const ANEL_ARCO = 0.05;
export const T_VINCO = 0.86;
export const T_CINTURA = 1;

const porZ = (pts: P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));
/** Curva que para no valor da ponta em vez de seguir reta. */
const presa = (pts: P2[]) => {
  const c = porZ(pts);
  const zs = pts.map((p) => p[0]);
  const [a, b] = [Math.min(...zs), Math.max(...zs)];
  return (z: number) => c.em(limitar(z, a, b));
};
/** Degrau com curvatura contínua. */
const manso = (x: number) => {
  const t = limitar(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// ------------------------------------------------------------ planta

const NARIZ = 2.21;
const RABO = -2.476;
const planta = new Linha2(
  [
    [0, NARIZ], [0.13, 2.2045], [0.26, 2.1885], [0.39, 2.166], [0.5, 2.1415], [0.6, 2.1065], [0.685, 2.053], [0.75, 1.985], [0.8, 1.903], [0.84, 1.81], [0.87, 1.705], [0.892, 1.585],
    [0.9025, 1.44], [0.9045, 1.27], [0.9005, 1.05], [0.895, 0.7], [0.895, 0.2], [0.896, -0.4], [0.899, -0.9], [0.9025, -1.25], [0.899, -1.5], [0.886, -1.7],
    [0.859, -1.9], [0.812, -2.08], [0.742, -2.23], [0.645, -2.342], [0.52, -2.411], [0.36, -2.451], [0.18, -2.47], [0, RABO], [-0.18, -2.47], [-0.36, -2.451],
  ],
  true,
);
const S_MEIO = planta.sDe(1, 0, 1, 4);
export const S_FIM = planta.sDe(0, 0, S_MEIO + 2, planta.fim);
const N_S = 1600;
const px = tabelar((s) => planta.p(s)[0], 0, S_FIM, N_S);
const pz = tabelar((s) => planta.p(s)[1], 0, S_FIM, N_S);
const paraDentro = (s: number): P2 => {
  const e = 2e-3;
  const [a, b] = [planta.p(s - e), planta.p(s + e)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
};
const nx = tabelar((s) => paraDentro(s)[0], 0, S_FIM, N_S);
const nz = tabelar((s) => paraDentro(s)[1], 0, S_FIM, N_S);
const sPlanta = (z: number, de = 0.3, ate = S_FIM - 0.3) => planta.sDe(1, z, de, ate);
const largura = tabelar((z) => planta.p(sPlanta(z))[0], -2.1, 2.0, 500);

const S_LADO_D = sPlanta(1.6);
const S_QUINA_D = sPlanta(1.985);
const S_FRENTE = planta.sDe(0, 0.24, 0, 0.6);
const S_LADO_T = sPlanta(-1.72);
const S_QUINA_T = sPlanta(-2.235);
const S_TRAS = planta.sDe(0, 0.3, S_QUINA_T, S_FIM);
/** Onde a vista de frente e a de trás começam a valer. */
const S_LARGO_D = sPlanta(1.2);
const S_LARGO_T = sPlanta(-1.45);

// ------------------------------------------------------------ linhas da vista de lado

/** Vinco alto: corre do farol à lanterna passando pela maçaneta. */
export const yVinco = presa([[1.75, 0.765], [1.5, 0.779], [1.2, 0.796], [0.9, 0.811], [0.5, 0.828], [0.1, 0.842], [-0.4, 0.857], [-0.9, 0.867], [-1.4, 0.865], [-1.7, 0.856], [-1.92, 0.845]]);
const dVinco = presa([[1.75, 0.045], [1.5, 0.05], [1.2, 0.045], [0.9, 0.036], [0.5, 0.029], [0, 0.027], [-0.5, 0.027], [-0.95, 0.031], [-1.4, 0.036], [-1.92, 0.032]]);
/** Vinco baixo das portas, que sobe para trás. */
export const yVincoBaixo = presa([[1.25, 0.385], [0.9, 0.393], [0.4, 0.415], [-0.2, 0.442], [-0.7, 0.465], [-1.1, 0.48]]);
/** Cintura: pé dos vidros; na frente segue pela emenda do capô e atrás pelo ombro. */
const yCintura = presa([[1.75, 0.803], [1.5, 0.845], [1.2, 0.88], [1.0, 0.907], [0.82, 0.932], [0.62, 0.953], [0.3, 0.972], [0, 0.985], [-0.3, 0.995], [-0.7, 1.003], [-1.0, 1.01], [-1.2, 1.022], [-1.37, 1.03], [-1.55, 1.018], [-1.75, 0.985], [-1.92, 0.945]]);
const xCintura = presa([[1.75, 0.768], [1.5, 0.779], [1.2, 0.789], [1.0, 0.79], [0.82, 0.789], [0.62, 0.788], [0.3, 0.785], [0, 0.782], [-0.3, 0.777], [-0.7, 0.76], [-1.0, 0.732], [-1.2, 0.704], [-1.37, 0.69], [-1.55, 0.69], [-1.75, 0.698], [-1.92, 0.71]]);
/** Beirada do para-brisa, do teto e do vidro de trás; depois a emenda da tampa. */
const yBeira = presa([[1.5, 0.93], [1.2, 0.95], [1.0, 0.957], [0.8, 0.968], [0.7, 1.007], [0.6, 1.062], [0.5, 1.121], [0.4, 1.179], [0.3, 1.234], [0.2, 1.282], [0.1, 1.319], [0, 1.343], [-0.15, 1.3615], [-0.33, 1.368], [-0.5, 1.3635], [-0.7, 1.346], [-0.9, 1.318], [-1.1, 1.282], [-1.3, 1.236], [-1.5, 1.171], [-1.65, 1.116], [-1.78, 1.066], [-1.85, 1.022], [-1.92, 0.988]]);
const xBeira = presa([[1.5, 0.66], [1.2, 0.68], [1.0, 0.705], [0.8, 0.733], [0.7, 0.722], [0.6, 0.704], [0.5, 0.681], [0.4, 0.654], [0.3, 0.622], [0.2, 0.59], [0.1, 0.561], [0, 0.54], [-0.15, 0.523], [-0.33, 0.517], [-0.7, 0.515], [-1.0, 0.516], [-1.3, 0.526], [-1.5, 0.535], [-1.65, 0.54], [-1.78, 0.55], [-1.85, 0.59], [-1.92, 0.628]]);
/** Quanto a coluna estufa entre a cintura e a beirada. */
const bojo = presa([[0.9, 0], [0.75, 0.006], [0.55, 0.018], [0.35, 0.026], [0, 0.027], [-0.7, 0.023], [-1.0, 0.017], [-1.25, 0.01], [-1.5, 0.008], [-1.8, 0.004]]);
/** Quanto o ombro estufa entre o vinco e a cintura. */
const ombro = presa([[1.7, 0.014], [1.2, 0.014], [0.8, 0.01], [0.4, 0.007], [-0.3, 0.008], [-0.8, 0.014], [-1.2, 0.022], [-1.6, 0.022], [-1.92, 0.014]]);

interface Secao {
  perfil: Perfil;
  /** Alturas de T_VINCO, T_CINTURA e da beirada. */
  alturas: readonly [number, number, number, number];
}
const secoes = new Map<number, Secao>();
const T_BAIXO = 0.45;
const T_TOPO = 1.37;
function secao(z: number): Secao {
  const chave = Math.round(limitar(z, -1.95, 1.8) * 1e5);
  let q = secoes.get(chave);
  if (q) return q;
  const v = chave / 1e5;
  const [yk, yb, yc, yl] = [yVinco(v), yCintura(v), yBeira(v), yVincoBaixo(v)];
  const L = largura(v);
  const [rb, rc] = [L - xCintura(v), L - xBeira(v)];
  const dk = dVinco(v);
  const f = 0.76;
  const alto = Math.max(yc - yb, 0.02);
  const h = yb - yk;
  // a chapa abaixo do vinco cai quase a prumo e abre de novo no meio da porta
  const saia = suave((1.12 - Math.abs(v)) / 0.12);
  const s = (a: number, b: number) => misturar(b, a, saia);
  q = {
    alturas: [yl, yk, yb, yc],
    perfil: new Perfil([
      [0.16, s(0.075, 0.06), 0],
      [0.186, s(0.032, 0.036), 0.012],
      [0.216, s(0.012, 0.024), 0.014],
      [0.252, s(0.013, 0.016), 0.006],
      [0.268, s(0.034, 0.013), 0.006],
      [yl - 0.035, s(0.031, 0.008), 0.03],
      [yl + 0.045, s(0.008, 0.003), 0.035],
      [0.62, 0, 0.07],
      [yk - 0.052, dk * 0.68, 0.035],
      [yk, dk, 0.011],
      [yk + h * 0.55, misturar(dk, rb, 0.55) - ombro(v), h * 0.4],
      [yb, rb, Math.min(0.03, h * 0.35, alto * 0.3)],
      [yb + alto * f, misturar(rb, rc, f) - bojo(v), alto * 0.18],
      [yc, rc, Math.min(0.024, alto * 0.12)],
      [yc + 0.12, rc + 0.22, 0],
    ]),
  };
  secoes.set(chave, q);
  return q;
}

// ------------------------------------------------------------ pontas e quinas

const deBaixo = (pts: P2[]) => {
  const c = new Curva(pts);
  const [a, b] = [pts[0]![0], pts[pts.length - 1]![0]];
  return tabelar((y) => c.em(limitar(y, a, b)), 0.1, 1.45, 1350);
};
const recuoNariz = deBaixo([[0.14, 0.1], [0.2, 0.066], [0.25, 0.04], [0.3, 0.021], [0.36, 0.0105], [0.45, 0.0025], [0.52, 0], [0.58, 0.0008], [0.63, 0.0035], [0.685, 0.01], [0.712, 0.02], [0.733, 0.038], [0.752, 0.065], [0.77, 0.097], [0.785, 0.127], [0.8, 0.159], [0.825, 0.216], [0.86, 0.315], [0.89, 0.42]]);
const recuoQuinaD = deBaixo([[0.14, 0.13], [0.2, 0.08], [0.25, 0.045], [0.3, 0.022], [0.36, 0.006], [0.42, 0], [0.5, 0.013], [0.55, 0.035], [0.6, 0.063], [0.65, 0.091], [0.7, 0.12], [0.75, 0.15], [0.8, 0.186], [0.86, 0.25], [0.9, 0.31]]);
const recuoQuinaT = deBaixo([[0.14, 0.17], [0.24, 0.095], [0.3, 0.055], [0.35, 0.03], [0.42, 0.009], [0.5, 0], [0.6, 0.0045], [0.68, 0.019], [0.76, 0.05], [0.83, 0.094], [0.9, 0.142], [0.95, 0.187], [1.0, 0.25]]);
const raboBaixo = deBaixo([[0.14, 0.26], [0.24, 0.16], [0.3, 0.078], [0.34, 0.04], [0.39, 0.014], [0.45, 0.003], [0.52, 0], [0.6, 0.0045], [0.65, 0.0115], [0.68, 0.0215], [0.7, 0.036], [0.72, 0.06]]);
const raboAlto = deBaixo([[0.6, 0.044], [0.7, 0.055], [0.76, 0.063], [0.82, 0.076], [0.9, 0.099], [0.95, 0.115], [1.0, 0.132], [1.05, 0.15]]);
/** Quebra entre o para-choque de trás e a tampa. */
export const Y_DEGRAU = 0.7;
const raboMisto = (y: number) => misturar(raboBaixo(y), raboAlto(y), suave((y - Y_DEGRAU + 0.007) / 0.014));
/** O para-choque sobe em prateleira até encostar na lanterna; a tampa segue reta por trás dele. */
const raboChoque = deBaixo([[0.14, 0.26], [0.24, 0.16], [0.3, 0.078], [0.34, 0.04], [0.39, 0.014], [0.45, 0.003], [0.52, 0], [0.6, 0.0045], [0.65, 0.0115], [0.68, 0.0215], [0.7, 0.036], [0.72, 0.053], [0.74, 0.0605], [0.76, 0.0635], [0.8, 0.071], [0.9, 0.099]]);

/** Distância da chapa até a planta, medida para dentro. */
function recuo(s: number, y: number, rabo = raboMisto): number {
  const lateral = () => secao(pz(s)).perfil.em(y);
  if (s < S_LADO_D) {
    if (s <= S_QUINA_D) return misturar(recuoQuinaD(y), recuoNariz(y), manso((S_QUINA_D - s) / (S_QUINA_D - S_FRENTE)));
    return misturar(lateral(), recuoQuinaD(y), manso((S_LADO_D - s) / (S_LADO_D - S_QUINA_D)));
  }
  if (s <= S_LADO_T) return lateral();
  if (s >= S_QUINA_T) return misturar(recuoQuinaT(y), rabo(y), manso((s - S_QUINA_T) / (S_TRAS - S_QUINA_T)));
  return misturar(lateral(), recuoQuinaT(y), manso((s - S_LADO_T) / (S_QUINA_T - S_LADO_T)));
}

// ------------------------------------------------------------ corpo

const NOS_T = [0.1, 0.3, T_BAIXO, T_VINCO, T_CINTURA, T_TOPO, 1.6];
const nosY = (s: number) => {
  const [yl, yk, yb, yc] = secao(pz(limitar(s, 0, S_FIM))).alturas;
  return [0.1, 0.3, yl, yk, yb, yc, yc + 0.23];
};
const passar = (v: number, de: readonly number[], para: readonly number[]) => {
  let i = 0;
  while (i < de.length - 2 && v > de[i + 1]!) i++;
  return misturar(para[i]!, para[i + 1]!, (v - de[i]!) / (de[i + 1]! - de[i]!));
};
export const yDeT = (t: number, s: number) => passar(t, NOS_T, nosY(s));
export const tDeY = (y: number, s: number) => passar(y, nosY(s), NOS_T);

function pontoCorpo(s: number, y: number, rabo = raboMisto): P3 {
  if (s < 0 || s > S_FIM) {
    const p = pontoCorpo(s < 0 ? -s : 2 * S_FIM - s, y, rabo);
    return [-p[0], p[1], p[2]];
  }
  const r = recuo(s, y, rabo);
  return [px(s) + nx(s) * r, y, pz(s) + nz(s) * r];
}
const dobrar = (s: number) => (s < 0 ? -s : s > S_FIM ? 2 * S_FIM - s : s);

/** Superfície do corpo. Aceita um relevo extra, medido para fora da chapa. */
export const corpoCom = (relevo?: (s: number, t: number, p: P3) => number): Mapa => {
  const liso: Mapa = { sinal: 1, p: (s, t) => pontoCorpo(s, yDeT(t, dobrar(s))) };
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
/** Só o para-choque de trás e só a face da tampa, sem o degrau entre eles. */
export const corpoChoqueT: Mapa = { sinal: 1, p: (s, t) => pontoCorpo(s, yDeT(t, dobrar(s)), raboChoque) };
export const corpoTampa: Mapa = { sinal: 1, p: (s, t) => pontoCorpo(s, yDeT(t, dobrar(s)), raboAlto) };
export const normalCorpo = (s: number, t: number) => normalDe(corpo, s, t);

const achar = (eixo: 0 | 2, valor: number, y: number, de: number, ate: number): P2 => {
  const s = raiz((q) => pontoCorpo(q, y)[eixo] - valor, de, ate);
  return [s, tDeY(y, s)];
};
/** (s, t) do ponto da lateral que está em (z, y) na vista de lado. */
export const lado = (z: number, y: number): P2 => achar(2, z, y, 0.02, S_FIM - 0.02);
/** (s, t) do ponto que está em (x, y) na vista de frente. */
export const deFrente = (x: number, y: number): P2 => (x <= 0 ? [0, tDeY(y, 0)] : achar(0, x, y, 0, S_LARGO_D));
/** (s, t) do ponto que está em (x, y) na vista de trás. */
export const deTras = (x: number, y: number): P2 => (x <= 0 ? [S_FIM, tDeY(y, S_FIM)] : achar(0, x, y, S_LARGO_T, S_FIM));
export const noLado = (z: number, y: number): P3 => pontoCorpo(lado(z, y)[0], y);
export const naFrente = (x: number, y: number): P3 => pontoCorpo(deFrente(x, y)[0], y);
export const naTras = (x: number, y: number): P3 => pontoCorpo(deTras(x, y)[0], y);

// ------------------------------------------------------------ vidros laterais

/** Arco de cima dos vidros laterais, até o bico de trás. */
export const arcoVidro = porZ([
  [0.66, 0.965], [0.58, 1.012], [0.5, 1.061], [0.4, 1.12], [0.3, 1.173], [0.2, 1.217], [0.1, 1.249], [0, 1.271], [-0.12, 1.286], [-0.28, 1.291], [-0.45, 1.285], [-0.62, 1.27], [-0.8, 1.241], [-0.97, 1.201], [-1.12, 1.156], [-1.26, 1.11], [-1.372, 1.071],
]);
export const Z_BICO = -1.372;
export const Z_PONTA_VIDRO = 0.66;
/** Base dos vidros: desce para a frente e sobe na ponta de trás. */
export const baseVidro = porZ([[0.7, 0.943], [0.45, 0.96], [0.2, 0.976], [-0.1, 0.989], [-0.45, 0.999], [-0.8, 1.005], [-1.02, 1.011], [-1.18, 1.021], [-1.29, 1.036], [-1.372, 1.059]]);
/** Beirada do para-brisa, do teto e do vidro de trás, na vista de lado. */
export const calha = { em: yBeira };
export const Z_COLA_BASE = 0.8;
export const Z_COLA_TOPO = 0.155;
export const Z_FIM_TETO = -1.29;
export const Z_FIM_CALHA = -1.74;

// ------------------------------------------------------------ capô

/** Perfil do centro, da ponta do capô ao para-brisa: casa com `recuoNariz`. */
const centroCapo = porZ([[2.19, 0.712], [2.172, 0.733], [2.145, 0.752], [2.113, 0.77], [2.083, 0.785], [2.051, 0.8], [1.994, 0.825], [1.9, 0.8575], [1.8, 0.8835], [1.7, 0.9045], [1.6, 0.922], [1.5, 0.937], [1.4, 0.9505], [1.3, 0.962], [1.2, 0.972], [1.1, 0.98], [1.0, 0.986], [0.9, 0.99], [0.8, 0.992]]);
/** Meia largura em que o capô já caiu 12,5 cm. */
const quedaCapo = presa([[2.1, 0.5], [2.0, 0.572], [1.9, 0.647], [1.8, 0.722], [1.7, 0.788], [1.6, 0.822], [1.5, 0.836], [1.35, 0.842], [1.2, 0.845], [1.0, 0.872], [0.8, 0.97]]);
/** Vinco comprido do capô. */
export const xVincoCapo = presa([[2.08, 0.44], [2.0, 0.497], [1.8, 0.585], [1.6, 0.642], [1.4, 0.681], [1.2, 0.71], [1.0, 0.735], [0.85, 0.75]]);
function brutoCapo(x: number, z: number) {
  const a = Math.abs(x);
  const u = a / quedaCapo(z);
  const d = a - xVincoCapo(z);
  const w = 0.012;
  const quebra = d <= -w ? 0 : d >= w ? d : (d + w) ** 2 / (4 * w);
  return centroCapo.em(z) - 0.1 * u ** 2.6 - 0.12 * quebra - 0.008 * u ** 2;
}
/** Emenda do capô com o para-lama, na vista de cima, da ponta do farol ao canto do para-brisa. */
const xEmenda = porZ([[1.735, 0.77], [1.6, 0.7765], [1.45, 0.7835], [1.3, 0.789], [1.15, 0.791], [1.02, 0.786], [0.92, 0.772], [0.85, 0.753], [0.8, 0.728]]);
export const Z_PONTA_FAROL = 1.735;
export const Z_FIM_CAPO = 0.8;
/** Altura do corpo sob um ponto da vista de cima. */
const alturaCorpo = (x: number, z: number, de: number, ate: number) => raiz((y) => pontoCorpo(lado(z, y)[0], y)[0] - x, de, ate);
export const emendaCapo = (() => {
  const zs = [1.735, 1.68, 1.62, 1.55, 1.45, 1.35, 1.25, 1.15, 1.06, 0.98, 0.92, 0.87, 0.83, 0.8];
  return zs.map((z): P3 => {
    const x = xEmenda.em(z);
    return [x, alturaCorpo(x, z, yVinco(z) + 0.012, yBeira(z) + 0.02), z];
  });
})();
export const yEmendaCapo = porZ(emendaCapo.map(([, y, z]): P2 => [z, y]));
/** Beirada da frente do capô, na vista de frente: reta sobre a grade e quebra no canto até o farol. */
export const FRENTE_CAPO: P2[] = [[0, 0.7845], [0.12, 0.7835], [0.24, 0.78], [0.34, 0.773], [0.41, 0.762], [0.457, 0.7455], [0.487, 0.722], [0.511, 0.6955], [0.54, 0.668]];
/** Beirada de cima do farol, encostada no capô. */
export const CIMA_FAROL: P2[] = [[0.54, 0.668], [0.57, 0.688], [0.61, 0.7095], [0.655, 0.7305], [0.7, 0.7485], [0.74, 0.7615], [0.772, 0.7715]];
const acertoFrente = (() => {
  const pts = [...FRENTE_CAPO, ...CIMA_FAROL.slice(1)].map(([x, y]): readonly [number, number, number] => {
    const p = naFrente(x, y);
    return [p[0], p[2], y - brutoCapo(p[0], p[2])];
  });
  const e = new Curva(pts.map(([x, , q]): P2 => [x, q]));
  // longe da beirada vale a média larga: a quina do farol não vira onda no meio do capô
  const largo = new Curva(
    faixa(0, 0.772, 16).map((x): P2 => {
      const l = faixa(-0.1, 0.1, 10).map((d) => e.em(Math.min(0.772, Math.abs(x + d))));
      return [x, l.reduce((a, b) => a + b, 0) / l.length];
    }),
  );
  return { z: new Curva(pts.map(([x, z]): P2 => [x, z])), e, largo };
})();
const acertoLado = porZ(emendaCapo.map(([x, y, z]): P2 => [z, y - brutoCapo(x, z)]));
export const alturaCapo = (x: number, z: number) => {
  const a = Math.min(Math.abs(x), 0.8);
  const zc = limitar(z, 0.8, 1.735);
  const kl = (a / xEmenda.em(zc)) ** 5 * suave((1.9 - z) / 0.25);
  const af = Math.min(a, 0.772);
  const d = acertoFrente.z.em(af) - z;
  const kf = 1 - suave(d / 0.34);
  const e = misturar(acertoFrente.e.em(af), acertoFrente.largo.em(af), suave(d / 0.12));
  return brutoCapo(x, z) + acertoLado.em(zc) * kl + e * kf * (1 - kl);
};
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };
export const zFundoCapo = new Curva([[0, 0.895], [0.3, 0.878], [0.55, 0.846], [0.728, 0.8]], { de: 0 });

// ------------------------------------------------------------ para-brisa, teto, vidro de trás e tampa

const beiraZ = (z: number): P3 => [xBeira(z), yBeira(z), z];
const meioVidro = new Linha2([[0.885, 0.944], [0.8, 1.0], [0.7, 1.063], [0.6, 1.123], [0.5, 1.1785], [0.4, 1.2305], [0.3, 1.279], [0.2, 1.3225]]);
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const z = misturar(Z_COLA_BASE - 0.005, Z_COLA_TOPO, v);
  const q = beiraZ(z);
  return [q[0] - 0.012, q[1] + 0.004, z + 0.003];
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

const centroTeto = porZ([[0.3, 1.279], [0.2, 1.323], [0.1, 1.3545], [0, 1.3775], [-0.12, 1.395], [-0.25, 1.403], [-0.4, 1.405], [-0.55, 1.4025], [-0.7, 1.395], [-0.85, 1.3825], [-1.0, 1.365], [-1.15, 1.341], [-1.3, 1.3], [-1.42, 1.264]]);
/** Beirada lateral do teto, encostada na coluna. */
export const beiraTeto = (z: number): P3 => {
  const q = beiraZ(z);
  return [q[0] - 0.009, q[1] + 0.003, z];
};
/** Fim do teto, sobre o vidro de trás. */
export const zFimTeto = (a: number) => -1.342 + 0.052 * a * a;
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (vidro de trás). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const b = Math.abs(a);
    const z = misturar(f0[2] - 0.004, zFimTeto(a), w);
    const e = beiraTeto(limitar(z, Z_FIM_TETO, Z_COLA_TOPO));
    const f = 0.45 * b ** 2 + 0.55 * b ** 6;
    const y = misturar(centroTeto.em(z), e[1], f);
    return [a * e[0], misturar(f0[1] + 0.002, y, suave(w / 0.08 + 0.35)), z];
  },
};

const centroVigia = porZ([[-1.25, 1.316], [-1.342, 1.287], [-1.45, 1.253], [-1.55, 1.2185], [-1.65, 1.1815], [-1.75, 1.143], [-1.85, 1.103], [-1.975, 1.052], [-2.05, 1.022]]);
const beiraVigia = (z: number) => yBeira(Math.max(z, -1.74)) + 0.003 - 0.4 * Math.max(0, -1.74 - z);
/** Vidro de trás: altura sobre a vista de cima. */
export const vigia: Mapa = {
  sinal: -1,
  p(x, z) {
    const u = Math.abs(x) / (xBeira(Math.max(z, -1.74)) - 0.009);
    return [x, misturar(centroVigia.em(z), beiraVigia(z), u ** 2.4), z];
  },
};
/** Contorno do vidro de trás na vista de cima, do meio de baixo ao meio de cima. */
export const CONTORNO_VIGIA: P2[] = [
  ...new Array(9).fill(0).map((_, i): P2 => {
    const x = [0, 0.1, 0.2, 0.29, 0.37, 0.43, 0.475, 0.507, 0.525][i]!;
    return [x, [-1.975, -1.971, -1.958, -1.937, -1.905, -1.868, -1.83, -1.79, -1.745][i]!];
  }),
];
/** Fim do vidro de trás (para trás) a cada x: onde a tampa começa. */
export const zBaseVigia = new Curva(CONTORNO_VIGIA, { de: 0 });

/** Tampa: linha do centro, com o lábio levantado na ponta. */
const centroTampa = porZ([[-1.7, 1.078], [-1.85, 1.0715], [-1.975, 1.0615], [-2.08, 1.0465], [-2.18, 1.0285], [-2.26, 1.0145], [-2.31, 1.0115], [-2.345, 1.0145]]);
/** Altura do lábio a cada x; o z dele é o do corpo nessa altura. */
export const yLabio = new Curva([[0, 1.0145], [0.15, 1.011], [0.3, 1.0], [0.42, 0.983], [0.52, 0.9635], [0.6, 0.9435]], { de: 0 });
export const X_LABIO = 0.6;
export const zLabio = new Curva([0, 0.12, 0.24, 0.36, 0.46, 0.54, X_LABIO].map((x): P2 => [x, naTras(x, yLabio.em(x))[2]]), { de: 0 });
/** Emenda da tampa com a lateral, do canto do vidro de trás até a lanterna: [x, y, z] tirados do corpo. */
export const emendaTampa: P3[] = ([[-1.755, 1.076], [-1.79, 1.056], [-1.83, 1.03], [-1.88, 1.0], [-1.94, 0.976], [-2.01, 0.9585], [-2.08, 0.9425], [-2.135, 0.927]] as P2[]).map(([z, y]) => noLado(z, y));
const quedaTampa = (x: number, z: number) => 0.1 * (Math.abs(x) / 0.64) ** 3.1 * suave((-1.7 - z) / 0.25);
const brutoTampa = (x: number, z: number) => {
  // o lábio acompanha a curva da traseira: mede a distância até ele, não o z
  const zl = zLabio.em(Math.min(Math.abs(x), 0.62));
  const k = suave((zl + 0.13 - z) / 0.13);
  const plano = centroTampa.em(Math.max(z, -2.2)) - quedaTampa(x, z);
  return misturar(plano, yLabio.em(Math.min(Math.abs(x), 0.62)) - 0.02 * (z - zl), k);
};
const acertoTampa = porZ(emendaTampa.map(([x, y, z]): P2 => [z, y - brutoTampa(x, z)]));
const xEmendaTampa = porZ(emendaTampa.map(([x, , z]): P2 => [z, x]));
export const alturaTampa = (x: number, z: number) => {
  const zc = limitar(z, -2.135, -1.755);
  return brutoTampa(x, z) + acertoTampa.em(zc) * limitar(Math.abs(x) / xEmendaTampa.em(zc), 0, 1.05) ** 5;
};
export const tampa: Mapa = { sinal: -1, p: (x, z) => [x, alturaTampa(x, z), z] };
