/** Cabine: painel escuro com friso prata, dois relógios, central com tela, câmbio manual e banco de couro costurado. */
import { Euler, Matrix4 } from 'three';
import { almofada } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { macio, presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import { trasCabine, VIDRO_TRAS } from './cacamba';
import { contorno, ralo } from './carroceria';
import { baseVidro, calha, corpo, lado, noLado, parabrisa, sobreTeto, teto, Z_FIM_CALHA } from './forma';
import { JANELAS, ponteiros, QUADRO } from './mostradores';

export const X_MOTORISTA = 0.36;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.905, 0.345];
export const INCLINACAO_VOLANTE = 0.42;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);
/** Plano virado para o motorista: X local para a direita dele, Z local para ele. */
const plano = (c: P3, inc: number, ry = 0) => giro(inc, c, ry).multiply(DE_COSTAS);

const RELOGIOS = plano([X_MOTORISTA, 0.92, 0.632], 0.33);
export const painelVivo = () => ponteiros(RELOGIOS.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.0035)));

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  if (!completo) {
    // carro parado: silhueta dos bancos, painel e assoalho
    ambos(p, () => {
      bancoDianteiro(m, false);
      forroSimples(m);
    });
    m.tinta(T.forro, 0.5);
    m.grade([0.32, 0, -0.45, -0.9].map((z) => [-1, -0.5, 0, 0.5, 1].map((a) => soma(sobreTeto(a * 0.96, z), [0, -0.03, 0]))), { fora: [0, -1, 0], limiar: 60 });
    m.tinta(T.painelMedio, 0.6);
    m.painel(trasCabine, [[-1, 0], [1, 0], [1, 1], [-1, 1]], { us: [], vs: [], prof: 0.034, avesso: true, furos: [ralo(m, trasCabine, VIDRO_TRAS, 0.012)] });
    painel(m, false);
    assoalho(m);
    bancoTraseiro(m, false);
    return;
  }
  ambos(p, () => {
    forros(m);
    portas(m);
    bancoDianteiro(m, true);
    paredeDosPes(m);
    cinto(m);
  });
  tetoInterno(m);
  painel(m, true);
  assoalho(m);
  bancoTraseiro(m, true);
  instrumentos(p);
  central(p);
  console_(p);
  coluna(m);
  pedais(m);
}

// ------------------------------------------------------------ forros

const FORRO = 0.032;
/** Carro parado: uma pele escura só por dentro da lateral, com os vãos dos vidros. */
function forroSimples(m: Malha) {
  const v = contorno().vidros;
  const pele: P2[] = [
    lado(1.02, 0.34), lado(-0.95, 0.36), lado(-0.97, 1.2), lado(-0.93, 1.42), ...faixa(-0.6, 1.08, 6).map((z) => lado(z, calha.em(z) - 0.006)), lado(1.12, 0.93),
  ];
  m.tinta(T.painelMedio, 0.6);
  m.painel(corpo, pele, { us: [], vs: [0.9, 0.9, 1.05, 1.05, 1.28], prof: 0.03, avesso: true, furos: [v.frente, v.tras].map((c) => deslocar(ralo(m, corpo, c, 0.008), 0.003)) });
}

function forros(m: Malha) {
  const S = sZ([1.05, 0.8, 0.55, 0.3, 0, -0.25, -0.6, -0.95]);
  const VS = [1.14, 1.28];
  const v = contorno().vidros;
  const vaos = [deslocar(v.frente, 0.006), deslocar(v.tras, 0.006)];
  m.tinta(T.painelClaro, 0.75);
  const alto: P2[] = [
    ...faixa(1.08, -0.92, 9).map((z) => lado(z, baseVidro.em(Math.max(z, -0.8)) - 0.006)), lado(-0.965, 1.2), lado(-0.93, 1.4),
    ...faixa(Z_FIM_CALHA + 0.01, 1.1, 14).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: VS, prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, [[0.0125, 0.0022], [0.009, 0.011], [0, FORRO]], { paraDentro: true, escurecer: false });
  // lado de dentro da coluna do meio: larga e escura, com o regulador do cinto
  m.tinta(T.painelMedio, 0.8);
  m.painel(corpo, arredondar([lado(-0.158, 1.03), lado(-0.158, 1.385), lado(-0.305, 1.385), lado(-0.31, 1.03)], 0.01, 1), { us: [], vs: [1.2], prof: FORRO + 0.012, avesso: true, borda: [[0, 0], [0.002, -0.012]] });
  // alça no teto
  m.tinta(T.painelClaro, 0.6);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.04), FORRO + d);
  m.tubo([q(0.06, 0), q(0.048, 0.026), q(-0.1, 0.026), q(-0.112, 0)], 0.0075, 5);
}

