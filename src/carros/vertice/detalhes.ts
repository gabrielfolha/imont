/** Faróis, grades, neblina, lanternas, maçanetas, espelhos, limpadores, antena e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { braco, caixaDeRoda, macio, presoEm } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { anel, arco, ARCO_T, atras, contorno, naLateral, NEBLINA, pretoTraseiro, PRETO_T, rebaixoNeblina, S_LINHAS, tampaDeTras, tf, tr, Y_CAPO } from './carroceria';
import { alturaCapo, capo, corpo, deFrente, deTras, EIXO_D, EIXO_T, lado, noLado, normalCorpo, parabrisa, S_FIM, teto, Y_ARCO } from './forma';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Ponto afundado `prof` na chapa, achado pela vista de frente. */
const atrasDe = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deFrente(x, y), prof);

export function construirDetalhes(p: Pecas, completo: boolean) {
  ambos(p, (l) => {
    farol(p, l, completo);
    gradeDeCima(p.paleta);
    boca(p.paleta);
    guelra(p.paleta);
    neblina(p, completo);
    queixo(p.paleta);
    lanterna(p, l);
    choquePreto(p, completo);
    macaneta(p, 0.023, 0.862, 0.075);
    macaneta(p, -0.93, 0.921, 0.09);
    const chapa = (z: number, y: number) => noLado(z, Math.max(y, 0.24))[0];
    caixaDeRoda(p.paleta, { eixo: EIXO_D, y0: Y_ARCO, raio: 0.384, xFora: 0.87, xDentro: 0.46, chapa });
    caixaDeRoda(p.paleta, { eixo: EIXO_T, y0: Y_ARCO, raio: 0.39, xFora: 0.87, xDentro: 0.57, chapa });
  });
  emblema(p.paleta, soma(corpo.p(0, tf(0.706)), [0, 0, 1], 0.016), normalizar([0, 0.25, 1]), 0.094, 0.043);
  emblema(p.paleta, corpo.p(S_FIM, tr(1.012)), normalCorpo(S_FIM, tr(1.012)), 0.072, 0.03);
  luzAlta(p);
  placas(p);
  if (completo) {
    tampaCombustivel(p);
    limpadores(p.paleta);
    esguichos(p.paleta);
  }
  antena(p.paleta);
  fundoDoCarro(p.paleta, completo);
}

// ------------------------------------------------------------ farol

/** Refletor redondo dentro do farol: aro, concha e lâmpada. */
function refletor(p: Pecas, x: number, y: number, r: number, prof: number) {
  const m = p.paleta;
  const [s, t] = deFrente(x, y);
  const n = normalizar(soma(normalCorpo(s, t), [0.05, -0.1, 1], 1.5));
  const c = fundo(corpo, s, t, prof);
  p.farol.com(base(c, n), () => {
    const aneis = [[1, 0], [0.93, -0.012], [0.78, -0.03], [0.45, -0.047]].map(([k, z]) => circulo(r * k!, z!, 16));
    p.farol.grade(aneis, { fechaJ: true, fora: 'dentro', limiar: 60, uv: (i, j) => [j / 4, i * 0.5] });
  });
  m.com(base(c, n), () => {
    m.tinta(T.cromado, 0.9);
    m.grade([circulo(r * 1.1, -0.01, 18), circulo(r * 1.07, 0.002, 18), circulo(r * 0.985, -0.002, 18)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.aco, 0.8);
    m.loft([circulo(r * 0.24, -0.05, 7), circulo(r * 0.24, -0.02, 7), circulo(r * 0.12, -0.013, 7)], 40);
  });
}

function farol(p: Pecas, l: 1 | -1, completo: boolean) {
  const m = p.paleta;
  const { farol: c } = contorno();
  const vs = [0.7, 0.75, 0.8].map(tf);
  // friso preto, moldura prateada larga, parede escura e fundo espelhado
  m.tinta(T.plastico, 0.8);
  if (completo) m.beirada(corpo, c, [[0.001, 0.003], [0.0045, 0.009]], { paraDentro: true, escurecer: false });
  m.tinta(T.liga, 1);
  m.beirada(corpo, c, completo ? [[0.0045, 0.0085], [0.0125, 0.0165], [0.0145, 0.024]] : [[0.001, 0.004], [0.014, 0.026]], { paraDentro: true, escurecer: false });
  m.tinta(T.ligaSombra, 0.7);
  if (completo) m.beirada(corpo, c, [[0.0145, 0.0235], [0.0165, 0.052]], { paraDentro: true, escurecer: false });
  p.farol.painel(corpo, deslocar(c, -0.0155), { us: S_LINHAS, vs: completo ? vs : [], prof: completo ? 0.05 : 0.025, uv: (s, t) => [s * 9, t * 9] });
  if (completo) {
    refletor(p, 0.668, 0.7665, 0.046, 0.026);
    refletor(p, 0.556, 0.739, 0.043, 0.026);
    // lâmina clara que varre do canto de dentro até a ponta e separa os refletores da seta
    const varre = [[0.4585, 0.722, 0.004], [0.49, 0.709, 0.007], [0.54, 0.703, 0.0095], [0.6, 0.7085, 0.0095], [0.66, 0.722, 0.007], [0.72, 0.741, 0.004], [0.757, 0.763, 0.001]] as const;
    m.tinta(T.calota, 1);
    m.grade(varre.map(([x, y, h]) => [[y - h - 0.004, 0.034], [y - h, 0.0195], [y + 0.0005, 0.0165], [y + 0.0045, 0.02], [y + 0.007, 0.05]].map(([b, d]) => atrasDe(x, b!, d!))), { fora: [0, 0, 1], limiar: 35 });
  }
  // seta no canto de dentro, atrás da mesma lente
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const canto = arredondar([[0.4685, 0.693], [0.4775, 0.6785], [0.5, 0.671], [0.54, 0.675], [0.606, 0.6895], [0.61, 0.6975], [0.545, 0.691], [0.497, 0.6965], [0.4695, 0.7085]].map(([x, y]) => [...deFrente(x!, y!), 0.005]), 0, m.leve ? 1 : 2);
  seta.painel(corpo, canto, { us: S_LINHAS, vs: [], prof: 0.016, uv: uvLente, borda: m.leve ? null : [[0, 0], [0.002, 0.004], [0.003, 0.03]] });
  // lente única, rente à chapa
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.1);
  p.vidro.painel(corpo, deslocar(c, -0.0035), { us: S_LINHAS, vs: [0.68, 0.72, 0.76, 0.8].map(tf), prof: 0.0004, borda: m.leve ? null : [[0, 0], [0.002, 0.004]] });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
}

