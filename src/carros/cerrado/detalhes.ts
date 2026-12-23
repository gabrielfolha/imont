/** Faróis, grade, lanternas, maçanetas, espelhos, bagageiro, limpadores, antena e fundo do carro. */
import { Matrix4 } from 'three';
import { deslocar, faixa, fundo, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva } from '../comum/curva';
import { braco, macio, presoEm, risco } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import { PUXADOR, S_LINHAS, TOMADA, VIDRO_CLARO, chapaTampa, choqueD, choqueT, contorno, contornoBaixo } from './carroceria';
import type { PecasCerrado } from './carroceria';
import {
  B_CAPO, EIXO_D, EIXO_T, L_TETO, S_FIM, S_TAMPA, Y_ARCO, Y_VINCO, Z_BICO, alturaCapo, baixo, bordaCapo, cintura, corpo, deFrente, deTras, lado, noLado, parabrisa, teto, yTeto,
} from './forma';
import { JANELAS } from './mostradores';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
const nFrente = (x: number, y: number) => normalDe(corpo, ...deFrente(x, y));
const frente = (x: number, y: number, prof = 0): P3 => fundo(corpo, ...deFrente(x, y), prof);
const naFrenteDe = (x: number, y: number, prof = 0): P3 => fundo(baixo, ...baixo.deFrente(x, y), prof);
const atrasDe = (x: number, y: number, prof = 0): P3 => fundo(baixo, ...baixo.deTras(x, y), prof);

export function construirDetalhes(p: PecasCerrado, completo: boolean) {
  const m = p.paleta;
  ambos(p, (l) => {
    farol(p, l, completo);
    grade(m, completo);
    tomadas(p, completo);
    lanterna(p, l);
    faixas(p.branco);
    bagageiro(m, completo);
    macaneta(p, 0.0, 1.028, completo);
    macaneta(p, -0.91, 1.046, completo);
    const chapa = (z: number, y: number) => (y < 0.487 ? baixo.p(...baixo.lado(z, Math.max(y, 0.29)))[0] : noLado(z, y)[0]);
    caixaDeRoda(m, EIXO_D, 0.44, -10, 192, chapa);
    caixaDeRoda(m, EIXO_T, 0.54, -12, 184, chapa);
    if (completo) {
      respiro(m);
      parabarros(m);
      dobradicas(m);
      refletores(p, l);
    }
  });
  placas(p);
  puxador(p, completo);
  luzAlta(p);
  tampaCombustivel(p);
  if (completo) {
    limpadores(m);
    antena(m);
  }
  fundoDoCarro(m, completo);
}

/** Caixa de roda por dentro da moldura, cortada na altura de cada para-choque para não sobrar ponta embaixo. */
function caixaDeRoda(m: Malha, eixo: number, xDentro: number, de: number, ate: number, chapa: (z: number, y: number) => number) {
  const secao = (x: number, raio: number) =>
    faixa(de, ate, m.leve ? 9 : 16).map((g): P3 => {
      const [y, z] = [Y_ARCO + raio * Math.sin((g * Math.PI) / 180), eixo + raio * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, chapa(z, y) - 0.014), y, z];
    });
  m.tinta(T.vazio, 0.16);
  m.grade([secao(0.93, 0.47), secao(xDentro + 0.02, 0.47), secao(xDentro, 0.45), secao(xDentro - 0.001, 0.02)], { fora: [0.2, -1, 0], limiar: 40 });
}

// ------------------------------------------------------------ farol

export const PROJETOR = { x: 0.772, y: 0.914, r: 0.07 };

