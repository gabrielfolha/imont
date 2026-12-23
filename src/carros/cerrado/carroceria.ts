/** Chapas, plásticos, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, fundo, linhas, misturar, normalDe, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { DOBRA, RECUO, chapa, contornar, linhaArco, macio, risco, vidroCom } from '../comum/lataria';
import { raiz } from '../comum/curva';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  A_TETO, B_CAPO, EIXO_D, EIXO_T, L_TETO, RAIO_BOCA, RAIO_MOLDURA, S_FIM, S_TAMPA, Y_ARCO, Y_TETO, Y_VINCO, Z_BICO, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_CALHA, Z_FIM_CAPO,
  NERVURAS, alturaCapo, baixo, baixoCom, beiraParabrisa, bordaCapo, calha, capo, cintura, corpo, corpoCom, deFrente, deTras, lado, noLado, parabrisa, perfilLado, teto, xCalha, yTeto, zFundoCapo,
} from './forma';

/** Peças do carro mais a segunda pintura, sempre branca: teto, quadro da grade e faixas. */
export interface PecasCerrado extends Pecas {
  branco: Malha;
}

const arco = (eixo: number, raio: number, de: number, ate: number, n: number) => linhaArco({ achar: lado, eixo, y0: Y_ARCO }, raio, de, ate, n);
const L = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));
const F = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
/** Ângulo do arco em que a moldura passa por uma altura. */
const angulo = (y: number, r = RAIO_MOLDURA) => (Math.asin((y - Y_ARCO) / r) * 180) / Math.PI;

export const Y_FAIXA = 0.69;
const Y_QUADRO = 0.787;
export const Y_PORTA = 0.488;
const Y_TAMPA = 0.705;
export const Z_QUADRO = 1.794;
/** Tomada de ar logo abaixo da grade, aberta na faixa pintada. */
export const TOMADA = { x: 0.425, y0: 0.672, y1: 0.762 };

// portas, de baixo para cima
export const FRENTE_PORTA: P2[] = [[0.804, Y_PORTA], [0.82, 0.56], [0.829, 0.66], [0.833, 0.85], [0.832, 1.06], [0.826, 1.09], [0.808, Y_VINCO + 0.004], [0.745, 1.174]];
export const COLUNA_B: P2[] = [[-0.215, Y_PORTA], [-0.214, 0.7], [-0.222, 0.9], [-0.235, 1.07], [-0.241, Y_VINCO], [-0.262, 1.176]];
export const TRAS_PORTA: P2[] = [[-1.195, 1.0], [-1.195, 1.09], [-1.186, 1.125], [-1.15, 1.18], [-1.118, 1.212]];

/** As metades se cobrem um fio de cabelo no meio do carro, senão a emenda aparece pontilhada. */
const MEIO = 4e-4;

