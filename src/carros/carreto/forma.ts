/**
 * Forma do Carreto: só funções, nenhuma malha. Metros, origem no chão, no meio do entre-eixos.
 *
 * O corpo é uma superfície única M(s, t). `s` anda pela planta, da ponta do para-choque (x = 0)
 * pelo lado esquerdo até a tampa da caçamba (x = 0). `t` é a altura nominal: as linhas do carro
 * sobem para trás (cintura, vinco, soleira) e `yDeT` põe essa rampa na altura de verdade.
 */
import { limitar, misturar, normalDe, Perfil, soma, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz, tabelar } from '../comum/curva';

export const EIXO_D = 1.376;
export const EIXO_T = -1.376;
/** Vão da caixa de roda: centro um pouco acima do cubo, porque o carro é alto. */
export const ARCO = { d: { y0: 0.36, raio: 0.35, fora: 0.43 }, t: { y0: 0.398, raio: 0.36, fora: 0.45 } } as const;
/** Altura nominal da cintura: base dos vidros e borda da caçamba. */
export const CINTURA = 1.047;
export const VINCO = 0.893;

// ------------------------------------------------------------ planta

export const N0 = 2.166;
/** Altura em que o para-choque chega mais longe. */
const YB = 0.5;
const MEIA = 0.846;
const Z_CURVA = -1.72;

/** Nível do para-choque visto de cima: [x, z]. */
const planta = new Linha2(
  [
    [0, N0], [0.15, 2.1615], [0.3, 2.146], [0.42, 2.122], [0.52, 2.09], [0.605, 2.046], [0.672, 1.985], [0.724, 1.905],
    [0.765, 1.8], [0.794, 1.69], [0.817, 1.56], [0.833, 1.4], [0.8415, 1.2], [0.843, 1.0], [0.84, 0.7], [0.838, 0.3], [0.838, -0.1], [0.84, -0.5], [0.844, -0.9],
    [MEIA, -1.2], [0.8445, -1.5], [0.836, -1.72], [0.824, -1.9],
  ],
  true,
);
const S_CURVA = planta.sDe(1, Z_CURVA);
const S_LARGO = planta.sDe(1, 1.2);
/** Quanto a planta recua do nariz a cada distância do centro. */
const recuoPlanta = tabelar((x) => N0 - planta.p(planta.sDe(0, x, 0, S_LARGO))[1], 0, 0.8415, 900);

// ------------------------------------------------------------ altura nominal

/** O carro vazio anda de traseira alta: tudo sobe para trás. */
const rampa = new Curva([[-2.4, 0.13], [-1.9, 0.126], [-1.5, 0.112], [-0.78, 0.06], [-0.1, 0.003], [0.7, -0.071], [1.13, -0.115], [1.6, -0.15], [2.2, -0.17]]);
const peso = (t: number) => misturar(0.35, 1, suave((t - 0.3) / 0.35)) * (1 - suave((t - 1.07) / 0.36));
export const yDeT = (t: number, z: number) => t + rampa.em(z) * peso(t);
export const tDeY = (y: number, z: number) => raiz((t) => yDeT(t, z) - y, y - 0.19, y + 0.19);

// ------------------------------------------------------------ lateral

/** Recuo da chapa a cada altura: soleira, barriga, vinco, ombro deitado e vidro. */
export const perfilLado = new Perfil([
  [0.16, -0.085, 0],
  [0.2, -0.05, 0.012],
  [0.25, -0.02, 0.02],
  [0.34, -0.008, 0.03],
  [0.56, 0, 0.09],
  [0.77, -0.004, 0.05],
  [VINCO, -0.019, 0.005],
  [CINTURA, -0.11, 0.016],
  [1.24, -0.196, 0.12],
  [1.42, -0.284, 0.03],
  [1.54, -0.39, 0],
]);
/** Dente logo abaixo do vinco: a chapa entra devagar e volta de uma vez, e a sombra desenha a linha. */
const dente = (t: number) => 0.0038 * (t < VINCO - 0.011 ? suave((t - VINCO + 0.055) / 0.044) : limitar((VINCO - t) / 0.011));
/** A cabine afunila para trás, a caçamba não. */
const recuo = (t: number, z: number) => perfilLado.em(t) - dente(t) * suave((1.3 - z) / 0.3) - 0.034 * suave((-0.1 - z) / 0.85) * suave((t - 1.08) / 0.28);

