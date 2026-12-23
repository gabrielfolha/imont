/** Chapas, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, linhas, misturar, normalDe, soma, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz } from '../comum/curva';
import { contornar, macio, RECUO, risco } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ARCO_D, ARCO_T, FIM_CABINE, INICIO_CACAMBA, S_FIM, X_QUINA, X_TAMPA, Z_CANTO, Z_FIM_TETO, Z_PE, Z_QUINA, Z_TOPO,
  alturaCapo, baseVidro, beiraParabrisa, beiraTeto, bordaCapo, calha, capo, cimaVidro, corpo, corpoCom, costas, deFrente, foraColuna, lado, noArco, noLado, parabrisa,
  perfilPorta, tampa, tDeY, teto, topoCacamba, vincoOmbro, vincosCapo, xCapo, yCapo, zFimCabine, zFrenteCapo, zFundoCapo,
} from './forma';
import type { ArcoRoda } from './forma';

export type Par = readonly [number, number];
export const L = (l: readonly Par[]) => l.map(([z, y]): P2 => lado(z, y));
export const F = (l: readonly Par[]) => l.map(([x, y]): P2 => deFrente(x, y));
/** Fresta e dobra da beirada, com uma face a menos que a comum: aqui são muitas emendas. */
const DOBRA: P2[] = [[0, 0], [0.0017, 0.001], [0.0024, 0.013]];
function chapa(m: Malha, mapa: Mapa, contorno: readonly P2[], us: number[], vs: number[], parado?: AoLongo, tol = 0.0016) {
  if (m.leve) m.painel(mapa, ralo(deslocar(contorno, -RECUO * 0.6, parado), tol), { us, vs, borda: DOBRA });
  else m.painel(mapa, deslocar(contorno, -RECUO, parado), { us, vs, parado, borda: DOBRA });
}
/** No carro parado a malha joga fora uma linha sim, outra não: aqui ela fica só com as que seguram os vincos. */
const linhasDe = (m: Malha, cheias: number[], leves: number[]) => (m.leve ? leves.flatMap((v, i) => (i < leves.length - 1 ? [v, (v + leves[i + 1]!) / 2] : [v])) : cheias);
/** Tira do contorno os pontos que quase não mudam o desenho: é o que deixa leve o carro parado. Folga negativa não tira nenhum. */
export function ralo(c: readonly P2[], tol = 0.0035): P2[] {
  const r: P2[] = [];
  let i = 0;
  while (i < c.length) {
    const a = c[i]!;
    r.push(a);
    let j = i + 1;
    for (; j < c.length; j++) {
      const b = c[(j + 1) % c.length]!;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dy) || 1;
      if (c.slice(i + 1, j + 1).some((q) => Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l > tol)) break;
    }
    i = j;
  }
  return r;
}
/** Vidro com a borracha em volta, em menos faces que o comum; no carro parado a borracha é uma fita só. */
export function vidraca(p: Pecas, mapa: Mapa, vao: readonly P2[], us: number[], vs: number[], o: { largura: number; prof: number }) {
  const c = p.paleta.leve ? ralo(vao) : vao;
  const perfil: P2[] = p.paleta.leve ? [[-0.003, -0.0005], [o.largura + 0.002, o.prof]] : [[-0.004, 0.0005], [-0.002, -0.0019], [o.largura, o.prof - 0.001], [o.largura + 0.001, o.prof + 0.004]];
  p.paleta.tinta(T.borracha);
  p.paleta.beirada(mapa, c, perfil, { paraDentro: true, escurecer: false });
  p.vidro.painel(mapa, deslocar(c, 0.002 - o.largura), { us, vs, prof: o.prof });
}
/** Altura nominal na frente e na traseira, onde ela só depende da altura real. */
export const tf = (y: number) => tDeY(y, 2.44);
export const tt = (y: number) => tDeY(y, Z_CANTO);
const c0 = (y: number): P2 => [0, tf(y)];
export const c1 = (y: number): P2 => [S_FIM, tt(y)];
export const inverter = <Q>(l: readonly Q[]) => [...l].reverse();

/** Trecho da beirada do arco, escondida embaixo do alargador; nas pontas ela entra mais, para não sobrar luz entre os dois. */
const arco = (a: ArcoRoda, k0: number, k1: number, n: number, f = 0.22) => faixa(k0, k1, n).map((k) => lado(...noArco(a, k, f + (0.86 - f) * suave((Math.abs(k - 0.5) - 0.36) / 0.12))));
/** Onde a emenda do para-choque entra no arco. */
export const K_EMENDA = ARCO_D.fora.sDe(0, 1.88, ARCO_D.fora.fim * 0.6) / ARCO_D.fora.fim;

// ------------------------------------------------------------ frente