function contornos(leve: boolean) {
  const n = (k: number) => (leve ? Math.max(1, Math.round(k * 0.5)) : k);
  const cinta = (de: number, ate: number, k: number) => faixa(de, ate, n(k)).map((z) => lado(z, cintura(z)));
  const emendaCapo = faixa(Z_FIM_CAPO, Z_BICO, n(8)).map((z) => lado(z, bordaCapo(z)));
  const quadroLado: P2[] = [[Z_BICO, bordaCapo(Z_BICO)], [Z_QUADRO + 0.004, 1.0], [Z_QUADRO + 0.006, 0.9], [Z_QUADRO + 0.012, 0.83], [Z_QUADRO + 0.03, Y_QUADRO]];
  const fundoLado: P2[] = [[Z_FIM_CAPO, 1.07], [0.965, 1.088], [0.93, 1.113], [0.898, 1.145], [0.87, 1.174]];

  const aFaixa = angulo(Y_FAIXA);
  const aSeam = angulo(0.735);
  const aPorta = 180 - angulo(Y_PORTA);
  const paralama = contornar(
    { fixo: arco(EIXO_D, RAIO_MOLDURA, aSeam, aPorta, n(22)) },
    [...L(FRENTE_PORTA), ...L([...fundoLado].reverse()), ...emendaCapo, ...L(quadroLado)],
  );
  const c0 = (y: number): P2 => [-MEIO, y];
  const t = TOMADA;
  const faixaFrente = contornar(
    [c0(t.y1), deFrente(0.2, t.y1), ...macio([deFrente(0.35, t.y1), [...deFrente(t.x, t.y1), 0.018], [...deFrente(t.x + 0.004, Y_FAIXA), 0.004], deFrente(0.5, Y_FAIXA)], 3), ...F([[0.6, Y_FAIXA], [0.7, Y_FAIXA], [0.8, Y_FAIXA]]), lado(1.8, Y_FAIXA)],
    { fixo: arco(EIXO_D, RAIO_MOLDURA, aFaixa, aSeam, 2) },
    [lado(Z_QUADRO + 0.03, Y_QUADRO), ...F([[0.8, Y_QUADRO], [0.7, Y_QUADRO], [0.6, Y_QUADRO], [0.45, Y_QUADRO], [0.3, Y_QUADRO], [0.15, Y_QUADRO]]), c0(Y_QUADRO)],
    { fixo: [c0(Y_QUADRO), c0(t.y1)] },
  );
  const quadro = contornar(
    [c0(Y_QUADRO), ...F([[0.15, Y_QUADRO], [0.3, Y_QUADRO], [0.45, Y_QUADRO], [0.6, Y_QUADRO], [0.7, Y_QUADRO], [0.8, Y_QUADRO]]), ...L([...quadroLado].reverse()), ...F([[0.8, 1.05], [0.7, 1.05], [0.6, 1.05], [0.45, 1.05], [0.3, 1.05], [0.15, 1.05]]), c0(1.05)],
    { fixo: [c0(1.05), c0(Y_QUADRO)] },
  );

  const portaD = contornar([...L([...FRENTE_PORTA].reverse()), ...L(COLUNA_B), ...cinta(-0.262, 0.745, 5)]);
  const aT0 = (Math.acos((TRAS_PORTA[0]![0] - EIXO_T) / RAIO_MOLDURA) * 180) / Math.PI;
  const portaT = contornar(
    [...L([...COLUNA_B].reverse()), lado(-0.6, Y_PORTA)],
    { fixo: arco(EIXO_T, RAIO_MOLDURA, angulo(Y_PORTA), aT0, n(12)) },
    [...L(TRAS_PORTA), ...cinta(-1.1, -0.262, 5)],
  );
  const lanterna = contornoLanterna(leve);
  const lateral = contornar(
    { fixo: arco(EIXO_T, RAIO_MOLDURA, aT0, 180 - angulo(Y_TAMPA), n(12)) },
    [...L([[-1.83, Y_TAMPA], [-1.92, Y_TAMPA], [-1.99, Y_TAMPA]]), [S_TAMPA - 0.1, Y_TAMPA], [S_TAMPA, Y_TAMPA], ...lanterna.fora, [S_TAMPA, 1.165], [S_TAMPA, 1.2], [S_TAMPA, 1.222]],
    [[S_TAMPA, 1.222], [S_TAMPA - 0.08, 1.222], ...cinta(-1.95, -1.118, 7), ...L([...TRAS_PORTA].reverse())],
  );
  const c1 = (y: number): P2 => [S_FIM + MEIO, y];
  const R = (x: number, y: number, r = 0) => [...deTras(x, y), r];
  const tampa = contornar(
    { fixo: [c1(Y_TAMPA), c1(PUXADOR.y0)] },
    macio([c1(PUXADOR.y0), R(PUXADOR.x - 0.03, PUXADOR.y0, 0.012), R(PUXADOR.x, PUXADOR.y0 + 0.03, 0.012), R(PUXADOR.x, PUXADOR.y1, 0.012), c1(PUXADOR.y1)], 3),
    { fixo: [c1(PUXADOR.y1), c1(1.222)] },
    [c1(1.222), deTras(0.35, 1.222), [S_TAMPA, 1.222], [S_TAMPA, 1.1], [S_TAMPA, 0.9], [S_TAMPA, Y_TAMPA], deTras(0.35, Y_TAMPA)],
  );
  return { paralama, faixaFrente, quadro, farol: contornoFarol(leve), fendas: contornoFendas(), portaD, portaT, lateral, lanterna, tampa, vidros: vaosLaterais(leve) };
}

/** Farol: retângulo macio que dá a volta na quina, com a ponta de dentro em bico na altura do filete. */
function contornoFarol(leve: boolean): P2[] {
  const P = (x: number, y: number, r: number) => [...deFrente(x, y), r];
  return macio([P(0.5, 0.914, 0.02), P(0.556, 0.822, 0.03), P(0.7, 0.816, 0), P(0.8, 0.816, 0), [...lado(1.846, 0.822), 0.028], [...lado(1.843, 1.006), 0.03], P(0.8, 1.014, 0), P(0.7, 1.014, 0), P(0.556, 1.008, 0.03)], leve ? 1 : 3);
}
/** Fendas da grade, em duas fileiras, inclinadas para fora. */
function contornoFendas(): P2[][] {
  const r: P2[][] = [];
  for (const [y0, y1, k] of [[0.968, 1.014, 1], [0.822, 0.868, -1]] as const)
    for (let i = 0; i < 4; i++) {
      const [a, b] = [0.012 + i * 0.114, 0.112 + i * 0.114];
      const d = (0.004 + 0.004 * i) * k;
      r.push(macio([[...deFrente(a - d, y0), 0.007], [...deFrente(b - d, y0), 0.007], [...deFrente(b + d, y1), 0.007], [...deFrente(a + d, y1), 0.007]], 2));
    }
  return r;
}

/** Concha da maçaneta da tampa. */
export const PUXADOR = { x: 0.205, y0: 0.765, y1: 0.895 };

/** Lanterna em pé, com o canto de baixo cortado em diagonal. `fora` sobe pela lateral. */
function contornoLanterna(leve: boolean) {
  const s0 = S_TAMPA;
  const fora = macio([[s0, 0.792], [...lado(-2.05, 0.79), 0.02], [...lado(-1.918, 0.905), 0.03], [...lado(-1.915, 1.126), 0.024], [s0, 1.126]], leve ? 1 : 3);
  return { fora };
}