const P_PORTA = 0.052;
function portas(m: Malha) {
  const S = sZ([0.95, 0.7, 0.4, 0.05, -0.3, -0.65, -0.95]);
  const alto = (z: number) => baseVidro.em(z) - 0.02;
  const folha = (pts: P2[], prof: number, vs: number[]) => m.painel(corpo, arredondar(pts.map((q) => [...q, 0.008]), 0, 2), { us: S, vs, prof, avesso: true, borda: [[0, 0], [0.004, -0.004], [0.006, -0.014]] });
  const cima = (de: number, ate: number) => faixa(de, ate, 4).map((z) => lado(z, alto(z)));
  m.tinta(T.painelMedio, 0.8);
  folha([lado(0.86, 0.8), lado(-0.24, 0.8), ...cima(-0.24, 0.86)], P_PORTA + 0.006, [0.9]);
  folha([lado(-0.31, 0.72), lado(-0.93, 0.72), ...cima(-0.93, -0.31)], P_PORTA + 0.006, [0.9]);
  m.tinta(T.painelEscuro, 0.6);
  folha([lado(0.86, 0.37), lado(-0.24, 0.37), lado(-0.24, 0.81), lado(0.86, 0.81)], P_PORTA, [0.5, 0.65]);
  folha([lado(-0.31, 0.42), lado(-0.93, 0.42), lado(-0.93, 0.73), lado(-0.31, 0.73)], P_PORTA, [0.6]);
  // fecho do que sobra em volta das folhas
  m.tinta(T.painelMedio, 0.5);
  m.painel(corpo, [lado(1.02, 0.33), lado(-0.98, 0.36), lado(-0.98, 1.06), lado(-0.5, 1.04), lado(0.1, 0.99), lado(0.9, 0.94), lado(1.12, 0.93), lado(1.12, 0.75), lado(1.02, 0.62)], { us: S, vs: [0.5, 0.7, 0.9], prof: P_PORTA - 0.014, avesso: true });
  // peitoril arredondado entre a folha e o vidro
  m.tinta(T.painelMedio, 0.85);
  m.grade(
    faixa(0.98, -0.93, 11).map((z) => {
      const y = baseVidro.em(z);
      return ([[P_PORTA + 0.006, y - 0.024], [P_PORTA + 0.003, y + 0.003], [P_PORTA - 0.012, y + 0.011], [0.009, y + 0.012]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  const preso = (z: number, y: number, fazer: () => void, d = P_PORTA + 0.006) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  // maçaneta prateada na concha, lá na frente
  preso(0.6, 0.885, () => {
    m.tinta(T.vazio, 0.3);
    m.grade([retArredondado(0.13, 0.058, 0.026, 3), retArredondado(0.118, 0.046, 0.021, 3)].map((r, i) => r.map(([x, y]): P3 => [x, y, i ? 0.001 : 0.004])), { fechaJ: true, fora: [0, 0, 1] });
    m.tampa(retArredondado(0.118, 0.046, 0.021, 3).map(([x, y]): P3 => [x, y, 0.001]), [0, 0, 1]);
    m.tinta(T.calota, 0.95);
    m.caixa([-0.012, 0, 0.014], [0.086, 0.024, 0.01], 0.005);
  });
  // apoio de braço em arco com tecido, puxador e teclas dos vidros
  const borda = (z0: number, z1: number): P2[] => [lado(z0, 0.735), lado(misturar(z0, z1, 0.12), 0.79), lado(misturar(z0, z1, 0.4), 0.815), lado(z1, 0.815), lado(z1, 0.7), lado(misturar(z0, z1, 0.3), 0.69)];
  m.tinta(T.tecidoLado, 0.85);
  m.painel(corpo, arredondar(borda(0.42, -0.2).map((q) => [...q, 0.025]), 0, 2), { us: S, vs: [], prof: P_PORTA + 0.02, avesso: true, borda: [[0, 0], [0.004, -0.004], [0.006, -0.02]] });
  m.painel(corpo, arredondar([lado(-0.36, 0.8), lado(-0.36, 0.9), lado(-0.88, 0.94), lado(-0.88, 0.82)].map((q) => [...q, 0.02]), 0, 2), { us: S, vs: [], prof: P_PORTA + 0.014, avesso: true, borda: [[0, 0], [0.004, -0.003], [0.006, -0.012]] });
  preso(0.12, 0.665, () => {
    m.tinta(T.painelMedio, 0.8);
    m.caixa([0, 0, 0.034], [0.58, 0.042, 0.062], 0.018);
    m.tinta(T.vazio, 0.2);
    m.caixa([-0.05, 0.0205, 0.036], [0.2, 0.003, 0.03], 0.001);
    m.tinta(T.plastico, 0.9);
    for (const k of [0.115, 0.155]) m.caixa([k, 0.0235, 0.038], [0.032, 0.006, 0.02], 0.002, [0, 0, 0.12]);
  });
  // bolsa e alto-falante embaixo
  preso(0.02, 0.475, () => {
    m.tinta(T.painelMedio, 0.6);
    m.caixa([0, 0, 0.02], [0.56, 0.11, 0.04], 0.014);
    m.tinta(T.vazio, 0.15);
    m.caixa([0, 0.0535, 0.021], [0.52, 0.004, 0.024], 0.001);
  });
  preso(0.56, 0.52, () => {
    m.tinta(T.plastico, 0.7);
    m.loft([[0.084, 0], [0.083, 0.008], [0.074, 0.011], [0.056, 0.008]].map(([r, z]) => circulo(r!, z!, 16)), 50);
  });
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const topo = fundo(corpo, ...lado(-0.232, 1.285), FORRO + 0.02);
  m.caixa(topo, [0.018, 0.05, 0.034], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.27, 0.45), 0.08);
  const meio = fundo(corpo, ...lado(-0.25, 1.0), 0.075);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha) {
  m.tinta(T.forro, 0.8);
  const as = [-1, -0.93, -0.75, -0.4, 0, 0.4, 0.75, 0.93, 1];
  const beira = (q: P3[]): P3[] => {
    const z = limitar(q[0]![2], Z_FIM_CALHA + 0.01, 1);
    const b = fundo(corpo, ...lado(z, calha.em(z) - 0.03), FORRO - 0.003);
    return [[-b[0], b[1], q[0]![2]], ...q, [b[0], b[1], q[0]![2]]];
  };
  const frente = [0.015, 0.06, 0.14, 0.3, 0.5].map((w) => beira(as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.028))));
  const tras = [-0.4, -0.65, -0.88].map((z) => beira(as.map((a) => soma(sobreTeto(a, z), [0, -0.028, 0]))));
  const fim = beira(as.map((a) => soma(trasCabine.p(a * 0.97, 0.875), [0, 0, 0.034])));
  m.grade([...frente, ...tras, fim], { fora: [0, -1, 0], limiar: 60 });
  // molduras por dentro do para-brisa e do vidro de trás
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.968, 0.02, 0.04], [0.968, 0.5], [0.968, 0.965, 0.05], [0.5, 0.968], [0.001, 0.968]], 0, 3);
  m.tinta(T.painelClaro, 0.75);
  m.beirada(parabrisa, inteiro(pb), [[0, 0.0065], [0.006, 0.014], [0.03, 0.03], [0.09, 0.032]], { avesso: true, escurecer: false });
  m.tinta(T.painelMedio, 0.7);
  m.painel(trasCabine, [[-1, 0], [1, 0], [1, 1], [-1, 1]], { us: faixa(-1, 1, 6), vs: [0.27, 0.6], prof: 0.034, avesso: true, furos: [deslocar(VIDRO_TRAS, -0.008)] });
  m.beirada(trasCabine, deslocar(VIDRO_TRAS, -0.008), [[0.002, 0.006], [0, 0.034]], { paraDentro: true, escurecer: false, avesso: true });
  m.grade([0.32, 0.6, 0.88, 1.02, 1.16].map((y) => [-1, 1].map((l): P3 => [l * (noLado(-0.99, y)[0] - 0.035), y, -0.99])), { fora: [0, 0, 1] });
  // para-sóis
  m.tinta(T.tecidoListra, 0.45);
  for (const x of [-0.29, 0.29]) {
    const f = teto.p(x / 0.55, 0.05);
    m.caixa([x, f[1] - 0.046, f[2] - 0.045], [0.36, 0.015, 0.13], 0.006, [-0.3, 0, x > 0 ? -0.03 : 0.03]);
  }
  const c = teto.p(0, 0.1);
  m.tinta(T.tecidoListra, 0.4);
  m.caixa([0, c[1] - 0.036, c[2] - 0.03], [0.15, 0.015, 0.09], 0.006, [-0.2, 0, 0]);
  m.tinta(T.brancoFosco, 0.75);
  m.caixa([0, c[1] - 0.043, c[2] - 0.03], [0.07, 0.006, 0.04], 0.002, [-0.2, 0, 0]);
}