function farol(p: PecasCerrado, l: 1 | -1, completo: boolean) {
  const m = p.paleta;
  const { farol: c } = contorno(m.leve);
  m.tinta(T.pretoBrilho, 0.9);
  m.beirada(corpo, c, completo ? [[-0.001, 0.0015], [0.004, 0.003], [0.007, 0.02], [0.014, 0.045]] : [[-0.001, 0.0015], [0.014, 0.045]], { paraDentro: true, escurecer: false });
  m.tinta(T.ligaPreta, 0.8);
  m.painel(corpo, deslocar(c, -0.012), { us: S_LINHAS, vs: [0.87, 0.96], prof: 0.045 });
  // projetor redondo com o aro de luz em volta
  const { x, y, r } = PROJETOR;
  const n = normalizar(soma(nFrente(x, y), [0.02, 0, 1], 1.1));
  const centro = frente(x, y, 0.014);
  const seg = completo ? 20 : 10;
  const poucos = <X,>(l: X[]) => (completo ? l : l.filter((_, i) => i % 2 === 1));
  p.farol.com(base(centro, n), () => {
    p.farol.grade(poucos([[1.03, -0.01], [1.03, 0.001], [0.97, 0.005], [0.8, 0.005], [0.75, -0.002]]).map(([k, z]) => circulo(r * k!, z!, seg)), { fechaJ: true, fora: [0, 0, 1], limiar: 50, uv: (i, j) => [j / 3, i * 0.2] });
    p.farol.grade(poucos([[0.56, -0.02], [0.5, -0.008], [0.32, 0.002], [0.02, 0.006]]).map(([k, z]) => circulo(r * k!, z!, seg)), { fechaJ: true, fora: [0, 0, 1], limiar: 70, uv: (i, j) => [j / 9, i * 0.1] });
  });
  m.com(base(centro, n), () => {
    m.tinta(T.plastico, 0.7);
    m.grade(poucos([[0.76, -0.004], [0.72, -0.02], [0.6, -0.022], [0.55, -0.02]]).map(([k, z]) => circulo(r * k!, z!, seg)), { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    if (!completo) return;
    m.tinta(T.cromado, 0.8);
    m.grade([[0.6, -0.018], [0.585, -0.004], [0.54, -0.012]].map(([k, z]) => circulo(r * k!, z!, seg)), { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
  });
  // filete horizontal: sai do aro, fura o bico do farol e entra na grade
  const filete = (x0: number, x1: number, y0: number, h: number, prof: number, alvo: Malha) =>
    alvo.grade(
      faixa(x0, x1, completo ? 4 : 2).map((q) => ([[prof + 0.014, h], [prof, h * 0.8], [prof, -h * 0.8], [prof + 0.014, -h]] as P2[]).map(([d, dy]) => frente(q, y0 + dy, d))),
      { fora: [0, 0, 1], limiar: 40, uv: (i, j) => [i * 0.8, j * 0.2] },
    );
  filete(0.475, x - r * 0.99, y, 0.0125, -0.003, p.farol);
  m.tinta(T.pretoBrilho, 0.9);
  m.grade(faixa(0.462, 0.53, 3).map((q) => ([[0.01, 0.021], [-0.001, 0.02], [-0.0014, -0.02], [0.01, -0.021]] as P2[]).map(([d, dy]) => frente(q, y + dy, d))), { fora: [0, 0, 1], limiar: 40 });
  // seta: filete fino embaixo, atrás da mesma lente
  filete(0.585, 0.7, 0.848, 0.008, 0.016, l === 1 ? p.setaEsquerda : p.setaDireita);
  p.vidro.corVertice(0.014, 0.016, 0.018, 0.1);
  p.vidro.painel(corpo, deslocar(c, -0.004), { us: S_LINHAS, vs: [0.86, 0.96], prof: 0.0008, borda: completo ? [[0, 0], [0.002, 0.004]] : undefined });
  p.vidro.corVertice(...VIDRO_CLARO);
}

// ------------------------------------------------------------ grade e tomadas

const barra = (m: Malha, xs: number[], y: number, h: number, prof: number, em = frente) =>
  m.grade(xs.map((x) => ([[prof + 0.02, h], [prof, h * 0.7], [prof, -h * 0.7], [prof + 0.02, -h]] as P2[]).map(([d, dy]) => em(x, y + dy, d))), { fora: [0, 0.2, 1], limiar: 40, ao: (_i, j) => [0.2, 1, 0.8, 0.15][j]! });

function grade(m: Malha, completo: boolean) {
  const xs = [0, 0.16, 0.32, 0.485];
  if (completo) {
    m.tinta(T.vazio, 0.15);
    m.grade(xs.map((x) => [1.022, 0.96, 0.87, 0.814].map((y) => frente(x, y, 0.026))), { fora: [0, 0, 1] });
    m.tinta(T.plastico, 0.7);
    for (const y0 of [0.968, 0.822]) for (const k of [0.27, 0.73]) barra(m, xs.slice(0, 4).map((x) => Math.min(x, 0.47)), y0 + 0.046 * k, 0.0045, 0.01);
    for (const y0 of [0.968, 0.822]) for (let i = 0; i < 4; i++) for (const k of [0.32, 0.66]) m.caixa(frente(0.012 + i * 0.114 + k * 0.1, y0 + 0.023, 0.017), [0.004, 0.05, 0.01], 0, [0, 0, y0 > 0.9 ? -0.1 : 0.1]);
  } else {
    m.tinta(T.vazio, 0.3);
    const { fendas } = contorno(true);
    for (const f of fendas) m.painel(corpo, f, { us: [], vs: [], prof: -0.0015 });
  }
}

function tomadas(p: PecasCerrado, completo: boolean) {
  const m = p.paleta;
  // tomada larga entre a grade e o para-choque
  const xs = [0, 0.14, 0.28, TOMADA.x + 0.012];
  m.tinta(T.vazio, 0.12);
  m.grade(xs.map((x) => ([[TOMADA.y1 + 0.004, 0.006], [TOMADA.y1 + 0.002, 0.05], [0.655, 0.05]] as P2[]).map(([y, d]) => frente(x, y, d))), { fora: [0, 0, 1], limiar: 40 });
  m.grade([0.006, 0.05].map((d) => [0.66, 0.71, 0.765].map((y) => frente(TOMADA.x + 0.006, y, d))), { fora: [-1, 0, 0.3] });
  if (completo) {
    m.tinta(T.plastico, 0.8);
    for (const y of [0.703, 0.727, 0.75]) barra(m, xs.map((x) => Math.min(x, TOMADA.x)), y, 0.0045, 0.014);
    for (const x of [0.075, 0.2, 0.325]) m.caixa(frente(x, 0.722, 0.022), [0.007, 0.09, 0.012], 0);
  }
  // boca de baixo e nichos de fora
  const { boca, nicho } = contornoBaixo();
  const centro = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;
  m.tinta(T.plastico, 0.55);
  m.beirada(choqueD, boca, [[-0.002, 0.003], [0.003, 0.012], [0.006, 0.05]], { paraDentro: true, parado: centro, escurecer: false });
  m.tinta(T.vazio, 0.12);
  m.painel(baixo, deslocar(boca, 0.002, centro), { us: [0.15, 0.3], vs: [], prof: 0.045 });
  if (!completo) return;
  m.tinta(T.plastico, 0.85);
  for (const y of [0.419, 0.44, 0.461]) barra(m, [0, 0.13, 0.27, 0.396], y, 0.0045, 0.012, naFrenteDe);
  m.tinta(T.plastico, 0.6);
  m.beirada(choqueD, nicho, [[-0.001, 0.002], [0.003, 0.008], [0.012, 0.03]], { paraDentro: true, escurecer: false });
  m.tinta(T.plastico, 0.35);
  m.painel(baixo, deslocar(nicho, 0.002), { us: S_LINHAS, vs: [], prof: 0.026 });
  // farol de neblina quadradinho no fundo do rebaixo
  const c = naFrenteDe(0.835, 0.579, 0.012);
  const n = normalizar(soma(normalDe(baixo, ...baixo.deFrente(0.835, 0.579)), [0, 0, 1], 1));
  m.com(base(c, n), () => {
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, 0, -0.004], [0.05, 0.05, 0.02], 0.006);
    m.tinta(T.cromado, 0.8);
    m.grade([circulo(0.019, 0.0065, 14), circulo(0.017, 0.0072, 14), circulo(0.012, 0.004, 14), circulo(0.001, 0.0066, 14)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
  });
  // emendas da viga central com as pontas
  m.tinta(T.vazio, 0.2);
  risco(m, choqueD, [0.66, 0.6, 0.55, 0.512].map((y) => baixo.deFrente(0.448, y)), 0.0035, 0.0006);
}

// ------------------------------------------------------------ traseira

const BORDA_LENTE: P2[] = [[0, 0], [0.0018, 0.0012], [0.0026, 0.014]];

/** Lanterna em pé: moldura vermelha e, no miolo, ré em cima, freio no meio e seta embaixo. */
function lanterna(p: PecasCerrado, l: 1 | -1) {
  const m = p.paleta;
  const { lanterna: c } = contorno(m.leve);
  const vs = m.leve ? [] : [0.86, 0.94, 1.03];
  const s0 = S_TAMPA - 0.037;
  const s1 = lado(-1.963, 1)[0];
  const quina = lado(-2.06, 0.84)[0];
  const miolo = macio([[s0, 0.838, 0.012], [quina, 0.84, 0.03], [s1, 0.916, 0.03], [s1, 1.092, 0.014], [s0, 1.092, 0.014]], m.leve ? 1 : 2);
  const o = { us: S_LINHAS, vs, uv: uvLente };
  p.freio.painel(corpo, deslocar(c.fora, -0.0035), { ...o, prof: -0.004, borda: BORDA_LENTE, furos: [miolo] });
  m.tinta(T.pretoBrilho, 0.8);
  m.painel(corpo, deslocar(miolo, 0.002), { us: S_LINHAS, vs: [], prof: 0.004 });
  const dentro = (y0: number, y1: number, r = 0.007): P2[] => macio([[s0 - 0.006, y0, r], [s1 + 0.007, y0, r], [s1 + 0.007, y1, r], [s0 - 0.006, y1, r]], 1);
  p.re.painel(corpo, dentro(1.038, 1.085), { ...o, prof: -0.001, borda: BORDA_LENTE });
  p.freio.painel(corpo, dentro(0.972, 1.03), { ...o, prof: -0.0025, borda: BORDA_LENTE });
  const seta = macio([[s0 - 0.006, 0.846, 0.006], [quina + 0.004, 0.848, 0.024], [s1 + 0.007, 0.921, 0.024], [s1 + 0.007, 0.962, 0.007], [s0 - 0.006, 0.962, 0.007]], m.leve ? 1 : 2);
  (l === 1 ? p.setaEsquerda : p.setaDireita).painel(corpo, seta, { ...o, prof: -0.001, borda: BORDA_LENTE });
}

function refletores(p: PecasCerrado, l: 1 | -1) {
  const m = p.paleta;
  const R = (cx: number, y: number, meia: number, alto: number): P2[] => macio([[cx - meia, y - alto, 0.004], [cx + meia, y - alto, 0.004], [cx + meia, y + alto, 0.004], [cx - meia, y + alto, 0.004]], 2);
  // catadióptricos de trás: um na lateral do para-choque, outro embaixo
  m.tinta(T.pecaVermelha);
  for (const [s, y, a, b] of [[baixo.lado(-1.825, 0.622)[0], 0.622, 0.04, 0.02], [baixo.deTras(0.455, 0.512)[0], 0.512, 0.055, 0.013]] as const)
    m.painel(baixo, R(s, y, a, b), { us: [], vs: [], prof: -0.0035, borda: [[0, 0], [0.0012, 0.0006], [0.002, 0.005]] });
  // catadióptrico âmbar na quina da frente
  const [s, y] = baixo.lado(1.812, 0.62);
  p.placas.com(base(fundo(baixo, s, y, -0.0032), normalDe(baixo, s, y)), () => p.placas.retangulo([0, 0, 0.0008], 0.082, 0.042, [0, 0, 0], JANELAS.ambar));
  m.com(base(fundo(baixo, s, y, -0.0032), normalDe(baixo, s, y)), () => {
    m.tinta(T.plastico);
    m.caixa([0, 0, -0.004], [0.09, 0.05, 0.008], 0.002);
  });
  // engate da corrente do reboque, ponteira do escape só do lado direito
  if (l === -1) {
    m.tinta(T.metalEscapamento, 0.8);
    m.tubo([[0.62, 0.3, -1.98], [0.62, 0.285, -2.09]], 0.028, 12);
    m.tinta(T.vazio, 0.1);
    m.com(base([0.62, 0.2855, -2.085], [0, -0.13, -1]), () => m.tampa(circulo(0.0265, 0, 12), [0, 0, 1]));
  }
}

function placas(p: PecasCerrado) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.005], [0.41, 0.14, 0.01], 0.003));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  poe([0, 0.582, 2.195], [0, 0.0, 1]);
  poe(soma(fundo(choqueT, baixo.fim, 0.607, 0), [0, 0, -0.006]), [0, 0.02, -1]);
}

