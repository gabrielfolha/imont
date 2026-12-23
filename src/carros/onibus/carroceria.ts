/** Chapas, vãos de portas e janelas, vidros, teto, arcos de roda e ar-condicionado. */
import { arredondar, deslocar, faixa, linhas, normalDe, normalizar, soma } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { anelArco } from '../comum/lataria';
import { ambos, base } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { ABAULADO, EIXO_D, EIXO_T, TOPO, U_FIM, U_FRENTE, U_TRAS, V0, VR, VT, Y_EIXO, casca, frente, lado, tras } from './forma';
import { B, comZona } from './materiais';
import type { Servico } from '../../vida/servicos';

// ------------------------------------------------------------ medidas

/** Vãos das três portas da direita, de trás para a frente em Z. */
export const PORTAS: readonly P2[] = [[4.17, 5.35], [-0.48, 0.7], [-5.35, -4.17]];
export const PORTA_V: P2 = [0.44, 2.58];
export const RAIO_ARCO = 0.6;
const ANEL = 0.055;

export interface Janela {
  z: P2;
  v: P2;
  /** Altura da travessa da parte que bascula. */
  bascula?: number;
}
const ALTA: P2 = [1.44, 2.66];
const MEDIA: P2 = [1.72, 2.66];
export const JANELAS_E: readonly Janela[] = [
  { z: [2.24, 3.78], v: ALTA, bascula: 2.3 },
  { z: [0.62, 2.12], v: ALTA },
  { z: [-1.0, 0.5], v: ALTA, bascula: 2.3 },
  { z: [-2.62, -1.12], v: ALTA },
  { z: [-4.24, -2.74], v: MEDIA, bascula: 2.32 },
  { z: [-5.98, -4.42], v: [2.02, 2.66] },
];
export const JANELAS_D: readonly Janela[] = [
  { z: [2.5, 3.98], v: ALTA },
  { z: [0.92, 2.38], v: ALTA },
  { z: [-2.12, -0.7], v: ALTA, bascula: 2.3 },
  { z: [-3.96, -2.24], v: MEDIA },
  { z: [-6.0, -5.58], v: [2.02, 2.66] },
];

/** Contorno de um vão retangular da lateral. */
export const vao = (z: P2, v: P2, r: number, leve: boolean) => arredondar([[lado(z[1], v[0])[0], v[0]], [lado(z[0], v[0])[0], v[0]], [lado(z[0], v[1])[0], v[1]], [lado(z[1], v[1])[0], v[1]]], r, leve ? 2 : 4);

/** Emenda entre a frente e as laterais: a janela do motorista avança pelo canto, então a esquerda recua. */
const Z_CORTE_E = 4.0;
const Z_CORTE_D = 5.36;

/** Grade de linhas em u: densa nos cantos, uma linha só onde a chapa é plana. */
const US_FRENTE = faixa(0, U_FRENTE, 22);
const US_LADO = faixa(U_FRENTE, U_TRAS, 6);
const US_TRAS = faixa(U_TRAS, U_FIM, 16);
export const VS = linhas(faixa(0.4, 1.2, 5), faixa(1.2, 2.88, 8));

