/** Peças pequenas que se repetem no teto, na coluna e no console: teclas em barbatana, botões giratórios, símbolos e costuras. */
import { Matrix4, Vector3 } from 'three';
import { circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { limitar, misturar, normalDe, normalizar, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';
import { ICONES, JANELAS } from './mostradores';
import type { Janela, Simbolo } from './mostradores';

export const dentroDe = (j: Janela, u: number, v: number): P2 => [misturar(j[0], j[2], limitar(u)), misturar(j[1], j[3], limitar(v))];

/** Base presa num mapa: X e Y seguem `u` e `v` do mapa, Z sai da peça. */
export function baseEm(mapa: Mapa, u: number, v: number, sobe = 0, giro = 0): Matrix4 {
  const n = normalDe(mapa, u, v);
  const [a, b] = [mapa.p(u, v - 1e-3), mapa.p(u, v + 1e-3)];
  const z = new Vector3(...n);
  const y = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const x = y.clone().cross(z).normalize();
  y.copy(z).cross(x);
  return new Matrix4().makeBasis(x, y, z).setPosition(...(soma(mapa.p(u, v), n, sobe) as [number, number, number])).multiply(new Matrix4().makeRotationZ(giro));
}

/** Desenho do atlas esticado sobre um contorno do mapa. */
export function estampa(m: Malha, mapa: Mapa, contorno: readonly P2[], j: Janela, prof = -0.0004, vira = false, linhasV: number[] = []) {
  const [us, vs] = [contorno.map((q) => q[0]), contorno.map((q) => q[1])];
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  m.painel(mapa, contorno, { us: [], vs: linhasV, prof, uv: (u, v) => {
    const [a, b] = [(u - u0) / (u1 - u0), (v - v0) / (v1 - v0)];
    return vira ? dentroDe(j, b, a) : dentroDe(j, a, b);
  } });
}

export interface Barbatana {
  l: number;
  /** Símbolo na rampa escura. */
  icone?: Simbolo;
  /** 1: a lâmina de metal fica para cima do desenho; -1: para baixo. */
  frente: 1 | -1;
  /** De que lado a lâmina é mais larga: -1, 0 ou 1. */
  vies?: number;
  /** Tamanho em relação à tecla padrão, de 33 mm. */
  k?: number;
  /** Tinta da ponta; no teto ela é mais clara, porque só recebe a luz que sobe do chão. */
  metal?: number;
}
/** Tecla de avião: rampa escura com símbolo aceso e uma lâmina de metal levantada na ponta. */
export function barbatana(p: Pecas, onde: Matrix4, { l, icone, frente, vies = 0, k = 1, metal: tinta = T.metalEscovado }: Barbatana) {
  const m = p.paleta;
  const q = (y: number, z: number): P2 => [y * frente * k, z * k];
  // rampa do pé (a) até a crista (c); a emenda com o metal corre enviesada
  const [a, c] = [q(-0.0165, -0.011), q(0.0115, 0.0105)];
  const rampa = (t: number): P2 => [misturar(a[0], c[0], t), misturar(a[1], c[1], t)];
  const metal = [q(0.0145, 0.0098), q(0.0162, 0.0068), q(0.0135, -0.012)];
  const xs = [-l / 2, -l / 2 + 0.0016, l / 2 - 0.0016, l / 2];
  const corte = (x: number) => rampa(limitar(0.62 - (vies * x * 0.52) / l, 0.2, 0.92));
  const baixa = (i: number, [y, z]: P2): P3 => [xs[i]!, y, i === 0 || i === 3 ? z - 0.0011 : z];
  m.com(onde, () => {
    m.tinta(T.plasticoFosco, 0.9);
    m.grade(xs.map((x, i) => [baixa(i, a), baixa(i, corte(x))]), { fora: [0, -frente * 0.5, 1], limiar: 50 });
    m.tinta(tinta, 0.95);
    m.grade(xs.map((x, i) => [corte(x), c, ...metal].map((r) => baixa(i, r))), { fora: [0, frente * 0.5, 1], limiar: 38 });
    for (const [i, s] of [[0, -1], [3, 1]] as const) {
      m.tinta(vies * s > 0 ? T.metalEscovado : T.plasticoFosco, 0.7);
      m.tampa([a, corte(xs[i]!), c, ...metal].map((r) => baixa(i, r)), [s, 0, 0]);
    }
  });
  if (!icone) return;
  const [y, z] = rampa(0.3);
  const inc = Math.atan2(c[1] - a[1], c[0] - a[0]);
  const deitado = frente === 1 ? inc : inc - Math.PI;
  p.placas.com(onde, () => p.placas.retangulo([0, y, z + 0.0005], 0.0135 * k, 0.0135 * k, [deitado, 0, 0], ICONES[icone]));
}

/** Botão giratório: anel de metal recartilhado e tampo com desenho. */
export function giratorio(p: Pecas, onde: Matrix4, r: number, alto: number, j: Janela, giro = 0) {
  const m = p.paleta;
  const n = 20;
  m.com(onde, () => {
    m.tinta(T.vazio, 0.3);
    m.grade([circulo(r * 1.13, 0.0004, n), circulo(r * 1.02, 0.0004, n)], { fechaJ: true, fora: [0, 0, 1] });
    m.tinta(T.plasticoFosco, 0.8);
    m.grade([circulo(r * 1.03, 0, n), circulo(r * 0.985, alto * 0.42, n), circulo(r * 0.93, alto * 0.45, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.metalEscovado, 0.95);
    m.grade([circulo(r * 0.95, alto * 0.42, n), circulo(r * 0.97, alto * 0.5, n), circulo(r * 0.95, alto * 0.9, n), circulo(r * 0.9, alto, n), circulo(r * 0.82, alto * 0.98, n), circulo(r * 0.8, alto * 0.86, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 48 });
  });
  p.placas.com(onde, () => {
    const s = r * 0.81;
    const [c, q] = [Math.cos(giro), Math.sin(giro)];
    p.placas.tampa(circulo(s, alto * 0.88, n), [0, 0, 1], ([x, y]) => dentroDe(j, 0.5 + (x * c + y * q) / (2 * s), 0.5 + (y * c - x * q) / (2 * s)));
  });
}

/** Tecla baixa de quina arredondada, com ou sem símbolo. */
export function botao(p: Pecas, onde: Matrix4, l: number, a: number, alto = 0.0028, icone?: Simbolo, tinta: number = T.plasticoFosco) {
  p.paleta.com(onde, () => {
    p.paleta.tinta(tinta, 0.95);
    p.paleta.caixa([0, 0, alto / 2 - 0.001], [l, a, alto + 0.002], Math.min(0.0012, a * 0.2));
  });
  if (!icone) return;
  const s = Math.min(l, a) * 0.86;
  p.placas.com(onde, () => p.placas.retangulo([0, 0, alto + 0.0003], s, s, [0, 0, 0], ICONES[icone]));
}

/** Tira com estampa do atlas, repetida a cada `passo` metros. Vai e volta na estampa para não emendar errado. */
export function faixaTecida(m: Malha, linhas: readonly (readonly P3[])[], fora: P3, j: Janela, passo: number) {
  // `linhas`: seções ao longo da tira, cada uma com os pontos da largura
  const meio = (l: readonly P3[]) => l[l.length >> 1]!;
  const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let s = 0;
  linhas.forEach((l, i) => {
    const b = linhas[i + 1];
    if (!b) return;
    const d = dist(meio(l), meio(b)) / passo;
    const [a0, a1] = [s, s + d];
    s = a1;
    const onda = (x: number) => Math.abs(((x % 2) + 2) % 2 - 1);
    let w = 0;
    const largura = l.map((q, k) => (w += k ? dist(q, l[k - 1]!) / passo : 0));
    m.grade([l, b], { fora, limiar: 80, uv: (k, q) => dentroDe(j, onda(k ? a1 : a0), onda(largura[q]!)) });
  });
}

const PASSO_COSTURA = 0.25;
/** Costura dupla sobre uma linha de pontos: tira de 5 mm que segue a normal dada em cada ponto. */
export function costura(p: Pecas, linha: readonly P3[], normal: (i: number) => P3, clara = false, largura = 0.0055) {
  const n = linha.length;
  let s = 0;
  const comp = linha.map((q, i) => (s += i ? Math.hypot(q[0] - linha[i - 1]![0], q[1] - linha[i - 1]![1], q[2] - linha[i - 1]![2]) : 0));
  const j = clara ? JANELAS.costuraClara : JANELAS.costura;
  p.placas.grade(
    linha.map((q, i) => {
      const [a, b] = [linha[Math.max(0, i - 1)]!, linha[Math.min(n - 1, i + 1)]!];
      const v = normal(i);
      const t: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const d = normalizar([t[1] * v[2] - t[2] * v[1], t[2] * v[0] - t[0] * v[2], t[0] * v[1] - t[1] * v[0]]);
      return [-1, 1].map((k) => soma(soma(q, v, 0.0006), d, (k * largura) / 2));
    }),
    { fora: normal(n >> 1), limiar: 180, normal, uv: (i, k) => dentroDe(j, Math.min(1, comp[i]! / PASSO_COSTURA), k) },
  );
}