/** Letras de barras retas, em fração da largura e da altura: [x0, y0, x1, y1]. */
const LETRAS: Record<string, readonly (readonly [number, number, number, number])[]> = {
  C: [[0, 0, 0.24, 1], [0.24, 0.8, 1, 1], [0.24, 0, 1, 0.2]],
  E: [[0, 0, 0.24, 1], [0.24, 0.8, 1, 1], [0.24, 0.4, 0.85, 0.6], [0.24, 0, 1, 0.2]],
  R: [[0, 0, 0.24, 1], [0.24, 0.8, 1, 1], [0.76, 0.52, 1, 0.8], [0.24, 0.34, 1, 0.52], [0.7, 0, 0.96, 0.34]],
  A: [[0, 0, 0.24, 1], [0.24, 0.8, 1, 1], [0.76, 0, 1, 0.8], [0.24, 0.3, 0.76, 0.48]],
  D: [[0, 0, 0.24, 1], [0.24, 0.8, 0.9, 1], [0.24, 0, 0.9, 0.2], [0.76, 0.1, 1, 0.9]],
  O: [[0, 0, 0.24, 1], [0.24, 0.8, 0.76, 1], [0.24, 0, 0.76, 0.2], [0.76, 0, 1, 1]],
};

/** `s` da traseira para x de qualquer sinal. */
const sTras = (x: number, y = 0.9) => (x >= 0 ? deTras(x, y)[0] : 2 * S_FIM - deTras(-x, y)[0]);