export function vaoMotorista(leve: boolean): P2[] {
  return arredondar([[...lado(4.16, 1.52), 0.06], [...lado(4.16, 2.52), 0.06], [...lado(5.42, 2.52), 0.05], [...lado(5.52, 2.0), 0], [...lado(5.6, 1.6), 0.05], [...lado(5.45, 1.52), 0.05]], 0.05, leve ? 2 : 4);
}
export function vaoParabrisa(leve: boolean): P2[] {
  const meia: (readonly [number, number])[] = [[1.147, 2.38], [1.149, 2.1], [1.15, 1.8], [1.15, 1.5], [1.142, 1.36], [1.1, 1.27], [1.0, 1.225], [0.75, 1.2], [0.4, 1.19]];
  const cima: (readonly [number, number])[] = [[0.4, 2.505], [0.75, 2.495], [1.0, 2.475], [1.1, 2.445]];
  const m = [...cima, ...meia].map(([x, v]) => frente(x, v));
  const volta = [...m].reverse().map(([u, v]): P2 => [-u, v]);
  const r = [...m, ...volta];
  return leve ? r.filter((_, i) => i % 2 === 0) : r;
}
function vaoLetreiro(leve: boolean): P2[] {
  const c: readonly (readonly [number, number])[] = [[0.35, 2.83], [0.7, 2.825], [0.94, 2.815], [0.97, 2.79], [0.975, 2.62], [0.95, 2.59], [0.7, 2.585], [0.35, 2.58]];
  const m = c.map(([x, v]) => frente(x, v));
  const r = [...m, ...[...m].reverse().map(([u, v]): P2 => [-u, v])];
  return leve ? r.filter((_, i) => i % 2 === 0) : r;
}
/** Farol em varredura: sobe e corre para o lado. */
export function vaoFarol(l: 1 | -1, leve: boolean): P2[] {
  const c = arredondar(
    [[...frente(0.66, 0.9), 0.03], [...frente(0.84, 0.7), 0.05], [...frente(1.12, 0.71), 0.04], [...lado(5.72, 0.8), 0.04], [...lado(5.6, 1.06), 0.03], [...frente(1.13, 1.04), 0.05], [...frente(0.92, 0.95), 0.05]],
    0.03,
    leve ? 1 : 3,
  );
  return l === 1 ? c : c.map(([u, v]): P2 => [-u, v]).reverse();
}
/** Vão da lanterna de trás: alto, inclinado como a tampa do motor. */
export function vaoLanterna(l: 1 | -1, leve: boolean): P2[] {
  const c = arredondar([[...tras(0.965, 1.02), 0.03], [...tras(1.17, 0.95), 0.04], [...tras(1.235, 1.06), 0.03], [...tras(1.235, 1.66), 0.04], [...tras(1.08, 1.74), 0.04], [...tras(1.035, 1.66), 0.03]], 0.03, leve ? 1 : 3);
  return l === 1 ? c : c.map(([u, v]): P2 => [2 * U_FIM - u, v]).reverse();
}
export function vaoVidroTras(leve: boolean): P2[] {
  const c: readonly (readonly [number, number])[] = [[0.0, 2.715], [0.45, 2.71], [0.82, 2.69], [0.88, 2.66], [0.9, 2.6], [0.92, 2.16], [0.9, 2.1], [0.84, 2.07], [0.45, 2.055], [0.0, 2.05]];
  const m = c.map(([x, v]) => tras(x, v));
  const r = [...m, ...[...m].reverse().slice(1, -1).map(([u, v]): P2 => [2 * U_FIM - u, v])];
  return leve ? r.filter((_, i) => i % 2 === 0) : r;
}

// ------------------------------------------------------------ montagem da casca

const ARO: P2[] = [[0, 0], [0.002, 0.002], [0.003, 0.053]];
/** Verde bem escuro, quase preto: o fundo aparece, mas o reflexo manda. */
const vidroPassageiro = (m: Malha) => m.corVertice(0.006, 0.009, 0.0095, 0.66);
const vidroClaro = (m: Malha) => m.corVertice(0.008, 0.012, 0.012, 0.3);

/** Recorte da roda no contorno da saia, andando no sentido de u crescente. */
const recorte = (eixo: number, raio: number, n: number, chao = V0): P2[] => {
  const q = Math.asin((chao - Y_EIXO) / raio);
  return faixa(q, Math.PI - q, n).map((a) => [lado(eixo + raio * Math.cos(a), 1)[0], Y_EIXO + raio * Math.sin(a)]);
};
export const saia = (u0: number, u1: number, raio: number, n: number, chao = V0, alto = VR): P2[] => [[u0, chao], ...recorte(EIXO_D, raio, n, chao).filter(([u]) => u > u0), ...recorte(EIXO_T, raio, n, chao), [u1, chao], [u1, alto], [u0, alto]];

function furar(p: Pecas, furos: readonly P2[][]) {
  for (const f of furos) p.pintura.beirada(casca, f, ARO, { paraDentro: true });
}
function envidracar(p: Pecas, furo: P2[], us: number[]) {
  p.vidro.painel(casca, deslocar(furo, -0.0025), { us, vs: p.vidro.leve ? [] : [1.2, 1.6, 2, 2.4], prof: 0.004 });
}