function vaosLaterais(leve: boolean) {
  const P = (z: number, y: number, r?: number) => [...lado(z, y), r];
  const fecha = (l: (number | undefined)[][]) => macio(l, leve ? 1 : 2);
  return {
    frente: fecha([P(-0.172, 1.197, 0.012), P(-0.246, 1.588, 0.018), P(-0.1, 1.588), P(0.02, 1.583), P(0.12, 1.572), P(0.21, 1.551), P(0.3, 1.512), P(0.4, 1.447), P(0.498, 1.374, 0.02), P(0.518, 1.194, 0.014)]),
    tras: fecha([P(-0.99, 1.204, 0.014), P(-0.99, 1.4, 0.05), P(-0.913, 1.59, 0.02), P(-0.65, 1.592), P(-0.404, 1.591, 0.014), P(-0.394, 1.199, 0.012)]),
    vigia: fecha([P(-1.782, 1.268, 0.016), P(-1.692, 1.546, 0.022), P(-1.5, 1.549), P(-1.262, 1.55, 0.008), P(-1.592, 1.268, 0.012)]),
  };
}

const memos = new Map<boolean, ReturnType<typeof contornos>>();
export const contorno = (leve = false) => {
  let c = memos.get(leve);
  if (!c) memos.set(leve, (c = contornos(leve)));
  return c;
};

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.8)[0];
export const S_LINHAS = linhas(
  faixa(0, deFrente(0.5, 0.8)[0], 5),
  faixa(deFrente(0.5, 0.8)[0], sZ(1.72), 12),
  faixa(sZ(1.72), sZ(0.8), 5),
  faixa(sZ(0.8), sZ(-1.1), 7),
  faixa(sZ(-1.1), sZ(-1.75), 5),
  faixa(sZ(-1.75), S_TAMPA, 11),
  faixa(S_TAMPA, S_FIM, 5),
);
export const T_LINHAS = linhas(perfilLado.linhas(0.09, 0.48, 1.18), [1.19, 1.21]);
export const T_VIDRO = linhas(faixa(1.2, 1.6, 4));
/** Linhas em s da volta de baixo. */
const bz = (z: number) => baixo.lado(z, 0.6)[0];
export const S_BAIXO = {
  frente: linhas(faixa(0, baixo.deFrente(0.5, 0.6)[0], 5), faixa(baixo.deFrente(0.5, 0.6)[0], bz(1.7), 8)),
  soleira: faixa(bz(0.9), bz(-0.9), 4),
  tras: linhas(faixa(bz(-1.7), baixo.deTras(0.6, 0.6)[0], 8), faixa(baixo.deTras(0.6, 0.6)[0], baixo.fim, 5)),
};

// ------------------------------------------------------------ relevos

const degrau = (x: number, l: number) => suave(x / l + 0.5);
const Y_QUINA = 0.716;
/** Quina das portas: a chapa entra um pouco embaixo de uma linha quase reta. */
const relevoPorta = (_s: number, y: number, p: P3) => {
  const k = suave((0.72 - p[2]) / 0.09) * suave((p[2] + 0.76) / 0.09);
  return k === 0 ? 0 : k * (0.0065 * Math.exp(-Math.max(0, y - Y_QUINA) / 0.04) * degrau(y - Y_QUINA, 0.008) - 0.002 * degrau(Y_QUINA - y, 0.008) * suave((y - 0.6) / 0.06));
};
export const portas = corpoCom(relevoPorta);
/** Estufado em volta dos arcos. */
const relevoArco = (_s: number, y: number, p: P3) => {
  const e = p[2] > 0 ? EIXO_D : EIXO_T;
  const r = Math.hypot(p[2] - e, y - Y_ARCO);
  return y < 0.45 ? 0 : 0.005 * suave((0.67 - r) / 0.12);
};
const lataArcos = corpoCom(relevoArco);
/** Tampa traseira: painel rebaixado no alto e degrau embaixo. */
const relevoTampa = (_s: number, y: number, p: P3) => -0.009 * degrau(1.112 - y, 0.016) * degrau(y - 0.968, 0.016) * degrau(0.6 - p[0], 0.03) + 0.007 * degrau(0.752 - y, 0.02) * degrau(0.58 - p[0], 0.05);
export const chapaTampa = corpoCom(relevoTampa);

/** Para-choque da frente: viga lisa no meio, nichos dos faróis de neblina e queixo mais saliente. */
const relevoFrente = (_s: number, y: number, p: P3) => {
  const x = p[0];
  let h = -0.028 * degrau(x - 0.722 + (0.572 - y) * 0.2, 0.02) * degrau(0.878 - x, 0.02) * degrau(0.612 - y, 0.01) * degrau(y - 0.546, 0.01);
  h += 0.016 * degrau(0.372 - y, 0.03) * degrau(0.66 - x, 0.2);
  return h;
};
export const choqueD = baixoCom(relevoFrente);
const relevoTras = (_s: number, y: number, p: P3) => {
  const x = p[0];
  // berço da placa no meio, vinco baixo e régua do degrau
  let h = -0.02 * degrau(0.3 - x, 0.012) * degrau(y - 0.525, 0.012) * (p[2] < -1.9 ? 1 : 0);
  h -= 0.005 * Math.exp(-(((y - 0.555) / 0.006) ** 2)) * degrau(x - 0.32, 0.02);
  return h;
};
export const choqueT = baixoCom(relevoTras);
/** Soleira: três almofadas em trapézio por cima da régua. */
const ALMOFADAS: readonly P2[] = [[0.7, 0.375], [0.15, -0.165], [-0.385, -0.71]];
const relevoSoleira = (_s: number, y: number, p: P3) => {
  const k = ALMOFADAS.reduce((m, [a, b]) => Math.max(m, degrau(a - (y - 0.38) * 0.9 - p[2], 0.012) * degrau(p[2] - b - (y - 0.38) * 0.9, 0.012)), 0);
  return 0.009 * k * degrau(0.412 - y, 0.01) * degrau(y - 0.345, 0.012);
};
export const soleira = baixoCom(relevoSoleira);

