/** Faróis, grades, lanternas, frisos, maçanetas, espelhos, limpadores, antena e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { braco, caixaDeRoda, presoEm } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { BOCA, contorno, GRADE_BAIXO, GRADE_CIMA, S_LINHAS } from './carroceria';
import { corpo, deFrente, deTras, EIXO_D, EIXO_T, lado, noLado, normalCorpo, parabrisa, S_FIM, S_TAMPA, teto, tf, tt, Y_ARCO, zCauda } from './forma';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Ponto afundado `prof` na chapa, achado pela vista de frente. */
const atrasDe = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deFrente(x, y), prof);
const noCentro = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;

export function construirDetalhes(p: Pecas, completo: boolean) {
  ambos(p, (l) => {
    farol(p, l, completo);
    grades(p.paleta, completo);
    boca(p, completo);
    lanterna(p, l, completo);
    frisos(p.pintura, completo);
    macaneta(p, -0.035, 0.893, completo);
    macaneta(p, -0.945, 0.946, completo);
    const chapa = (z: number, y: number) => noLado(z, Math.max(y, 0.215))[0];
    caixaDeRoda(p.paleta, { eixo: EIXO_D, y0: Y_ARCO, raio: 0.391, xFora: 0.83, xDentro: 0.43, chapa });
    caixaDeRoda(p.paleta, { eixo: EIXO_T, y0: Y_ARCO, raio: 0.391, xFora: 0.83, xDentro: 0.54, chapa });
  });
  emblema(p.paleta, soma(corpo.p(0, tf(0.7)), normalCorpo(0, tf(0.7)), 0.004), normalCorpo(0, tf(0.7)), 0.118, 0.037);
  emblema(p.paleta, corpo.p(S_FIM, tt(0.93)), normalCorpo(S_FIM, tt(0.93)), 0.108, 0.034);
  placas(p);
  luzAlta(p);
  fundoDoCarro(p.paleta, completo);
  limpadores(p.paleta, completo);
  antena(p.paleta);
  puxador(p);
  if (completo) tampaCombustivel(p);
}

/** Recorta um contorno em (s, t) entre duas alturas nominais. */
function aparar(p: readonly P2[], t0: number, t1: number): P2[] {
  const corta = (l: readonly P2[], v: number, acima: boolean) => {
    const r: P2[] = [];
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length]!;
      const da = acima ? a[1] >= v : a[1] <= v;
      const db = acima ? b[1] >= v : b[1] <= v;
      if (da) r.push(a);
      if (da !== db) r.push([misturar(a[0], b[0], (v - a[1]) / (b[1] - a[1])), v]);
    });
    return r;
  };
  return corta(corta(p, t0, true), t1, false).filter((a, i, l) => {
    const b = l[(i + l.length - 1) % l.length]!;
    return Math.hypot(a[0] - b[0], a[1] - b[1]) > 5e-4;
  });
}

// ------------------------------------------------------------ farol