const suavizar = (pts: P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, n).map((q) => l.p(q));
};
/** Farol fino embaixo do capô: a linha de cima é a beirada do capô. */
const S_TIRA0 = deFrente(0.42, 1.06)[0];
const S_TIRA1 = lado(Z_QUINA, yCapo.em(Z_QUINA))[0];
const baixoTira = suavizar([deFrente(0.42, 1.037), deFrente(0.56, 1.042), deFrente(0.7, 1.053), lado(2.06, 1.0695), lado(1.985, 1.095)], 12);
export const TIRA = {
  cima: faixa(S_TIRA0, S_TIRA1, 13).map((s): P2 => {
    const q = bordaCapo(s);
    return [s, corpoT(s, q[1])];
  }),
  baixo: baixoTira,
};
function corpoT(s: number, y: number) {
  // yDeT é linear em t: basta a diferença de um ponto
  return y - corpo.p(s, 0)[1];
}
export const FAROL: P2[] = macio([
  ...[[0.587, 0.869], [0.7, 0.869]].map(([x, y], i) => [...deFrente(x!, y!), i ? 0 : 0.008]),
  [...lado(2.19, 0.872), 0.012],
  [...lado(2.182, 0.955), 0.03],
  [...lado(2.148, 1.006), 0.03],
  [...lado(2.075, 1.045), 0.006],
  [...deFrente(0.7, 1.022)],
  [...deFrente(0.605, 1.008), 0.014],
  [...deFrente(0.587, 0.985), 0.01],
]);
/** Barra preta do escudo até o farol de neblina. */
const NEBLINA_CIMA = [deFrente(0.587, 0.781), deFrente(0.7, 0.782), lado(2.176, 0.784)];
const NEBLINA_BAIXO = [lado(2.158, 0.702), deFrente(0.7, 0.697), deFrente(0.48, 0.694)];
export const NEBLINA = { cima: NEBLINA_CIMA, baixo: NEBLINA_BAIXO };
/** Vão do preto entre o farol fino e o principal: para fora dele a chapa volta a ser pintada. */
const X_VAO = 0.605;
export const sVao = deFrente(X_VAO, 1.03)[0];
export const tiraBaixoEm = new Curva(baixoTira);
/** Beirada do quadro da grade, de baixo para cima. */
export const QUADRO: P2[] = F([[0.474, 0.697], [0.479, 0.76], [0.481, 0.95], [0.477, 1.035], [0.43, 1.078]]);
/** Três aberturas da grade: [y de baixo, y de cima, chanfro de baixo, chanfro de cima]. */
export const ABERTURAS = [[0.945, 1.033, 0.014, 0.046], [0.832, 0.924, 0.02, 0.02], [0.716, 0.81, 0.02, 0.02]] as const;
export const abertura = ([y0, y1, a, b]: (typeof ABERTURAS)[number], k = 0): P2[] => {
  const x = 0.415 - k;
  const [d, e] = [y0 + k, y1 - k];
  return [c0(d), ...F([[0.2, d], [0.33, d], [x - a, d], [x, d + a], [x, e - b], [x - b, e], [0.3, e], [0.15, e]]), c0(e)];
};
/** Contorno do para-choque preto que salta no meio, de cima para baixo: [x, y]. */
export const INSERTO: readonly Par[] = [[0, 0.676], [0.2, 0.676], [0.4, 0.676], [0.565, 0.676], [0.63, 0.655], [0.668, 0.605], [0.7, 0.545], [0.735, 0.475], [0.755, 0.425]];

// ------------------------------------------------------------ contornos

const FRENTE_PORTA: Par[] = [[0.945, 0.51], [0.955, 0.56], [0.97, 0.65], [0.9738, 0.6895], [0.9761, 0.714], [0.9784, 0.7387], [0.9819, 0.7757], [0.9853, 0.8127], [0.992, 0.895], [0.999, 0.98], [1.0005, 1.058], [0.999, 1.1], [0.985, 1.19], [0.96, 1.27], [0.925, 1.333]];
const COLUNA_B: Par[] = [[-0.1, 0.52], [-0.096, 0.66], [-0.113, 0.8], [-0.1, 1.02], [-0.106, 1.17], [-0.116, 1.276]];
const TRAS_PORTA: Par[] = [[-0.8, 0.54], [-0.858, 0.56], [-0.892, 0.602], [-0.92, 0.69], [-0.95, 0.8], [-0.978, 0.93], [-1.004, 1.07], [-1.026, 1.21], [-1.037, 1.34], [-1.037, 1.5], [-1.027, 1.6], [-1.01, 1.672], [-0.988, 1.703], [-0.955, 1.714]];
/** Beirada de trás e da frente da moldura preta dos vidros, de cima para baixo. */
const FUNDO_VIDRO: Par[] = [[-0.928, 1.698], [-0.94, 1.6], [-0.9445, 1.5], [-0.936, 1.452], [-0.905, 1.417]];
const BICO_VIDRO: Par[] = [[0.868, 1.3585], [0.85, 1.31], [0.832, 1.268], [0.806, 1.2435]];