/** Concha pintada da tampa com o gatilho preto no fundo; em cima, o nome do carro em letras soltas. */
function puxador(p: PecasCerrado, completo: boolean) {
  const m = p.paleta;
  const { x, y0, y1 } = PUXADOR;
  const xs = [-x, -x + 0.02, -0.1, 0, 0.1, x - 0.02, x];
  const perfil: P2[] = [[y0 - 0.004, 0.002], [y0 + 0.012, 0.018], [y0 + 0.04, 0.03], [y1 - 0.05, 0.022], [y1 - 0.02, 0.012], [y1 + 0.004, 0.002]];
  p.pintura.tinta(0);
  p.pintura.grade(xs.map((q, i) => perfil.map(([y, d]) => fundo(corpo, sTras(q), y, i === 0 || i === xs.length - 1 ? 0.002 : d))), { fora: [0, 0, -1], limiar: 50, ao: (i, j) => (i === 0 || i === xs.length - 1 ? 0.9 : [0.95, 0.6, 0.55, 0.65, 0.75, 0.95][j]!) });
  m.tinta(T.plastico, 0.8);
  const g = macio([[-0.085, y0 + 0.004, 0.006], [0.085, y0 + 0.004, 0.006], [0.062, y0 + 0.062, 0.016], [-0.062, y0 + 0.062, 0.016]], 2);
  const em = (k: number, d: number) => g.map(([a, b]): P3 => fundo(corpo, sTras(a * k), y0 + 0.03 + (b - y0 - 0.03) * k, d));
  m.grade([em(1, 0.03), em(1, 0.01), em(0.86, 0.008), em(0.84, 0.022)], { fechaJ: true, fora: [0, 0, -1], limiar: 50, ao: (i) => [0.4, 1, 1, 0.4][i]! });
  m.tinta(T.vazio, 0.15);
  m.tampa(em(0.84, 0.022), [0, 0, -1]);
  if (!completo) return;
  emblema(m, fundo(chapaTampa, sTras(0.47), 0.905, -0.002), normalDe(corpo, sTras(0.47), 0.905), 0.03, 16);
  m.tinta(T.brancoFosco);
  const [larg, passo, alt, yb] = [0.056, 0.082, 0.044, 1.018];
  [...'CERRADO'].forEach((letra, i) => {
    // lida por trás, a palavra começa no lado esquerdo do carro
    const x0 = (3 - i) * passo + larg / 2;
    for (const [a, b, c, d] of LETRAS[letra]!) {
      const [q0, q1] = [x0 - a * larg, x0 - c * larg];
      const quad = (prof: number) => [[q0, b], [q1, b], [q1, d], [q0, d]].map(([q, k]) => fundo(chapaTampa, sTras(q!), yb + k! * alt, prof));
      m.tampa(quad(-0.0045), [0, 0, -1]);
      m.grade([quad(0.001), quad(-0.0045)], { fechaJ: true, fora: [0, 1, 0], limiar: 20 });
    }
  });
}