// ------------------------------------------------------------ frente

/** Altura do perfil central em função da raiz da distância até o nariz: para-choque, degrau, grade quase em pé e capô. */
const subida = new Curva([
  [0, 0], [0.085, 0.045], [0.15, 0.083], [0.21, 0.115], [0.252, 0.158], [0.278, 0.214], [0.303, 0.268], [0.335, 0.303], [0.4, 0.331], [0.527, 0.382], [0.641, 0.43], [0.7655, 0.471], [0.865, 0.494], [0.969, 0.517], [1.032, 0.528], [1.1, 0.535],
]);
/** Perfil central abaixo da ponta do nariz. */
const queixo = new Curva([[0.17, 1.93], [0.235, 2.03], [0.28, 2.095], [0.32, 2.135], [0.38, 2.155], [0.44, 2.1635], [YB, N0]], { ate: 0 });

/** Emenda lateral do capô, da ponta do farol ao pé da coluna. */
export const X_CAPO = 0.735;
/** Nervura do capô: nasce perto da grade e abre para trás. */
export const xVinco = (z: number) => misturar(0.34, 0.262, limitar((z - 1.25) / 0.62, -0.2, 1.2));
const caimento = new Curva([[1.0, 0.07], [1.19, 0.067], [1.33, 0.06], [1.47, 0.049], [1.63, 0.032], [1.75, 0.014], [1.88, 0.003], [2.0, 0], [2.2, 0]]);

/** Altura do capô e do topo dos para-lamas. Na borda da planta encosta no nariz. */
export function alturaFrente(x: number, z: number): number {
  const a = Math.min(Math.abs(x), 0.8415);
  const base = subida.em(Math.sqrt(Math.max(0, N0 - z - recuoPlanta(a))));
  const domo = 0.0125 * suave((xVinco(z) - a) / 0.036 + 0.5) * suave((1.98 - z) / 0.3);
  // perto do para-brisa o capô é plano e só cai na beirada
  const queda = (a / X_CAPO) ** (a < X_CAPO ? misturar(3, 7.5, suave((1.62 - z) / 0.42)) : 3);
  return YB + base - caimento.em(limitar(z, 1, 2.2)) * queda * suave(base / 0.34) + domo - 0.004;
}

const zFoco = (z: number) => (z < 1.1 ? z : 1.1 + 0.25 * (z - 1.1));
function pontoFrente(x0: number, z0: number, y: number, r: number): P2 {
  if (y <= YB) return [x0 * (1 + r / MEIA), 1.28 + ((z0 - 1.28) * (queixo.em(y) - 1.28)) / (N0 - 1.28)];
  const zf = zFoco(z0);
  const k = raiz((l) => alturaFrente(x0 * (1 - l), misturar(z0, zf, l)) - y, 0, 1);
  return [x0 * (1 - k), misturar(z0, zf, k)];
}

// ------------------------------------------------------------ traseira

/** Perfil central da traseira: tampa da caçamba e, embaixo, o para-choque com degrau. Em altura de verdade. */
const caudaAlta = new Curva([[0.66, -2.268], [0.78, -2.271], [0.9, -2.266], [1.0, -2.252], [1.08, -2.231], [1.16, -2.198], [1.24, -2.155]]);
const caudaBaixa = new Curva([[0.3, -2.13], [0.36, -2.2], [0.41, -2.245], [0.46, -2.28], [0.53, -2.306], [0.6, -2.32], [0.66, N0 - 4.493], [0.72, -2.325]]);
export const Y_DEGRAU = 0.704;
const cauda = (y: number) => misturar(caudaBaixa.em(y), caudaAlta.em(Math.max(y, 0.66)), suave((y - Y_DEGRAU + 0.012) / 0.024));
const flecha = new Curva([[0.3, 0.05], [0.7, 0.05], [1.0, 0.04], [1.2, 0.034]]);
/** Meia largura da tampa traseira. */
export const X_TAMPA = 0.592;