function contornoLanterna() {
  const fora: P2[] = [c1(1.262), ...macio([[...lado(-2.7, 1.2625)], [...lado(-2.565, 1.2605), 0.03], [...lado(-2.556, 1.2)], [...lado(-2.561, 1.05)], [...lado(-2.556, 0.945), 0.03], [...lado(-2.506, 0.868), 0.012], [...lado(-2.512, 0.837), 0.01], [...lado(-2.6, 0.837)]]), c1(0.838)];
  return { fora, dentro: [0.9, 1.0, 1.1, 1.2].map(c1) };
}

/** Pontos da emenda do capô com o para-lama, os mesmos dos dois lados e mais juntos onde ela sobe para o vidro. */
const Z_EMENDA = [Z_PE, 1.055, 1.12, 1.2, 1.26, 1.31, 1.35, 1.39, 1.44, 1.6, 1.85, Z_QUINA];
function contornos() {
  const zs = (de: number, ate: number, n: number, y: (z: number) => number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  const emendaCapo = Z_EMENDA.map((z) => lado(z, yCapo.em(z)));
  const costura = [...TIRA.baixo].slice(-1).concat(L([[1.955, 1.0], [1.9, 0.915]]));
  const base = (de: number, ate: number, n: number) => zs(de, ate, n, (z) => baseVidro.em(z) - 0.003);

  const paralama = contornar(
    { fixo: arco(ARCO_D, 0, K_EMENDA, 20) },
    [...inverter(costura), ...inverter(emendaCapo), lado(0.93, 1.337), ...L(inverter(FRENTE_PORTA)), lado(0.944, 0.456), lado(1.06, 0.452)],
  );
  const portaD = contornar([...L(FRENTE_PORTA), ...L(BICO_VIDRO), ...base(0.75, -0.116, 6), ...L(inverter(COLUNA_B)), lado(0.4, 0.514)]);
  const portaT = contornar([...L(COLUNA_B), ...base(-0.13, -0.88, 9), ...L(inverter(FUNDO_VIDRO)), ...L(inverter(TRAS_PORTA)), lado(-0.45, 0.529)]);
  const lateral = contornar(
    [lado(0.935, 0.506), lado(0.4, 0.51), lado(-0.45, 0.525), ...L(TRAS_PORTA), ...zs(-0.93, 0.87, 18, (z) => cimaVidro.em(z) + 0.004), lado(0.925, 1.337), lado(Z_PE, calha.em(Z_PE))],
    { fixo: zs(Z_PE, -1.062, 26, (z) => calha.em(z)) },
    [...L(FIM_CABINE), lado(-0.5, 0.453), lado(0, 0.449), lado(0.5, 0.45), lado(0.935, 0.455)],
  );
  const lanterna = contornoLanterna();
  const sTopo = faixa(lado(-1.157, 1.322)[0], S_FIM, 22);
  const zDeS = (s: number) => corpo.p(s, 1.3)[2];
  const cacamba = contornar(
    [...L(inverter(INICIO_CACAMBA)), ...sTopo.map((s): P2 => [s, corpoT(s, topoCacamba.em(zDeS(s)))]), ...lanterna.fora, c1(0.802), lado(-2.67, 0.792), lado(-2.625, 0.762), lado(-2.565, 0.67), lado(-2.512, 0.592), lado(-2.5, 0.542), lado(-2.25, 0.507), lado(-2.03, 0.472)],
    { fixo: arco(ARCO_T, 1, 0, 24) },
    [lado(-1.075, 0.474)],
  );
  const furos = ABERTURAS.map((a) => abertura(a));
  const choqueD = contornar(
    [...F(INSERTO), lado(2.12, 0.418), lado(2.025, 0.425)],
    { fixo: arco(ARCO_D, 1, K_EMENDA, 9) },
    [...inverter(costura), ...inverter(TIRA.baixo).slice(1).filter(([s]) => s > sVao + 0.01), [sVao, tiraBaixoEm.em(sVao)], deFrente(X_VAO, 1.02)],
    // volta por cima, por fora e por baixo do farol, a partir do canto junto do escudo
    [...inverter(FAROL).filter(([s, t]) => !(s < sVao && t > tf(0.93))), ...NEBLINA_CIMA, ...NEBLINA_BAIXO, ...QUADRO, ...F([[0.3, 1.083], [0.15, 1.083]]), c0(1.083)],
    ...furos.flatMap((f, i) => [{ fixo: [i ? c0(ABERTURAS[i - 1]![0]) : c0(1.083), c0(ABERTURAS[i]![1])] }, { fixo: inverter(f) }]),
    { fixo: [c0(ABERTURAS[2]![0]), c0(0.676)] },
  );
  return { paralama, portaD, portaT, lateral, cacamba, lanterna, choqueD, emendaCapo, vidros: vaosLaterais() };
}
/** Vão do vidro logo abaixo da moldura de cima, medido na perpendicular. */
const sobMoldura = (z: number, folga: number) => {
  const incl = (cimaVidro.em(z + 0.01) - cimaVidro.em(z - 0.01)) / 0.02;
  return cimaVidro.em(z) - folga * Math.hypot(1, incl);
};
function vaosLaterais() {
  const m = 0.024;
  const b = 0.013;
  const P = (z: number, y: number, r?: number) => [...lado(z, y), r];
  const cima = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => P(z, sobMoldura(z, m)));
  const canto = (z: number, r: number) => P(z, sobMoldura(z, m), r);
  const pe = (z: number, r = 0) => P(z, baseVidro.em(z) + b, r);
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], 4).slice(0, -1);
  return {
    frente: fecha([pe(0.3), pe(-0.022, 0.012), canto(-0.036, 0.02), ...cima(0.05, 0.64, 9), canto(0.728, 0.012), pe(0.702, 0.02)]),
    tras: fecha([pe(-0.3), ...faixa(-0.42, -0.72, 4).map((z) => pe(z)), pe(-0.82, 0.03), canto(-0.846, 0.024), ...cima(-0.75, -0.3, 4), canto(-0.214, 0.02), pe(-0.206, 0.012)]),
    vigia: fecha([P(-0.918, 1.6), P(-0.909, 1.672, 0.02), canto(-0.872, 0.012), P(-0.872, 1.412, 0.008), P(-0.914, 1.437, 0.025), P(-0.922, 1.5)]),
  };
}