/** Insígnia inventada: sol baixo atrás de um morro, dentro de um aro. */
export function emblema(m: Malha, c: P3, n: P3, r: number, voltas = 20) {
  m.com(base(c, n), () => {
    m.tinta(T.pretoBrilho);
    m.loft([circulo(r * 0.96, -0.008, voltas), circulo(r * 0.96, 0.001, voltas)], 30);
    m.tinta(T.cromado);
    m.grade([circulo(r, -0.006, voltas), circulo(r, 0.003, voltas), circulo(r * 0.93, 0.005, voltas), circulo(r * 0.84, 0.0035, voltas), circulo(r * 0.83, 0.001, voltas)], { fechaJ: true, fora: [0, 0, 1], limiar: 30 });
    const morro: P3[] = ([[-0.8, -0.2], [-0.3, 0.16], [-0.08, 0.02], [0.24, 0.34], [0.8, -0.16], [0.5, -0.62], [0, -0.8], [-0.5, -0.62]] as P2[]).map(([x, y]) => [x * r * 0.98, y * r * 0.98, 0.0026]);
    m.tampa(morro, [0, 0, 1]);
  });
}

function luzAlta(p: PecasCerrado) {
  const as = [0, 0.09, 0.18, 0.262].flatMap((x) => (x ? [-x, x] : [0])).sort((a, b) => a - b);
  // a testa do teto quase em pé: acha o ponto pela altura
  const em = (x: number, y: number): P3 => {
    let w = L_TETO;
    while (w > 2.2 && teto.p(x * 1.02, w)[1] < y) w -= 0.002;
    const q = teto.p(x * 1.02, w);
    return [x, y, q[2] - 0.004];
  };
  p.freio.grade(as.map((x) => [1.632, 1.636, 1.66, 1.664].map((y, j): P3 => soma(em(x, y), [0, 0, j === 0 || j === 3 ? 0.006 : 0]))), { fora: [0, 0, -1], limiar: 60, uv: (i, j) => [i * 2, j * 0.4] });
}

/** Dobradiças do vidro de trás, duas alças pretas que descem do teto. */
function dobradicas(m: Malha) {
  m.tinta(T.plastico);
  const x = 0.435;
  const topo: P3 = [x, 1.655, corpo.p(...deTras(x, 1.6))[2] + 0.012];
  const alca = ([[1.66, 0.006], [1.65, -0.012], [1.6, -0.02], [1.56, -0.016], [1.54, 0.002]] as P2[]).map(([y, d]): P3 => {
    const q = corpo.p(...deTras(x, Math.min(y, 1.6)));
    return [topo[0], y, (y > 1.6 ? q[2] + (y - 1.6) * 0.22 : q[2]) + d];
  });
  m.loft(alca.map((q, i) => retArredondado(i === 0 || i === 4 ? 0.03 : 0.042, 0.018, 0.007, 2).map(([a, b]): P3 => [q[0] + a, q[1] + b * 0.5, q[2] + b])), 50);
}

// ------------------------------------------------------------ lateral

/** Duas faixas brancas finas que acompanham o ombro, do capô até a lanterna. */
function faixas(m: Malha) {
  m.tinta(0);
  const n = m.leve ? 3 : 7;
  for (const [y, larg] of m.leve ? [[1.121, 0.02]] as const : ([[1.1235, 0.0195], [1.103, 0.006]] as const)) {
    const na = (z: number) => lado(z, y + (cintura(z) - 1.176) * 0.62);
    for (const [a, b] of [[0.79, -0.238], [-0.25, -1.155], [-1.185, -1.83]] as const) risco(m, corpo, faixa(a, b, m.leve && b < -1.2 ? 6 : n).map(na), larg, 0.0009);
  }
  // no capô a faixa corre logo acima da emenda e termina antes do farol
  const larg = 0.018;
  const zs = faixa(0.985, 1.62, n + 3);
  const capoEm = (x: number, z: number): P3 => [x, alturaCapo(x, z) + 0.0012, z];
  m.grade(zs.map((z, i) => {
    const xe = noLado(z, bordaCapo(z))[0];
    const k = 1 - (i / (zs.length - 1)) * 0.55;
    return [xe - 0.0075, xe - 0.0075 - larg * 0.5 * k].map((x) => capoEm(x, z));
  }), { fora: [1, 0.6, 0], limiar: 80 });
}