// ------------------------------------------------------------ montagem

/** Chapa com fresta; no carro parado a dobra da beirada é um chanfro só. */
function chapaCom(m: Malha, mapa: Mapa, c: P2[], us: number[], vs: number[], fixo: (a: P2, b: P2, i: number) => boolean, furos?: P2[][]) {
  if (!m.leve) return chapa(m, mapa, c, us, vs, fixo, furos);
  m.painel(mapa, deslocar(c, -RECUO, fixo), { us, vs, parado: fixo, borda: [[0, 0], [0.0024, 0.01]], furos: furos?.map((f) => deslocar(f, 0.0024)) });
}

const LADOS = [0, 0.2, 0.4, 0.58, 0.74, 0.86, 0.94, 1];

export function construirCarroceria(p: PecasCerrado) {
  const { pintura: m, paleta, branco, vidro } = p;
  const leve = m.leve;
  const c = contorno(leve);
  m.tinta(0);
  branco.tinta(0);
  vidro.corVertice(...VIDRO_CLARO);
  type K = { c: P2[]; fixo: (a: P2, b: P2, i: number) => boolean };
  const inteira = (alvo: Malha, k: K, mapa: Mapa = corpo, vs = T_LINHAS, us = S_LINHAS) => chapaCom(alvo, mapa, k.c, us, vs, k.fixo);
  const vPorta = linhas(T_LINHAS, leve ? [0.712, 0.72] : [0.6, 0.66, 0.712, 0.716, 0.72, 0.735, 0.76, 0.79]);
  const sPorta = linhas(S_LINHAS, [0.72, 0.675, 0.63, -0.67, -0.715, -0.76].map(sZ));
  ambos(p, () => {
    inteira(m, c.paralama, lataArcos, linhas(T_LINHAS, leve ? [] : [0.85, 0.93, 0.96, 0.98]), leve ? S_LINHAS : linhas(S_LINHAS, [1.0, 1.1, 1.2, 1.35, 1.5, 1.62].map(sZ)));
    inteira(m, c.faixaFrente);
    chapaCom(branco, corpo, c.quadro.c, linhas(S_LINHAS, [0.65].map((x) => deFrente(x, 0.9)[0])), [0.8, 0.88, 0.96, 1.03], c.quadro.fixo, [c.farol, ...(leve ? [] : c.fendas)]);
    inteira(m, c.portaD, portas, vPorta, sPorta);
    inteira(m, c.portaT, portas, vPorta, sPorta);
    inteira(m, c.lateral, lataArcos, linhas(T_LINHAS, leve ? [] : [0.85, 0.93, 0.96, 0.98]), leve ? S_LINHAS : linhas(S_LINHAS, [-1.27, -1.35, -1.45, -1.58, -1.68].map(sZ)));
    inteira(m, c.tampa, chapaTampa, linhas([0.742, 0.762, 0.8, 0.87, 0.93, 1.02, 1.09, 1.14, 1.18, 1.2, 1.21], leve ? [] : [0.96, 0.976, 1.104, 1.12]), linhas(S_LINHAS, leve ? [] : [0.55, 0.585, 0.615, 0.64].map((x) => deTras(x, 0.9)[0])));
    construirCapo(m);
    construirTeto(p);
    baixos(paleta);
    moldurasArco(paleta);
    canaleta(paleta);
    paineisDeVidro(p);
    fundoDasFrestas(paleta);
    churrasqueira(paleta);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  vidro.corVertice(...VIDRO_CLARO);
  vidroCom(p, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)], linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 6), { largura: 0.03, prof: 0.004 });
  vidroTraseiro(p);
}