// ------------------------------------------------------------ grades

/** Barra que acompanha a frente numa altura, com perfil [profundidade, altura]. */
function barra(m: Malha, xs: number[], y: (x: number) => number, perfil: readonly P2[], limiar = 40, ao?: number[]) {
  // de longe basta a face da frente
  if (m.leve) [xs, perfil, ao] = [[xs[0]!, xs[xs.length >> 1]!, xs[xs.length - 1]!], [perfil[2]!, perfil[3]!], undefined];
  m.grade(xs.map((x) => perfil.map(([d, h]) => atrasDe(x, y(x) + h, d))), { fora: [0, 0.2, 1], limiar, ao: ao && ((_i, j) => ao[j]!) });
}
const lamina = (salto: number, h: number): P2[] => [[0.034, h * 0.5], [salto + 0.004, h * 0.5], [salto, h * 0.2], [salto, -h * 0.3], [salto + 0.005, -h * 0.5], [0.034, -h * 0.5]];
const SOMBRA_LAMINA = [0.15, 0.7, 1, 0.9, 0.6, 0.15];
const centro = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;

/** Caixa escura atrás de um vão da frente. */
function caixa(m: Malha, borda: P2[], prof: number) {
  if (m.leve) prof *= 0.45;
  m.tinta(T.plastico, 0.55);
  m.beirada(corpo, borda, m.leve ? [[-0.002, 0.003], [0.004, prof]] : [[-0.002, 0.003], [0.0015, 0.008], [0.005, prof]], { paraDentro: true, parado: centro });
  m.tinta(T.vazio, 0.12);
  m.painel(corpo, deslocar(borda, 0.002, centro), { us: S_LINHAS, vs: [], prof });
}

function gradeDeCima(m: Malha) {
  const b = contorno().boca.cima.slice(1);
  caixa(m, [[0, tf(Y_CAPO)], ...[0.12, 0.24].map((x) => deFrente(x, Y_CAPO)), ...b], 0.04);
  m.tinta(T.plastico, 0.85);
  const fim = (y: number) => misturar(0.334, 0.358, (y - 0.666) / 0.086);
  for (const y of [0.68, 0.73]) barra(m, [0, 0.1, 0.2, 0.3, fim(y)], () => y, lamina(0.014, 0.009), 40, SOMBRA_LAMINA);
  // uma barra cromada de cada lado do emblema
  m.tinta(T.cromado);
  m.grade(
    [0.07, 0.12, 0.18, 0.24, 0.3, 0.335, 0.344, 0.3465].map((x, i) => {
      const k = [1, 1, 1, 1, 0.97, 0.9, 0.7, 0.02][i]!;
      return ([[0.012, 0.0125], [0.0, 0.0115], [-0.005, 0.006], [-0.0055, -0.005], [-0.0005, -0.0115], [0.012, -0.0125]] as P2[]).map(([d, h]) => atrasDe(x, 0.7035 + h * k, d));
    }),
    { fora: [0, 0, 1], limiar: 28 },
  );
}

