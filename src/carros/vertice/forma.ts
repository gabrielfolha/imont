/**
 * Forma do Vértice Sedã: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O carro é um campo F(x, y, z): negativo dentro, zero na chapa. Ele nasce de quatro
 * superfícies medidas (lateral, tampas de cima, frente e traseira) unidas por um máximo
 * macio, que faz os cantos redondos. `corpo`, `capo` e `costas` são só jeitos diferentes de
 * andar na mesma chapa, por isso as emendas casam sozinhas.
 *
 * Em `corpo`, `s` anda pela planta (nariz, lado esquerdo, traseira) e `t` é a altura
 * nominal: a cintura e os vincos sobem para trás e `yDeT` acompanha.
 */
import { faixa, limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.324;
export const EIXO_T = -1.324;
export const Y_ARCO = 0.323;
export const RAIO_ARCO = { d: 0.366, t: 0.374 };
export const ANEL_ARCO = 0.05;
/** Altura nominal da cintura (base dos vidros). */
export const CINTURA = 0.988;

const porZ = (pts: readonly P2[], ponta?: { de?: number; ate?: number }) => new Curva([...pts].sort((a, b) => a[0] - b[0]), ponta);
/** Curva tabelada, constante fora do trecho. */
const rapida = (pts: readonly P2[], n = 300, ponta?: { de?: number; ate?: number }) => {
  const c = porZ(pts, ponta);
  const xs = pts.map((p) => p[0]);
  return tabelar((x) => c.em(x), Math.min(...xs), Math.max(...xs), n);
};
/** Máximo macio: arredonda o canto entre duas superfícies numa faixa de largura k. */
const maximo = (a: number, b: number, k: number) => {
  const h = k - Math.abs(a - b);
  const m = a > b ? a : b;
  return h <= 0 ? m : m + (h * h * h) / (6 * k * k);
};

// ------------------------------------------------------------ altura nominal

/** Linhas que correm o carro: [altura em z = 0, desvio a cada z]. */
const CORRIDAS: readonly (readonly [number, readonly P2[]])[] = [
  [0.165, [[1.2, -0.018], [0, 0], [-1.65, 0.02]]],
  [0.293, [[1.2, -0.033], [0.94, -0.031], [0.5, -0.018], [0, 0], [-0.5, 0.029], [-0.9, 0.055], [-1.3, 0.07], [-1.65, 0.075]]],
  [0.365, [[1.2, -0.085], [0.82, -0.075], [0.4, -0.042], [0, 0], [-0.4, 0.042], [-0.78, 0.085], [-1.2, 0.11], [-1.65, 0.115]]],
  [0.6, [[1.2, -0.095], [0.8, -0.075], [0.4, -0.04], [0, 0], [-0.5, 0.04], [-1, 0.075], [-1.65, 0.11]]],
  [0.857, [[1.2, -0.112], [0.97, -0.092], [0.67, -0.068], [0.37, -0.036], [0, 0], [-0.5, 0.034], [-0.94, 0.066], [-1.3, 0.108], [-1.65, 0.165]]],
  [CINTURA, [[1.2, -0.112], [1.075, -0.098], [0.82, -0.073], [0.47, -0.043], [0.17, -0.013], [0, 0], [-0.23, 0.017], [-0.53, 0.042], [-0.83, 0.07], [-1.03, 0.086], [-1.33, 0.115], [-1.65, 0.15]]],
];
const desvios = CORRIDAS.map(([, p]) => rapida(p));
const pesos = CORRIDAS.map((_, k) => {
  const c = new Curva([...CORRIDAS.map(([t], i): P2 => [t, i === k ? 1 : 0]), [1.4, 0]], { ate: 0 });
  return tabelar((t) => c.em(t), 0.165, 1.4, 900);
});
export const yDeT = (t: number, z: number) => {
  let y = t;
  for (let k = 0; k < desvios.length; k++) y += desvios[k]!(z) * pesos[k]!(t);
  return y;
};
const inverter = (y: number, z: number) => raiz((t) => yDeT(t, z) - y, y - 0.3, y + 0.3);
const Z_FIXO_D = 1.2;
const Z_FIXO_T = -1.65;
const tNaFrente = tabelar((y) => inverter(y, Z_FIXO_D), 0.05, 1.55, 1500);
const tNoFim = tabelar((y) => inverter(y, Z_FIXO_T), 0.05, 1.55, 1500);
export const tDeY = (y: number, z: number) => {
  if (z >= Z_FIXO_D) return tNaFrente(y);
  if (z <= Z_FIXO_T) return tNoFim(y);
  let t = y - (yDeT(y, z) - y);
  for (let i = 0; i < 12; i++) {
    const e = yDeT(t, z) - y;
    if (Math.abs(e) < 1e-10) break;
    t -= e / Math.max(0.35, (yDeT(t + 1e-4, z) - yDeT(t - 1e-4, z)) / 2e-4);
  }
  return t;
};

// ------------------------------------------------------------ lateral

/** Meia largura da carroceria a cada z, na barriga das portas. */
const larguraEm = rapida([[2.4, 0.845], [2.0, 0.862], [1.7, 0.884], [1.324, 0.9], [0.95, 0.899], [0.5, 0.8945], [0, 0.893], [-0.5, 0.8965], [-0.95, 0.9025], [-1.324, 0.9055], [-1.7, 0.898], [-2.0, 0.88], [-2.4, 0.85]], 600);

/** Recuo da chapa a cada altura: soleira, vinco de baixo, barriga, vinco das maçanetas, cintura e vidro deitado. */
export const perfilLado = new Perfil([
  [0.13, -0.1, 0],
  [0.195, -0.05, 0.02],
  [0.29, -0.033, 0.012],
  [0.365, -0.0005, 0.011],
  [0.425, -0.0065, 0.025],
  [0.54, -0.0035, 0.07],
  [0.73, -0.0135, 0.05],
  [0.857, -0.001, 0.009],
  [0.93, -0.0235, 0.025],
  [CINTURA, -0.053, 0.018],
  [1.2, -0.158, 0.12],
  [1.38, -0.272, 0.05],
  [1.52, -0.405, 0],
]);
/** O mesmo recuo sem os vincos, para as pontas do carro. */
const perfilLiso = new Perfil([
  [0.13, -0.1, 0],
  [0.195, -0.05, 0.03],
  [0.29, -0.018, 0.04],
  [0.45, 0, 0.1],
  [0.68, -0.004, 0.12],
  [0.9, -0.021, 0.1],
  [CINTURA, -0.053, 0.03],
  [1.2, -0.158, 0.12],
  [1.38, -0.272, 0.05],
  [1.52, -0.405, 0],
]);
const comVinco = tabelar((t) => perfilLado.em(t), 0.1, 1.52, 2800);
const semVinco = tabelar((t) => perfilLiso.em(t), 0.1, 1.52, 2800);
/** Quanto a cabine afunila para trás e para a frente, acima da cintura. */
const afunila = rapida([[1.3, 0.09], [1.1, 0.068], [0.8, 0.03], [0.4, 0.008], [0, 0], [-0.3, 0.004], [-0.6, 0.027], [-0.85, 0.06], [-1.1, 0.11], [-1.3, 0.134], [-1.5, 0.155], [-1.63, 0.2], [-1.8, 0.23], [-2.4, 0.23]], 500);
/** Os ombros também fecham em cima das lanternas. */
const ombroTras = rapida([[-0.9, 0], [-1.1, 0.002], [-1.35, 0.016], [-1.6, 0.052], [-1.8, 0.075], [-2.4, 0.085]], 300);

const anelBojo = (z: number, y: number, eixo: number, r: number) => {
  const d = Math.hypot(z - eixo, y - Y_ARCO) - r;
  return d > 0.17 || d < -0.2 ? 0 : 0.0085 * suave(1 - Math.max(0, d) / 0.17);
};
/** Meia largura da lateral em (z, t); y entra para o bojo dos para-lamas. */
function meia(z: number, t: number, y: number) {
  const w = z > 0 ? 1 - suave((z - 0.85) / 0.5) : suave((z + 1.95) / 0.4);
  const r = w >= 1 ? comVinco(t) : w <= 0 ? semVinco(t) : misturar(semVinco(t), comVinco(t), w);
  let x = larguraEm(z) + r;
  if (t > 0.95) x -= afunila(z) * suave((t - 0.95) / 0.25);
  if (z < -0.9) x -= ombroTras(z) * suave((t - 0.7) / 0.24);
  if (y < 0.9) x += anelBojo(z, y, z > 0 ? EIXO_D : EIXO_T, 0.4);
  return x;
}

// ------------------------------------------------------------ frente

export const Z_NARIZ = 2.214;
/** Quanto a frente recua a cada distância do centro. */
const varreD = rapida([[0, 0], [0.1, 0.0018], [0.2, 0.0085], [0.3, 0.021], [0.4, 0.0405], [0.5, 0.069], [0.6, 0.119], [0.7, 0.2], [0.8, 0.325], [0.9, 0.51], [1.0, 0.76]], 500, { de: 0 });
const varreD1 = tabelar((x) => (varreD(x + 1e-3) - varreD(x - 1e-3)) / 2e-3, 0.001, 0.999, 300);
/** Perfil do nariz no plano do meio, de baixo para cima. */
const nariz = rapida([[0.1, 1.98], [0.165, 2.085], [0.2, 2.122], [0.24, 2.153], [0.3, 2.18], [0.4, 2.1985], [0.5, 2.2075], [0.58, 2.2128], [0.645, Z_NARIZ], [0.69, 2.206], [0.735, 2.179], [0.78, 2.128], [0.83, 2.04], [0.9, 1.87], [1.0, 1.6]], 700);

const capoMeio = rapida([[0.9, 1.055], [1.1, 1.0125], [1.2, 0.9905], [1.363, 0.9615], [1.46, 0.943], [1.555, 0.9235], [1.65, 0.9015], [1.745, 0.877], [1.84, 0.848], [1.935, 0.8155], [2.03, 0.7805], [2.163, 0.7305], [2.3, 0.676], [2.6, 0.55]], 700);
/** Vinco do capô: nasce no canto da grade e abre para trás. */
export const xVinco = (z: number) => misturar(0.655, 0.405, limitar((z - 1.2) / 0.9, -0.2, 1.05));
const ladeira = (x: number, z: number) => {
  const d = x - xVinco(z);
  const w = 0.012;
  return d <= -w ? 0 : d >= w ? d : (d + w) ** 2 / (4 * w);
};
const quedaCapo = rapida([[1.1, 0.19], [1.25, 0.15], [1.5, 0.075], [1.75, 0.06], [2.2, 0.06]], 200);
/** O meio do capô sobe até o vinco e cai de uma vez do outro lado. */
const lombada = (x: number, z: number) => {
  const d = x - xVinco(z);
  if (d < -0.13 || d > 0.055) return 0;
  return 0.009 * suave((z - 1.17) / 0.12) * suave((2.12 - z) / 0.2) * (d < 0 ? suave(1 + d / 0.13) : (1 - d / 0.055) ** 2);
};
const altoFrente = (x: number, z: number) => {
  const solta = 1.23 - z;
  return lombada(x, z) + capoMeio(z + varreD(x) * 0.5 * suave((z - 1.35) / 0.55)) - 0.014 * (x / 0.55) ** 2 - quedaCapo(z) * ladeira(x, z) + (solta > 0 ? 5 * solta * solta : 0);
};

// ------------------------------------------------------------ traseira

export const Z_FIM = -2.32;
/** Perfil da traseira no plano do meio: para-choque com degrau, nicho da placa e aba da tampa. */
const Y_PRATELEIRA = 0.664;
const caudaBaixa = porZ([[0.1, -2.1], [0.2, -2.215], [0.28, -2.268], [0.36, -2.301], [0.44, -2.3165], [0.5, Z_FIM], [0.56, -2.315], [0.62, -2.302], [0.7, -2.27]]);
const caudaAlta = porZ([[0.55, -2.19], [0.62, -2.2], [0.72, -2.2065], [0.8, -2.2045], [0.88, -2.203], [0.95, -2.2045], [1.0, -2.2075], [1.05, -2.2115], [1.09, -2.2165], [1.12, -2.22], [1.3, -2.225]]);
const cauda = tabelar((y) => misturar(caudaBaixa.em(y), caudaAlta.em(y), suave((y - Y_PRATELEIRA + 0.02) / 0.04)), 0.1, 1.3, 1600);
const varreT = rapida([[0, 0], [0.15, 0.004], [0.3, 0.017], [0.4, 0.034], [0.5, 0.062], [0.6, 0.107], [0.7, 0.185], [0.8, 0.31], [0.9, 0.49], [1.0, 0.75]], 500, { de: 0 });
const varreT1 = tabelar((x) => (varreT(x + 1e-3) - varreT(x - 1e-3)) / 2e-3, 0.001, 0.999, 300);

/** Vidro de trás, tampa e aba, no plano do meio. */
const costasMeio = rapida([[-0.8, 1.49], [-1.0, 1.432], [-1.08, 1.4055], [-1.2, 1.365], [-1.35, 1.3125], [-1.5, 1.258], [-1.62, 1.2145], [-1.72, 1.1795], [-1.8, 1.1535], [-1.88, 1.134], [-1.98, 1.1195], [-2.08, 1.1125], [-2.16, 1.111], [-2.24, 1.113], [-2.5, 1.12]], 800);
/** Onde o ombro começa a cair para a lateral. */
const xOmbro = rapida([[-1.2, 0.585], [-1.3, 0.585], [-1.4, 0.59], [-1.5, 0.597], [-1.62, 0.609], [-1.73, 0.622], [-1.9, 0.645], [-2.05, 0.66], [-2.4, 0.67]], 200);
const altoTras = (x: number, z: number) => {
  const d = x - xOmbro(z);
  const w = 0.035;
  const cai = d <= -w ? 0 : d >= w ? d : (d + w) ** 2 / (4 * w);
  const abaula = 0.028 * (x / 0.6) ** 2 * (z > -1.7 ? 1 : misturar(1, 0.35, suave((-1.7 - z) / 0.25)));
  return costasMeio(z) - abaula - 0.56 * suave((-1.22 - z) / 0.15) * cai + 0.005 + 0.018 * suave((z + 1.4) / 0.2);
};

// ------------------------------------------------------------ campo

const canto = {
  frente: rapida([[1.0, 0.05], [1.25, 0.09], [1.6, 0.13], [1.95, 0.2], [2.4, 0.22]], 200),
  tras: rapida([[-1.0, 0.03], [-1.5, 0.05], [-1.72, 0.1], [-1.95, 0.17], [-2.4, 0.2]], 200),
};
function campo(x: number, y: number, z: number, t: number): number {
  const l = x - meia(z, t, y);
  if (z > 0.95) {
    const yt = altoFrente(x, z);
    const zf = nariz(y) - varreD(x);
    const g = varreD1(x);
    const a = maximo((y - yt) * 0.96, (z - zf) / Math.sqrt(1 + g * g), 0.05);
    return maximo(a, l, canto.frente(z));
  }
  if (z < -0.95) {
    const yt = altoTras(x, z);
    const zf = cauda(y) + varreT(x);
    const g = varreT1(x);
    const kAba = misturar(0.012, 0.1, suave((x - 0.42) / 0.28));
    const a = maximo((y - yt) * (z > -1.8 ? 0.95 : 1), (zf - z) / Math.sqrt(1 + g * g), kAba);
    return maximo(a, l, canto.tras(z));
  }
  return l;
}

/** Acha o zero de uma função crescente com inclinação perto de 1, a partir de um palpite. */
function zero(f: (r: number) => number, palpite: number, max = 0.25): number {
  let r0 = palpite;
  let f0 = f(r0);
  if (Math.abs(f0) < 1e-10) return r0;
  let r1 = r0 - limitar(f0, -max, max);
  for (let i = 0; i < 40; i++) {
    const f1 = f(r1);
    if (Math.abs(f1) < 1e-10) return r1;
    const incl = (f1 - f0) / (r1 - r0);
    const passo = Number.isFinite(incl) && incl > 0.12 ? f1 / incl : f1;
    r0 = r1;
    f0 = f1;
    r1 -= limitar(passo, -max, max);
    if (Math.abs(r1 - r0) < 1e-12) return r1;
  }
  return r1;
}

// ------------------------------------------------------------ andar pela planta

const Z_LEQUE_D = 1.25;
const Z_LEQUE_T = -1.3;
const noRaio = (c: number, g: number, y: number, palpite: number) => {
  const [k, q] = [Math.sin(g), Math.cos(g)];
  return zero((r) => campo(r * k, y, c + r * q, tDeY(y, c + r * q)), palpite);
};
/** Ângulo do raio a cada comprimento andado na planta, medido na barriga. */
function leque(c: number, de: number, ate: number) {
  const n = 160;
  const y = 0.56;
  const anda = [0];
  let ant: P2 | null = null;
  let r = 0.93;
  const g = (i: number) => misturar(de, ate, i / n);
  for (let i = 0; i <= n; i++) {
    r = noRaio(c, g(i), y, r);
    const p: P2 = [r * Math.sin(g(i)), r * Math.cos(g(i))];
    if (ant) anda.push(anda[i - 1]! + Math.hypot(p[0] - ant[0], p[1] - ant[1]));
    ant = p;
  }
  const total = anda[n]!;
  const ang = tabelar((s) => {
    const i = Math.max(1, anda.findIndex((q) => q >= s - 1e-12));
    return misturar(g(i - 1), g(i), (s - anda[i - 1]!) / (anda[i]! - anda[i - 1]!));
  }, 0, total, 160);
  return { total, ang };
}
const FRENTE = leque(Z_LEQUE_D, 0, Math.PI / 2);
const TRAS = leque(Z_LEQUE_T, Math.PI / 2, Math.PI);
export const S_LADO = FRENTE.total;
const S_CANTO = S_LADO + (Z_LEQUE_D - Z_LEQUE_T);
export const S_FIM = S_CANTO + TRAS.total;
/** z que manda na altura nominal de cada s. */
const zNominal = (() => {
  const atras = tabelar((s) => Z_LEQUE_T + noRaio(Z_LEQUE_T, TRAS.ang(s), 0.6, 0.93) * Math.cos(TRAS.ang(s)), 0, TRAS.total, 120);
  return (s: number) => (s <= S_LADO ? Z_LEQUE_D : s <= S_CANTO ? Z_LEQUE_D - (s - S_LADO) : atras(s - S_CANTO));
})();

function pontoCorpo(s: number, t: number, y: number): P3 {
  if (s < 0 || s > S_FIM) {
    const p = pontoCorpo(s < 0 ? -s : 2 * S_FIM - s, t, y);
    return [-p[0], p[1], p[2]];
  }
  if (s >= S_LADO && s <= S_CANTO) {
    const z = Z_LEQUE_D - (s - S_LADO);
    const x = meia(z, t, y);
    return [Math.abs(z) < 0.95 ? x : zero((r) => campo(r, y, z, t), x), y, z];
  }
  const [c, g] = s < S_LADO ? [Z_LEQUE_D, FRENTE.ang(s)] : [Z_LEQUE_T, TRAS.ang(s - S_CANTO)];
  const r = noRaio(c, g, y, 0.9);
  return [r * Math.sin(g), y, c + r * Math.cos(g)];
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
  if (z <= Z_LEQUE_D && z >= Z_LEQUE_T) return [S_LADO + Z_LEQUE_D - z, tDeY(y, z)];
  const s = z > 0 ? raiz((q) => emY(q, y).p[2] - z, 0.02, S_LADO + 0.05) : raiz((q) => emY(q, y).p[2] - z, S_CANTO - 0.05, S_FIM - 0.02);
  return [s, emY(s, y).t];
};
/** (s, t) do ponto que está em (x, y) na vista de frente. */
export const deFrente = (x: number, y: number): P2 => {
  const s = x <= 0 ? 0 : raiz((q) => emY(q, y).p[0] - x, 0, S_LADO);
  return [s, emY(s, y).t];
};
/** (s, t) do ponto que está em (x, y) na vista de trás. */
export const deTras = (x: number, y: number): P2 => {
  const s = x <= 0 ? S_FIM : raiz((q) => emY(q, y).p[0] - x, S_CANTO, S_FIM);
  return [s, emY(s, y).t];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));

