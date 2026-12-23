/**
 * A casca do ônibus é uma superfície só. `u` anda pela vista de cima: 0 no meio da frente,
 * positivo pelo lado esquerdo e negativo pelo direito, até o meio da traseira. `v` é a altura
 * até VR; dali em diante a chapa vira para o teto.
 */
import { Curva, raiz, tabelar } from '../comum/curva';
import { Perfil, limitar, misturar, suave } from '../comum/malha';
import type { Mapa, P2, P3 } from '../comum/malha';

/** NARIZ e CAUDA são da casca: os para-choques saltam mais 1 cm de cada lado e fecham os 12,8 m. */
export const EIXO_D = 3.25;
export const EIXO_T = -3.25;
export const Y_EIXO = 0.515;
export const NARIZ = 6.02;
export const CAUDA = -6.756;
/** Onde a lateral reta termina e os cantos começam. */
const ZF = 5.36;
const ZR = -6.42;
/** Barra de baixo, fim da lateral e fim da virada do teto. */
export const V0 = 0.37;
export const VR = 2.88;
export const VT = 3.06;
export const TOPO = 3.0;
export const ABAULADO = 0.09;

const meiaLargura = new Perfil([[0.2, 1.258, 0], [0.5, 1.275, 0.1], [1.2, 1.275, 0.25], [2.88, 1.203, 0]]);
export const largura = (v: number) => meiaLargura.em(Math.min(v, VR));

const recuoFrente = new Curva([[0.37, 0.06], [0.58, 0.01], [0.82, 0], [1.05, 0.013], [1.22, 0.05], [1.6, 0.14], [2.0, 0.237], [2.5, 0.37], [2.88, 0.48]]);
const recuoTras = new Curva([[0.37, 0.07], [0.55, 0.015], [0.9, 0], [1.5, 0], [2.0, 0.016], [2.5, 0.055], [2.88, 0.11]]);

/** Quarto de superelipse percorrido em passos iguais: de (0, 1) no meio até (1, 0) no lado. */
function quarto(n: number, meia: number, prof: number) {
  const N = 1500;
  const pts: P2[] = [];
  const q = [0];
  for (let i = 0; i <= N; i++) {
    const a = ((i / N) ** 1.5 * Math.PI) / 2;
    pts.push([Math.sin(a) ** (2 / n), i === N ? 0 : Math.cos(a) ** (2 / n)]);
    if (i) q.push(q[i - 1]! + Math.hypot((pts[i]![0] - pts[i - 1]![0]) * meia, (pts[i]![1] - pts[i - 1]![1]) * prof));
  }
  const fim = q[N]!;
  const ler = (eixo: 0 | 1) => (k: number) => {
    const alvo = limitar(k) * fim;
    let a = 0;
    let b = N;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (q[m]! <= alvo) a = m;
      else b = m;
    }
    return misturar(pts[a]![eixo], pts[b]![eixo], (alvo - q[a]!) / (q[b]! - q[a]! || 1));
  };
  return { x: tabelar(ler(0), 0, 1, 60), z: tabelar(ler(1), 0, 1, 60), fim };
}
const baixo = quarto(3, 1.27, 0.66);
const alto = quarto(2.35, 1.2, 0.26);
const fundoCasca = quarto(4.2, 1.25, 0.34);
const LF = baixo.fim;
const LS = ZF - ZR;
const LR = fundoCasca.fim;
/** Meio da traseira. */
export const U_FIM = LF + LS + LR;
export const U_FRENTE = LF;
export const U_TRAS = LF + LS;

const VIRADA = (81 * Math.PI) / 180;

function p(u: number, v: number): P3 {
  let s = Math.abs(u);
  let l = u < 0 ? -1 : 1;
  if (s > U_FIM) {
    s = 2 * U_FIM - s;
    l = -l;
  }
  const y = Math.min(v, VR);
  const w = meiaLargura.em(y);
  let x = w;
  let z = ZF - (s - LF);
  if (s < LF) {
    const q = s / LF;
    const k = suave((y - 0.95) / 1.7);
    x = w * misturar(baixo.x(q), alto.x(q), k);
    z = ZF + (NARIZ - recuoFrente.em(y) - ZF) * misturar(baixo.z(q), alto.z(q), k);
  } else if (s > LF + LS) {
    const q = (U_FIM - s) / LR;
    x = w * fundoCasca.x(q);
    z = ZR - (ZR - CAUDA - recuoTras.em(y)) * fundoCasca.z(q);
  }
  if (v <= VR) return [x * l, y, z];
  const a = ((v - VR) / (VT - VR)) * VIRADA;
  const c = (1 - Math.cos(a)) / (1 - Math.cos(VIRADA));
  const k = (z - CAUDA) / (NARIZ - 0.48 - CAUDA);
  return [x * l * (1 - (0.135 / w) * c), VR + ((TOPO - VR) * Math.sin(a)) / Math.sin(VIRADA), z - misturar(-0.15, 0.24, k) * c];
}

export const casca: Mapa = { p, sinal: 1 };

/** (u, v) na lateral esquerda a partir da vista de lado. Perto da frente, segue a curva do canto. */
export function lado(z: number, v: number): P2 {
  if (z <= ZF && z >= ZR) return [LF + ZF - z, v];
  if (z > ZF) return [raiz((u) => p(u, v)[2] - z, 0.05, LF), v];
  return [raiz((u) => p(u, v)[2] - z, U_TRAS, U_FIM - 0.05), v];
}
/** (u, v) na frente a partir da vista de frente; x positivo é o lado do motorista. */
export function frente(x: number, v: number): P2 {
  const u = raiz((q) => p(q, v)[0] - Math.abs(x), 0, LF);
  return [x < 0 ? -u : u, v];
}
/** (u, v) na traseira. O lado direito continua depois do meio (u maior que U_FIM). */
export function tras(x: number, v: number): P2 {
  const u = raiz((q) => p(q, v)[0] - Math.abs(x), U_TRAS, U_FIM);
  return [x < 0 ? 2 * U_FIM - u : u, v];
}