type Cor4 = readonly [number, number, number, number];
export const VIDRO_CLARO: Cor4 = [0.01, 0.014, 0.014, 0.34];
/** Vidros de trás, escurecidos de fábrica. */
export const VIDRO_ESCURO: Cor4 = [0.007, 0.009, 0.01, 0.72];

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
export const vaoParabrisa: P2[] = macio([[0, 0.02], [0.5, 0.02], [0.985, 0.02, 0.04], [0.985, 0.5], [0.985, 0.985, 0.05], [0.5, 0.985], [0, 0.985]], 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ capô

function construirCapo(m: Malha) {
  const B = B_CAPO;
  const bs = linhas(faixa(0, B * 0.6, 6), faixa(B * 0.6, B * 0.9, 5), [0.93, 0.955, 0.97, 0.98, 0.99].map((k) => k * B), m.leve ? [] : [0.32, 0.35, 0.38, 0.555, 0.575, 0.595]);
  const ws = [0.01, 0.03, 0.065, 0.11, 0.17, 0.26, 0.42, 0.65, 0.88];
  const frente = faixa(0, B, m.leve ? 7 : 14).map((b): P2 => [b, 0]);
  const tras = [B, 0.99, 0.97, 0.94, 0.9, 0.8, 0.65, 0.45, 0.2, 0].map((k): P2 => [k === B ? B : k * B, 1]);
  frente[0] = [-MEIO, 0];
  tras[tras.length - 1] = [-MEIO, 1];
  const { c, fixo } = contornar([...frente, [B, 0.35], [B, 0.7], ...tras], { fixo: [[-MEIO, 1], [-MEIO, 0]] });
  chapaCom(m, capo, c, bs, ws, fixo);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const xs = faixa(0, 0.83, m.leve ? 3 : 9);
  m.grade(
    xs.map((x): P3[] => {
      const a = Math.min(1, x / 0.788);
      const w = parabrisa.p(a, 0.03);
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      const fora = Math.max(0, x - 0.788);
      return [[x, yc - 0.035, zc + 0.012], [x, yc - 0.012, zc + 0.002], [x, yc - 0.01, zc - 0.012], [x, misturar(yc, w[1], 0.55) - 0.012, misturar(zc, w[2], 0.6)], [w[0] + fora * 0.4, w[1] + 0.001, w[2] + 0.001]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
}

// ------------------------------------------------------------ teto

const LINHAS_TETO = linhas([0, 0.015, 0.04, 0.085, 0.15, 0.25, 0.42, 0.7], [1.0, 1.035, 1.06, 1.085, 1.12], [1.215, 1.24, 1.6, 2.06, 2.09, 2.17, 2.24, 2.28, 2.31, 2.33, 2.343, L_TETO]);
export const COLUNAS_TETO = (() => {
  // por X no meio do teto: denso no ombro
  const xm = (a: number) => teto.p(a, 1.2)[0];
  return [0, 0.044, 0.061, 0.18, 0.305, 0.322, 0.418, 0.435, 0.5, 0.56, 0.6, 0.63, 0.655, 0.676, 0.692].map((x) => (x === 0 ? 0 : raiz((a) => xm(a) - x, 0, A_TETO))).concat(A_TETO);
})();

function construirTeto(p: PecasCerrado) {
  const m = p.branco;
  const ws = m.leve ? LINHAS_TETO.filter((_, i) => i % 2 === 0 || i === LINHAS_TETO.length - 1) : LINHAS_TETO;
  const as = m.leve ? [0, 5, 9, 11, 13, 14].map((i) => COLUNAS_TETO[Math.min(i, COLUNAS_TETO.length - 1)]!) : COLUNAS_TETO;
  // a chapa por baixo das nervuras é da cor do carro
  p.pintura.tinta(0);
  for (const [c, l] of NERVURAS)
    p.pintura.grade([-1.05, -1.5].map((z) => [Math.max(0, c - l + 0.03), c + l - 0.03].map((x): P3 => [x, yTeto(x, z) - 0.003, z])), { fora: [0, 1, 0] });
  m.tinta(0);
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 42 });
  // teto solar: vidro preto entre a testeira branca e o degrau
  p.paleta.tinta(T.pretoBrilho);
  p.paleta.grade([0.1, -0.05, -0.2, -0.38, -0.545].map((z) => [0, 0.15, 0.3, 0.42, 0.47].map((x): P3 => [x, yTeto(x, z) + 0.0015, z])), { fora: [0, 1, 0] });
  // dobra da testa de trás, por cima do vidro
  const tras = as.map((a) => teto.p(a, L_TETO));
  m.grade([tras, tras.map((q) => soma(q, [0, -0.008, 0.012]))], { fora: [0, -0.2, -1], limiar: 60, ao: (i) => [1, 0.1][i]! });
}

/** Coluna do para-brisa em preto brilhante e a borracha que segue entre a lateral e o teto. */
function canaleta(m: Malha) {
  const zs = faixa(Z_COLA_BASE, Z_COLA_TOPO, m.leve ? 3 : 9);
  m.tinta(T.pretoBrilho);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha.em(z));
      const n = normalDe(corpo, ...lado(z, calha.em(z)));
      const v = z > 0.775 ? 0 : raiz((q) => z - beiraParabrisa(q)[2], 0, 1);
      const b = beiraParabrisa(v);
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      return [d(-0.06, -0.006), d(-0.05, 0.002), d(0.45, 0.0065), d(0.85, 0.005), d(1.04, 0.0015), d(1.1, -0.008)];
    }),
    { fora: [1, 1, 0], limiar: 40, ao: (_i, j) => [0.2, 0.9, 1, 1, 0.9, 0.2][j]! },
  );
  // depois do canto do vidro a coluna afina até sumir entre a porta e o teto
  m.grade(
    faixa(Z_COLA_TOPO, 0.16, 3).map((z, i): P3[] => {
      const k = 1 - i / 3;
      const a = noLado(z, calha.em(z));
      const larg = misturar(0.006, 0.05, k);
      return [soma(a, [0.002, -0.006, 0]), soma(a, [0.003, 0.002, 0]), soma(a, [-larg * 0.5, 0.006 + larg * 0.12, 0]), soma(a, [-larg, 0.004 + larg * 0.24, 0]), soma(a, [-larg - 0.004, -0.004, 0])];
    }),
    { fora: [1, 1, 0], limiar: 50 },
  );
  if (m.leve) return;
  m.tinta(T.borracha);
  m.grade(
    faixa(0.2, Z_FIM_CALHA, 12).map((z): P3[] => {
      const q = noLado(z, calha.em(z));
      const x = xCalha(z) + 0.004;
      return [[x + 0.0005, q[1] - 0.007, z], [x + 0.003, q[1] - 0.004, z], [x + 0.003, q[1] + 0.001, z], [x - 0.004, q[1] + 0.0035, z]];
    }),
    { fora: [1, 0.2, 0], limiar: 50, ao: (_i, j) => [0.4, 1, 0.8, 0.2][j]! },
  );
}

// ------------------------------------------------------------ plástico preto de baixo