// ------------------------------------------------------------ capô e tampa de trás, vistos de cima

const deCima = (x: number, z: number, alto: (x: number, z: number) => number) => {
  const a = Math.abs(x);
  return zero((y) => campo(a, y, z, tDeY(y, z)), alto(a, z) - 0.01, 0.05);
};
export const alturaCapo = (x: number, z: number) => deCima(x, z, altoFrente);
/** Tampa sem a quina da aba, que é desenhada à parte. */
export const alturaCostas = (x: number, z: number) => {
  const a = Math.abs(x);
  return zero((y) => maximo(y - altoTras(a, z), a - meia(z, tDeY(y, z), y), canto.tras(z)), altoTras(a, z), 0.05);
};
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };
export const costas: Mapa = { sinal: -1, p: (x, z) => [x, alturaCostas(x, z), z] };

// ------------------------------------------------------------ linhas da vista de lado

/** Arco de cima dos vidros laterais. */
export const arcoVidro = porZ([
  [1.083, 0.892], [0.973, 0.972], [0.873, 1.04], [0.773, 1.1], [0.673, 1.152], [0.573, 1.203], [0.473, 1.248], [0.373, 1.288], [0.273, 1.32], [0.173, 1.345], [0.073, 1.365], [-0.027, 1.379],
  [-0.127, 1.3885], [-0.227, 1.394], [-0.327, 1.3965], [-0.427, 1.396], [-0.527, 1.392], [-0.627, 1.385], [-0.727, 1.3745], [-0.827, 1.36], [-0.927, 1.341], [-1.027, 1.318], [-1.127, 1.29], [-1.227, 1.2555], [-1.327, 1.215], [-1.427, 1.17], [-1.467, 1.151],
]);
export const Z_BICO = -1.467;
/** Base dos vidros. */
export const baseVidro = porZ([[1.083, 0.89], [0.973, 0.904], [0.823, 0.918], [0.473, 0.946], [0.173, 0.975], [-0.027, 0.99], [-0.227, 1.005], [-0.527, 1.03], [-0.827, 1.058], [-1.027, 1.0745], [-1.177, 1.0885], [-1.327, 1.104], [-1.407, 1.114]]);
/** Emenda entre a lateral e o para-brisa, depois com o teto e, no fim, com o vidro de trás. */
export const calha = porZ([
  [1.165, 0.961], [1.123, 0.976], [1.05, 1.003], [0.973, 1.038], [0.873, 1.09], [0.773, 1.144], [0.673, 1.195], [0.573, 1.244], [0.473, 1.29], [0.373, 1.332], [0.273, 1.368], [0.173, 1.397], [0.073, 1.417], [-0.027, 1.43], [-0.127, 1.4385], [-0.227, 1.4435], [-0.427, 1.4465],
  [-0.627, 1.441], [-0.827, 1.426], [-1.027, 1.401], [-1.127, 1.379], [-1.227, 1.345], [-1.327, 1.306], [-1.427, 1.263], [-1.527, 1.22], [-1.627, 1.183], [-1.725, 1.148],
]);
export const Z_COLA_BASE = 1.165;
export const Z_COLA_TOPO = 0.335;
/** Onde o teto termina e começa o vidro de trás. */
export const Z_FIM_TETO = -1.115;
/** Pé do vidro de trás, no canto da tampa. */
export const Z_PE_VIDRO = -1.725;