/** Boca central em trapézio, com três barras, e a fresta com dentes embaixo. */
function boca(m: Malha) {
  const { meio, baixo } = contorno().boca;
  caixa(m, meio, 0.055);
  caixa(m, baixo, 0.035);
  m.tinta(T.plastico, 0.95);
  const fim = (y: number) => misturar(0.27, 0.334, (y - 0.327) / 0.282) - 0.002;
  for (const y of m.leve ? [0.36, 0.405, 0.45, 0.495, 0.54, 0.585] : [0.351, 0.381, 0.411, 0.441, 0.471, 0.501, 0.531, 0.561, 0.59]) barra(m, linhas(faixa(0, 0.25, 2), [fim(y)]), () => y, lamina(0.011, 0.011), 40, SOMBRA_LAMINA);
  if (!m.leve) for (const x of [0.087, 0.2]) m.grade([0.33, 0.4, 0.42].map((y) => [[x + 0.004, 0.04], [x + 0.003, 0.009], [x - 0.003, 0.009], [x - 0.004, 0.04]].map(([a, d]) => atrasDe(a!, y, d!))), { fora: [0, 0, 1], limiar: 30 });
  if (!m.leve) for (const x of [0, 0.045, 0.09, 0.135, 0.18, 0.225]) m.grade([0.278, 0.298].map((y) => [[x + 0.0035, 0.03], [x + 0.003, 0.005], [x - 0.003, 0.005], [x - 0.0035, 0.03]].map(([a, d]) => fundo(corpo, a! < 0 ? -deFrente(-a!, y)[0] : deFrente(a!, y)[0], tf(y), d!))), { fora: [0, 0, 1], limiar: 30 });
}

/** Guelra lateral: triângulo com cinco lâminas deitadas. */
function guelra(m: Malha) {
  const c = contorno().boca.guelra;
  caixa(m, c, 0.045);
  m.tinta(T.plastico, 0.9);
  const dentro = (y: number) => misturar(0.323, 0.378, (y - 0.327) / 0.245) + 0.001;
  const fora = (y: number) => (y > 0.531 ? misturar(0.443, 0.396, (y - 0.531) / 0.045) : y > 0.46 ? misturar(0.4935, 0.443, (y - 0.46) / 0.071) : y > 0.39 ? misturar(0.5315, 0.4935, (y - 0.39) / 0.07) : misturar(0.553, 0.5315, (y - 0.3365) / 0.0535)) - 0.002;
  for (const y of [0.362, 0.397, 0.432, 0.467, 0.502, 0.537]) barra(m, faixa(dentro(y), fora(y), m.leve ? 1 : 3), () => y, lamina(0.007, 0.013), 40, SOMBRA_LAMINA);
}

/** Farol de neblina redondo, no fundo do rebaixo. */
function neblina(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const [s, t] = deFrente(NEBLINA.x, NEBLINA.y);
  const n = normalizar(soma(normalCorpo(s, t), [0, 0, 1], 0.9));
  const c = fundo(corpo, s, t, 0.017);
  const oval = rebaixoNeblina();
  if (!completo) {
    p.pintura.tinta(0, 0.32);
    p.pintura.painel(corpo, oval, { us: [], vs: [], prof: 0.004, borda: null });
    p.pintura.tinta(0, 1);
    m.com(base(fundo(corpo, s, t, 0.001), n), () => {
      m.tinta(T.cromado);
      m.grade([circulo(NEBLINA.r, 0, 10), circulo(NEBLINA.r * 0.8, 0.004, 10)], { fechaJ: true, fora: [0, 0, 1], limiar: 60 });
      m.tinta(T.liga);
      m.tampa(circulo(NEBLINA.r * 0.8, 0.003, 10), [0, 0, 1]);
    });
    return;
  }
  // concha na cor do carro, da borda do furo até o aro
  const R = NEBLINA.r;
  p.pintura.tinta(0, 0.8);
  const volta = oval.map((q) => fundo(corpo, q[0], q[1], 0.0005));
  const m4 = base(c, n);
  const aro = oval.map((_, i): P3 => {
    const a = (i / oval.length) * 2 * Math.PI;
    // o ângulo cresce para trás do carro, que na base fica para +X local
    return [R * 1.02 * Math.cos(a), R * 1.02 * Math.sin(a), 0.002];
  });
  const e = m4.elements;
  const mundo = ([x, y, z]: P3): P3 => [e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!];
  const dentro = aro.map(mundo);
  p.pintura.grade([volta, volta.map((q, i) => soma(misturar3(q, dentro[i]!, 0.35), n, -0.004)), volta.map((q, i) => soma(misturar3(q, dentro[i]!, 0.8), n, -0.004)), dentro], { fechaJ: true, fora: [0.2, 0, 1], limiar: 70, ao: (i) => [1, 0.8, 0.6, 0.35][i]! });
  p.pintura.tinta(0, 1);
  m.com(m4, () => {
    m.tinta(T.cromado);
    m.grade([circulo(R * 1.03, -0.006, 22), circulo(R * 1.02, 0.005, 22), circulo(R * 0.95, 0.0085, 22), circulo(R * 0.86, 0.004, 22), circulo(R * 0.83, -0.004, 22)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.liga, 0.6);
    m.grade([circulo(R * 0.83, -0.004, 16), circulo(R * 0.6, -0.022, 16), circulo(R * 0.2, -0.03, 16), circulo(0.0005, -0.03, 16)], { fechaJ: true, fora: 'dentro', limiar: 60 });
    m.caixa([0, 0, -0.014], [0.014, 0.014, 0.02], 0.004);
  });
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.14);
  p.vidro.com(m4, () => p.vidro.grade([circulo(R * 0.85, 0, 18), circulo(R * 0.6, 0.005, 18), circulo(R * 0.02, 0.0075, 18)], { fechaJ: true, fora: [0, 0, 1], limiar: 90 }));
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
}