const aArco = (raio: number, y: number) => (Math.asin((y - Y_ARCO) / raio) * 180) / Math.PI;
const arcoB = (eixo: number, de: number, ate: number, n: number) => linhaArco({ achar: baixo.lado, eixo, y0: Y_ARCO }, RAIO_BOCA + 0.004, de, ate, n);

export const BOCA = { x: 0.4, y0: 0.398, y1: 0.478 };
let baixosMemo: ReturnType<typeof contornosBaixos> | null = null;
function contornosBaixos() {
  const r = RAIO_BOCA + 0.004;
  const c0 = (y: number): P2 => [-MEIO, y];
  const fim = (y: number): P2 => [baixo.fim + MEIO, y];
  const BF = (x: number, y: number, k = 0) => [...baixo.deFrente(x, y), k];
  const boca = macio([c0(BOCA.y1), BF(BOCA.x, BOCA.y1, 0.012), BF(BOCA.x + 0.006, BOCA.y0, 0.012), c0(BOCA.y0)], 3);
  const nicho = macio([BF(0.445, 0.486, 0.012), BF(0.69, 0.484, 0.015), BF(0.676, 0.43, 0.03), BF(0.6, 0.396, 0.03), BF(0.45, 0.396, 0.012)], 3);
  const frente = contornar(
    [c0(0.275), ...[0.2, 0.4, 0.55, 0.66].map((x) => baixo.deFrente(x, 0.275)), baixo.lado(1.86, 0.275)],
    { fixo: arcoB(EIXO_D, aArco(r, 0.275), aArco(r, 0.688), 10) },
    [baixo.lado(1.83, 0.688), ...[0.8, 0.7, 0.6, 0.45, 0.3, 0.15].map((x) => baixo.deFrente(x, 0.688)), c0(0.688)],
    { fixo: [c0(0.688), c0(BOCA.y1)] },
    boca,
    { fixo: [c0(BOCA.y0), c0(0.275)] },
  );
  const soleira = contornar(
    { fixo: arcoB(EIXO_D, 180 - aArco(r, 0.486), 180 - aArco(r, 0.302), 4) },
    [baixo.lado(0.5, 0.302), baixo.lado(0, 0.302), baixo.lado(-0.5, 0.302)],
    { fixo: arcoB(EIXO_T, aArco(r, 0.302), aArco(r, 0.486), 4) },
    [baixo.lado(-0.5, 0.486), baixo.lado(0, 0.486), baixo.lado(0.5, 0.486)],
  );
  const tras = contornar(
    { fixo: arcoB(EIXO_T, 180 - aArco(r, 0.703), 180 - aArco(r, 0.32), 10) },
    [baixo.lado(-1.87, 0.32), ...[0.72, 0.6, 0.45, 0.2].map((x) => baixo.deTras(x, 0.32)), fim(0.32)],
    { fixo: [fim(0.32), fim(0.703)] },
    [...[0.2, 0.45, 0.6, 0.72].map((x) => baixo.deTras(x, 0.703)), baixo.lado(-1.9, 0.703)],
  );
  return { frente, soleira, tras, boca, nicho };
}
export const contornoBaixo = () => (baixosMemo ??= contornosBaixos());

function baixos(m: Malha) {
  const b = contornoBaixo();
  const meio = (k: { c: P2[]; fixo: (a: P2, q: P2, i: number) => boolean }, mapa: Mapa, us: number[], vs: number[], furos?: P2[][]) =>
    m.painel(mapa, deslocar(k.c, -RECUO, k.fixo), { us, vs, parado: k.fixo, borda: DOBRA, furos: m.leve ? undefined : furos });
  m.tinta(T.plastico);
  const xb = [0.71, 0.73, 0.866, 0.888].map((x) => baixo.deFrente(Math.min(x, 0.91), 0.58)[0]);
  meio(b.frente, choqueD, linhas(S_BAIXO.frente, m.leve ? [] : xb), linhas([0.3, 0.355, 0.386, 0.44, 0.48, 0.503, 0.52, 0.58, 0.645, 0.66, 0.675], m.leve ? [] : [0.541, 0.551, 0.607, 0.617]), [b.nicho]);
  const zs = m.leve ? [] : ALMOFADAS.flatMap(([a, q]) => [a + 0.03, a - 0.03, q + 0.03, q - 0.03]).map((z) => baixo.lado(z, 0.4)[0]);
  meio(b.soleira, soleira, linhas(S_BAIXO.soleira, zs), m.leve ? [0.33, 0.455] : [0.32, 0.339, 0.352, 0.406, 0.418, 0.46]);
  meio(b.tras, choqueT, linhas(S_BAIXO.tras, m.leve ? [] : [0.293, 0.308].map((x) => baixo.deTras(x, 0.6)[0])), linhas([0.35, 0.4, 0.45, 0.5, 0.56, 0.62, 0.67, 0.685], m.leve ? [] : [0.519, 0.531, 0.549, 0.555]));
  // fresta que separa a soleira nas portas
  if (m.leve) return;
  m.tinta(T.vazio, 0.1);
  risco(m, soleira, [0.478, 0.42, 0.36, 0.325].map((y) => baixo.lado(-0.216, y)), 0.004, 0.0006);
}