/** Respiro falso atrás da roda da frente, colado na emenda da porta. */
function respiro(m: Malha) {
  const c = macio([[...lado(0.888, 0.905), 0.01], [...lado(0.846, 0.873), 0.006], [...lado(0.846, 1.058), 0.008], [...lado(0.888, 1.058), 0.01]], 3);
  m.tinta(T.plastico);
  m.painel(corpo, c, { us: [], vs: [0.95, 1.0], prof: -0.004, borda: [[0, 0], [0.002, 0.001], [0.003, 0.006]] });
  m.tinta(T.vazio, 0.15);
  m.painel(corpo, macio([[...lado(0.878, 0.915), 0.004], [...lado(0.856, 0.9), 0.003], [...lado(0.856, 1.046), 0.004], [...lado(0.878, 1.046), 0.004]], 2), { us: [], vs: [0.95, 1.0], prof: -0.0046 });
}

/** Maçaneta de alça preta, larga, com a concha dos dedos na chapa. */
function macaneta(p: PecasCerrado, z: number, y: number, completo: boolean) {
  const m = p.paleta;
  const [s, t] = lado(z, y);
  m.com(presoEm(corpo, s, t), () => {
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, 0.3, 1).map(([a, c]) => [x, c * h, d + a * e]);
    m.tinta(T.plastico);
    if (!completo) {
      m.caixa([0, 0, 0.02], [0.25, 0.045, 0.024], 0.006);
      return;
    }
    m.loft([secao(-0.128, 0.028, 0.012, 0.006), secao(-0.12, 0.04, 0.024, 0.013), secao(-0.078, 0.042, 0.018, 0.026), secao(0.078, 0.042, 0.018, 0.026), secao(0.12, 0.04, 0.024, 0.013), secao(0.128, 0.028, 0.012, 0.006)], 40);
    // friso no meio da alça
    m.tinta(T.vazio, 0.3);
    m.retangulo([0, -0.004, 0.0353], 0.2, 0.004, [0, 0, 0]);
  });
  if (!completo) return;
  // concha dos dedos: a chapa é inteira, só a sombra afunda
  p.pintura.com(presoEm(corpo, s, t), () => {
    const anel = (k: number, d: number): P3[] => retArredondado(0.15 * k, 0.092 * k, 0.04 * k, 2).map(([a, b]) => [a, b, d]);
    p.pintura.tinta(0);
    p.pintura.grade([anel(1, 0.0003), anel(0.88, 0.0008), anel(0.66, 0.0008)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.75, 0.25][i]! });
    p.pintura.tinta(0, 0.2);
    p.pintura.tampa(anel(0.66, 0.0008), [0, 0, 1]);
    p.pintura.tinta(0);
  });
}

function tampaCombustivel(p: PecasCerrado) {
  const c = macio([[...lado(-1.497, 0.998), 0.012], [...lado(-1.497, 1.1), 0.012], [...lado(-1.325, 1.1), 0.012], [...lado(-1.325, 1.03), 0.02], [...lado(-1.35, 0.998), 0.02]], 3);
  p.paleta.tinta(T.vazio, 0.2);
  // passo curto: a chapa é curva em pé e a corda da linha sumiria dentro dela
  const volta = [...c, c[0]!, c[1]!].flatMap((q, i, l) => {
    const d = l[i + 1];
    const n = d ? Math.max(1, Math.ceil(Math.hypot(d[0] - q[0], d[1] - q[1]) / 0.02)) : 1;
    return faixa(0, 1, n).slice(0, n).map((k): P2 => [misturar(q[0], d ? d[0] : q[0], k), misturar(q[1], d ? d[1] : q[1], k)]);
  });
  risco(p.paleta, corpo, volta, 0.0034, 0.0004);
}

function parabarros(m: Malha) {
  m.tinta(T.plastico, 0.7);
  m.caixa([0.835, 0.315, 0.842], [0.17, 0.2, 0.012], 0, [0.12, 0, 0]);
  m.caixa([0.82, 0.33, -1.83], [0.19, 0.23, 0.012], 0, [0.1, 0, 0]);
}

// ------------------------------------------------------------ bagageiro

const topoBarra = new Curva([[-1.68, 1.752], [-1.62, 1.768], [-1.52, 1.782], [-1.3, 1.787], [-0.5, 1.786], [-0.22, 1.779], [-0.06, 1.766], [0.03, 1.742], [0.11, 1.712], [0.18, 1.684]]);
const xBarra = new Curva([[-1.68, 0.566], [-1.3, 0.563], [-0.6, 0.59], [-0.1, 0.604], [0.18, 0.625]]);