let memo: ReturnType<typeof contornos> | null = null;
export const contorno = () => (memo ??= contornos());

// ------------------------------------------------------------ linhas da malha

export const sZ = (z: number) => lado(z, 0.75)[0];
export const S_FRENTE = linhas([0, 0.12, 0.24, 0.34], faixa(deFrente(0.42, 0.8)[0], sZ(1.96), 11));
const S_ARCO = faixa(sZ(1.96), sZ(1.0), 9);
export const S_LINHAS = linhas(S_FRENTE, S_ARCO, faixa(sZ(1.0), sZ(-1.14), 12), faixa(sZ(-1.14), sZ(-2.46), 9), faixa(sZ(-2.46), S_FIM - 0.09, 9), [S_FIM]);

/**
 * Corpo com as linhas de grade entortadas para correrem em cima de um vinco inclinado:
 * sem isso o vinco sai serrilhado. `em` leva um ponto do corpo para a grade torta.
 */
interface Torto {
  mapa: Mapa;
  em(q: P2): P2;
}
const chapeu = (x: number, a: number, m: number, b: number) => (x <= a || x >= b ? 0 : x < m ? (x - a) / (m - a) : (b - x) / (b - m));
/** Vinco em diagonal no começo da porta da frente. */
const V_PORTA = { s0: sZ(1.012), s1: sZ(0.945), s2: sZ(0.1) };
const tortoPorta: Torto = (() => {
  const desvio = (t: number) => 0.225 * Math.max(0, Math.min((t - 0.672) / 0.123, (1.04 - t) / 0.245));
  const s = (a: number, t: number) => a + desvio(t) * chapeu(a, V_PORTA.s0, V_PORTA.s1, V_PORTA.s2);
  return { mapa: { sinal: 1, p: (a, t) => corpo.p(s(a, t), t) }, em: ([q, t]) => [raiz((a) => s(a, t) - q, q - 0.23, q + 0.01), t] };
})();
/** Dobra do ombro, que sobe na porta de trás e segue pela caçamba. */
const T_OMBRO = 1.2335;
const tortoOmbro: Torto = (() => {
  const desvio = new Curva(faixa(sZ(-0.5), S_FIM, 60).map((s): P2 => [s, vincoOmbro.em(Math.min(-0.55, Math.max(-2.6, corpo.p(s, 1.1)[2]))) - T_OMBRO]));
  const t = (s: number, v: number) => v + desvio.em(s) * chapeu(v, 0.95, T_OMBRO, 1.34);
  return { mapa: { sinal: 1, p: (s, v) => corpo.p(s, t(s, v)) }, em: ([s, q]) => [s, raiz((v) => t(s, v) - q, q - 0.02, q + 0.11)] };
})();
const adensar = (c: readonly P2[], fixo: AoLongo, passo = 0.2) => {
  const r: P2[] = [];
  const f: boolean[] = [];
  c.forEach((a, i) => {
    const b = c[(i + 1) % c.length]!;
    const n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / passo));
    for (let k = 0; k < n; k++) {
      r.push([misturar(a[0], b[0], k / n), misturar(a[1], b[1], k / n)]);
      f.push(fixo(a, b, i));
    }
  });
  return { c: r, fixo: ((_a, _b, i) => f[i]!) as AoLongo };
};
function chapaTorta(m: Malha, torto: Torto, k: { c: P2[]; fixo: AoLongo }, us: number[], vs: number[]) {
  if (m.leve) return m.painel(torto.mapa, ralo(deslocar(k.c, -RECUO * 0.6, k.fixo).map(torto.em), 0.0014), { us, vs });
  const d = adensar(k.c, k.fixo);
  const c = deslocar(d.c, -RECUO, d.fixo);
  m.painel(torto.mapa, c.map(torto.em), { us, vs });
  m.beirada(corpo, c, DOBRA, { parado: d.fixo });
}