/** Moldura preta dos arcos: aba larga que salta da chapa, com a boca dobrada para dentro. */
function moldurasArco(m: Malha) {
  m.tinta(T.plastico);
  const perfil: P2[] = [[1.01, 0.002], [0.985, -0.0165], [0.9, -0.0215], [0.61, -0.0235], [0.57, -0.0212], [0.06, -0.0225], [0, -0.012]];
  const usar = m.leve ? [perfil[0]!, perfil[2]!, perfil[6]!] : perfil;
  for (const [eixo, de, ate] of [[EIXO_D, aArco(RAIO_MOLDURA, 0.672), 180 - aArco(RAIO_MOLDURA, 0.478)], [EIXO_T, aArco(RAIO_MOLDURA, 0.478), 180 - aArco(RAIO_MOLDURA, 0.69)]] as const) {
    const n = m.leve ? 9 : 20;
    const linhasArco = usar.map(([k, h]) => arco(eixo, RAIO_BOCA + MOLD * k, de, ate, n).map(([s, t]) => fundo(corpo, s, Math.max(t, 0.47), h)));
    const borda = linhasArco[linhasArco.length - 1]!;
    const vira = (dx: number, dr: number) =>
      borda.map((q): P3 => {
        const d = Math.hypot(q[2] - eixo, q[1] - Y_ARCO);
        return [q[0] - dx, q[1] + ((q[1] - Y_ARCO) / d) * dr, q[2] + ((q[2] - eixo) / d) * dr];
      });
    linhasArco.push(vira(0.04, 0.002));
    m.grade(linhasArco, { fora: [1, 0, 0], limiar: 38, ao: (i) => (i >= linhasArco.length - 1 ? 0.12 : 1) });
    // pontas fechadas, onde a moldura encosta na soleira e no para-choque
    for (const j of [0, n]) {
      const tira = linhasArco.slice(0, usar.length).map((l) => l[j]!);
      m.grade([tira, tira.map((q): P3 => [q[0] - 0.03, q[1], q[2]])], { fora: [0, -1, 0], limiar: 60, ao: () => 0.5 });
    }
  }
}
const MOLD = RAIO_MOLDURA - RAIO_BOCA;

// ------------------------------------------------------------ vidros laterais

/** Vidros e colunas num painel só, preto brilhante, da coluna da frente à quina de trás. */
function paineisDeVidro(p: PecasCerrado) {
  const m = p.paleta;
  const v = contorno(m.leve).vidros;
  const alto = m.leve ? 6 : 14;
  const fora = [
    ...faixa(0.832, Z_FIM_CALHA, alto).map((z) => lado(z, calha.em(z) - 0.0005)),
    ...[0.25, 0.5, 0.75, 1].map((k): P2 => [misturar(lado(Z_FIM_CALHA, Y_TETO)[0], S_TAMPA, k), Y_TETO]),
    ...faixa(0, 1, 3).map((k): P2 => [S_TAMPA, misturar(1.45, 1.2235, k)]),
    ...faixa(-1.95, 0.832, m.leve ? 6 : 14).map((z) => lado(z, cintura(z) + 0.0005)),
  ];
  const c = deslocar(fora, -0.0012);
  m.tinta(T.pretoBrilho);
  const vaos = [v.frente, v.tras, v.vigia];
  const us = linhas(faixa(sZ(0.8), sZ(-1.7), 6), faixa(sZ(-1.75), S_TAMPA, 4));
  m.painel(corpo, c, { us, vs: T_VIDRO, prof: 0.0016, furos: vaos, borda: m.leve ? undefined : [[0, 0], [0.0012, 0.008]] });
  vaos.forEach((vao, i) => {
    p.vidro.corVertice(...(i ? VIDRO_ESCURO : VIDRO_CLARO));
    if (m.leve) p.vidro.painel(corpo, vao, { us: [], vs: [1.4], prof: 0.003 });
    else vidroCom(p, corpo, vao, us, T_VIDRO, { largura: 0.007, prof: 0.0065 });
  });
  p.vidro.corVertice(...VIDRO_CLARO);
  if (m.leve) return;
  // pestana na base dos vidros das portas
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.74, -1.02, 8).map((z) => lado(z, cintura(z) + 0.008)), 0.014, 0.0025);
  // emendas das portas nas colunas
  m.tinta(T.vazio, 0.05);
  const linha = (pts: P2[]) => L(pts);
  risco(m, corpo, linha([[-0.263, 1.18], [-0.285, 1.33], [-0.306, 1.48], [-0.322, 1.612]]), 0.005, 0.0004);
  risco(m, corpo, linha([[-1.115, 1.222], [-1.06, 1.32], [-1.0, 1.45], [-0.945, 1.612]]), 0.005, 0.0004);
  // vela da coluna: régua em diagonal que solta o vidro de trás, com o respiro na base
  m.tinta(T.pretoBrilho);
  const regua = linha([[-1.1, 1.606], [-1.16, 1.572], [-1.24, 1.505], [-1.4, 1.37], [-1.545, 1.245]]);
  risco(m, corpo, regua, 0.032, 0.006);
  m.tinta(T.plastico, 0.6);
  const resp = macio([[...lado(-1.17, 1.282), 0.004], [...lado(-1.43, 1.282), 0.004], [...lado(-1.395, 1.316), 0.004], [...lado(-1.17, 1.316), 0.004]], 2);
  m.painel(corpo, resp, { us: [], vs: [], prof: -0.002, borda: [[0, 0], [0.002, 0.001], [0.003, 0.004]] });
  m.tinta(T.vazio, 0.1);
  for (const y of [1.291, 1.299, 1.307]) risco(m, corpo, [lado(-1.185, y), lado(-1.3, y), lado(-1.4, y)], 0.004, 0.0025);
  // emenda entre a coluna de trás e a quina
  m.tinta(T.vazio, 0.1);
  risco(m, corpo, linha([[-1.843, 1.23], [-1.8, 1.4], [-1.752, 1.595]]), 0.004, 0.0003);
}