/** Refletor redondo grande: aro cromado largo, concha facetada e capuz da lâmpada. */
function refletor(p: Pecas, x: number, y: number, r: number, prof: number, completo: boolean) {
  const m = p.paleta;
  const [s, t] = deFrente(x, y);
  const n = normalizar(soma(normalCorpo(s, t), [0.05, -0.12, 1], 1.6));
  const b = base(fundo(corpo, s, t, prof), n);
  const k = completo ? 28 : 12;
  p.farol.com(b, () => {
    const aneis = [[1, 0], [0.92, -0.016], [0.76, -0.036], [0.52, -0.05], [0.2, -0.058]].map(([q, z]) => circulo(r * q!, z!, k));
    p.farol.grade(aneis, { fechaJ: true, fora: 'dentro', limiar: 60, uv: (i, j) => [j / 4, i * 0.5] });
  });
  m.com(b, () => {
    m.tinta(T.cromado, 0.95);
    m.grade([circulo(r * 1.2, -0.02, k), circulo(r * 1.17, 0.001, k), circulo(r * 1.09, 0.005, k), circulo(r * 0.99, -0.002, k)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    if (!completo) return;
    m.tinta(T.aco, 0.8);
    m.loft([circulo(r * 0.2, -0.058, 10), circulo(r * 0.22, -0.02, 10), circulo(r * 0.12, -0.012, 10)], 40);
  });
}

function farol(p: Pecas, l: 1 | -1, completo: boolean) {
  const m = p.paleta;
  const { farol: c } = contorno();
  // carcaça: parede preta curta e fundo espelhado
  m.tinta(T.plastico, 0.8);
  m.beirada(corpo, c, [[0.001, 0.003], [0.0045, 0.004], [0.0055, 0.016]], { paraDentro: true, escurecer: false });
  m.tinta(T.liga, 0.9);
  m.beirada(corpo, c, [[0.0055, 0.014], [0.012, 0.034], [0.016, 0.06]], { paraDentro: true, escurecer: false });
  p.farol.painel(corpo, deslocar(c, -0.014), { us: S_LINHAS, vs: [0.66, 0.72, 0.78, 0.84].map(tf), prof: 0.06, uv: (s, t) => [s * 20, t * 20] });
  refletor(p, 0.587, 0.7, 0.062, 0.034, completo);
  // seta: concha âmbar entre o refletor e a beirada de fora, num berço cromado
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const [so, to] = lado(1.637, 0.768);
  const oval = (k: number): P2[] => faixa(0, 1, completo ? 18 : 10).slice(1).map((q) => {
    const [u, v] = [0.034 * k * Math.cos(q * 2 * Math.PI), 0.019 * k * Math.sin(q * 2 * Math.PI)];
    return [so + u * 0.62 - v * 0.78, to + u * -0.78 - v * 0.62];
  });
  seta.painel(corpo, oval(1), { us: S_LINHAS, vs: [], prof: 0.026, uv: uvLente, borda: [[0, 0], [0.002, 0.003], [0.003, 0.012]] });
  m.tinta(T.cromado, 0.8);
  m.beirada(corpo, oval(1.12), [[0.004, 0.034], [0.0015, 0.021], [-0.001, 0.0205], [-0.003, 0.028]], { escurecer: false });
  // régua clara que sobe do refletor até a ponta de cima, e a aba do lado da grade
  const fita = (pts: readonly (readonly number[])[], prof: number, tinta: number) => {
    m.tinta(tinta, 0.95);
    m.painel(corpo, arredondar(pts.map(([x, y]) => [...deFrente(x!, y!), 0.004]), 0, 2), { us: S_LINHAS, vs: [], prof, borda: [[0, 0], [0.0012, 0.0012], [0.0016, 0.03]] });
  };
  fita([[0.594, 0.776], [0.612, 0.768], [0.692, 0.86], [0.686, 0.877]], 0.02, T.calota);
  fita([[0.468, 0.728], [0.503, 0.787], [0.565, 0.814], [0.545, 0.793], [0.515, 0.765]], 0.024, T.liga);
  if (completo) {
    m.tinta(T.vazio, 0.5);
    for (const k of [0.64, 0.73, 0.82]) m.tubo([[0.605, 0.775], [0.613, 0.7705]].map(([x, y]) => atrasDe(misturar(x!, 0.69, k), misturar(y!, 0.868, k), 0.0185)), 0.0014, 4);
  }
  // lente única, rente à chapa
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.09);
  p.vidro.painel(corpo, deslocar(c, -0.0035), { us: S_LINHAS, vs: [0.65, 0.69, 0.73, 0.77, 0.81, 0.85, 0.88].map(tf), prof: 0.0004, borda: [[0, 0], [0.0012, 0.0006], [0.002, 0.004]] });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
}

// ------------------------------------------------------------ grades

/** Barra que acompanha a frente numa altura, com perfil [profundidade, altura]. */
function barra(m: Malha, xs: number[], y: (x: number) => number, perfil: readonly P2[], limiar = 40, ao?: number[]) {
  m.grade(xs.map((x) => perfil.map(([d, h]) => atrasDe(x, y(x) + h, d))), { fora: [0, 0.2, 1], limiar, ao: ao && ((_i, j) => ao[j]!) });
}
const lamina = (salto: number, h: number): P2[] => [[0.034, h * 0.5], [salto + 0.003, h * 0.5], [salto, h * 0.2], [salto, -h * 0.3], [salto + 0.004, -h * 0.5], [0.034, -h * 0.5]];
const SOMBRA_LAMINA = [0.15, 0.7, 1, 0.9, 0.6, 0.15];

/** Beirada de baixo do escudo em cada x. */
const pontaEscudo = (x: number) => 0.517 + 0.04 * (x / 0.325) ** 1.35 + 0.05 * suave((x - 0.31) / 0.03);
/** Duas grades: fenda em cima e escudo embaixo, com trama de lâminas e montantes e moldura cromada. */
function grades(m: Malha, completo: boolean) {
  for (const [c, fundoP] of [[GRADE_CIMA(), 0.045], [GRADE_BAIXO(), 0.045]] as const) {
    m.tinta(T.vazio, 0.15);
    m.beirada(corpo, c, [[0.002, 0.004], [0.004, fundoP]], { paraDentro: true, parado: noCentro, escurecer: false });
    m.painel(corpo, deslocar(c, 0.002, noCentro), { us: S_LINHAS, vs: [0.57, 0.62, 0.76].map(tf), prof: fundoP });
    m.tinta(T.cromado);
    m.beirada(corpo, c, [[-0.0045, 0.0015], [-0.0035, -0.0022], [-0.0005, -0.0032], [0.0025, -0.0018], [0.0035, 0.006]], { paraDentro: true, parado: noCentro, escurecer: false });
  }
  m.tinta(T.plastico, 0.95);
  const ate = (x1: number) => faixa(0, x1, completo ? 5 : 3);
  const yc = completo ? [0.743, 0.761, 0.779] : [0.761];
  for (const y of yc) barra(m, ate(0.398), () => y, lamina(0.009, 0.006), 40, SOMBRA_LAMINA);
  const yb = completo ? [0.532, 0.551, 0.57, 0.589, 0.608, 0.627, 0.646, 0.665] : [0.56, 0.6, 0.64];
  const meia = (y: number) => {
    let x = misturar(0.336, 0.376, (y - 0.571) / 0.107);
    while (x > 0 && pontaEscudo(x) > y - 0.003) x -= 0.004;
    return x;
  };
  for (const y of yb) barra(m, ate(meia(y)), () => y, lamina(0.009, 0.006), 40, SOMBRA_LAMINA);
  if (!completo) return;
  // montantes: desencontrados entre a grade de cima e a de baixo
  const montante = (x: number, y0: number, y1: number) => {
    const w = 0.003;
    m.grade([y0, (y0 + y1) / 2, y1].map((y) => [[x - w, 0.03], [x - w, 0.0115], [x + w, 0.0115], [x + w, 0.03]].map(([a, d]) => atrasDe(Math.max(0, a!), y, d!))), { fora: [0, 0, 1], limiar: 30, ao: (_i, j) => (j % 3 ? 0.9 : 0.25) });
  };
  for (let i = 0; i < 8; i++) montante(0.025 + i * 0.05, 0.727, 0.795);
  for (let i = 0; i < 8; i++) {
    const x = 0.022 + i * 0.047;
    montante(x, x > 0.33 ? misturar(0.575, 0.66, (x - 0.33) / 0.045) : pontaEscudo(x), 0.677);
  }
}

/** Insígnia inventada: cápsula cromada deitada, com três traços inclinados no meio. */
function emblema(m: Malha, c: P3, n: P3, l: number, a: number) {
  const r = m.leve ? 2 : 6;
  const pil = (k: number, z: number): P3[] => retArredondado(l - 2 * k, a - 2 * k, a / 2 - k, r).map(([x, y]) => [x, y, z]);
  m.com(base(c, n), () => {
    m.tinta(T.pretoBrilho);
    m.tampa(pil(0.003, 0.0035), [0, 0, 1]);
    m.tinta(T.cromado);
    m.grade([pil(0, -0.008), pil(0, 0.004), pil(0.0015, 0.0065), pil(0.0045, 0.0065), pil(0.006, 0.003)], { fechaJ: true, fora: [0, 0, 1], limiar: 25 });
    for (const k of [-1, 0, 1]) m.caixa([k * l * 0.17, 0, 0.0045], [l * 0.07, a * 0.72, 0.004], 0.0012, [0, 0, -0.45]);
  });
}

// ------------------------------------------------------------ boca do para-choque

function boca(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const c = BOCA();
  m.tinta(T.plastico, 0.6);
  m.beirada(corpo, c, [[-0.002, 0.004], [0.002, 0.008], [0.005, 0.055]], { paraDentro: true, parado: noCentro });
  m.tinta(T.vazio, 0.12);
  m.painel(corpo, deslocar(c, 0.002, noCentro), { us: S_LINHAS, vs: [], prof: 0.055 });
  // alojamento do farol de neblina: placa preta em trapézio, com quina para o vão do meio
  const bolso = (d: number): P2[] => arredondar([[...deFrente(0.541 + d, 0.442 - d), 0.006], [...deFrente(0.694 - d, 0.448 - d), 0.014], [...deFrente(0.686 - d, 0.3235 + d), 0.018], [...deFrente(0.5 + d, 0.3205 + d), 0.006]], 0, 3);
  m.tinta(T.plastico, 0.9);
  m.painel(corpo, bolso(0), { us: S_LINHAS, vs: [], prof: 0.012, borda: [[0, 0], [0.002, 0.002], [0.003, 0.04]] });
  m.tinta(T.liga, 0.9);
  m.grade([[0.5, 0.324], [0.541, 0.439]].map(([x, y]) => [[-0.0045, 0.016], [-0.004, 0.0085], [0.002, 0.0085], [0.0025, 0.013]].map(([d, q]) => atrasDe(x! + d!, y!, q!))), { fora: [-0.3, 0, 1], limiar: 30 });
  // régua prata que atravessa a boca
  barra(m, faixa(0, 0.517, completo ? 7 : 3), (x) => 0.389 + 0.004 * (x / 0.5) ** 2, [[0.04, 0.0085], [0.017, 0.0085], [0.0135, 0.004], [0.0135, -0.004], [0.017, -0.0085], [0.04, -0.0085]], 40, [0.3, 0.9, 1, 1, 0.8, 0.2]);
  if (completo) {
    m.tinta(T.plastico, 0.6);
    for (const y of [0.35, 0.42]) barra(m, faixa(0, 0.51, 4), () => y, lamina(0.03, 0.008), 40, SOMBRA_LAMINA);
  }
  // farol de neblina
  const [s, t] = deFrente(0.612, 0.385);
  const n = normalizar(soma(normalCorpo(s, t), [0, 0, 1], 1.2));
  const o = fundo(corpo, s, t, 0.011);
  const k = completo ? 20 : 10;
  m.com(base(o, n), () => {
    m.tinta(T.pretoBrilho);
    m.grade([circulo(0.054, -0.008, k), circulo(0.053, 0.003, k), circulo(0.047, 0.006, k), circulo(0.041, 0.003, k), circulo(0.04, -0.004, k)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.cromado, 0.75);
    m.grade([circulo(0.04, -0.004, k), circulo(0.029, -0.02, k), circulo(0.008, -0.027, k)], { fechaJ: true, fora: 'dentro', limiar: 60 });
    if (completo) m.caixa([0, 0, -0.014], [0.013, 0.013, 0.02], 0.004);
  });
  if (!completo) return;
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.14);
  p.vidro.com(base(o, n), () => p.vidro.grade([circulo(0.0405, -0.001, 18), circulo(0.034, 0.003, 18), circulo(0.018, 0.0055, 18), circulo(0.002, 0.006, 18)], { fechaJ: true, fora: [0, 0, 1], limiar: 90 }));
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
}

// ------------------------------------------------------------ traseira

const BORDA_LENTE: P2[] = [[0, 0], [0.0014, 0.0008], [0.0024, 0.0035], [0.0024, 0.008]];

/** Lanterna de três andares em moldura preta: vermelho listrado, faixa clara com ré e seta redondas, vermelho liso. */
function lanterna(p: Pecas, l: 1 | -1, completo: boolean) {
  const m = p.paleta;
  const { lanterna: c } = contorno();
  const todo = [...c.cima, ...c.baixo.slice(1)];
  // as camadas usam as mesmas linhas de malha, senão uma fura a outra no canto redondo
  const us = linhas(S_LINHAS, faixa(todo[0]![0] - 0.5, S_TAMPA, completo ? 20 : 8));
  const vs = [0.77, 0.79, 0.81, 0.8235, 0.8285, 0.845, 0.861, 0.878, 0.8935, 0.8975, 0.92, 0.945, 0.97].map(tt);
  m.tinta(T.pretoBrilho);
  m.painel(corpo, deslocar(todo, -0.0032), { us, vs, prof: -0.0006, borda: BORDA_LENTE });
  // o preto é mais largo do lado da tampa
  const lente = deslocar(todo, -0.0105).map(([s, t]): P2 => [Math.min(s, S_TAMPA - 0.023), t]);
  const Y = [0.7, 0.8235, 0.8285, 0.8935, 0.8975, 1.1].map(tt);
  const o = { us, vs, prof: -0.0034, borda: BORDA_LENTE, uv: uvLente };
  p.freio.painel(corpo, aparar(lente, Y[0]!, Y[1]!), o);
  p.freio.painel(corpo, aparar(lente, Y[4]!, Y[5]!), o);
  const meio = aparar(lente, Y[2]!, Y[3]!);
  m.tinta(T.calota, 1);
  m.painel(corpo, meio, { us, vs, prof: -0.003, borda: BORDA_LENTE });
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const yc = tt(0.861);
  const n = completo ? 24 : 10;
  const disco = (s0: number, r: number): P2[] => faixa(0, 1, n).slice(0, n).map((k) => [s0 + r * Math.cos(k * 2 * Math.PI), yc + r * Math.sin(k * 2 * Math.PI)]);
  const sRe = deTras(0.583, 0.861)[0];
  const sSeta = sRe - 0.071;
  for (const [malha, s0] of [[p.re, sRe], [seta, sSeta]] as const) {
    malha.painel(corpo, disco(s0, 0.029), { us: [], vs: [], prof: -0.005, borda: [[0, 0], [0.0012, 0.0008], [0.0016, 0.003]], uv: uvLente });
    if (!completo) continue;
    m.tinta(T.brancoFosco, 0.9);
    m.beirada(corpo, disco(s0, 0.0305), [[-0.001, -0.0045], [0.001, -0.0055], [0.0025, -0.004]], { escurecer: false });
    m.tinta(malha === p.re ? T.calota : T.vermelhoFosco, 0.8);
    m.painel(corpo, disco(s0, 0.008), { us: [], vs: [], prof: -0.0065 });
  }
  // cinco listras claras no vermelho de cima
  m.tinta(T.brancoFosco, 0.95);
  for (const y of completo ? [0.9105, 0.9255, 0.9405, 0.9555, 0.9705] : [0.917, 0.94, 0.963]) {
    const f = aparar(lente, tt(y - 0.0024), tt(y + 0.0024));
    if (f.length > 2) m.painel(corpo, f, { us, vs: [], prof: -0.0042 });
  }
}

/** Barra e fechadura dentro da concha da tampa. */
function puxador(p: Pecas) {
  const m = p.pintura;
  const q = (x: number, y: number, d: number): P3 => {
    const a = fundo(corpo, S_FIM, tt(y), d);
    return [x, a[1], a[2]];
  };
  m.tinta(0, 0.95);
  m.grade([-0.052, 0.052].map((x) => ([[0.764, 0.011], [0.765, 0.003], [0.778, 0.002], [0.786, 0.004], [0.787, 0.011]] as P2[]).map(([y, d]) => q(x, y, d))), { fora: [0, 0, -1], limiar: 40, ao: (_i, j) => [0.4, 0.9, 1, 0.9, 0.3][j]! });
  p.paleta.tinta(T.vazio, 0.2);
  p.paleta.grade([-0.05, 0.05].map((x) => [q(x, 0.7885, 0.0095), q(x, 0.803, 0.0095)]), { fora: [0, 0, -1] });
  p.paleta.tinta(T.aco, 0.8);
  p.paleta.com(base(q(0, 0.82, 0.0105), normalCorpo(S_FIM, tt(0.82))), () => p.paleta.loft([circulo(0.009, 0, 10), circulo(0.0085, 0.003, 10)], 40));
}

function luzAlta(p: Pecas) {
  const q = (x: number, y: number, d: number): P3 => {
    const a = fundo(corpo, S_FIM, tt(y), d);
    return [x, a[1], a[2] + x * x * 0.25];
  };
  p.freio.grade(
    [-0.075, -0.0375, 0, 0.0375, 0.075].map((x) => [q(x, 1.325, 0), q(x, 1.326, -0.004), q(x, 1.342, -0.004), q(x, 1.343, 0)]),
    { fora: [0, 0, -1], limiar: 80, uv: (i, j) => [i * 1.5, j * 0.3] },
  );
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.004], [0.408, 0.138, 0.007], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  poe([0, 0.406, 2.1105], [0, 0.03, 1]);
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.4, 2.075], [0.3, 0.11, 0.055], 0.008);
  poe([0, 0.512, zCauda(0.512) + 0.0095], [0, 0.04, -1]);
}