/** Um lado por passo: o ônibus é montado com o jogo já na tela. */
export function* construirCarroceria(p: Pecas): Servico {
  const m = p.pintura;
  const leve = m.leve;
  const nArco = leve ? 14 : 26;
  const uE = lado(Z_CORTE_E, 1)[0];
  const uD = -lado(Z_CORTE_D, 1)[0];

  // frente, com o canto esquerdo até a janela do motorista
  const motorista = vaoMotorista(leve);
  const parabrisa = vaoParabrisa(leve);
  const letreiro = vaoLetreiro(leve);
  const farois = [vaoFarol(1, leve), vaoFarol(-1, leve)];
  m.painel(casca, [[uD, V0], [uE, V0], [uE, VR], [uD, VR]], { us: linhas(US_FRENTE, US_FRENTE.map((u) => -u)), vs: VS, furos: [motorista, parabrisa, letreiro, ...farois] });
  furar(p, [motorista, parabrisa, letreiro, ...farois]);
  yield;

  // lateral esquerda
  const raio = RAIO_ARCO + ANEL;
  const je = JANELAS_E.map((j) => vao(j.z, j.v, 0.09, leve));
  m.painel(casca, saia(uE, U_TRAS, raio, nArco), { us: US_LADO, vs: VS, furos: je });
  furar(p, je);
  yield;

  // lateral direita, desenhada na esquerda e espelhada
  const jd = JANELAS_D.map((j) => vao(j.z, j.v, 0.09, leve));
  const portas = PORTAS.map((z) => vao(z, PORTA_V, 0.03, true));
  espelhar(p, () => {
    m.painel(casca, saia(-uD, U_TRAS, raio, nArco), { us: US_LADO, vs: VS, furos: [...jd, ...portas] });
    furar(p, [...jd, ...portas]);
  });
  yield;

  // traseira
  const vigia = vaoVidroTras(leve);
  const lanternas = [vaoLanterna(1, leve), vaoLanterna(-1, leve)];
  m.painel(casca, [[U_TRAS, V0], [2 * U_FIM - U_TRAS, V0], [2 * U_FIM - U_TRAS, VR], [U_TRAS, VR]], { us: linhas(US_TRAS, US_TRAS.map((u) => 2 * U_FIM - u)), vs: VS, furos: [vigia, ...lanternas] });
  furar(p, [vigia, ...lanternas]);
  yield;

  // vidros
  vidroClaro(p.vidro);
  envidracar(p, parabrisa, linhas(US_FRENTE, US_FRENTE.map((u) => -u)));
  envidracar(p, motorista, US_FRENTE);
  envidracar(p, letreiro, linhas(US_FRENTE, US_FRENTE.map((u) => -u)));
  vidroPassageiro(p.vidro);
  for (const j of je) envidracar(p, j, []);
  espelhar(p, () => jd.forEach((j) => envidracar(p, j, [])));
  envidracar(p, vigia, linhas(US_TRAS, US_TRAS.map((u) => 2 * U_FIM - u)));
  yield;

  // travessas das janelas que basculam
  p.paleta.tinta(B.pretoBrilho, 0.9);
  const travessas = (js: readonly Janela[]) => {
    for (const { z, bascula: h } of js) {
      if (!h) continue;
      const [x] = casca.p(...lado(0, h));
      p.paleta.caixa([x - 0.006, h, (z[0] + z[1]) / 2], [0.024, 0.045, z[1] - z[0]], 0.004);
      p.paleta.caixa([x - 0.03, h + 0.18, (z[0] + z[1]) / 2], [0.02, 0.36, 0.045], 0.004);
    }
  };
  travessas(JANELAS_E);
  espelhar(p, () => travessas(JANELAS_D));
  const [xm] = casca.p(...lado(4.8, 2));
  p.paleta.caixa([xm - 0.012, 2.02, 4.78], [0.02, 1.0, 0.04], 0.004);

  teto(p);
  yield;
  // aba de borracha dos arcos
  ambos(p, () => {
    for (const eixo of [EIXO_D, EIXO_T]) {
      p.paleta.tinta(B.plastico, 0.95);
      const q = (Math.asin((V0 - Y_EIXO) / raio) * 180) / Math.PI;
      anelArco(p.paleta, { mapa: casca, achar: lado, eixo, y0: Y_EIXO, raio: RAIO_ARCO, anel: ANEL, salto: 0.008, de: q, ate: 180 - q, n: nArco });
    }
  });
}

/** Faz peças no lado direito com as contas do lado esquerdo. */
export function espelhar(p: Pecas, fazer: () => void) {
  let vez = 0;
  ambos(p, () => {
    if (vez++ === 1) fazer();
  });
}

// ------------------------------------------------------------ teto e ar-condicionado

/** Pontos em u do anel de cima, só o lado esquerdo. */
const ANEL_U = linhas(US_FRENTE.filter((_, i) => i % 2 === 0), US_LADO, US_TRAS.filter((_, i) => i % 2 === 0));