const C_CANTO = 0.66;
export const S_TAMPA = S_CURVA + C_CANTO;
export const S_FIM = S_TAMPA + X_TAMPA;
const xLado = (z: number, t: number) => planta.p(planta.sDe(1, z))[0] + recuo(t, z);
const pe = tabelar((t) => xLado(Z_CURVA, t), 0.13, 1.5, 700);
const incl = tabelar((t) => (xLado(Z_CURVA + 2e-3, t) - xLado(Z_CURVA - 2e-3, t)) / 4e-3, 0.13, 1.5, 700);

function canto(u: number, t: number, y: number): P2 {
  const zt = cauda(y) + flecha.em(y);
  const x0 = pe(t);
  const L1 = 0.62 * (Z_CURVA - zt);
  const L2 = 0.62 * (x0 - X_TAMPA);
  const b: P2[] = [[x0, Z_CURVA], [x0 - incl(t) * L1, Z_CURVA - L1], [X_TAMPA + L2, zt + (2 * flecha.em(y) * L2) / X_TAMPA], [X_TAMPA, zt]];
  const v = 1 - u;
  const f = (k: 0 | 1) => v ** 3 * b[0]![k] + 3 * v * v * u * b[1]![k] + 3 * v * u * u * b[2]![k] + u ** 3 * b[3]![k];
  return [f(0), f(1)];
}
/** Parâmetro do canto em passos iguais de comprimento, medidos na altura da lanterna. */
const passoCanto = (() => {
  const n = 200;
  const c = [0];
  const em = (u: number) => canto(u, tDeY(0.92, Z_CURVA), 0.92);
  for (let i = 1; i <= n; i++) {
    const [a, b] = [em((i - 1) / n), em(i / n)];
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
  if (s > S_TAMPA) {
    const w = (S_FIM - s) / (S_FIM - S_TAMPA);
    return [X_TAMPA * w, y, cauda(y) + flecha.em(y) * w * w];
  }
  if (s > S_CURVA) {
    const [x, z] = canto(passoCanto.em((s - S_CURVA) / C_CANTO), t, y);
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
  const s = x <= 0 ? S_FIM : raiz((q) => emY(q, y).p[0] - x, S_CURVA, S_FIM);
  return [s, emY(s, y).t];
};
export const noLado = (z: number, y: number): P3 => corpo.p(...lado(z, y));

// ------------------------------------------------------------ linhas da vista de lado

const porZ = (pts: P2[]) => new Curva([...pts].sort((a, b) => a[0] - b[0]));
/** Contorno de cima dos vidros laterais, por fora da moldura preta. */
export const arcoVidro = porZ([
  [0.888, 0.968], [0.8, 1.075], [0.702, 1.166], [0.616, 1.23], [0.516, 1.287], [0.345, 1.35], [0.13, 1.384], [-0.156, 1.399], [-0.248, 1.401], [-0.45, 1.4], [-0.656, 1.393], [-0.8, 1.383],
]);
/** Base dos vidros: sobe para trás. */
export const baseVidro = porZ([[1.0, 0.949], [0.888, 0.957], [0.7, 0.975], [0.28, 1.013], [-0.14, 1.047], [-0.45, 1.071], [-0.64, 1.09], [-0.8, 1.107]]);
/** Emenda entre a lateral e o para-brisa, depois entre a lateral e o teto. */
export const calha = porZ([
  [1.13, 0.99], [1.06, 1.033], [0.9, 1.131], [0.702, 1.249], [0.516, 1.35], [0.352, 1.41], [0.13, 1.45], [-0.15, 1.471], [-0.5, 1.478], [-0.75, 1.475], [-0.95, 1.464],
]);
export const Z_COLA_BASE = 1.13;
export const Z_COLA_TOPO = 0.35;
/** Fim da cabine em cima: ali começa o vão para a caçamba. */
export const Z_FIM_CALHA = -0.93;

// ------------------------------------------------------------ capô

export const Z_PONTA_FAROL = 1.63;
const emendaZ = (z: number) => {
  let y = alturaFrente(X_CAPO, z);
  for (let i = 0; i < 2; i++) y = raiz((q) => corpo.p(...lado(z, q))[0] - X_CAPO, y + 0.05, y - 0.06);
  return y;
};
const nosEmenda = [1.12, 1.19, 1.26, 1.34, 1.42, 1.5, 1.58, 1.66, 1.74].map((z): P2 => [z, emendaZ(z)]);
export const yEmendaCapo = new Curva(nosEmenda);
const acerto = new Curva([...nosEmenda.map(([z, y]): P2 => [z, y - alturaFrente(X_CAPO, z)]), [1.86, 0], [2.0, 0]]);
export const alturaCapo = (x: number, z: number) => alturaFrente(x, z) + acerto.em(limitar(z, 1.12, 2)) * (Math.abs(x) / X_CAPO) ** 4;
export const capo: Mapa = { sinal: -1, p: (x, z) => [x, alturaCapo(x, z), z] };
/** Beirada de trás do capô, sobre a churrasqueira. */
export const zFundoCapo = new Curva([[0, 1.262], [0.2, 1.253], [0.4, 1.217], [0.55, 1.166], [0.64, 1.138], [0.685, 1.139], [0.715, 1.159], [0.735, 1.184], [0.76, 1.216]], { de: 0 });
/** z do capô numa altura dada, para cada x: o contrário de `alturaCapo`. */
export const zCapo = (x: number, y: number) => raiz((z) => alturaCapo(x, z) - y, 1.3, N0 - recuoPlanta(Math.min(x, 0.8415)));

// ------------------------------------------------------------ para-brisa e teto

const meioVidro = new Linha2([[1.185, 0.984], [1.105, 1.032], [0.94, 1.133], [0.731, 1.254], [0.536, 1.357], [0.36, 1.427]]);
const Z_BEIRA = [1.12, 0.93, 0.74, 0.54, 0.35];
const beiraVidro = new Linha2(Z_BEIRA.map((z): P2 => [z, calha.em(z)]));
const xBeira = new Curva(Z_BEIRA.map((z): P2 => [-z, noLado(z, calha.em(z))[0]]));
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

const centroTeto = porZ([[-1.0, 1.483], [-0.85, 1.499], [-0.6, 1.5095], [-0.35, 1.509], [-0.1, 1.498], [0.13, 1.477], [0.35, 1.432], [0.54, 1.37]]);
const xCalha = new Curva([-0.95, -0.75, -0.5, -0.2, 0.05, 0.35].map((z): P2 => [z, noLado(z, calha.em(z))[0]]));
/** Beirada lateral do teto, encostada na calha. */
export const beiraTeto = (z: number): P3 => [xCalha.em(z) - 0.011, calha.em(z) + 0.004, z];
/** Altura do teto (sem a emenda do para-brisa) em cada z, com `a` de -1 a 1 na largura. */
export const sobreTeto = (a: number, z: number): P3 => {
  const e = beiraTeto(limitar(z, Z_FIM_CALHA - 0.02, Z_COLA_TOPO));
  const b = Math.abs(a);
  return [a * e[0], misturar(centroTeto.em(z), e[1], 0.45 * b ** 2 + 0.55 * b ** 6), z];
};
/** Onde acaba a chapa pintada do teto; dali para trás é a capa preta. */
export const Z_FIM_TETO = -0.8;
/** Teto: a de -1 a 1 na largura, w de 0 (para-brisa) a 1 (capa preta). */
export const teto: Mapa = {
  sinal: 1,
  p(a, w) {
    const f0 = parabrisa.p(a, 1);
    const [x, y, z] = sobreTeto(a, misturar(f0[2] - 0.005, Z_FIM_TETO, w));
    return [x, misturar(f0[1] + 0.003, y, suave(w / 0.09 + 0.35)), z];
  },
};

export const zCauda = (y: number) => cauda(y);