const espelhar = (l: P2[]) => [...l, ...[...l].reverse().map(([s, t]): P2 => [2 * S_FIM - s, t])];
/** Parte transparente do vidro de trás; em volta dela o vidro é pintado de preto. */
export const vaoTras = () => {
  const R = (x: number, y: number, r?: number) => [...deTras(x, y), r];
  return espelhar(macio([R(0.0004, 1.285), R(0.3, 1.285), R(0.565, 1.285, 0.04), R(0.545, 1.42), R(0.515, 1.553, 0.045), R(0.2, 1.553), R(0.0004, 1.553)]));
};
function vidroTraseiro(p: PecasCerrado) {
  const m = p.paleta;
  const fora = espelhar([[S_FIM - 1e-4, 1.2265], [S_TAMPA + 0.12, 1.2265], [S_TAMPA + 0.003, 1.2265], [S_TAMPA + 0.003, 1.4], [S_TAMPA + 0.003, 1.6], [S_TAMPA + 0.12, 1.6], [S_FIM - 1e-4, 1.6]]);
  const vao = vaoTras();
  const us = linhas(faixa(S_TAMPA, S_FIM, 5), faixa(S_FIM, 2 * S_FIM - S_TAMPA, 5));
  m.tinta(T.pretoBrilho);
  m.painel(corpo, deslocar(fora, -0.002), { us, vs: T_VIDRO, furos: [vao], borda: m.leve ? undefined : [[0, 0], [0.002, 0.008]] });
  p.vidro.corVertice(...VIDRO_ESCURO);
  p.vidro.painel(corpo, vao, { us, vs: T_VIDRO, prof: 0.0008 });
  p.vidro.corVertice(...VIDRO_CLARO);
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  if (m.leve) return;
  m.tinta(T.vazio, 0.02);
  const us = S_LINHAS.filter((_, i) => i % 2 === 0);
  const vs = [0.6, 0.75, 0.9, 1.0, 1.06, Y_VINCO];
  const P = 0.0145;
  const topo = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => lado(z, cintura(z) - 0.002));
  const a = (eixo: number, de: number, ate: number, n: number) => arco(eixo, RAIO_MOLDURA - 0.01, de, ate, n);
  // corta por baixo das molduras e segue da emenda do quadro até a tampa
  m.painel(
    corpo,
    [
      ...a(EIXO_T, 20, 137, 10), lado(-1.85, 0.72), [S_TAMPA - 0.02, 0.72], [S_TAMPA + 0.03, 0.72], [S_TAMPA + 0.03, 1.215], [S_TAMPA - 0.03, 1.215],
      ...topo(-1.9, 0.855, 9), ...L([[0.885, 1.138], [0.918, 1.106], [0.955, 1.08]]), ...faixa(Z_FIM_CAPO, 1.77, 5).map((z) => lado(z, bordaCapo(z) - 0.012)), lado(1.77, 0.85), lado(1.79, 0.77), lado(1.77, 0.72), ...a(EIXO_D, 42, 165, 12), lado(0.79, 0.482), lado(-0.8, 0.482),
    ],
    { us, vs, prof: P },
  );
  const cap = [0, 0.3, 0.6, 0.85, 0.97].map((k) => k * B_CAPO);
  m.painel(capo, [[0, 0.03], ...cap.slice(1).map((b): P2 => [b, 0.03]), ...[...cap].reverse().map((b): P2 => [b, 1.02])], { us: cap, vs: [0.1, 0.2, 0.5, 0.95], prof: P });
  m.grade([[1.058, 0.004], [1.045, 0.016], [1.03, 0.02]].map(([y, d]) => faixa(0, B_CAPO, 10).map((s) => fundo(corpo, s, y!, d!))), { fora: [0, 0, 1], limiar: 80 });
  // base dos vidros e volta da tampa
  m.painel(corpo, [...topo(0.86, -1.95, 9).map(([s, t]): P2 => [s, t - 0.01]), [S_TAMPA + 0.05, 1.212], [S_FIM, 1.212], [S_FIM, 1.24], [S_TAMPA + 0.05, 1.24], ...topo(-1.95, 0.86, 9).map(([s, t]): P2 => [s, t + 0.012])], { us, vs: [], prof: 0.011 });
  m.painel(corpo, [[S_TAMPA - 0.05, 0.69], [S_FIM, 0.69], [S_FIM, 0.72], [S_TAMPA + 0.04, 0.72], [S_TAMPA + 0.04, 1.6], [S_TAMPA - 0.05, 1.6]], { us, vs: [0.8, 1.0, 1.1, 1.2, 1.23, 1.4, 1.5], prof: 0.016 });
  m.painel(corpo, [[0, 0.66], deFrente(0.45, 0.66), deFrente(0.7, 0.66), lado(1.8, 0.66), lado(1.77, 0.7), lado(1.79, 0.8), deFrente(0.8, 0.8), deFrente(0.5, 0.8), [0, 0.8]], { us, vs: [0.7, 0.78], prof: 0.05 });
}