/** Lábio preto embaixo do para-choque da frente. */
function queixo(m: Malha) {
  m.tinta(T.plastico, 0.9);
  const ss = linhas(S_LINHAS.filter((s, i) => s < lado(1.76, 0.25)[0] && !(m.leve && i % 2)), [lado(1.745, 0.25)[0], lado(1.692, 0.25)[0]]);
  const y1 = (s: number) => misturar(0.249, 0.253, s / 1);
  m.grade(
    ss.map((s) => {
      const perfil: [number, number][] = [[y1(s) + 0.004, 0.02], [y1(s) - 0.001, -0.001], [y1(s) - 0.012, -0.007], [0.205, -0.011], [0.176, -0.008], [0.166, 0.004], [0.17, 0.05]];
      return (m.leve ? [perfil[1]!, perfil[3]!, perfil[5]!] : perfil).map(([y, d]) => fundo(corpo, s, tf(y), d));
    }),
    { fora: [0, -0.3, 1], limiar: 45, ao: m.leve ? undefined : (_i, j) => [0.2, 0.6, 1, 0.95, 0.8, 0.4, 0.2][j]! },
  );
}

/** Insígnia inventada: losango largo de seis lados com um V no meio. */
function emblema(m: Malha, c: P3, n: P3, lx: number, ly: number) {
  const forma = (k: number, z: number): P3[] => arredondar(([[1, 0], [0.62, 1], [-0.62, 1], [-1, 0], [-0.62, -1], [0.62, -1]] as P2[]).map(([x, y]) => [x * (lx - k), y * (ly - k), 0.012]), 0, m.leve ? 1 : 2).map(([x, y]) => [x, y, z]);
  m.com(base(c, n), () => {
    m.tinta(T.pretoBrilho);
    m.tampa(forma(0.004, 0.003), [0, 0, 1]);
    m.tinta(T.cromado);
    if (m.leve) return m.grade([forma(0, 0), forma(0.001, 0.006), forma(0.008, 0.004)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    m.grade([forma(0, -0.012), forma(0, 0.004), forma(0.0025, 0.0065), forma(0.0055, 0.0065), forma(0.008, 0.002)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    for (const l of [-1, 1]) m.caixa([l * ly * 0.36, 0, 0.0045], [ly * 0.26, ly * 1.28, 0.005], 0, [0, 0, -l * 0.5]);
  });
}

// ------------------------------------------------------------ traseira

const BORDA_LENTE: P2[] = [[0, 0], [0.0014, 0.0008], [0.0026, 0.012]];

function lanterna(p: Pecas, l: 1 | -1) {
  const { lanterna: c } = contorno();
  const { leve } = p.freio;
  const vs = (leve ? [0.98] : [0.92, 0.95, 0.98, 1.01, 1.035]).map(tr);
  const r = (pts: P2[]) => arredondar(pts.map((q) => [...q, 0.008]), 0, leve ? 1 : 2);
  // bloco claro que atravessa a emenda: seta no para-lama, ré na tampa
  const seta = r([...atras([[0.6165, 0.9665], [0.6245, 1.0265], [0.68, 1.032]]), ...naLateral([[-1.93, 1.035], [-1.8, 1.0325]]), ...naLateral([[-1.835, 0.985], [-1.875, 0.9665]]), ...atras([[0.7, 0.9655]])]);
  const re = r([...atras([[0.604, 0.9665], [0.613, 1.021], [0.555, 1.012], [0.487, 0.9905], [0.505, 0.969]])]);
  const opcoes = { us: S_LINHAS, vs, prof: -0.0015, borda: leve ? null : BORDA_LENTE, uv: uvLente };
  // fundo preto da emenda entre as duas metades
  p.paleta.tinta(T.vazio, 0.1);
  p.paleta.painel(corpo, atras([[0.655, 1.04], [0.61, 1.035], [0.555, 0.895], [0.605, 0.895]]), { us: [], vs, prof: 0.008 });
  p.freio.painel(corpo, deslocar(c.fora, -0.0028), { ...opcoes, furos: [seta] });
  p.freio.painel(corpo, deslocar(c.tampa, -0.0028), { ...opcoes, furos: [re] });
  (l === 1 ? p.setaEsquerda : p.setaDireita).painel(corpo, deslocar(seta, -0.0008), { ...opcoes, prof: -0.0022 });
  p.re.painel(corpo, deslocar(re, -0.0008), { ...opcoes, prof: -0.0022 });
}

/** Parte de baixo do para-choque: plástico preto, faixa com trama em losango e refletores. */
function choquePreto(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const topo = pretoTraseiro();
  const n = topo.length;
  const us = S_LINHAS.filter((s) => s > topo[n - 1]![0] - 0.02);
  const baixo = [arco(ARCO_T, 186, 186, 1)[0]!, ...naLateral([[-1.78, 0.268], [-1.88, 0.285], [-1.98, 0.305]]), ...atras([[0.72, 0.32], [0.6, 0.325], [0.4, 0.33], [0.2, 0.33]]), [S_FIM, tr(0.33)] as P2];
  m.tinta(T.plastico, 0.9);
  const c = [...topo, ...arco(ARCO_T, PRETO_T, 186, 3).slice(1), ...baixo.slice(1)];
  const meio = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;
  m.painel(corpo, deslocar(c, -0.0025, meio), { us, vs: [0.36, 0.42, 0.44, 0.47].map(tr), prof: -0.001, borda: [[0, 0], [0.0015, 0.001], [0.002, 0.012]], parado: meio });
  // volta de baixo para dentro
  m.tinta(T.plastico, 0.5);
  m.grade([baixo.map((q) => fundo(corpo, ...q, 0)), baixo.map((q) => soma(fundo(corpo, ...q, 0.02), [0, -0.004, 0])), baixo.map((q) => soma(fundo(corpo, ...q, 0.12), [0, 0.012, 0]))], { fora: [0, -1, 0], limiar: 60 });
  // anel do arco na parte preta
  m.tinta(T.plastico, 0.9);
  anel(m, { ...ARCO_T, de: PRETO_T, ate: 186, n: 4 });
  // refletor na ponta da faixa
  const R = (k: number): P2[] => deslocar(arredondar(atras([[0.628, 0.46], [0.632, 0.4985], [0.742, 0.491], [0.768, 0.466], [0.757, 0.459]]).map((q) => [...q, 0.006]), 0, 2), k);
  m.tinta(T.vazio, 0.3);
  m.painel(corpo, R(0.004), { us, vs: [], prof: -0.0016 });
  m.tinta(T.pecaVermelha);
  m.painel(corpo, R(0), { us, vs: [], prof: -0.0032, borda: [[0, 0], [0.001, 0.0006], [0.0015, 0.003]] });
  if (!completo) return;
  // trama: fios cruzados num rebaixo escuro
  const x1 = 0.605;
  const s1 = deTras(x1, 0.48)[0];
  m.tinta(T.vazio, 0.2);
  m.painel(corpo, [[S_FIM, tr(0.4565)], [s1, tr(0.4565)], [s1 - 0.004, tr(0.5015)], [S_FIM, tr(0.5015)]], { us, vs: [], prof: -0.0013 });
  m.tinta(T.plasticoGasto, 0.95);
  const passo = 0.039;
  const [y0, y1] = [0.4575, 0.5005];
  const fio = (a: P2, b: P2) => {
    const w = 0.0021;
    m.grade([a, b].map(([s, y]) => [[-w, -0.0014], [0, -0.0034], [w, -0.0014]].map(([dy, d]) => fundo(corpo, s, tr(y + dy!), d!))), { fora: [0, 0, -1], limiar: 30 });
  };
  for (let s = S_FIM - passo * 0; s > s1 + 0.001; s -= passo) {
    const a = Math.max(s1, s - passo);
    const ym = (y0 + y1) / 2;
    const k = (s - a) / passo;
    fio([s, ym], [a, misturar(ym, y1, k)]);
    fio([s, ym], [a, misturar(ym, y0, k)]);
    fio([s, y0], [a, misturar(y0, ym, k)]);
    fio([s, y1], [a, misturar(y1, ym, k)]);
  }
}

/** Terceira luz de freio, em trapézio fino logo abaixo da aba. */
function luzAlta(p: Pecas) {
  const meia = atras([[0.164, 1.0735], [0.176, 1.0805], [0.17, 1.0895]]);
  const c: P2[] = [[S_FIM, tr(1.0705)], ...atras([[0.1, 1.071]]), ...meia, ...atras([[0.1, 1.0915]]), [S_FIM, tr(1.0915)]];
  const inteiro = [...c.slice(1, -1), ...c.slice(1, -1).reverse().map(([s, t]): P2 => [2 * S_FIM - s, t])];
  p.paleta.tinta(T.vazio, 0.2);
  p.paleta.painel(corpo, deslocar(inteiro, 0.003), { us: [S_FIM - 0.1, S_FIM, S_FIM + 0.1], vs: [], prof: -0.0008 });
  p.freio.painel(corpo, inteiro, { us: [S_FIM - 0.1, S_FIM, S_FIM + 0.1], vs: [], prof: -0.0022, uv: uvLente, borda: [[0, 0], [0.001, 0.0006], [0.0014, 0.003]] });
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.004], [0.408, 0.138, 0.007], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  const f = corpo.p(0, tf(0.492));
  poe([0, 0.492, f[2] + 0.004], [0, 0.03, 1]);
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.492, f[2] - 0.028], [0.36, 0.12, 0.05], 0.008);
  const t = tampaDeTras.p(S_FIM, tr(0.872));
  poe([0, t[1], t[2] - 0.007], normalizar([0, 0.02, -1]));
  // régua com as luzes da placa, no alto do nicho
  m.tinta(T.plastico, 0.7);
  const q = tampaDeTras.p(S_FIM, tr(0.957));
  m.caixa([0, 0.9545, q[2] + 0.002], [0.44, 0.014, 0.018], 0.004);
}

/** Bocal do combustível: só no lado direito. */
function tampaCombustivel(p: Pecas) {
  const [s, t] = lado(-1.5, 0.872);
  const disco = (r: number): P2[] => faixa(0, 1, 28).slice(0, 28).map((k) => [s + r * Math.cos(k * 2 * Math.PI), t + r * Math.sin(k * 2 * Math.PI)]);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, disco(0.0805), [[0, -0.0003], [0.0035, -0.0003]], {});
  });
  p.pintura.tinta(0);
  p.pintura.com(espelho, () => p.pintura.painel(corpo, disco(0.0775), { us: [s - 0.045, s, s + 0.045], vs: [t - 0.045, t, t + 0.045], prof: -0.0011, borda: [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ lateral

/** Maçaneta de alça na cor do carro, com a concha dos dedos atrás; `giro` acompanha o vinco que sobe. */
function macaneta(p: Pecas, z: number, y: number, giro: number) {
  const m = p.pintura;
  const [s, t] = lado(z, y);
  const b = presoEm(corpo, s, t).multiply(new Matrix4().makeRotationZ(-giro));
  m.com(b, () => {
    if (m.leve) return m.caixa([0, 0, 0.014], [0.21, 0.028, 0.02], 0);
    // concha: afunda só na sombra, a chapa da porta continua inteira por trás
    m.tinta(0, 0.42);
    const anel = (k: number, d: number): P3[] => faixa(0, 1, 16).slice(0, 16).map((q) => [0.062 * k * Math.cos(q * 2 * Math.PI) + 0.004, 0.04 * k * Math.sin(q * 2 * Math.PI) - 0.002, d]);
    m.grade([anel(1.04, 0.0002), anel(1, 0.0014), anel(0.9, 0.001), anel(0.02, 0.0008)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.9, 0.4, 0.22][i]! });
    // alça
    m.tinta(0, 1);
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, 0.42, 2).map(([a, c]) => [x, c * h + 0.001, d + a * e]);
    m.loft(
      [secao(-0.118, 0.012, 0.006, 0.003), secao(-0.114, 0.025, 0.014, 0.007), secao(-0.09, 0.03, 0.018, 0.012), secao(-0.03, 0.03, 0.013, 0.022), secao(0.03, 0.03, 0.013, 0.0225), secao(0.078, 0.03, 0.017, 0.015), secao(0.106, 0.027, 0.016, 0.008), secao(0.112, 0.014, 0.008, 0.003)],
      50,
    );
  });
}

// ------------------------------------------------------------ espelhos

/** Concha na cor do carro com pé preto na ponta da janela e tira da seta embaixo. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const completo = !p.pintura.leve;
  const c = pose.centro;
  const pinta = p.pintura;
  const m = p.paleta;
  const L = pose.largura + 0.022;
  const A = pose.altura + 0.022;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.14 * k, completo ? 4 : 2).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    if (completo) m.grade([anel(0.9, -0.012), anel(0.915, 0.0045), anel(0.96, 0.007), anel(1.0, 0.003), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(0.95, -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  const inc = pose.normal[0] * l;
  const nz = Math.abs(pose.normal[2]);
  // seções da concha: distância à frente do vidro, largura, altura e desvios
  const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number): P3[] =>
    retArredondado(L * kl, A * ka, r, pinta.leve ? 2 : 3).map(([a, b]) => [x - a + dx, c[1] + b + dy, c[2] + dz + (b * pose.normal[1] - a * inc) / nz]);
  const todas = [secao(0.003, 1.005, 1.005, 0, 0, 0.058), secao(0.012, 1.03, 1.03, 0, 0, 0.06), secao(0.045, 1.0, 1.0, -0.003, 0.0, 0.062), secao(0.082, 0.89, 0.86, -0.009, -0.003, 0.055), secao(0.112, 0.7, 0.63, -0.018, -0.008, 0.041), secao(0.132, 0.44, 0.37, -0.028, -0.013, 0.024), secao(0.1405, 0.16, 0.13, -0.034, -0.016, 0.008), secao(0.142, 0.02, 0.02, -0.035, -0.0165, 0.001)];
  const secoes = pinta.leve ? [0, 2, 4, 6].map((i) => todas[i]!) : todas;
  pinta.tinta(0);
  pinta.com(espelho, () => pinta.loft(secoes, 60));
  // tira da seta: corre a borda de baixo da concha, por fora
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const v = secoes[0]!.length;
  const deBaixo = Array.from({ length: v }, (_, i) => i).filter((i) => secoes[2]![i]![1] < c[1] - A * 0.24 && secoes[2]![i]![0] > x - L * 0.3).sort((a, b) => secoes[2]![a]![0] - secoes[2]![b]![0]);
  if (completo) seta.com(espelho, () => {
    const faz = (k: number, h: number) =>
      deBaixo.map((i): P3 => {
        const q = misturar3(secoes[2]![i]!, secoes[3]![i]!, k);
        return [q[0] + 0.0012, q[1] + h - 0.0012, q[2] + 0.001];
      });
    if (deBaixo.length > 1) seta.grade([faz(-0.2, 0), faz(0.4, 0.0005), faz(0.95, 0)], { fora: [0.5, -0.6, 1], limiar: 60, uv: (i, j) => [i * 0.4, j * 0.4] });
  });
  // pé: nasce no triângulo preto na ponta da janela
  m.tinta(T.plastico);
  m.com(espelho, () => {
    const pe = noLado(0.86, 0.955);
    // sapata que assenta o pé no triângulo
    if (completo) m.painel(corpo, arredondar([[0.985, 0.914, 0.008], [0.834, 0.928, 0.006], [0.834, 0.998, 0.006], [0.872, 1.0, 0.02], [0.955, 0.958, 0.02]].map(([z, y, q]) => [...lado(z!, y!), q!]), 0, 1), { us: [], vs: [], prof: -0.004, borda: [[0, 0], [0.002, 0.0015], [0.0025, 0.006]] });
    const topo: P3 = [x - L * 0.36, c[1] - A * 0.3, c[2] + 0.06];
    m.loft(
      ([[-0.15, 0.13, 0.062], [0.25, 0.115, 0.055], [0.6, 0.095, 0.05], [1, 0.08, 0.05]] as const).filter((_, i) => completo || i === 0 || i === 3).map(([k, d, e]) => {
        const q = misturar3(pe, topo, k);
        const g = misturar(0.5, 1.2, Math.max(0, k));
        return retArredondado(d, e, 0.02, completo ? 3 : 1).map(([a, b]): P3 => [q[0] - b * Math.sin(g), q[1] + b * Math.cos(g) - 0.01 * (1 - k), q[2] + a]);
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
  if (m.leve) return m.com(base(pose.centro, pose.normal), () => m.caixa([0, 0, -0.012], [L, A, 0.02], 0));
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.028 * k, 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.86);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.03, v[2] - 0.016], [0, v[1] - 0.005, v[2] - 0.012]], 0.009, 8);
}

// ------------------------------------------------------------ limpadores, esguichos e antena

function limpadores(m: Malha) {
  const sobre = (mapa: Mapa, a: number, v: number): P3 => soma(mapa.p(a, v), normalDe(mapa, a, v), 0.003);
  // braços que abrem do meio para os lados
  for (const [ae, larg] of [[0.06, 0.86], [-0.9, 0.78]] as const) {
    const linha = faixa(0, 1, 6).map((k) => sobre(parabrisa, ae + larg * (0.06 + k * 0.92), 0.018 + 0.016 * k));
    const e = parabrisa.p(ae, 0.012);
    braco(m, [e[0], e[1] - 0.002, e[2] + 0.004], linha, normalDe(parabrisa, ae, 0.02));
  }
}

function esguichos(m: Malha) {
  m.tinta(T.plastico);
  for (const x of [-0.215, 0.215]) {
    const y = alturaCapo(Math.abs(x), 1.425);
    m.com(base([x, y, 1.425], normalDe(capo, x, 1.425)), () => m.loft([[0.013, 0], [0.012, 0.004], [0.006, 0.0075]].map(([r, z]) => circulo(r!, z!, 10).map(([a, b, q]): P3 => [a * 0.75, b * 1.35, q])), 50));
  }
}

function antena(m: Malha) {
  const b = teto.p(0, 0.945);
  m.tinta(T.plastico);
  if (m.leve) return m.tubo([b, soma(b, [0, 0.2, -0.19])], 0.004, 3);
  m.com(base(b, [0, 1, -0.12]), () => m.loft([[0.036, -0.004, 0.0], [0.031, 0.004, 0.0], [0.019, 0.017, -0.006], [0.008, 0.028, -0.014]].map(([r, z, d]) => circulo(r!, z!, 12).map(([x, y, q]): P3 => [x * 0.6, y + d!, q])), 60));
  m.tubo([soma(b, [0, 0.018, -0.01]), soma(b, [0, 0.11, -0.1]), soma(b, [0, 0.2, -0.19])], (i) => [0.0042, 0.0034, 0.003][i]!, 6, { tampa: true });
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha, completo: boolean) {
  const cx = (c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.215, -0.02], [1.5, 0.03, 1.8]);
  cx([0, 0.305, -1.5], [1.0, 0.03, 0.88]);
  cx([0, 0.225, 1.5], [0.86, 0.03, 1.16]);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.42, 2.04], [0.8, 0.42, 0.04]);
  for (const x of [-1, 1]) cx([x * 0.56, 0.42, 1.9], [0.4, 0.42, 0.04], 0, [0, x * 0.72, 0]);
  cx([0, 0.5, -2.1], [0.96, 0.4, 0.04]);
  if (!completo) return;
  m.tinta(T.vazio, 0.25);
  for (const x of [-0.5, 0.5]) cx([x, 0.195, 0], [0.08, 0.04, 1.6]);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.21, 1.32], [0.7, 0.06, 0.14]);
  cx([0, 0.225, 1.14], [0.4, 0.1, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.5, 0.232, 1.31], [0.4, 0.028, 0.08], 0, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.31, 1.31], [x * 0.64, 0.323, 1.32]], 0.014, 7);
    cx([x * 0.6, 0.265, -1.15], [0.05, 0.06, 0.4], 0.012);
    m.tubo([[x * 0.54, 0.285, -1.34], [x * 0.54, 0.5, -1.34]], 0.028, 8);
  }
  cx([0, 0.27, -1.2], [1.1, 0.07, 0.09], 0.02);
  cx([0.02, 0.225, -0.9], [0.86, 0.1, 0.3], 0.03);
  // escapamento: cano, silencioso atravessado e ponteira curta virada para baixo, à direita
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.2, 1.05], [-0.14, 0.176, 0.6], [-0.14, 0.176, -0.7], [-0.3, 0.21, -0.96], [-0.34, 0.31, -1.2], [-0.36, 0.29, -1.6]], 0.021, 8);
  m.tinta(T.metalEscapamento, 0.28);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, Math.PI / 2)).setPosition(-0.2, 0.325, -1.9), () => {
    m.loft([[0.05, -0.2], [0.07, -0.19], [0.072, 0.19], [0.05, 0.2]].map(([r, y]) => faixa(0, 1, 14).slice(0, 14).map((k): P3 => [r! * 0.8 * Math.cos(k * 6.2832), y!, r! * Math.sin(k * 6.2832)])), 40);
  });
  m.tubo([[-0.39, 0.32, -1.9], [-0.47, 0.303, -2.02], [-0.505, 0.27, -2.11]], 0.021, 9, { tampa: true });
}

/** Usado para fechar vãos com cantos macios em outras peças. */
export { macio };