/** Longarina do teto: régua chata presa por pés inclinados, com vãos por onde passa a cinta. */
function bagageiro(m: Malha, completo: boolean) {
  const zs = completo ? [0.18, 0.12, 0.05, -0.02, -0.1, -0.22, -0.45, -0.75, -1.1, -1.4, -1.52, -1.61, -1.67] : [0.18, 0.05, -0.08, -0.4, -1.4, -1.55, -1.67];
  m.tinta(T.plastico);
  m.loft(
    zs.map((z) => {
      const [x, y] = [xBarra.em(z), topoBarra.em(z)];
      const chao = yTeto(x, z) - 0.004;
      const pe = suave((z + 0.24) / 0.1) + suave((-1.38 - z) / 0.1);
      const baixoY = misturar(y - 0.03, Math.min(chao, y - 0.02), Math.min(1, pe));
      const aba = 0.03 * Math.min(1, pe) * Math.max(0, y - chao) * 6;
      return [[x + 0.026 + aba * 0.35, baixoY, z], [x + 0.018, y - 0.004, z], [x + 0.013, y, z], [x - 0.02, y, z], [x - 0.025, y - 0.004, z], [x - 0.027 - aba * 0.2, baixoY, z]] as P3[];
    }),
    35,
  );
  // apoio do meio, onde o teto sobe
  const zm = -0.66;
  const xm = xBarra.em(zm);
  m.loft([zm + 0.09, zm + 0.04, zm - 0.05].map((z, i) => [[xm + 0.026, yTeto(xm, z) - 0.004, z], [xm + 0.018, topoBarra.em(z) - (i ? 0.02 : 0.026), z - 0.02], [xm - 0.02, topoBarra.em(z) - (i ? 0.02 : 0.026), z - 0.02], [xm - 0.026, yTeto(xm, z) - 0.004, z]] as P3[]), 35);
  // canaleta preta que liga a coluna da frente ao pé da longarina
  m.tinta(T.pretoBrilho, 0.9);
  m.grade(
    faixa(0, 1, 5).map((k) => {
      const z = misturar(0.325, 0.15, k);
      const x = misturar(0.654, 0.626, k);
      return [0.013, 0, -0.013].map((d): P3 => {
        const q = x + d;
        let w = 0;
        let melhor = teto.p(q, 0);
        for (let i = 0; i < 60; i++) {
          const a = q * 1.12;
          const t = teto.p(a, (w += 0.004));
          if (Math.abs(t[2] - z) < Math.abs(melhor[2] - z)) melhor = t;
        }
        return [q, Math.max(melhor[1] - Math.max(0, q - melhor[0]) * 1.2, 1.54) + 0.003, z];
      });
    }),
    { fora: [0.4, 1, 0.3], limiar: 60 },
  );
}

// ------------------------------------------------------------ espelhos externos

/** Concha preta quadrada com o canto de fora chanfrado, pé preso na vela da porta. */
export function espelhoExterno(p: PecasCerrado, l: 1 | -1, pose: PoseEspelho) {
  const c = pose.centro;
  const m = p.paleta;
  const L = pose.largura + 0.026;
  const A = pose.altura + 0.026;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.25 * k, m.leve ? 1 : 3).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    m.grade([anel(0.88, -0.012), anel(0.9, 0.0055), anel(1.0, 0.003), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(0.95, -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  m.com(new Matrix4().makeScale(l, 1, 1), () => {
    m.tinta(T.plastico);
    const inc = pose.normal[0] * l;
    const nz = Math.abs(pose.normal[2]);
    const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number): P3[] =>
      retArredondado(L * kl, A * ka, r, m.leve ? 1 : 3).map(([a, b]) => {
        // canto de cima e de fora mais caído
        const cai = 0.03 * ka * Math.max(0, -a / (L * 0.5)) ** 2 * Math.max(0, b / (A * 0.5));
        return [x - a + dx, c[1] + b + dy - cai, c[2] + dz + (b * pose.normal[1] - a * inc) / nz];
      });
    const casca = [secao(0.003, 1.01, 1.01, 0, 0, 0.04), secao(0.02, 1.04, 1.04, 0, 0, 0.042), secao(0.06, 1.0, 1.0, -0.002, 0, 0.04), secao(0.095, 0.9, 0.88, -0.008, -0.002, 0.034), secao(0.118, 0.72, 0.66, -0.014, -0.004, 0.024), secao(0.126, 0.5, 0.42, -0.018, -0.006, 0.014)];
    m.loft(m.leve ? [casca[0]!, casca[2]!, casca[4]!] : casca, 45);
    // pé: nasce na vela, na base do vidro, e entra na concha por dentro
    m.tinta(T.plastico, 0.9);
    const pe = noLado(0.585, 1.205);
    const topo: P3 = [x - L * 0.42, c[1] - A * 0.24, c[2] + 0.062];
    m.loft(([[-0.05, 0.13, 0.05], [0.3, 0.11, 0.045], [1, 0.075, 0.05]] as const).map(([k, d, e]) => {
      const q = misturar3(pe, topo, k);
      return retArredondado(d, e, 0.015, 2).map(([a, b]): P3 => [q[0], q[1] + b, q[2] + a]);
    }), 50, false);
  });
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.028 * k, m.leve ? 1 : 3).map(([a, b]) => [a, b, z]);
    m.grade(m.leve ? [anel(1, 0.0), anel(1, -0.01), anel(0.03, -0.028)] : [anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.88);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.03, v[2] - 0.02], [0, v[1] - 0.005, v[2] - 0.012]], 0.009, 8);
  // caixa da câmera colada no vidro
  const n = normalDe(parabrisa, 0, 0.93);
  m.com(base(soma(parabrisa.p(0, 0.93), n, -0.02), n), () => m.caixa([0, 0, 0], [0.19, 0.075, 0.03], 0.008));
}