function teto(p: Pecas) {
  const m = p.pintura;
  const leve = m.leve;
  const us = leve ? ANEL_U.filter((_, i) => i % 2 === 0 || i === ANEL_U.length - 1) : linhas(US_FRENTE, US_LADO, US_TRAS);
  const volta = [...us, ...[...us].reverse().slice(1, -1).map((u) => -u)];
  const n = leve ? 3 : 6;
  // os vértices de baixo repetem a normal da chapa, para não aparecer emenda
  m.grade(
    volta.map((u) => faixa(VR, VT, n).map((v) => casca.p(u, v))),
    { fechaI: true, fora: [0, 1, 0], limiar: 60, normal: (i, j) => (j === 0 ? normalDe(casca, volta[i]!, VR - 0.002) : undefined) },
  );
  const xMax = casca.p(U_FRENTE + 1, VT)[0];
  const ks = leve ? [-1, -0.5, 0, 0.5, 1] : faixa(-1, 1, 8);
  m.grade(
    us.map((u) => {
      const [x, y, z] = casca.p(u, VT);
      return ks.map((k): P3 => [k * x, y + (ABAULADO * (x * x - k * k * x * x)) / (xMax * xMax), z]);
    }),
    { fora: [0, 1, 0], limiar: 60 },
  );
  // escotilhas
  comZona(m, 'branco', () => {
    for (const z of [2.6, -4.4]) {
      m.caixa([0, TOPO + ABAULADO + 0.022, z], [0.74, 0.06, 0.74], 0.02);
      if (!leve) m.caixa([0, TOPO + ABAULADO + 0.055, z], [0.62, 0.03, 0.62], 0.014);
    }
  });
  arCondicionado(p);
}

export const ALTURA_TOTAL = 3.4;
/** Caixa do ar no meio do teto: rampas nas pontas, grelhas nos lados e ventoinhas em cima. */
function arCondicionado(p: Pecas) {
  const m = p.pintura;
  const leve = m.leve;
  const secao = (z: number, h: number, w: number): P3[] => {
    const alto = TOPO + 0.03 + h;
    return arredondar([[-w - 0.03, TOPO + 0.0, 0], [-w, alto - 0.05, 0.05 + h * 0.2], [-w * 0.5, alto - 0.006, 0], [w * 0.5, alto - 0.006, 0], [w, alto - 0.05, 0.05 + h * 0.2], [w + 0.03, TOPO + 0.0, 0]], 0, leve ? 2 : 4).map(([x, y]): P3 => [x, y, z]);
  };
  const H = ALTURA_TOTAL - TOPO - 0.024;
  comZona(m, 'cor', () =>
    m.grade([secao(0.5, 0.05, 0.84), secao(0.42, 0.12, 0.88), secao(0.02, H - 0.03, 0.94), secao(-0.12, H, 0.95), secao(-2.08, H, 0.95), secao(-2.22, H - 0.03, 0.94), secao(-2.62, 0.12, 0.88), secao(-2.7, 0.05, 0.84)], { fora: [0, 1, 0], limiar: 24 }),
  );
  const q = p.paleta;
  const x = 0.965;
  for (const l of [1, -1])
    for (const [z0, z1] of [[-0.98, -0.2], [-2.0, -1.22]] as const) {
      q.tinta(B.vazio, 0.3);
      q.caixa([l * (x - 0.012), TOPO + 0.19, (z0 + z1) / 2], [0.03, 0.17, z1 - z0], 0.004, [0, 0, l * 0.09]);
      if (leve) continue;
      q.tinta(B.plasticoGasto, 0.9);
      for (const y of faixa(0.125, 0.255, 4)) q.caixa([l * (x + 0.004 - (y - 0.19) * 0.09), TOPO + y, (z0 + z1) / 2], [0.016, 0.012, z1 - z0], 0.002, [0, 0, -l * 0.5]);
    }
  for (const z of leve ? [] : [-0.5, -1.1, -1.7]) {
    q.tinta(B.vazio, 0.3);
    const anel = (r: number, y: number): P3[] => faixa(0, 1, 18).slice(0, 18).map((k) => [r * Math.sin(k * 6.28318), y, z + r * Math.cos(k * 6.28318)]);
    q.tampa(anel(0.23, ALTURA_TOTAL - 0.005), [0, 1, 0]);
    q.tinta(B.plastico);
    q.grade([anel(0.25, ALTURA_TOTAL - 0.012), anel(0.25, ALTURA_TOTAL - 0.003), anel(0.225, ALTURA_TOTAL - 0.001)], { fechaJ: true, fora: [0, 1, 0], limiar: 40 });
    for (let k = 0; k < 6; k++) q.caixa([0, ALTURA_TOTAL - 0.002, z], [0.03, 0.002, 0.42], 0, [0, (k * Math.PI) / 6, 0]);
  }
}

/** Placa fina colada na casca ou solta, com UV do atlas. */
export const adesivo = (m: Malha, onde: P3, n: P3, l: number, a: number, uv: readonly [number, number, number, number]) =>
  m.com(base(soma(onde, normalizar(n), 0.0025), n), () => m.retangulo([0, 0, 0], l, a, [0, 0, 0], uv));