/** Bocal do combustível, redondo, só no lado direito, logo antes da lanterna. */
function tampaCombustivel(p: Pecas) {
  const [s, t] = lado(-1.355, 0.968);
  const disco = (r: number): P2[] => faixa(0, 1, 28).slice(0, 28).map((k) => [s + r * Math.cos(k * 2 * Math.PI), t + r * Math.sin(k * 2 * Math.PI)]);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, disco(0.0705), [[0, -0.0003], [0.0035, -0.0003]], {});
  });
  p.pintura.tinta(0);
  p.pintura.com(espelho, () => p.pintura.painel(corpo, disco(0.0675), { us: faixa(s - 0.05, s + 0.05, 4), vs: faixa(t - 0.05, t + 0.05, 4), prof: -0.0011, borda: [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ frisos

/** Frisos da cor do carro: base das portas e os quatro cantos dos para-choques. */
function frisos(m: Malha, completo: boolean) {
  m.tinta(0);
  /** `linha`: centro em (s, y real) e meia altura; as pontas morrem na chapa. */
  const tira = (linha: { s: number; t: (dy: number) => number; h: number }[], alto: number) => {
    const n = linha.length;
    const perfil: P2[] = [[-0.001, -1], [0.55, -0.93], [1, -0.7], [1, 0.62], [0.6, 0.9], [-0.001, 1]];
    m.grade(
      linha.map((q, i) => {
        const k = [0.02, 0.9][Math.min(i, n - 1 - i)] ?? 1;
        return perfil.map(([d, h]) => fundo(corpo, q.s, q.t(h * q.h * misturar(0.9, 1, k)), -alto * d * k));
      }),
      { fora: normalCorpo(linha[n >> 1]!.s, linha[n >> 1]!.t(0)), limiar: 32 },
    );
  };
  const passo = (a: number, b: number, k: number) => {
    const d = Math.sign(b - a);
    return [a, a + 0.004 * d, ...faixa(a + 0.02 * d, b - 0.02 * d, k), b - 0.004 * d, b];
  };
  const v = completo ? 6 : 1;
  const porta = (z0: number, z1: number) => tira(passo(z0, z1, v).map((z) => ({ s: lado(z, 0.578)[0], t: (dy: number) => lado(z, 0.578 + dy)[1], h: 0.022 })), 0.0095);
  porta(0.8, -0.158);
  porta(-0.178, -0.77);
  const frente = passo(deFrente(0.362, 0.47)[0], lado(1.77, 0.505)[0], completo ? 8 : 3);
  tira(frente.map((s, i) => {
    const k = i / (frente.length - 1);
    const y = misturar(0.472, 0.506, k ** 0.8);
    return { s, t: (dy: number) => tf(y + dy), h: misturar(0.0175, 0.0135, k) };
  }), 0.009);
  const tras = passo(lado(-1.665, 0.617)[0], deTras(0.36, 0.617)[0], completo ? 8 : 3);
  tira(tras.map((s) => ({ s, t: (dy: number) => tt(0.6165 + dy), h: 0.0175 })), 0.0095);
}

/** Maçaneta de alça na cor do carro, com a concha dos dedos atrás. */
function macaneta(p: Pecas, z: number, y: number, completo: boolean) {
  const m = p.pintura;
  const b = presoEm(corpo, ...lado(z, y));
  m.com(b, () => {
    if (completo) {
      m.tinta(0, 0.42);
      const anel = (k: number, d: number): P3[] => faixa(0, 1, 22).slice(0, 22).map((q) => [0.062 * k * Math.cos(q * 2 * Math.PI) + 0.004, 0.034 * k * Math.sin(q * 2 * Math.PI) - 0.004, d]);
      m.grade([anel(1.04, 0.0004), anel(1, 0.0014), anel(0.9, 0.001), anel(0.02, 0.0012)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.9, 0.4, 0.25][i]! });
    }
    m.tinta(0, 1);
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, 0.42, completo ? 3 : 1).map(([a, c]) => [x, c * h + 0.001, d + a * e]);
    const todas = [secao(-0.106, 0.012, 0.006, 0.003), secao(-0.102, 0.022, 0.014, 0.007), secao(-0.08, 0.026, 0.018, 0.013), secao(-0.03, 0.026, 0.013, 0.023), secao(0.03, 0.026, 0.013, 0.0235), secao(0.072, 0.026, 0.017, 0.015), secao(0.096, 0.024, 0.016, 0.008), secao(0.102, 0.013, 0.008, 0.003)];
    m.loft(completo ? todas : [todas[0]!, todas[2]!, todas[5]!, todas[7]!], 50);
  });
}

// ------------------------------------------------------------ espelhos externos

/** Concha em gota: metade de cima na cor do carro, base preta, braço que sai do pé do vidro. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho, completo: boolean) {
  const c = pose.centro;
  const pinta = p.pintura;
  const m = p.paleta;
  const L = pose.largura + 0.022;
  const A = pose.altura + 0.022;
  const q = completo ? 4 : 2;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.16 * k, q).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    m.grade([anel(0.9, -0.012), anel(0.915, 0.0045), anel(0.96, 0.007), anel(1.0, 0.003), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(0.95, -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  const inc = pose.normal[0] * l;
  const nz = Math.abs(pose.normal[2]);
  // dz, escala na largura e na altura, desvio para dentro e para baixo
  const secoes = [[0.002, 1.005, 1.005, 0, 0], [0.012, 1.04, 1.04, 0, 0.001], [0.045, 1.02, 1.03, -0.002, 0.003], [0.08, 0.92, 0.92, -0.007, 0.002], [0.108, 0.74, 0.72, -0.014, -0.003], [0.128, 0.5, 0.46, -0.022, -0.009], [0.138, 0.22, 0.2, -0.028, -0.013], [0.14, 0.03, 0.03, -0.03, -0.014]] as const;
  const usadas = completo ? secoes : secoes.filter((_, i) => i % 2 === 0 || i === 7);
  // a emenda das duas metades sobe para fora, como uma asa
  const parte = (de: number, ate: number, n: number) =>
    usadas.map(([dz, kl, ka, dx, dy]) =>
      faixa(de, ate, n).map((g): P3 => {
        const e = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
        const [a, b] = [e(Math.cos(g), 0.52) * (L / 2) * kl, e(Math.sin(g), 0.58) * (A / 2) * ka];
        return [x + a + dx, c[1] + b + dy, c[2] + dz + (b * pose.normal[1] + a * inc) / nz];
      }),
    );
  const [g0, g1] = [-0.12, Math.PI + 0.3];
  pinta.tinta(0);
  pinta.com(espelho, () => pinta.grade(parte(g0, g1, completo ? 14 : 6), { fora: [0, 1, 0.5], limiar: 60 }));
  m.com(espelho, () => {
    m.tinta(T.plastico);
    m.grade(parte(g1, 2 * Math.PI + g0, completo ? 11 : 5), { fora: [0, -1, 0.5], limiar: 60 });
    // braço: sai do triângulo preto do vidro e entra na base da concha
    const pe = noLado(0.63, 1.01);
    const topo: P3 = [x - L * 0.42, c[1] - A * 0.3, c[2] + 0.052];
    m.loft(
      ([[-0.03, 0.15, 0.075], [0.3, 0.13, 0.068], [0.7, 0.1, 0.062], [1.05, 0.085, 0.056]] as const).map(([k, d, e]) => {
        const w = misturar3(pe, topo, k);
        const g = misturar(0.15, 0.7, Math.max(0, k));
        return retArredondado(d, e, 0.022, completo ? 3 : 1).map(([a, b]): P3 => [w[0] - b * Math.sin(g), w[1] + b * Math.cos(g), w[2] + a]);
      }),
      50,
      false,
    );
  });
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.028 * k, m.leve ? 1 : 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.88);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.028, v[2] - 0.016], [0, v[1] - 0.005, v[2] - 0.012]], 0.009, 8);
}

// ------------------------------------------------------------ limpadores e antena

function limpadores(m: Malha, completo: boolean) {
  const sobre = (mapa: Mapa, a: number, v: number): P3 => soma(mapa.p(a, v), normalDe(mapa, a, v), 0.003);
  const k = completo ? 6 : 2;
  for (const [a0, larg] of [[0.88, 0.9], [-0.06, 0.74]] as const) {
    const linha = faixa(0, 1, k).map((q) => sobre(parabrisa, a0 - larg * q * 0.92, 0.012 + 0.03 * q * (1 - q)));
    const ae = a0 - larg;
    const e = parabrisa.p(ae, -0.012);
    braco(m, [e[0], e[1] - 0.004, e[2] + 0.01], linha, normalDe(parabrisa, ae, 0.02));
  }
  const y = (q: number) => misturar(1.066, 1.098, q);
  const linha = faixa(0, 1, k).map((q): P3 => {
    const [s, t] = deTras(misturar(0.04, 0.4, q), y(q));
    return soma(corpo.p(s, t), normalCorpo(s, t), 0.003);
  });
  braco(m, corpo.p(S_FIM, tt(1.066)), linha, normalCorpo(S_FIM, tt(1.066)));
}

/** Antena curta no meio do teto, logo atrás do para-brisa. */
function antena(m: Malha) {
  const b = teto.p(0, 0.075);
  m.tinta(T.plastico);
  m.com(base(b, [0, 1, 0.18]), () => m.loft([[0.032, -0.004, 0.0], [0.028, 0.004, 0.0], [0.016, 0.018, -0.006], [0.007, 0.03, -0.014]].map(([r, z, d]) => circulo(r!, z!, m.leve ? 6 : 12).map(([x, y, q]): P3 => [x * 0.62, y + d!, q])), 60));
  m.tubo([soma(b, [0, 0.02, -0.012]), soma(b, [0, 0.12, -0.13]), soma(b, [0, 0.2, -0.235])], (i) => [0.0042, 0.0032, 0.0026][i]!, 6, { tampa: true });
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha, completo: boolean) {
  const cx = (c: P3, t: P3, r = 0.01, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.215, -0.02], [1.42, 0.03, 1.7]);
  cx([0, 0.28, -1.36], [0.98, 0.03, 0.72]);
  cx([0, 0.235, 1.4], [0.8, 0.03, 1.1]);
  for (const x of [-0.69, 0.69]) cx([x, 0.215, 0], [0.1, 0.03, 1.6], 0.008);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.42, 1.93], [0.8, 0.4, 0.04]);
  for (const x of [-1, 1]) cx([x * 0.52, 0.42, 1.8], [0.38, 0.4, 0.04], 0.01, [0, x * 0.6, 0]);
  cx([0, 0.46, -1.76], [0.96, 0.32, 0.04]);
  // ponteira do escapamento, à esquerda
  m.tinta(T.metalEscapamento, 0.75);
  const boca3 = (r: number, z: number): P3[] => circulo(r, 0, m.leve ? 8 : 16).map(([x, y]) => [0.43 + x * 1.18, 0.262 + y, z]);
  m.grade([boca3(0.026, -1.5), boca3(0.0275, -1.79), boca3(0.034, -1.835), boca3(0.034, -1.872), boca3(0.031, -1.873), boca3(0.03, -1.83)], { fechaJ: true, fora: 'eixo', limiar: 40 });
  m.tinta(T.vazio, 0.05);
  m.tampa(boca3(0.0305, -1.838), [0, 0, -1]);
  if (!completo) return;
  m.tinta(T.vazio, 0.25);
  for (const x of [-0.48, 0.48]) cx([x, 0.196, 0], [0.08, 0.04, 1.5]);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.215, 1.26], [0.66, 0.06, 0.14]);
  cx([0, 0.225, 1.08], [0.38, 0.1, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.47, 0.235, 1.27], [0.36, 0.028, 0.08], 0.01, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.29, 1.27], [x * 0.6, 0.302, 1.2715]], 0.013, 7);
    cx([x * 0.56, 0.26, -1.1], [0.05, 0.06, 0.4], 0.012);
    m.tubo([[x * 0.52, 0.28, -1.29], [x * 0.52, 0.5, -1.29]], 0.028, 8);
  }
  cx([0, 0.27, -1.13], [1.02, 0.07, 0.09], 0.02);
  cx([0.02, 0.23, -0.85], [0.8, 0.1, 0.3], 0.03);
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.2, 1.0], [-0.12, 0.182, 0.6], [-0.12, 0.182, -0.65], [0.2, 0.205, -0.92], [0.28, 0.3, -1.15], [0.3, 0.28, -1.42]], 0.021, 8);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, Math.PI / 2)).setPosition(0.26, 0.285, -1.6), () => {
    m.loft([[0.05, -0.2], [0.076, -0.19], [0.08, -0.17], [0.08, 0.17], [0.076, 0.19], [0.05, 0.2]].map(([r, y]) => faixa(0, 1, 14).slice(0, 14).map((k): P3 => [r! * 0.8 * Math.cos(k * 6.2832), y!, r! * Math.sin(k * 6.2832)])), 40);
  });
}