// ------------------------------------------------------------ capô

/** Emenda do capô com o para-lama, vista de lado: do pé da coluna à ponta do farol. */
export const Z_PONTA_FAROL = 1.573;
export const yEmendaCapo = porZ([[1.165, 0.885], [1.213, 0.88], [1.3, 0.8715], [1.4, 0.8625], [1.5, 0.8535], [Z_PONTA_FAROL, 0.846]]);
/** Beirada de trás do capô, sobre a churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.386], [0.3, 1.362], [0.5, 1.312], [0.66, 1.24], [0.79, 1.165]], { de: 0 });
/** z do capô numa altura dada, para cada x. */
export const zCapo = (x: number, y: number) => raiz((z) => alturaCapo(x, z) - y, 1.45, Z_NARIZ - varreD(x) - 0.01);

// ------------------------------------------------------------ para-brisa, teto e vidro de trás

// o pé do vidro passa por baixo da beirada do capô
const meioVidro = new Linha2([[1.42, 0.92], [1.34, 0.9655], [1.25, 1.012], [1.05, 1.111], [0.85, 1.204], [0.65, 1.288], [0.5, 1.343], [0.372, 1.383]]);
const zsColuna = [1.152, 0.95, 0.75, 0.55, Z_COLA_TOPO];
const beiraVidro = new Linha2(zsColuna.map((z): P2 => [z, calha.em(z)]));
const xBeira = new Curva(zsColuna.map((z): P2 => [-z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do para-brisa, colada na coluna. */
export const beiraParabrisa = (v: number): P3 => {
  const [z, y] = beiraVidro.p(v * beiraVidro.fim);
  return [xBeira.em(-z) - 0.016, y + 0.005, z + 0.004];
};
/** Vidro entre uma linha no meio e as beiradas: a de -1 a 1, v de 0 embaixo a 1 em cima. */
const entre = (meio: Linha2, beira: (v: number) => P3, expo: number): Mapa => ({
  sinal: 1,
  p(a, v) {
    const e = beira(v);
    const [cz, cy] = meio.p(v * meio.fim);
    const f = Math.abs(a) ** expo;
    return [a * e[0], misturar(cy, e[1], f), misturar(cz, e[2], f)];
  },
});
export const parabrisa = entre(meioVidro, beiraParabrisa, 2.2);

const centroTeto = porZ([[0.55, 1.326], [0.372, 1.3845], [0.25, 1.4165], [0.1, 1.442], [-0.05, 1.4575], [-0.2, 1.4665], [-0.35, 1.469], [-0.5, 1.467], [-0.65, 1.4595], [-0.8, 1.448], [-0.95, 1.43], [-1.08, 1.4065], [-1.2, 1.375]]);
const zsCalha = [-1.2, -1.1, -0.95, -0.75, -0.5, -0.25, 0, 0.18, Z_COLA_TOPO];
const xCalha = new Curva(zsCalha.map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.011, calha.em(z) + 0.004, z];
const Z_TETO_MEIO = -1.082;
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (vidro de trás). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const b = Math.abs(a);
    const z = misturar(f0[2] - 0.005, misturar(Z_TETO_MEIO, Z_FIM_TETO, b ** 2.2), w);
    const e = beiraTeto(limitar(z, -1.2, Z_COLA_TOPO));
    const f = 0.5 * b ** 2 + 0.5 * b ** 5;
    const y = misturar(centroTeto.em(z), e[1], f);
    return [a * e[0], misturar(f0[1] + 0.003, y, suave(w / 0.09 + 0.35)), z];
  },
};

const meioVigia = new Linha2([-1.832, -1.7, -1.55, -1.4, -1.25, Z_TETO_MEIO - 0.006].map((z): P2 => [z, costasMeio(z) - 0.0035]));
const zsVigia = [Z_PE_VIDRO, -1.6, -1.44, -1.27, Z_FIM_TETO - 0.004];
const linhaVigia = new Linha2(zsVigia.map((z): P2 => [z, calha.em(z)]));
const xVigia = new Curva(zsVigia.map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
export const beiraVigia = (v: number): P3 => {
  const [z, y] = linhaVigia.p(v * linhaVigia.fim);
  return [xVigia.em(z) - 0.012, y + 0.001, z];
};
/** Vidro de trás. */
export const vigia: Mapa = { ...entre(meioVigia, beiraVigia, 2.4), sinal: -1 };

/** Quina da aba da tampa: do pé do vidro, pelo ombro, até o meio da traseira. Pontos (s, t) no corpo. */
export const quinaTampa = (n: number): P2[] => {
  const ombro = [[Z_PE_VIDRO - 0.004, 1.1435], [-1.76, 1.134], [-1.82, 1.1215], [-1.9, 1.1125], [-1.98, 1.103], [-2.045, 1.0925]].map(([z, y]) => lado(z!, y!));
  const s0 = ombro[ombro.length - 1]![0];
  const aba = faixa(s0, S_FIM, n).slice(1).map((s): P2 => {
    const g = TRAS.ang(s - S_CANTO);
    // sobe pelo raio até a chapa deixar de ser traseira e virar tampa
    const falta = (y: number) => {
      const r = noRaio(Z_LEQUE_T, g, y, 0.85);
      return y - altoTras(r * Math.sin(g), Z_LEQUE_T + r * Math.cos(g)) + 0.0115;
    };
    return [s, tDeY(raiz(falta, 1.05, 1.12), zNominal(s))];
  });
  return [...ombro, ...aba];
};