// ------------------------------------------------------------ painel

const PONTA_PAINEL = 0.8;
/** Perfil do painel a uma distância do centro: tampo, testa das saídas de ar, friso prata e vão embaixo. */
function perfilPainel(x: number): P3[] {
  const f = limitar(Math.abs(x) / 0.78);
  const w = parabrisa.p(f * 0.985, 0.012);
  const canto = 0.045 * f ** 3;
  const y0 = w[1] - 0.01;
  const zb = w[2] - 0.012;
  return (
    [
      [zb, y0], [misturar(zb, 0.98, 0.5), misturar(y0, 1.0, 0.7)], [0.95, 1.004], [0.8, 0.997], [0.715, 0.985], [0.675, 0.968], [0.658, 0.945], [0.652, 0.9], [0.65, 0.885],
      [0.636, 0.876], [0.635, 0.841], [0.65, 0.832], [0.69, 0.8], [0.695, 0.7], [0.705, 0.64], [0.8, 0.56],
    ] as P2[]
  ).map(([z, y]): P3 => {
    const q: P3 = [x, y - (z < 0.8 ? canto * 0.3 : 0), z + (z < 0.8 ? canto : 0)];
    const parede = noLado(Math.min(q[2], 1.1), q[1])[0] - 0.03;
    return [limitar(x, -parede, parede), q[1], q[2]];
  });
}
/** Os três últimos trechos com cor própria: friso no meio, plástico em volta. */
const TRECHOS: [number, number, number, number][] = [[0, 9, T.painelEscuro, 0.78], [9, 10, T.calota, 0.85], [10, 15, T.painelEscuro, 0.5]];

function painel(m: Malha, completo: boolean) {
  const xs = completo ? [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.7, PONTA_PAINEL] : [0, 0.4, PONTA_PAINEL];
  const todos = linhas(xs, xs.map((x) => -x)).map(perfilPainel);
  for (const [a, b, cor, ao] of completo ? TRECHOS : ([[0, 15, T.painelEscuro, 0.6]] as typeof TRECHOS)) {
    m.tinta(cor, ao);
    m.grade(todos.map((l) => l.slice(a, b + 1).filter((_, i) => completo || i % 3 === 0)), { fora: [0, 0.5, -1], limiar: 34, ao: completo && a === 10 ? (_i, j) => [0.7, 0.4, 0.55, 0.4, 0.15, 0.08][j]! : undefined });
  }
  if (!completo) return;
  // porta-luvas com puxador
  m.tinta(T.painelMedio, 0.62);
  m.caixa([-0.46, 0.745, 0.682], [0.46, 0.13, 0.016], 0.007, [-0.05, 0, 0]);
  m.tinta(T.vazio, 0.3);
  m.caixa([-0.32, 0.778, 0.6725], [0.09, 0.034, 0.004], 0.001, [-0.05, 0, 0]);
  m.tinta(T.painelMedio, 0.8);
  m.caixa([-0.34, 0.779, 0.6695], [0.046, 0.026, 0.005], 0.002, [-0.05, 0, 0]);
  // capa dos joelhos do motorista, porta-objetos e chave dos faróis
  m.tinta(T.painelMedio, 0.55);
  m.caixa([X_MOTORISTA + 0.03, 0.71, 0.672], [0.5, 0.13, 0.03], 0.01, [-0.08, 0, 0]);
  m.tinta(T.vazio, 0.2);
  m.caixa([0.61, 0.682, 0.6565], [0.13, 0.045, 0.004], 0.001, [-0.08, 0, 0]);
  // saídas de ar: duas juntas no centro e uma em cada ponta
  saida(m, [0.062, 0.921, 0.6525], 0.148, 0.05, 0.13, 1, 0);
  saida(m, [-0.098, 0.921, 0.6525], 0.156, 0.05, 0.13, -1, 0);
  for (const l of [1, -1]) saida(m, [l * 0.684, 0.918, 0.686], 0.136, 0.058, 0.13, l as 1 | -1, l * -0.24);
}