// ------------------------------------------------------------ limpadores e antena

function limpadores(m: Malha) {
  const sobre = (mapa: Mapa, a: number, v: number): P3 => soma(mapa.p(a, v), normalDe(mapa, a, v), 0.003);
  for (const [a0, larg] of [[0.88, 0.84], [-0.04, 0.76]] as const) {
    const linha = faixa(0, 1, 6).map((k) => sobre(parabrisa, a0 - larg * k * 0.92, 0.035));
    const ae = a0 - larg;
    const e = parabrisa.p(ae, -0.01);
    braco(m, [e[0], e[1] - 0.002, e[2] + 0.012], linha, normalDe(parabrisa, ae, 0.03));
  }
  const y = (k: number) => misturar(1.292, 1.3, k);
  const linha = faixa(0, 1, 5).map((k): P3 => soma(corpo.p(2 * S_FIM - deTras(misturar(0.0, 0.3, k) + 1e-4, y(k))[0], y(k)), normalDe(corpo, S_FIM, y(k)), 0.004));
  braco(m, corpo.p(S_FIM, 1.265), linha, normalDe(corpo, S_FIM, 1.265));
}

function antena(m: Malha) {
  const z = -1.47;
  const b: P3 = [0, yTeto(0, z), z];
  m.tinta(T.plastico);
  m.com(base(b, [0, 1, 0]), () => m.loft([[0.034, -0.004, 0.0], [0.03, 0.006, 0.0], [0.018, 0.022, -0.012], [0.008, 0.034, -0.02]].map(([r, zz, d]) => circulo(r!, zz!, 12).map(([x, y, q]): P3 => [x * 0.55, -y - d!, q])), 60));
  m.tubo([soma(b, [0, 0.024, -0.012]), soma(b, [0, 0.12, -0.07]), soma(b, [0, 0.2, -0.118])], (i) => [0.0045, 0.0036, 0.003][i]!, 6, { tampa: true });
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha, completo: boolean) {
  const cx = (c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r > 0.03 ? r : 0, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.3, -0.02], [1.68, 0.04, 1.86]);
  cx([0, 0.36, -1.52], [1.04, 0.04, 1.14]);
  cx([0, 0.31, 1.46], [0.84, 0.04, 1.2]);
  // fecho escuro atrás dos para-choques e da grade
  cx([0, 0.62, 1.96], [1.1, 0.5, 0.04]);
  cx([0, 0.55, -1.98], [1.4, 0.36, 0.04]);
  for (const x of [-1, 1]) {
    cx([x * 0.67, 0.56, 1.84], [0.27, 0.5, 0.04], 0.01, [0, x * 0.7, 0]);
    cx([x * 0.79, 0.52, -1.9], [0.2, 0.34, 0.04], 0.01, [0, x * -0.7, 0]);
  }
  if (!completo) return;
  // protetor do cárter claro, longarinas, braços, amortecedores e diferencial de trás
  m.tinta(T.aco, 0.45);
  cx([0, 0.277, 1.72], [0.6, 0.012, 0.44], 0.004);
  m.tinta(T.acoPreto, 0.4);
  for (const x of [-1, 1]) {
    cx([x * 0.52, 0.272, -0.02], [0.08, 0.05, 1.7]);
    cx([x * 0.42, 0.3, EIXO_D - 0.03], [0.36, 0.03, 0.09], 0.01, [0, 0, x * -0.06]);
    m.tubo([[x * 0.2, 0.36, EIXO_D], [x * 0.66, Y_ARCO - 0.004, EIXO_D]], 0.016, 7);
    m.tubo([[x * 0.2, 0.36, EIXO_T], [x * 0.66, Y_ARCO - 0.004, EIXO_T]], 0.016, 7);
    cx([x * 0.36, 0.295, EIXO_T - 0.06], [0.36, 0.035, 0.1], 0.012);
  }
  cx([0, 0.33, EIXO_T], [0.3, 0.16, 0.26], 0.04);
  // receptáculo do engate
  cx([0, 0.335, -2.06], [0.066, 0.066, 0.16], 0.006);
  m.tinta(T.vazio, 0.1);
  cx([0, 0.335, -2.1405], [0.05, 0.05, 0.002], 0.0005);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.29, 1.16], [0.42, 0.1, 0.4], 0.04);
  m.tubo([[0.03, 0.29, 1.0], [0.03, 0.285, -1.2]], 0.03, 8);
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.16, 0.262, 0.95], [-0.2, 0.254, 0.3], [-0.2, 0.254, -0.95], [-0.5, 0.31, -1.86], [-0.62, 0.3, -1.98]], 0.022, 8);
  cx([-0.12, 0.33, -1.9], [0.62, 0.13, 0.19], 0.05);
}

/** Pontos da emenda do capô usados pela cabine. */
export const LIMITES = { B_CAPO, Y_VINCO, Z_BICO, atrasDe };