const degrau = (x: number, l: number) => suave(x / l + 0.5);
/** Quadro da grade um degrau à frente do escudo, e o vinco vertical do canto do para-choque. */
const relevoFrente = (_s: number, _t: number, p: P3) => {
  const x = Math.abs(p[0]);
  if (p[2] < 2.1) return 0;
  return p[1] > 0.67 && x < 0.52 ? 0.012 * degrau(0.482 - x, 0.012) * degrau(p[1] - 0.672, 0.02) : 0;
};
export const frente = corpoCom(relevoFrente);

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno();
  m.tinta(0);
  vidro.corVertice(0.01, 0.014, 0.014, 0.45);
  const leves = [0.66, 0.684, 0.801, 1.04, T_OMBRO, 1.29, 1.5];
  const vPorta = linhasDe(m, perfilPorta.linhas(0.085, 0.45, 1.75), leves);
  const vOmbro = linhasDe(m, linhas([0.5, 0.57, 0.63, 0.66, 0.684, 0.76, 0.801, 0.815, 0.9, 1.04, 1.12, 1.19, 1.215], [T_OMBRO - 0.0045, T_OMBRO + 0.0045], [1.262, 1.3, 1.4, 1.55, 1.7]), leves);
  const uPorta = linhasDe(m, linhas(faixa(V_PORTA.s1 - 0.045, V_PORTA.s1 + 0.045, 4), faixa(sZ(0.75), sZ(-0.1), 6)), [V_PORTA.s1 - 0.02, V_PORTA.s1 + 0.02, sZ(0.65), sZ(0.25)]);
  ambos(p, () => {
    chapa(m, corpo, c.paralama.c, S_LINHAS, [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.06, 1.09, 1.103, 1.117, 1.13, 1.155, 1.166, 1.18, 1.194, 1.23, 1.28, 1.302, 1.33], c.paralama.fixo);
    chapaTorta(m, tortoPorta, c.portaD, uPorta, linhasDe(m, linhas([0.56, 0.62, 0.66, 0.672, 0.684, 0.775, 0.795, 0.815, 0.9, 1.0, 1.04, 1.08, 1.2, 1.227, 1.262]), [0.66, 0.672, 0.795, 1.04, 1.2]));
    chapaTorta(m, tortoOmbro, c.portaT, faixa(sZ(-0.1), sZ(-1.05), 9), linhasDe(m, linhas([0.57, 0.63, 0.66, 0.684, 0.775, 0.795, 0.815, 0.9, 1.04, 1.15, 1.215], [T_OMBRO - 0.0045, T_OMBRO + 0.0045], [1.262, 1.3, 1.4, 1.55]), leves));
    chapaTorta(m, tortoOmbro, c.lateral, S_LINHAS, vPorta);
    chapaTorta(m, tortoOmbro, c.cacamba, linhas(S_LINHAS.filter((s) => s > sZ(-1.14))), vOmbro);
    const vF = [0.44, 0.5, 0.55, 0.6, 0.64, 0.66, 0.675, 0.69, 0.76, 0.83, 0.9, 0.96, 1.0, 1.04, 1.08].map(tf);
    chapa(m, frente, c.choqueD.c, linhas(S_LINHAS, [0.4765, 0.4875].map((x) => deFrente(x, 0.8)[0])), vF, c.choqueD.fixo);
    construirCapo(m);
    coluna(m);
    construirTeto(m);
    construirTampa(m);
    molduraLateral(p);
    canaleta(paleta);
    churrasqueira(paleta);
    fundoDasFrestas(paleta);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  const as = [0, 0.25, 0.5, 0.7, 0.85, 0.95, 1];
  vidraca(p, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)], linhas(as, as.map((a) => -a)), faixa(0, 1, 6), { largura: 0.026, prof: 0.004 });
  vidroDeTras(p);
}

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
export const vaoParabrisa: P2[] = macio([[0, 0.01], [0.5, 0.01], [0.988, 0.01, 0.03], [0.988, 0.5], [0.988, 0.985, 0.03], [0.5, 0.985], [0, 0.985]], 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ capô

/** Colunas da malha presas aos vincos: a coordenada anda com a nervura, o platô e a emenda. */
const REF = [0, 0.47, 0.5, 0.7, 0.84] as const;
const relativo: Mapa = {
  sinal: -1,
  p(a, z) {
    const x = xDeA(a, z);
    return [x, alturaCapo(x, z), z];
  },
};
function xDeA(a: number, z: number) {
  const v = vincosCapo(z);
  const b = Math.abs(a);
  let i = 0;
  while (i < REF.length - 2 && b > REF[i + 1]!) i++;
  return Math.sign(a) * misturar(v[i]!, v[i + 1]!, (b - REF[i]!) / (REF[i + 1]! - REF[i]!));
}
const aDeX = (x: number, z: number) => {
  const v = vincosCapo(z);
  let i = 0;
  while (i < REF.length - 2 && x > v[i + 1]!) i++;
  return misturar(REF[i]!, REF[i + 1]!, (x - v[i]!) / (v[i + 1]! - v[i]!));
};
const Z_CAPO = [1.06, 1.15, 1.25, 1.36, 1.48, 1.6, 1.72, 1.83, 1.92, 2.0, 2.06, 2.11, 2.16, 2.2, 2.24, 2.27, 2.295, 2.315, 2.33];

function construirCapo(m: Malha) {
  // a beirada sobe junto do vidro sem mudar de lugar em planta: nenhum ponto dela pode sair
  const frenteC = [0, 0.1, 0.2, 0.3, 0.38, 0.43, 0.48, 0.54, 0.6, 0.66, 0.71, 0.75, 0.78, 0.805, 0.825, X_QUINA - 0.004].map((x): P2 => [aDeX(x, zFrenteCapo(x)), zFrenteCapo(x)]);
  const beira = inverter(Z_EMENDA.slice(1)).map((z): P2 => [aDeX(xCapo(z), z), z]);
  const tras = [0.785, 0.74, 0.69, 0.6, 0.5, 0.35, 0.18, 0].map((x): P2 => [aDeX(x, zFundoCapo.em(x)), zFundoCapo.em(x)]);
  const { c, fixo } = contornar([...frenteC, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frenteC[0]!] });
  chapa(m, relativo, c, [0, 0.12, 0.24, 0.35, 0.43, 0.463, 0.47, 0.477, 0.493, 0.5, 0.507, 0.57, 0.64, 0.69, 0.71, 0.74, 0.79], linhasDe(m, Z_CAPO, [1.06, 1.15, 1.25, 1.34, 1.45, 1.72, 2.06, 2.2, 2.28, 2.33]), fixo, -1);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const xm = 0.775;
  m.grade(
    faixa(0, xm, m.leve ? 4 : 8).map((x): P3[] => {
      const a = x / 0.742;
      const w = parabrisa.p(Math.min(a, 1), 0.014);
      const w0 = parabrisa.p(Math.min(a, 1), -0.03);
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      return [[x, yc - 0.035, zc + 0.012], [x, yc - 0.012, zc + 0.002], [x, yc - 0.01, zc - 0.01], [x, misturar(yc, w0[1], 0.6) - 0.01, misturar(zc, w0[2], 0.6)], [x, w[1] + 0.001, w[2] + 0.001]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
}

// ------------------------------------------------------------ coluna dianteira, teto e costas

/** Face da coluna que olha para a frente: vai da beirada da lateral até o vidro, numa curva só. */
function coluna(m: Malha) {
  m.tinta(0);
  const vs = faixa(0, 1, m.leve ? 4 : 9);
  m.grade(
    vs.map((v): P3[] => {
      const a = foraColuna(v);
      const b = beiraParabrisa(v);
      const n = normalDe(corpo, ...lado(a[2], a[1]));
      const q = soma(b, [0.012, 0.006, 0.006]);
      const meio = soma([misturar(a[0], q[0], 0.45), misturar(a[1], q[1], 0.45), misturar(a[2], q[2], 0.45)], [0.004, 0.006, 0.006]);
      const l = [a, soma(misturarP(a, meio, 0.45), n, 0.0025), meio, misturarP(meio, q, 0.6), q, soma(b, [0.004, -0.004, -0.006])];
      return m.leve ? [l[0]!, l[2]!, l[4]!, l[5]!] : l;
    }),
    { fora: [0.6, 0.5, 0.7], limiar: 60, normal: (i, j) => (j === 0 ? normalDe(corpo, ...lado(foraColuna(vs[i]!)[2], foraColuna(vs[i]!)[1])) : undefined) },
  );
}
const misturarP = (a: P3, b: P3, t: number): P3 => [misturar(a[0], b[0], t), misturar(a[1], b[1], t), misturar(a[2], b[2], t)];

function construirTeto(m: Malha) {
  m.tinta(0);
  const LADOS = m.leve ? [0, 0.4, 0.72, 0.9, 1] : [0, 0.2, 0.4, 0.58, 0.72, 0.83, 0.9, 0.95, 1];
  const ws = m.leve ? [0, 0.04, 0.15, 0.5, 0.93, 1] : [0, 0.02, 0.05, 0.09, 0.15, ...faixa(0.24, 0.93, 6), 0.97, 1];
  m.grade(ws.map((w) => LADOS.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, Math.min(0.998, LADOS[j]!), Math.min(0.999, Math.max(0.002, ws[i]!))) });
  const frenteT = LADOS.map((a) => teto.p(a, 0));
  m.grade([frenteT, frenteT.map((q) => soma(q, [0, -0.004, 0.003])), frenteT.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
  // costas da cabine: moldura pintada em volta do vidro
  const beira = faixa(1.24, 1.735, 9).map((y): P2 => [noLado(zFimCabine.em(y) + 0.002, y)[0] - 0.003, y]);
  const alto = [0.5, 0.35, 0.18].map((x): P2 => [x, teto.p(x / 0.64, 1)[1] - 0.012]);
  const { c, fixo } = contornar({ fixo: [[0, 1.24], ...beira, ...alto, [0, teto.p(0, 1)[1] - 0.012]] }, { fixo: inverter(VAO_TRAS) }, { fixo: [[0, VAO_TRAS[0]![1]], [0, 1.24]] });
  m.painel(costas, m.leve ? ralo(c) : c, { us: [0.2, 0.4, 0.6], vs: [1.35, 1.5, 1.62, 1.68, 1.72], parado: fixo });
  const topo = LADOS.map((a) => teto.p(a, 1));
  m.grade([topo, topo.map((q) => soma(q, [0, -0.006, -0.008])), topo.map((q): P3 => [q[0], q[1] - 0.02, costas.p(q[0], q[1] - 0.02)[2]])], { fora: [0, 0.4, -1], limiar: 80 });
  // canto entre a lateral e as costas
  const ys = faixa(1.2, 1.745, 8);
  m.grade(ys.map((y): P3[] => {
    const a = noLado(zFimCabine.em(y) + 0.003, y);
    const b = costas.p(a[0] - 0.02, y);
    return [soma(a, [-0.0006, 0, 0]), [a[0] - 0.005, y, misturar(a[2], b[2], 0.75)], b];
  }), { fora: [0.6, 0, -1], limiar: 80 });
}
/** Metade do vão do vidro de trás da cabine, de baixo do centro até em cima. */
export const VAO_TRAS: P2[] = macio([[0, 1.352], [0.4, 1.352], [0.672, 1.352, 0.04], [0.645, 1.52], [0.602, 1.676, 0.045], [0.4, 1.688], [0, 1.69]], 4);

function vidroDeTras(p: Pecas) {
  const meia = VAO_TRAS;
  const c = [...meia, ...inverter(meia.filter(([x]) => x > 1e-6)).map(([x, y]): P2 => [-x, y])];
  p.pintura.tinta(0);
  if (!p.pintura.leve) p.pintura.beirada(costas, c, [[0, 0], [0.001, 0.001], [0.002, 0.014]], { paraDentro: true });
  vidraca(p, costas, c, [-0.45, -0.2, 0, 0.2, 0.45], [1.45, 1.55, 1.62], { largura: 0.016, prof: 0.006 });
}

/** Canaleta entre a lateral e o teto, com a barra preta do bagageiro por cima. */
function canaleta(m: Malha) {
  const zs = faixa(Z_TOPO - 0.01, Z_FIM_TETO + 0.02, m.leve ? 4 : 12);
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha.em(z));
      const n = normalDe(corpo, ...lado(z, calha.em(z)));
      const b = beiraTeto(z);
      return [soma(a, n, -0.006), soma(a, n, 0.0012), soma([misturar(a[0], b[0], 0.5), misturar(a[1], b[1], 0.5), z], n, 0.0016), soma([b[0] - 0.007, b[1] + 0.004, z], n, 0.001), soma([b[0] - 0.008, b[1] + 0.004, z], n, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: (_i, j) => [0.2, 0.9, 0.6, 0.9, 0.2][j]! },
  );
}

// ------------------------------------------------------------ vidros laterais

export const contornoMoldura = (): P2[] => [...L(BICO_VIDRO), ...faixa(0.75, -0.88, 16).map((z) => lado(z, baseVidro.em(z))), ...L(inverter(FUNDO_VIDRO)), ...faixa(-0.905, 0.85, 20).map((z) => lado(z, cimaVidro.em(z)))];
function molduraLateral(p: Pecas) {
  const m = p.paleta;
  const v = contorno().vidros;
  const VS = [1.3, 1.4, 1.5, 1.6, 1.68];
  m.tinta(T.pretoBrilho);
  const fora = deslocar(contornoMoldura(), -0.0012);
  const furos = [v.frente, v.tras, v.vigia];
  m.painel(corpo, m.leve ? ralo(fora) : fora, { us: S_LINHAS, vs: VS, prof: 0.0012, furos: m.leve ? furos.map((f) => ralo(f)) : furos });
  if (!m.leve) m.beirada(corpo, fora, [[0, 0.0012], [0.0012, 0.008]]);
  for (const vao of furos) vidraca(p, corpo, vao, S_LINHAS, VS, { largura: 0.008, prof: 0.0055 });
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.8, -0.72, m.leve ? 5 : 14).map((z) => lado(z, baseVidro.em(z) + 0.006)), 0.011, 0.0012);
  if (m.leve) return;
  m.tinta(T.vazio, 0.05);
  const linha = (de: Par, ate: Par) => faixa(0, 1, 5).map((k) => lado(misturar(de[0], ate[0], k), misturar(de[1], ate[1], k)));
  risco(m, corpo, linha([-0.117, 1.283], [-0.128, 1.705]), 0.0045, -0.0002);
}

// ------------------------------------------------------------ tampa da caçamba

const Y_TAMPA = [0.768, 1.345] as const;
function construirTampa(m: Malha) {
  m.tinta(0);
  const x1 = X_TAMPA - 0.002;
  const { c, fixo } = contornar([[0, Y_TAMPA[0]], [0.4, Y_TAMPA[0]], [x1, Y_TAMPA[0]], [x1, 1.0], [x1, 1.29]], { fixo: [[x1, 1.29], [0.4, 1.29], [0, 1.29], [0, Y_TAMPA[0]]] });
  const dx = [0.5765, 0.5805, 0.585, 0.5895, 0.5935];
  chapa(m, tampa, c, [0, 0.1, 0.25, 0.4, 0.5, ...dx, 0.65], linhas([0.79, 0.815, 0.83, 0.845, 0.86, 0.868, 0.876, 0.9, 1.0, 1.1, 1.18, 1.235, 1.243, 1.251, 1.27]), fixo);
  // lábio que sobra para trás no alto da tampa
  const xs = [0, 0.2, 0.4, 0.55, 0.65, x1 - RECUO];
  const perfil: Par[] = m.leve ? [[1.29, 0], [1.328, -0.013], [1.354, -0.022], [1.366, 0.005], [1.366, 0.055]] : [[1.29, 0], [1.31, -0.004], [1.328, -0.013], [1.343, -0.021], [1.354, -0.022], [1.363, -0.013], [1.366, 0.005], [1.366, 0.055], [1.33, 0.056]];
  const linha = (x: number) => perfil.map(([y, d]): P3 => { const q = tampa.p(x, 1.29); return [x, y, q[2] + d]; });
  m.grade(xs.map(linha), { fora: [0, 0.3, -1], limiar: 60, normal: (i, j) => (j === 0 ? normalDe(tampa, xs[i]!, 1.29) : undefined) });
  m.tampa(linha(x1 - RECUO), [1, 0, 0]);
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const us = S_LINHAS.filter((_, i) => i % 3 === 0);
  const zs = (de: number, ate: number, y: (z: number) => number, n: number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  m.painel(
    corpo,
    [
      lado(2.03, 1.03), ...zs(1.9, 1.1, (z) => yCapo.em(z) - 0.012, 7), lado(1.0, 1.32), lado(0.9, 1.335), lado(0.84, 1.3), ...zs(0.78, -0.85, (z) => baseVidro.em(z) - 0.002, 12), lado(-0.95, 1.45), lado(-0.95, 1.69), lado(-1.05, 1.69), lado(-1.09, 1.5),
      ...zs(-1.12, -2.5, (z) => topoCacamba.em(z) - 0.03, 8), lado(-2.52, 0.9), lado(-2.45, 0.6), lado(-2.1, 0.5), ...arco(ARCO_T, 1, 0, 14, 0), lado(-0.9, 0.475), lado(0, 0.465), lado(0.9, 0.47), ...arco(ARCO_D, 0, K_EMENDA + 0.02, 14, 0), lado(1.97, 0.95),
    ],
    { us, vs: linhasDe(m, [0.66, 0.74, 0.798, 0.9, 1.04, 1.12, 1.18, 1.24], [0.672, 0.795, 1.04, 1.2]), prof: m.leve ? 0.03 : 0.022 },
  );
  // em volta da moldura dos vidros
  m.painel(corpo, [...zs(0.86, -0.92, (z) => cimaVidro.em(z) - 0.012, 12), ...zs(-0.95, 0.9, (z) => cimaVidro.em(z) + 0.014, 12)], { us, vs: [], prof: 0.009 });
  m.painel(corpo, [...zs(0.8, -0.84, (z) => baseVidro.em(z) - 0.014, 10), ...zs(-0.84, 0.8, (z) => baseVidro.em(z) + 0.011, 10)], { us, vs: [], prof: 0.009 });
  // sob o capô
  m.painel(capo, [[0, 1.3], [0.4, 1.28], [0.7, 1.2], [0.79, 1.2], [0.82, 1.5], [0.82, 1.95], [0.72, 2.1], [0.6, 2.17], [0.42, 2.25], [0, 2.28]], { us: [0.2, 0.4, 0.48, 0.6, 0.7], vs: faixa(1.4, 2.2, 6), prof: 0.013 });
  // ao lado e embaixo da tampa
  m.painel(corpo, [[S_FIM - 0.03, tt(0.8)], [S_FIM + 0.03, tt(0.8)], [S_FIM + 0.03, tt(1.33)], [S_FIM - 0.03, tt(1.33)]], { us: [], vs: [0.9, 1, 1.1, 1.2].map(tt), prof: 0.016 });
}