/** Saída de ar em cunha, com aro prateado, aletas e o botão no meio. `ponta`: lado do carro em que afina. */
function saida(m: Malha, c: P3, l: number, a: number, inc: number, ponta: 1 | -1, ry: number) {
  m.com(plano(c, inc, ry), () => {
    const s = -ponta;
    const forma = (k: number, z: number): P3[] =>
      arredondar([[-s * (l / 2) * k, (-a / 2) * k], [s * (l / 2) * 0.86 * k, (-a / 2) * k], [s * (l / 2) * k, (-a / 2 + a * 0.3) * k], [s * (l / 2) * 0.82 * k, (a / 2) * k], [-s * (l / 2) * k, (a / 2) * k]], 0.005, 2).map(([x, y]) => [x, y, z]);
    m.tinta(T.calota, 0.95);
    m.grade([forma(1.03, -0.006), forma(1.03, 0.005), forma(0.95, 0.006), forma(0.93, 0.002)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.vazio, 0.15);
    m.tampa(forma(0.96, 0.0015), [0, 0, 1]);
    m.tinta(T.plastico, 0.85);
    for (const y of [-0.27, 0, 0.27]) m.grade([-0.45, 0.42].map((x): P3[] => [[s * x * l, y * a + 0.0035, 0.002], [s * x * l, y * a + 0.001, 0.0075], [s * x * l, y * a - 0.003, 0.0065], [s * x * l, y * a - 0.0035, 0.002]]), { fora: [0, 0.3, 1], limiar: 40 });
    m.tinta(T.calota, 0.9);
    m.caixa([0, 0, 0.009], [0.03, 0.007, 0.006], 0.002);
  });
}

/** Capelinha com dois relógios e visor no meio. */
function instrumentos(p: Pecas) {
  const m = p.paleta;
  const arco = (l: number, y0: number, y1: number, z: number, r: number): P3[] =>
    arredondar([[-l / 2 - 0.004, y0], [-l / 2, misturar(y0, y1, 0.55), 0.03], [-l / 2 + 0.03, y1 - 0.006, r], [0, y1], [l / 2 - 0.03, y1 - 0.006, r], [l / 2, misturar(y0, y1, 0.55), 0.03], [l / 2 + 0.004, y0]], 0, 3).map(([x, y]) => [X_MOTORISTA + x, y, z]);
  m.tinta(T.painelEscuro, 0.85);
  m.grade([arco(0.3, 0.95, 0.996, 0.82, 0.03), arco(0.36, 0.9, 1.012, 0.72, 0.04), arco(0.374, 0.86, 1.012, 0.625, 0.04), arco(0.376, 0.853, 1.008, 0.592, 0.04), arco(0.37, 0.856, 1.001, 0.586, 0.04), arco(0.358, 0.862, 0.994, 0.591, 0.036)], { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.plastico, 0.35);
  m.grade([arco(0.358, 0.862, 0.994, 0.591, 0.036), arco(0.344, 0.866, 0.982, 0.65, 0.03)], { fora: [0, -1, -0.3], limiar: 60 });
  m.com(RELOGIOS, () => {
    m.tinta(T.plastico, 0.7);
    m.caixa([0, 0, -0.008], [QUADRO.l + 0.006, QUADRO.a + 0.006, 0.014], 0.003);
    // aros dos relógios, em relevo
    m.tinta(T.calota, 0.95);
    for (const x of [-0.0882, 0.0882]) m.grade([circulo(0.0535, 0.0002, 24), circulo(0.0528, 0.0045, 24), circulo(0.0505, 0.0008, 24)].map((c) => c.map(([a, b, z]): P3 => [a + x, b - 0.0018, z])), { fechaJ: true, fora: [0, 0, 1], limiar: 60 });
    m.tinta(T.plastico, 0.8);
    m.caixa([0, -0.054, 0.004], [0.12, 0.012, 0.01], 0.003);
  });
  p.placas.com(RELOGIOS, () => p.placas.retangulo([0, 0, 0.0005], QUADRO.l, QUADRO.a, [0, 0, 0], JANELAS.instrumentos));
}

const CENTRAL = plano([0, 0.795, 0.634], 0.16);
const AR = plano([0, 0.691, 0.656], 0.3);
/** Coluna do meio: teclas, tela, três botões do ar. */
function central(p: Pecas) {
  const m = p.paleta;
  p.placas.com(plano([-0.02, 0.8855, 0.649], 0.1), () => p.placas.retangulo([0, 0, 0.004], 0.3, 0.021, [0, 0, 0], JANELAS.teclas));
  m.com(plano([-0.02, 0.8855, 0.649], 0.1), () => {
    m.tinta(T.plastico, 0.8);
    m.caixa([0, 0, -0.004], [0.306, 0.025, 0.014], 0.003);
  });
  // corpo da coluna, que afina para baixo
  m.tinta(T.painelMedio, 0.7);
  const secao = (y: number, l: number, z: number): P3[] => arredondar([[-l / 2, z + 0.09], [-l / 2, z, 0.016], [l / 2, z, 0.016], [l / 2, z + 0.09]], 0, 3).map(([x, q]) => [x, y, q]);
  m.grade([secao(0.866, 0.276, 0.63), secao(0.858, 0.284, 0.6225), secao(0.735, 0.27, 0.6435), secao(0.65, 0.24, 0.664), secao(0.6, 0.226, 0.69), secao(0.52, 0.22, 0.7)], { fora: [0, 0, -1], limiar: 50, ao: (i) => [0.8, 0.85, 0.75, 0.6, 0.4, 0.2][i]! });
  m.com(CENTRAL, () => {
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, 0, 0.004], [0.246, 0.13, 0.014], 0.005);
    m.tinta(T.calota, 0.9);
    for (const x of [-0.098, 0.098]) m.com(new Matrix4().makeTranslation(x, -0.05, 0.011), () => m.loft([circulo(0.0092, -0.002, 12), circulo(0.0088, 0.009, 12), circulo(0.007, 0.0105, 12)], 45));
  });
  p.placas.com(CENTRAL, () => p.placas.retangulo([0, 0, 0.0116], 0.238, 0.1225, [0, 0, 0], JANELAS.central));
  m.com(AR, () => {
    const r = (k: number, z: number): P3[] => arredondar([[-0.1 * k, -0.031 * k], [0.1 * k, -0.031 * k], [0.106 * k, 0.034 * k], [-0.106 * k, 0.034 * k]], 0.008, 2).map(([x, y]) => [x, y, z]);
    m.tinta(T.calota, 0.95);
    m.grade([r(1.02, -0.01), r(1.02, 0.005), r(0.98, 0.0065), r(0.96, 0.004)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    for (const [x, g] of [[-0.066, 0.4], [0, -0.3], [0.066, 0.1]] as const) {
      m.com(new Matrix4().makeTranslation(x, 0.0035, 0.005), () => {
        m.tinta(T.pretoBrilho, 0.9);
        m.loft([circulo(0.0195, -0.002, 16), circulo(0.0185, 0.006, 16), circulo(0.0165, 0.0075, 16)], 45);
        m.tinta(T.calota, 0.95);
        m.caixa([0, 0, 0.0115], [0.0085, 0.035, 0.011], 0.003, [0, 0, g]);
      });
    }
  });
  p.placas.com(AR, () => p.placas.retangulo([0, 0.0005, 0.0046], 0.203, 0.0655, [0, 0, 0], JANELAS.ar));
  // chave dos faróis, à esquerda do volante
  const chave = plano([0.625, 0.79, 0.69], 0.02, -0.12);
  m.com(chave, () => {
    m.tinta(T.plastico, 0.8);
    m.loft([circulo(0.036, -0.02, 18), circulo(0.036, 0.004, 18), circulo(0.033, 0.0055, 18)], 45);
    m.tinta(T.calota, 0.95);
    m.caixa([0, 0, 0.012], [0.009, 0.036, 0.014], 0.003, [0, 0, 0.25]);
  });
  p.placas.com(chave, () => p.placas.retangulo([0, 0, 0.0062], 0.044, 0.044, [0, 0, 0], JANELAS.luzes));
}

/** Console: porta-copos, câmbio manual com coifa e freio de mão. */
function console_(p: Pecas) {
  const m = p.paleta;
  m.tinta(T.vazio, 0.15);
  m.caixa([0, 0.585, 0.7], [0.18, 0.06, 0.03], 0.004);
  // base que sobe do assoalho até a coluna
  m.tinta(T.painelMedio, 0.6);
  const s = (z: number, y: number, l: number): P3[] => arredondar([[-l / 2 - 0.012, 0.36], [-l / 2, y, 0.02], [l / 2, y, 0.02], [l / 2 + 0.012, 0.36]], 0, 3).map(([x, q]) => [x, q, z]);
  m.grade([s(0.74, 0.56, 0.22), s(0.62, 0.53, 0.22), s(0.5, 0.505, 0.215), s(0.2, 0.495, 0.2), s(0.12, 0.47, 0.18), s(-0.42, 0.455, 0.16), s(-0.44, 0.44, 0.155), s(-0.45, 0.36, 0.15)], { fora: [0, 1, 0], limiar: 50 });
  m.tinta(T.vazio, 0.12);
  for (const x of [-0.045, 0.045]) m.com(giro(-Math.PI / 2 + 0.09, [x, 0.5185, 0.54]), () => m.tampa(circulo(0.037, 0, 16), [0, 0, 1]));
  m.tinta(T.plastico, 0.8);
  for (const x of [-0.045, 0.045]) m.com(giro(-Math.PI / 2 + 0.09, [x, 0.5185, 0.54]), () => m.grade([circulo(0.0415, -0.003, 16), circulo(0.04, 0.004, 16), circulo(0.036, 0.001, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 60 }));
  // coifa de couro com vincos, haste e pomo
  const eixo = (y: number): P3 => [0, y, 0.33 - (y - 0.5) * 0.16];
  const anel = (y: number, a: number, b: number, dobra: number): P3[] =>
    faixa(0, 1, 16).slice(0, 16).map((k, i) => {
      const g = k * 2 * Math.PI;
      const e = (v: number, q: number) => Math.sign(v) * Math.abs(v) ** q;
      const quad = misturar(1, 0.6, limitar((0.62 - y) / 0.1));
      const r = 1 + (i % 2 ? dobra : -dobra);
      const c = eixo(y);
      return [c[0] + a * r * e(Math.cos(g), quad), y, c[2] + b * r * e(Math.sin(g), quad)];
    });
  m.tinta(T.plastico, 0.75);
  m.grade([anel(0.492, 0.062, 0.082, 0), anel(0.505, 0.06, 0.08, 0.01), anel(0.545, 0.043, 0.056, 0.06), anel(0.585, 0.026, 0.032, 0.05), anel(0.625, 0.015, 0.017, 0.02), anel(0.632, 0.013, 0.014, 0)], { fechaJ: true, fora: 'eixo', limiar: 70 });
  m.tinta(T.calota, 0.8);
  m.grade([anel(0.4965, 0.067, 0.087, 0), anel(0.502, 0.066, 0.086, 0), anel(0.501, 0.061, 0.081, 0)], { fechaJ: true, fora: [0, 1, 0], limiar: 50 });
  m.tinta(T.plastico, 0.9);
  m.loft([[0.628, 0.0145], [0.65, 0.0165], [0.68, 0.021], [0.7, 0.0245], [0.712, 0.0245]].map(([y, r]) => circulo(r!, 0, 14).map(([a, b]): P3 => soma(eixo(y!), [a, b * 0.12, b]))), 60);
  m.tinta(T.cromado, 0.95);
  m.loft([[0.71, 0.0245], [0.7155, 0.0255], [0.7195, 0.024], [0.721, 0.021]].map(([y, r]) => circulo(r!, 0, 16).map(([a, b]): P3 => soma(eixo(y!), [a, b * 0.12, b]))), 60);
  p.placas.com(giro(-Math.PI / 2 - 0.12, eixo(0.7222)).multiply(new Matrix4().makeRotationZ(Math.PI)), () => p.placas.tampa(circulo(0.0205, 0, 16), [0, 0, 1], (q) => [misturar(JANELAS.manopla[0], JANELAS.manopla[2], q[0] / 0.043 + 0.5), misturar(JANELAS.manopla[1], JANELAS.manopla[3], q[1] / 0.043 + 0.5)]));
  // freio de mão com ponta prateada
  m.tinta(T.plastico, 0.7);
  m.tubo([[0.012, 0.44, -0.2], [0.012, 0.487, -0.08], [0.012, 0.516, 0.03]], (i) => [0.013, 0.014, 0.0165][i]!, 9, { tampa: true });
  m.tinta(T.calota, 0.9);
  m.tubo([[0.012, 0.516, 0.03], [0.012, 0.521, 0.05]], 0.0125, 9, { tampa: true });
  m.tinta(T.vazio, 0.3);
  m.caixa([0.012, 0.4635, -0.12], [0.045, 0.006, 0.24], 0.002, [0.03, 0, 0]);
}

function pedais(m: Malha) {
  // embreagem, freio e acelerador com capa de metal
  ([[0.47, 0.485, 0.058, 0.066], [0.37, 0.485, 0.058, 0.066], [0.265, 0.47, 0.046, 0.12]] as const).forEach(([x, y, l, a]) => {
    m.com(giro(0.55, [x, y, 0.79]), () => {
      m.tinta(T.aco, 0.75);
      m.caixa([0, 0, 0], [l, a, 0.012], 0.004);
      m.tinta(T.borracha, 0.6);
      for (const k of a > 0.1 ? [-0.036, -0.012, 0.012, 0.036] : [-0.018, 0, 0.018]) m.caixa([0, k, -0.006], [l * 0.7, 0.009, 0.004], 0);
    });
    m.tinta(T.acoPreto, 0.3);
    m.tubo([[x, y, 0.8], [x, 0.62, 0.86], [x, 0.72, 0.84]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.3);
  const perfil: P2[] = m.leve ? [[0.98, 0.76], [0.74, 0.35], [-0.46, 0.35], [-0.5, 0.5], [-0.98, 0.56]] : [[0.99, 0.78], [0.97, 0.6], [0.91, 0.45], [0.74, 0.35], [0.5, 0.342], [0, 0.342], [-0.46, 0.345], [-0.49, 0.4], [-0.5, 0.52], [-0.98, 0.56]];
  const xs = m.leve ? [-0.8, 0.8] : [-0.8, -0.45, -0.17, -0.12, 0.12, 0.17, 0.45, 0.8];
  m.grade(perfil.map(([z, y]) => xs.map((x): P3 => [limitar(x, z > 0.94 ? -0.6 : -0.8, z > 0.94 ? 0.6 : 0.8), y + (m.leve ? 0 : 0.09 * suave((0.17 - Math.abs(x)) / 0.05) * suave((0.95 - z) / 0.15) * suave((z + 0.5) / 0.05)), z])), { fora: [0, 1, -0.2], limiar: 60 });
}

/** Fecho entre o assoalho e a porta, na frente da caixa de roda. */
function paredeDosPes(m: Malha) {
  m.tinta(T.carpete, 0.28);
  m.grade(([[0.795, 0.83], [0.62, 0.95], [0.58, 1.0]] as P2[]).map(([x, z]) => [0.33, 0.6, 0.86].map((y): P3 => [x, y, z])), { fora: [-1, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const COURO = { lado: T.tecidoLado, miolo: T.plastico, listra: T.plastico };

/** Costuras deitadas, com um degrau no meio, coladas no miolo da almofada. */
function costuras(m: Malha, ponto: (x: number, k: number) => P3, frente: P3, x0: number, x1: number, ks: number[], passo: number) {
  m.tinta(T.tecido, 0.7);
  for (const k of ks) {
    const linha: P2[] = [[x0, k], [misturar(x0, x1, 0.26), k], [misturar(x0, x1, 0.34), k + passo], [misturar(x0, x1, 0.66), k + passo], [misturar(x0, x1, 0.74), k], [x1, k]];
    m.grade(linha.map(([x, q]) => [q, q + 0.0055].map((v) => soma(ponto(x, v), frente, 0.0012))), { fora: frente, limiar: 80 });
  }
}

function almofadaCostura(m: Malha, secoes: SecaoAlmofada[], miolo: number, ao: number, voltas: number, linhasC: number[] | null, meia: number, x = secoes[1]!.c[0]) {
  almofada(m, secoes, miolo, 1, ao, COURO, voltas);
  if (!linhasC || m.leve) return;
  const n = secoes.length - 1;
  const ponto = (dx: number, k: number): P3 => {
    const i = Math.min(n - 1, Math.floor(k * n));
    const [a, b] = [secoes[i]!, secoes[i + 1]!];
    const f = k * n - i;
    const c = misturar3(a.c, b.c, f);
    return soma([x + dx, c[1], c[2]], a.frente, misturar(a.e, b.e, f) / 2 + 0.0035 + 0.004 * (1 - Math.abs(dx) / (meia * 1.1)));
  };
  costuras(m, ponto, secoes[1]!.frente, -meia, meia, linhasC, 0.028);
}

function bancoDianteiro(m: Malha, completo: boolean) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.16), -Math.sin(0.16)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  const base = [a(-0.33, 0.545, 0.42, 0.05, 0), a(-0.3, 0.55, 0.47, 0.12, 0.014), a(-0.13, 0.56, 0.5, 0.145, 0.03), a(0.07, 0.578, 0.5, 0.15, 0.028), a(0.17, 0.59, 0.48, 0.135, 0.01), a(0.21, 0.58, 0.44, 0.08, 0)];
  const inc = 0.34;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.555, -0.31];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  const encosto = [e(0, 0.42, 0.06, 0), e(0.04, 0.46, 0.13, 0.014), e(0.2, 0.49, 0.14, 0.04), e(0.4, 0.48, 0.125, 0.032), e(0.52, 0.43, 0.105, 0.01), e(0.575, 0.37, 0.085, 0), e(0.6, 0.31, 0.04, 0)];
  const c0 = soma(soma(pe, sobe, 0.7), f, 0.015);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  const cabeca = [ap(-0.075, 0.18, 0.03), ap(-0.06, 0.235, 0.08), ap(0.0, 0.262, 0.1), ap(0.055, 0.25, 0.09), ap(0.082, 0.17, 0.03)];
  if (!completo) {
    m.tinta(COURO.lado, 0.6);
    m.caixa([x, 0.56, -0.07], [0.48, 0.13, 0.52], 0, [-0.06, 0, 0]);
    m.caixa(soma(pe, sobe, 0.29), [0.46, 0.58, 0.12], 0, [-inc, 0, 0], (q) => [q[0] * (q[1] > 0 ? 0.78 : 1), q[1], q[2]]);
    m.caixa(c0, [0.24, 0.15, 0.085], 0, [-inc, 0, 0], (q) => [q[0] * (q[1] > 0 ? 0.8 : 1), q[1], q[2]]);
    return;
  }
  almofadaCostura(m, base, 0.6, 0.65, 20, [0.42, 0.5, 0.58, 0.66], 0.14);
  almofadaCostura(m, encosto, 0.56, 0.72, 20, [0.24, 0.33, 0.42, 0.51, 0.6], 0.13);
  almofadaCostura(m, cabeca, 0.5, 0.75, 18, null, 0.1);
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.55), [l, 0, 0]), soma(soma(pe, sobe, 0.65), [l, 0, 0.006])], 0.0055, 6);
  m.tinta(T.plastico, 0.4);
  for (const l of [-0.24, 0.24]) m.caixa([x + l, 0.49, -0.12], [0.03, 0.085, 0.4], 0.012);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.18, 0.18]) m.caixa([x + l, 0.4, -0.06], [0.03, 0.12, 0.44], 0.008);
}

function bancoTraseiro(m: Malha, completo: boolean) {
  const cima: P3 = normalizar([0, 1, -0.14]);
  const s = (z: number, y: number, l: number, e: number): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba: 0 });
  const base = [s(-0.93, 0.575, 1.16, 0.06), s(-0.89, 0.58, 1.24, 0.13), s(-0.7, 0.592, 1.28, 0.14), s(-0.55, 0.605, 1.27, 0.125), s(-0.505, 0.595, 1.2, 0.07)];
  const inc = 0.24;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.6, -0.875];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  const encosto = [e(0, 1.12, 0.05), e(0.04, 1.2, 0.1), e(0.25, 1.22, 0.11), e(0.42, 1.16, 0.095), e(0.475, 1.08, 0.04)];
  const xs = [-0.37, 0, 0.37];
  const cabeca = (x: number): SecaoAlmofada[] => {
    const c0 = soma(soma(pe, sobe, 0.525), f, 0.012);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma([x, c0[1], c0[2]], sobe, h), frente: f, l, e: g, aba: 0 });
    return [ap(-0.055, 0.18, 0.03), ap(-0.04, 0.235, 0.065), ap(0.02, 0.24, 0.075), ap(0.05, 0.18, 0.03)];
  };
  if (!completo) {
    m.tinta(COURO.lado, 0.5);
    m.caixa([0, 0.59, -0.72], [1.24, 0.13, 0.42], 0);
    m.caixa(soma(pe, sobe, 0.24), [1.16, 0.48, 0.1], 0, [-inc, 0, 0]);
    return;
  }
  almofadaCostura(m, base, 0.86, 0.5, 18, null, 0.5);
  almofadaCostura(m, encosto, 0.86, 0.6, 18, null, 0.5);
  const naAlmofada = (secoes: SecaoAlmofada[], x0: number, ks: number[]) => {
    const n = secoes.length - 1;
    costuras(m, (dx, k) => {
      const i = Math.min(n - 1, Math.floor(k * n));
      const [a, b] = [secoes[i]!, secoes[i + 1]!];
      const c = misturar3(a.c, b.c, k * n - i);
      return soma([x0 + dx, c[1], c[2]], a.frente, misturar(a.e, b.e, k * n - i) / 2 + 0.0078);
    }, secoes[1]!.frente, -0.17, 0.17, ks, 0.04);
  };
  for (const x of [-0.33, 0.33]) {
    naAlmofada(base, x, [0.34, 0.46, 0.58]);
    naAlmofada(encosto, x, [0.36, 0.46, 0.56, 0.66]);
  }
  for (const x of xs) almofadaCostura(m, cabeca(x), 0.5, 0.7, 14, null, 0.1);
}

// ------------------------------------------------------------ volante

/** Eixo da coluna em espaço do carro, com Z local entrando nela, igual ao do volante. */
const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Capa da coluna e alavancas, que não giram. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 2).map(([x, y]) => [x, y - 0.006, z]);
    m.loft([capa(0.05, 0.1, 0.1), capa(0.056, 0.12, 0.115), capa(0.16, 0.13, 0.125), capa(0.3, 0.135, 0.13)], 50);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.075], [l * 0.12, 0.026, 0.07], [l * 0.17, 0.034, 0.062]], (i) => [0.007, 0.0075, 0.0085][i]!, 7, { tampa: true });
      m.tubo([[l * 0.17, 0.034, 0.062], [l * 0.194, 0.038, 0.058]], 0.011, 8, { tampa: true });
    }
  });
}

/** Volante de base reta: três raios, o de baixo vazado, e filete prateado em V em volta do miolo. */
export function construirVolante(m: Malha) {
  const R = 0.181;
  const raio = (a: number) => {
    const s = -Math.sin(a);
    // achata a base sem criar quina
    return s <= 0.6 ? R : misturar(R, Math.min(R, 0.149 / s), suave((s - 0.6) / 0.25));
  };
  m.tinta(T.plastico, 0.88);
  m.grade(
    faixa(0, 1, 34).map((k) => {
      const a = k * 2 * Math.PI;
      const r0 = raio(a);
      // mais gordo nas pegadas das dez e dez
      const g = 1 + 0.13 * Math.exp(-(((Math.abs(Math.cos(a)) - 0.93) / 0.12) ** 2)) * (Math.sin(a) > -0.2 ? 1 : 0);
      return faixa(0, 1, 7).slice(0, 7).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = r0 + 0.0145 * g * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), 0.0172 * g * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  // miolo em escudo: largo em cima, estreito embaixo
  const escudo = (k: number, z: number): P3[] =>
    arredondar([[-0.085, 0.022, 0.03], [-0.062, 0.052, 0.028], [0, 0.058, 0.05], [0.062, 0.052, 0.028], [0.085, 0.022, 0.03], [0.05, -0.052, 0.03], [0, -0.064, 0.03], [-0.05, -0.052, 0.03]], 0, 3).map(([x, y]) => [x * k, y * k, z]);
  m.tinta(T.painelMedio, 0.9);
  m.grade([escudo(0.9, 0.04), escudo(1, 0.018), escudo(1, 0.0), escudo(0.95, -0.0085), escudo(0.75, -0.0135), escudo(0.02, -0.0165)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  // filete em V: do raio esquerdo ao direito, passando por baixo do miolo
  m.tinta(T.calota, 0.95);
  const v: P2[] = macio([[-0.142, 0.031], [-0.1, 0.03], [-0.087, 0.012, 0.02], [-0.054, -0.056, 0.02], [0, -0.07, 0.04], [0.054, -0.056, 0.02], [0.087, 0.012, 0.02], [0.1, 0.03], [0.142, 0.031]], 3);
  m.grade(
    v.map(([x, y], i) => {
      const [a, b] = [v[Math.max(0, i - 1)]!, v[Math.min(v.length - 1, i + 1)]!];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      return ([[-0.005, 0.004], [-0.0045, -0.0105], [0.0025, -0.0115], [0.004, -0.004]] as P2[]).map(([d, z]): P3 => [x + n[0] * d, y + n[1] * d, z]);
    }),
    { fora: [0, 0, -1], limiar: 40 },
  );
  for (const l of [1, -1]) {
    // raio de lado, com o bloco de teclas em preto brilhante
    m.tinta(T.plastico, 0.8);
    m.loft(([[0.07, 0.034, 0.02, 0.011], [0.115, 0.03, 0.012, 0.0105], [0.15, 0.026, 0.004, 0.009], [0.176, 0.032, 0, 0.008]] as const).map(([x, meia, z, e]) => retArredondado(2 * e, 2 * meia, e * 0.9, 1).map(([u, w]): P3 => [l * x, 0.004 + w - (x - 0.07) * 0.1, z + u])), 60);
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([l * 0.119, 0.006, -0.0005], [0.048, 0.034, 0.012], 0.004, [0, l * 0.12, 0]);
    m.tinta(T.calota, 0.9);
    m.caixa([l * 0.119, 0.006, -0.008], [0.015, 0.012, 0.003], 0.001, [0, l * 0.12, 0]);
    // perna do raio de baixo
    m.tinta(T.pretoBrilho, 0.85);
    m.loft(([[0.036, -0.055, 0.006], [0.033, -0.1, 0.002], [0.034, -0.15, 0]] as const).map(([x, y, z]) => retArredondado(0.02, 0.016, 0.004, 1).map(([a, b]): P3 => [l * x + a, y, z + b])), 60);
  }
  m.caixa([0, -0.136, 0.002], [0.066, 0.014, 0.014], 0.004);
  // insígnia
  const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * 1.08 * Math.cos(q * 2 * Math.PI), k * Math.sin(q * 2 * Math.PI) + 0.004, z]);
  m.tinta(T.cromado, 0.9);
  m.grade([hex(0.0215, -0.014), hex(0.0215, -0.0185), hex(0.0185, -0.0195), hex(0.0175, -0.015)], { fechaJ: true, fora: [0, 0, -1], limiar: 20 });
  for (const [y, l, x] of [[-0.0075, 0.021, 0], [0, 0.026, 0], [0.0075, 0.013, -0.004]] as const) m.caixa([x, y + 0.004, -0.0172], [l, 0.0036, 0.003], 0.0008);
  m.tinta(T.plastico, 0.5);
  m.grade([circulo(0.05, 0.05, 14), circulo(0.066, 0.046, 14), circulo(0.066, 0.02, 14)], { fechaJ: true, fora: 'eixo', limiar: 40 });
}
