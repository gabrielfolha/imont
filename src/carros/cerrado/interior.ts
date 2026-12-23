/** Cabine: painel em pé, tela alta entre duas saídas de ar em oitavado, quadro digital e console com seletor redondo. */
import { Euler, Matrix4 } from 'three';
import { almofada } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { macio, presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { contorno, vaoTras } from './carroceria';
import { emblema } from './detalhes';
import { A_TETO, EIXO_T, S_FIM, S_TAMPA, Y_ARCO, Z_FIM_CALHA, calha, cintura, corpo, deTras, lado, noLado, parabrisa, teto } from './forma';
import { criarQuadroDigital, JANELAS } from './mostradores';

export const X_MOTORISTA = 0.38;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 1.02, 0.3];
export const INCLINACAO_VOLANTE = 0.4;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.8)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'YXZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);

/** Quadro de instrumentos atrás do volante. */
const QUADRO = { centro: [X_MOTORISTA, 0.996, 0.614] as P3, giro: 0.4, l: 0.302, a: 0.121 };
export const painelVivo = (): PainelVivo => criarQuadroDigital(giro(QUADRO.giro, QUADRO.centro).multiply(DE_COSTAS).multiply(new Matrix4().makeTranslation(0, 0, 0.0012)), QUADRO.l, QUADRO.a);

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m, completo);
    portas(m, completo);
    bancoDianteiro(m, completo);
    if (completo) cinto(m);
  });
  tetoInterno(m, completo);
  painel(m, completo);
  assoalho(m);
  bancoTraseiro(m, completo);
  if (completo) {
    quadro(m);
    miolo(p);
    consoleBaixo(p);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

const FORRO = 0.034;
function forros(m: Malha, completo: boolean) {
  const S = linhas(sZ([0.8, 0.5, 0.2, -0.1, -0.4, -0.7, -1.0, -1.3, -1.6, -1.8]), [S_TAMPA - 0.08, S_TAMPA]);
  const VS = [1.3, 1.45];
  const v = contorno(m.leve).vidros;
  const vaos = [v.frente, v.tras, v.vigia].map((c) => deslocar(c, 0.006));
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(0.84, -1.85, 9).map((z) => lado(z, cintura(z) - 0.006)), [S_TAMPA, 1.22], [S_TAMPA, 1.4], [S_TAMPA, 1.585], deTras(0.6, 1.59),
    ...faixa(Z_FIM_CALHA, 0.84, 13).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: VS, prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, completo ? [[0.0085, 0.0125], [0.0015, 0.02], [0, FORRO]] : [[0.0085, 0.0125], [0, FORRO]], { paraDentro: true, escurecer: false });
  // lateral do porta-malas, até embaixo do tampão
  m.tinta(T.carpete, 0.5);
  m.painel(corpo, [lado(-1.12, 0.92), lado(-1.7, 0.92), [S_TAMPA, 0.92], [S_TAMPA, 1.22], lado(-1.7, 1.215), lado(-1.12, 1.19)], { us: S, vs: [1.1], prof: 0.045, avesso: true });
  // caixa de roda por dentro, entre o banco e a lateral
  m.tinta(T.carpete, 0.6);
  const arcoRoda = (x: number, r: number) =>
    faixa(18, 162, completo ? 8 : 5).map((g): P3 => {
      const [y, z] = [Y_ARCO + r * Math.sin((g * Math.PI) / 180), EIXO_T + r * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, noLado(z, Math.max(y, 0.5))[0] - 0.03), y, z];
    });
  m.grade([arcoRoda(0.93, 0.63), arcoRoda(0.93, 0.5), arcoRoda(0.54, 0.5), arcoRoda(0.52, 0.47), arcoRoda(0.52, 0.1)], { fora: [-0.3, 1, 0], limiar: 40 });
  if (!completo) return;
  // alças do teto
  m.tinta(T.forro, 0.55);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.03), FORRO + d);
  for (const z of [0.0, -0.66]) m.tubo([q(z, 0), q(z - 0.012, 0.026), q(z - 0.15, 0.026), q(z - 0.162, 0)], 0.0075, 5);
}

function portas(m: Malha, completo: boolean) {
  const S = sZ([0.6, 0.35, 0.1, -0.15, -0.45, -0.75, -1.0]);
  const VS = [0.6, 0.8, 1.0, 1.1];
  const P = 0.056;
  const alto = (z: number) => cintura(z) - 0.022;
  const folha = (pts: readonly P2[], prof: number) => m.painel(corpo, arredondar(pts.map((q) => [...lado(q[0], q[1]), 0.008]), 0, 2), { us: S, vs: VS, prof, avesso: true, borda: completo ? [[0, 0], [0.003, -0.002], [0.006, -0.012]] : undefined });
  const cima = (de: number, ate: number): P2[] => faixa(de, ate, 3).map((z) => [z, alto(z)]);
  m.tinta(T.painelMedio, 0.8);
  folha([[0.74, 0.86], [-0.235, 0.86], ...cima(-0.24, 0.74)], P + 0.008);
  folha([[-0.25, 0.86], [-1.09, 0.86], ...cima(-1.09, -0.25)], P + 0.008);
  m.tinta(T.plastico, 0.7);
  folha([[0.74, 0.4], [-0.235, 0.4], [-0.235, 0.875], [0.74, 0.875]], P);
  folha([[-0.25, 0.4], [-0.78, 0.4], [-0.8, 0.55], [-0.9, 0.75], [-1.09, 0.875], [-0.25, 0.875]], P);
  // soleira, pilares e canto do painel, que senão mostram a chapa
  m.tinta(T.plastico, 0.5);
  const fecho = (pts: readonly P2[], prof: number) => m.painel(corpo, pts.map((q) => lado(q[0], q[1])), { us: S, vs: VS, prof, avesso: true });
  fecho([[0.84, 0.34], [-0.8, 0.34], [-0.85, 0.62], [-0.98, 0.86], [-1.2, 0.93], [-1.2, 1.2], [-0.9, 1.17], [0.84, 1.17]], P - 0.012);
  // peitoril arredondado entre o forro e o vidro
  m.tinta(T.painelMedio, 0.85);
  m.grade(
    faixa(0.8, -1.85, completo ? 12 : 7).map((z) => {
      const y = cintura(z);
      return ([[P + 0.008, y - 0.026], [P + 0.004, y - 0.002], [P - 0.012, y + 0.011], [0.011, y + 0.013]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  if (!completo) return;
  const preso = (z: number, y: number, fazer: () => void, d = P + 0.006) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  // tecido, apoio de braço com puxador em alça, bolsa e maçaneta; Z local aponta para a cabine
  for (const [z, l] of [[0.24, 1], [-0.62, 0.82]] as const) {
    preso(z - 0.12, 0.93, () => {
      m.tinta(T.tecidoEscuro, 0.75);
      m.caixa([0, 0, 0.001], [0.46 * l, 0.085, 0.012], 0);
    });
    preso(z - 0.16, 0.83, () => {
      m.tinta(T.painelMedio, 0.8);
      m.caixa([-0.02, 0, 0.032], [0.48 * l, 0.045, 0.07], 0.016);
    });
    // alça em pé na ponta do apoio, com filete claro
    preso(z + 0.1 * l, 0.87, () => {
      m.tinta(T.plastico, 0.9);
      m.tubo([[-0.03, -0.05, 0.05], [0.03, 0.0, 0.056], [0.055, 0.075, 0.046], [0.05, 0.1, 0.01]], 0.0125, 6);
      m.tinta(T.consolePrata, 0.9);
      m.caixa([0.048, 0.034, 0.0665], [0.008, 0.075, 0.004], 0, [0, 0, -0.32]);
    });
    preso(z + 0.21 * l, 0.995, () => {
      m.tinta(T.vazio, 0.3);
      m.caixa([0, 0, 0.003], [0.11, 0.045, 0.006], 0);
      m.tinta(T.consolePrata, 0.9);
      m.caixa([-0.004, 0.001, 0.011], [0.085, 0.02, 0.008], 0.003);
    });
    preso(z - 0.04, 0.53, () => {
      m.tinta(T.painelMedio, 0.6);
      m.caixa([0, 0, 0.018], [0.44 * l, 0.12, 0.042], 0);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.055, 0.02], [0.41 * l, 0.012, 0.026], 0);
    });
  }
  preso(0.6, 0.62, () => {
    m.tinta(T.plasticoGasto, 0.6);
    m.loft([[0.08, 0], [0.078, 0.01], [0.055, 0.008]].map(([r, z]) => circulo(r!, z!, 16)), 50);
  });
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.275, 1.44), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.27, 0.5), 0.075);
  const meio = fundo(corpo, ...lado(-0.25, 1.15), 0.078);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(T.forro, 0.8);
  const meia = completo ? [0, 0.3, 0.6, 0.8, 0.92] : [0, 0.5, 0.88];
  const as = linhas(meia, meia.map((k) => -k)).map((k) => k * A_TETO);
  const ws = completo ? [0.03, 0.12, 0.3, 0.6, 0.85, 1.2, 1.65, 2.05, 2.22] : [0.03, 0.3, 1.2, 2.2];
  // a última coluna de cada lado desce até o forro das colunas
  const linhasTeto = ws.map((w): P3[] => {
    const q = as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.032));
    const z = limitar(q[0]![2], Z_FIM_CALHA + 0.02, 0.8);
    const b = fundo(corpo, ...lado(z, calha.em(z) - 0.022), FORRO - 0.003);
    return [[-b[0], b[1], q[0]![2]], ...q, [b[0], b[1], q[0]![2]]];
  });
  // do fim do teto até a moldura do vidro de trás
  const sT = (x: number, y: number) => (x < 0 ? 2 * S_FIM - deTras(-x, y)[0] : deTras(x, y)[0]);
  const fim = linhasTeto[linhasTeto.length - 1]!;
  m.grade([...linhasTeto, fim.map((q) => fundo(corpo, sT(limitar(q[0], -0.58, 0.58), 1.57), 1.57, 0.031))], { fora: [0, -1, 0], limiar: 60 });
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.968, 0.02, 0.04], [0.968, 0.5], [0.968, 0.965, 0.05], [0.5, 0.968], [0.001, 0.968]], 0, completo ? 3 : 1);
  m.beirada(parabrisa, inteiro(pb), completo ? [[0, 0.0065], [0.026, 0.026], [0.06, 0.036], [0.1, 0.03]] : [[0, 0.0065], [0.08, 0.03]], { avesso: true, escurecer: false });
  m.beirada(corpo, deslocar(vaoTras(), 0.004), completo ? [[0, 0.0065], [0.02, 0.026], [0.05, 0.034]] : [[0, 0.0065], [0.05, 0.034]], { avesso: true, escurecer: false });
  // forro da tampa, abaixo do vidro
  m.tinta(T.plastico, 0.5);
  m.painel(corpo, [[S_TAMPA, 0.9], [2 * S_FIM - S_TAMPA, 0.9], [2 * S_FIM - S_TAMPA, 1.25], [S_TAMPA, 1.25]], { us: faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, 4), vs: [1.1], prof: 0.036, avesso: true });
  if (!completo) return;
  // para-sóis dobrados contra o teto e a luz de cortesia
  m.tinta(T.forro, 0.6);
  for (const x of [-0.33, 0.33]) {
    const f = teto.p(x, 0.13);
    m.caixa([x, f[1] - 0.034, f[2] - 0.045], [0.4, 0.016, 0.15], 0.006, [0.36, 0, x > 0 ? -0.05 : 0.05]);
  }
  const c = teto.p(0, 0.3);
  m.tinta(T.forro, 0.5);
  m.caixa([0, c[1] - 0.042, c[2]], [0.17, 0.018, 0.12], 0.006, [-0.06, 0, 0]);
  m.tinta(T.brancoFosco, 0.7);
  m.caixa([0, c[1] - 0.052, c[2]], [0.09, 0.006, 0.05], 0, [-0.06, 0, 0]);
}

// ------------------------------------------------------------ painel

const MEIO_PAINEL = 0.82;
/** Até onde a malha vai: a ponta entra no forro da porta. */
const PONTA_PAINEL = 0.86;
/** Perfil do painel a uma distância do centro: tampo largo, testa alta e lisa, lábio e porta-luvas recuado. */
function perfilPainel(x: number): P3[] {
  const f = limitar(Math.abs(x) / MEIO_PAINEL);
  const w = parabrisa.p(f * 0.985, 0.012);
  const canto = 0.05 * f ** 4;
  const y0 = w[1] - 0.012;
  const zb = w[2] - 0.012;
  // nicho do quadro de instrumentos
  const n = suave((0.2 - Math.abs(x - X_MOTORISTA)) / 0.02);
  return (
    [
      [zb, y0], [misturar(zb, 0.84, 0.5), misturar(y0, 1.136, 0.6)], [0.84, 1.136], [0.68, 1.122], [0.61 + n * 0.04, 1.106], [0.578 + n * 0.09, 1.086 - n * 0.02], [0.566 + n * 0.1, 1.055], [0.566 + n * 0.08, 0.99], [0.576 + n * 0.02, 0.92], [0.59, 0.888],
      [0.606, 0.876], [0.64, 0.87], [0.646, 0.78], [0.655, 0.66], [0.78, 0.6],
    ] as P2[]
  ).map(([z, y]): P3 => {
    const q: P3 = [x, y, z + (z < 0.7 ? canto : 0)];
    const parede = noLado(Math.min(q[2], 0.95), q[1])[0] - 0.024;
    return [limitar(x, -parede, parede), q[1], q[2]];
  });
}

function painel(m: Malha, completo: boolean) {
  const xs = completo ? [0, 0.18, 0.2, 0.3, 0.46, 0.56, 0.58, 0.72, PONTA_PAINEL] : [0, 0.45, PONTA_PAINEL];
  const todos = linhas(xs, xs.map((x) => -x));
  m.tinta(T.painelMedio, 0.75);
  m.grade(todos.map(perfilPainel), { fora: [0, 0.5, -1], limiar: 34, ao: (_i, j) => [0.62, 0.7, 0.78, 0.82, 0.85, 0.85, 0.82, 0.76, 0.66, 0.5, 0.25, 0.2, 0.32, 0.25, 0.08][j]! });
  if (!completo) return;
  // porta-luvas com o puxador em fenda e a costura da testa
  m.tinta(T.plastico, 0.6);
  m.caixa([-0.44, 0.765, 0.644], [0.5, 0.17, 0.018], 0.006, [-0.06, 0, 0]);
  m.tinta(T.vazio, 0.3);
  m.caixa([-0.36, 0.822, 0.6335], [0.13, 0.026, 0.004], 0, [-0.06, 0, 0]);
  // capa dos joelhos do motorista
  m.tinta(T.plastico, 0.55);
  m.caixa([X_MOTORISTA + 0.02, 0.785, 0.63], [0.44, 0.17, 0.03], 0, [-0.05, 0, 0]);
  // saídas de ar das pontas, viradas para dentro
  for (const l of [1, -1]) saidaDeAr(m, giro(0.08, [l * 0.705, 1.015, 0.562], l * 0.2), 0.108, 0.136);
}

/** Saída de ar oitavada: moldura prata, fundo preto, aletas deitadas e o pino no meio. −Z olha para o motorista. */
function saidaDeAr(m: Malha, onde: Matrix4, l: number, a: number) {
  const c = Math.min(l, a) * 0.3;
  const oito = (d: number, z: number): P3[] => {
    const [x, y, q] = [l / 2 - d, a / 2 - d, c - d * 0.6];
    return ([[x, y - q], [x - q, y], [-x + q, y], [-x, y - q], [-x, -y + q], [-x + q, -y], [x - q, -y], [x, -y + q]] as P2[]).map(([u, v]) => [u, v, z]);
  };
  m.com(onde, () => {
    m.tinta(T.plastico, 0.85);
    m.grade([oito(-0.012, 0.03), oito(-0.012, -0.004), oito(0, -0.008)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
    m.tinta(T.consolePrata, 1);
    m.grade([oito(0, -0.008), oito(0.002, -0.0125), oito(0.0065, -0.0125), oito(0.008, -0.006)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
    m.tinta(T.plastico, 0.5);
    m.grade([oito(0.008, -0.006), oito(0.011, 0.016)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
    m.tinta(T.vazio, 0.1);
    m.tampa(oito(0.011, 0.016), [0, 0, -1]);
    m.tinta(T.plastico, 0.9);
    for (const k of [-0.32, -0.16, 0, 0.16, 0.32]) {
      const [y, x] = [k * a, (l / 2 - 0.011) * (Math.abs(k) > 0.3 ? 0.84 : 1)];
      m.grade([-x, x].map((q): P3[] => [[q, y + 0.005, 0.008], [q, y + 0.002, -0.004], [q, y - 0.002, -0.004], [q, y - 0.002, 0.008]]), { fora: [0, 0.3, -1], limiar: 40 });
    }
    m.tinta(T.plastico, 0.9);
    m.caixa([0, 0, -0.004], [0.007, a * 0.74, 0.006], 0);
    m.tinta(T.consolePrata, 0.8);
    m.tampa(circulo(0.007, -0.0092, 10), [0, 0, -1]);
    m.grade([circulo(0.007, -0.0092, 10), circulo(0.0085, -0.004, 10)], { fechaJ: true, fora: 'eixo', limiar: 40 });
  });
}

/** Capela larga do quadro de instrumentos: aba por cima, laterais e o fundo preto em volta da tela. */
function quadro(m: Malha) {
  const arco = (l: number, y0: number, y1: number, z: number, r: number): P3[] => arredondar([[-l / 2 - 0.006, y0], [-l / 2, y1, r], [l / 2, y1, r], [l / 2 + 0.006, y0]], 0, 4).map(([x, y]) => [X_MOTORISTA + x, y, z]);
  m.tinta(T.painelMedio, 0.85);
  m.grade([arco(0.36, 1.05, 1.112, 0.78, 0.04), arco(0.395, 0.95, 1.12, 0.66, 0.05), arco(0.4, 0.9, 1.121, 0.552, 0.055), arco(0.396, 0.9, 1.117, 0.545, 0.053), arco(0.38, 0.905, 1.106, 0.549, 0.046)], { fora: [0, 1, 0], limiar: 55 });
  m.tinta(T.plastico, 0.4);
  m.grade([arco(0.38, 0.905, 1.106, 0.549, 0.046), arco(0.335, 0.93, 1.073, 0.642, 0.012)], { fora: [0, -1, -0.3], limiar: 60 });
  m.com(giro(QUADRO.giro, QUADRO.centro).multiply(DE_COSTAS), () => {
    m.tinta(T.pretoBrilho, 0.7);
    m.caixa([0, -0.002, -0.006], [0.336, 0.15, 0.0125], 0);
  });
  // rampa entre a tela e a coluna
  m.tinta(T.plastico, 0.5);
  m.grade([[0.935, 0.592], [0.912, 0.556], [0.888, 0.55]].map(([y, z]) => [-0.2, 0, 0.2].map((x): P3 => [X_MOTORISTA + x, y!, z!])), { fora: [0, 1, -1], limiar: 40 });
}

const disco = (m: Malha, x: number, y: number, z: number, r: number, h: number, topo = T.plastico, n = 12) => {
  m.tinta(T.consolePrata, 0.9);
  m.grade([circulo(r * 1.12, z, n), circulo(r * 1.1, z - 0.003, n), circulo(r, z - 0.0035, n)].map((c) => c.map((q): P3 => [q[0] + x, q[1] + y, q[2]])), { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
  m.tinta(topo, 0.85);
  m.grade([circulo(r, z - 0.0035, n), circulo(r * 0.95, z - h, n), circulo(r * 0.82, z - h - 0.0015, n)].map((c) => c.map((q): P3 => [q[0] + x, q[1] + y, q[2]])), { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
  m.tampa(circulo(r * 0.82, z - h - 0.0015, n).map((q): P3 => [q[0] + x, q[1] + y, q[2]]), [0, 0, -1]);
};

/** Miolo do painel: tela alta entre as duas saídas de ar, teclas, bandeja e o filete prata que contorna tudo. */
function miolo(p: Pecas) {
  const m = p.paleta;
  const onde = giro(0.14, [0, 1.012, 0.545]);
  const meia: P2[] = macio([[0.001, 0.106], [0.19, 0.1, 0.04], [0.226, 0.02, 0.05], [0.208, -0.075, 0.05], [0.14, -0.142, 0.03], [0.001, -0.146]], 3);
  const volta = [...meia, ...[...meia].reverse().map(([x, y]): P2 => [-x, y])];
  const anel = (d: number, z: number) => (d ? deslocar(volta, d) : volta).map(([x, y]): P3 => [x, y, z]);
  m.com(onde, () => {
    m.tinta(T.painelMedio, 0.8);
    m.grade([anel(0.004, 0.09), anel(0, 0.0), anel(-0.004, -0.005)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
    m.tinta(T.consolePrata, 1);
    m.grade([anel(-0.004, -0.005), anel(-0.006, -0.0085), anel(-0.011, -0.0085), anel(-0.013, -0.003)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
    m.tinta(T.plastico, 0.75);
    m.tampa(anel(-0.013, -0.003), [0, 0, -1]);
    // bandeja aberta embaixo das teclas
    m.tinta(T.vazio, 0.12);
    m.caixa([0, -0.107, -0.002], [0.23, 0.036, 0.006], 0, undefined, ([x, y, z]) => [x * (1 - 0.16 * (0.5 - (y + 0.107) / 0.036)), y, z]);
    // tela e fileira de teclas
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, 0.032, -0.012], [0.222, 0.146, 0.03], 0.006);
    m.tinta(T.plastico, 0.8);
    m.caixa([0, -0.064, -0.008], [0.226, 0.036, 0.024], 0.005);
    disco(m, 0.096, -0.064, -0.02, 0.0135, 0.012);
    disco(m, -0.096, -0.064, -0.02, 0.0135, 0.012);
    m.caixa([0.162, -0.08, -0.004], [0.034, 0.034, 0.006], 0.002);
  });
  for (const l of [1, -1]) saidaDeAr(m, onde.clone().multiply(new Matrix4().makeTranslation(l * 0.163, 0.018, -0.004)), 0.074, 0.132);
  p.placas.com(onde, () => {
    p.placas.retangulo([0, 0.034, -0.0274], 0.205, 0.129, [0, Math.PI, 0], JANELAS.tela);
    p.placas.retangulo([0, -0.064, -0.0204], 0.152, 0.024, [0, Math.PI, 0], JANELAS.teclas);
    const [u0, v0, u1, v1] = JANELAS.partida;
    p.placas.tampa(circulo(0.0145, 0, 16).map(([x, y]): P3 => [x + 0.162, y - 0.08, -0.0082]), [0, 0, -1], (q) => [misturar(u1, u0, (q[0] - 0.162) / 0.032 + 0.5), misturar(v0, v1, (q[1] + 0.08) / 0.032 + 0.5)]);
  });
}

/** Ar, tomadas, console com o seletor redondo, porta-copos e apoio de braço. */
function consoleBaixo(p: Pecas) {
  const m = p.paleta;
  const onde = giro(0.1, [0, 0.815, 0.602]);
  m.com(onde, () => {
    m.tinta(T.plastico, 0.6);
    m.caixa([0, -0.05, 0.034], [0.262, 0.2, 0.06], 0.012, undefined, ([x, y, z]) => [x * (1 - 0.1 * (0.5 - (y + 0.05) / 0.2)), y, z]);
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, 0, 0.002], [0.226, 0.058, 0.016], 0.004);
    disco(m, 0.086, 0, -0.006, 0.0195, 0.014);
    disco(m, -0.086, 0, -0.006, 0.0195, 0.014);
  });
  p.placas.com(onde, () => {
    p.placas.retangulo([0, 0, -0.0064], 0.13, 0.042, [0, Math.PI, 0], JANELAS.clima);
    p.placas.retangulo([0, -0.068, 0.0036], 0.14, 0.035, [0, Math.PI, 0], JANELAS.portas);
  });
  // corpo do console e a chapa prata com o miolo preto
  m.tinta(T.plastico, 0.5);
  m.caixa([0, 0.5, 0.21], [0.236, 0.34, 0.82], 0.018);
  m.tinta(T.consolePrata, 0.85);
  m.caixa([0, 0.6705, 0.24], [0.2, 0.008, 0.46], 0.003);
  m.tinta(T.plastico, 0.7);
  m.caixa([0.047, 0.6735, 0.22], [0.084, 0.008, 0.36], 0);
  m.caixa([-0.047, 0.6735, 0.22], [0.084, 0.008, 0.36], 0);
  // filetes que descem do painel e abraçam o console
  m.tinta(T.consolePrata, 0.9);
  for (const l of [1, -1]) m.tubo([[l * 0.126, 0.87, 0.6], [l * 0.121, 0.745, 0.585], [l * 0.116, 0.676, 0.47], [l * 0.113, 0.674, 0.0]], 0.0055, 5);
  const deitado = (x: number, y: number, z: number) => giro(-Math.PI / 2, [x, y, z]);
  // seletor giratório: base, saia serrilhada e topo impresso
  m.com(deitado(0.047, 0.677, 0.27), () => {
    m.tinta(T.consolePrata, 0.9);
    m.grade([circulo(0.0385, 0, 20), circulo(0.0375, 0.004, 20), circulo(0.0335, 0.0045, 20)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.plastico, 0.9);
    m.grade([circulo(0.0335, 0.0045, 20), circulo(0.0325, 0.026, 20), circulo(0.031, 0.028, 20)], { fechaJ: true, fora: 'eixo', limiar: 40 });
  });
  p.placas.com(deitado(0.047, 0.7052, 0.27).multiply(new Matrix4().makeRotationZ(Math.PI)), () => {
    const [u0, v0, u1, v1] = JANELAS.cambio;
    p.placas.tampa(circulo(0.031, 0, 20), [0, 0, 1], (q) => [misturar(u0, u1, q[0] / 0.062 + 0.5), misturar(v0, v1, q[1] / 0.062 + 0.5)]);
  });
  // porta-copos
  for (const z of [0.29, 0.195])
    m.com(deitado(-0.047, 0.6775, z), () => {
      m.tinta(T.consolePrata, 0.8);
      m.grade([circulo(0.0405, 0, 18), circulo(0.0395, 0.0025, 18), circulo(0.0365, 0.0025, 18), circulo(0.036, 0.0006, 18)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
      m.tinta(T.vazio, 0.1);
      m.tampa(circulo(0.036, 0.0006, 18), [0, 0, 1]);
    });
  // freio de estacionamento elétrico e teclas de tração
  m.tinta(T.consolePrata, 0.7);
  m.caixa([0.047, 0.679, 0.185], [0.026, 0.006, 0.03], 0);
  m.tinta(T.vazio, 0.5);
  for (const x of [0.028, 0.066]) m.caixa([x, 0.6785, 0.14], [0.03, 0.004, 0.02], 0);
  // apoio de braço com tampa estofada
  m.tinta(T.plastico, 0.5);
  m.caixa([0, 0.57, -0.28], [0.21, 0.3, 0.36], 0);
  m.tinta(T.tecidoEscuroLado, 0.8);
  m.caixa([0, 0.75, -0.25], [0.2, 0.06, 0.34], 0.02);
}

function pedais(m: Malha) {
  ([[0.42, 0.53, 0.115, 0.055], [0.275, 0.52, 0.052, 0.15]] as const).forEach(([x, y, l, a]) => {
    m.tinta(T.borracha, 0.4);
    m.caixa([x, y, 0.76], [l, a, 0.014], 0, [0.62, 0, 0]);
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.77], [x, 0.67, 0.82], [x, 0.79, 0.8]], 0.007, 4);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = [[0.98, 0.9], [0.95, 0.66], [0.88, 0.53], [0.72, 0.375], [0.45, 0.36], [-0.55, 0.36], [-0.63, 0.46], [-1.05, 0.5], [-1.12, 0.86]];
  m.grade(
    perfil.map(([z, y]) =>
      [-1, -0.4, 0, 0.4, 1].map((k): P3 => {
        // o assoalho para nas caixas de roda
        const meia = z > 0.84 ? 0.43 : z < -0.9 ? 0.53 : 0.86;
        return [k * meia, y, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
  // fecho entre o assoalho e a porta, na frente da caixa de roda
  for (const l of [1, -1]) m.grade(([[0.87, 0.78], [0.62, 0.855], [0.43, 0.9]] as P2[]).map(([x, z]) => [0.34, 0.95].map((y): P3 => [x * l, y, z])), { fora: [-l, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const PANO = { lado: T.tecidoEscuroLado, miolo: T.tecidoEscuro, listra: T.tecidoEscuro };

function bancoDianteiro(m: Malha, completo: boolean) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.12), -Math.sin(0.12)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  const corta = <X,>(l: X[]) => (completo ? l : l.filter((_, i) => i !== 1 && i !== l.length - 2));
  almofada(m, corta([a(-0.36, 0.6, 0.42, 0.05, 0), a(-0.33, 0.605, 0.5, 0.13, 0.014), a(-0.14, 0.618, 0.53, 0.155, 0.032), a(0.06, 0.636, 0.53, 0.16, 0.028), a(0.15, 0.646, 0.51, 0.145, 0.012), a(0.195, 0.638, 0.46, 0.08, 0)]), 0.6, completo ? 2 : 1, 0.6, PANO, 18);
  const inc = 0.33;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.61, -0.345];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  almofada(m, corta([e(0, 0.42, 0.06, 0), e(0.04, 0.48, 0.135, 0.014), e(0.21, 0.52, 0.145, 0.042), e(0.42, 0.51, 0.13, 0.034), e(0.58, 0.45, 0.11, 0.012), e(0.632, 0.4, 0.08, 0), e(0.648, 0.35, 0.035, 0)]), 0.52, completo ? 3 : 1, 0.65, PANO, 20);
  // apoio de cabeça com hastes
  const c0 = soma(soma(pe, sobe, 0.765), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, completo ? [ap(-0.082, 0.19, 0.035), ap(-0.064, 0.24, 0.085), ap(-0.01, 0.262, 0.1), ap(0.05, 0.25, 0.092), ap(0.08, 0.19, 0.04)] : [ap(-0.07, 0.23, 0.06), ap(0.07, 0.23, 0.07)], 0.5, 1, 0.7, PANO, 18);
  if (!completo) return;
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.6), [l, 0, 0]), soma(soma(pe, sobe, 0.71), [l, 0, 0.006])], 0.0055, 5);
  m.tinta(T.plastico, 0.35);
  for (const l of [-0.255, 0.255]) m.caixa([x + l, 0.55, -0.12], [0.03, 0.11, 0.42], 0);
  m.tinta(T.acoPreto, 0.25);
  m.caixa([x, 0.44, -0.08], [0.4, 0.14, 0.44], 0);
}

function bancoTraseiro(m: Malha, completo: boolean) {
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba: 0 });
  almofada(m, completo ? [s(-1.06, 0.64, 1.02, 0.08), s(-0.88, 0.646, 1.16, 0.165), s(-0.76, 0.652, 1.3, 0.17), s(-0.62, 0.66, 1.28, 0.15), s(-0.58, 0.65, 1.22, 0.08)] : [s(-1.0, 0.64, 1.06, 0.14), s(-0.58, 0.655, 1.26, 0.14)], 0.88, completo ? 4 : 1, 0.5, PANO, 18);
  const inc = 0.36;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.66, -1.03];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, completo ? [e(0, 1.02, 0.08), e(0.05, 1.06, 0.13), e(0.44, 1.2, 0.12), e(0.52, 1.12, 0.08), e(0.545, 1.06, 0.04)] : [e(0, 1.04, 0.1), e(0.5, 1.14, 0.09)], 0.88, completo ? 4 : 1, 0.6, PANO, 18);
  for (const x of completo ? [-0.38, 0, 0.38] : [-0.38, 0.38]) {
    const c0 = soma(soma(pe, sobe, 0.6), f, 0.01);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    almofada(m, completo ? [ap(-0.055, 0.2, 0.03), ap(-0.035, 0.25, 0.075), ap(0.05, 0.25, 0.075), ap(0.075, 0.2, 0.03)] : [ap(-0.05, 0.22, 0.05), ap(0.07, 0.22, 0.05)], 0.5, 1, 0.65, PANO, 12);
  }
  // tampão de enrolar do porta-malas e o fundo atrás do encosto
  m.tinta(T.carpete, 0.7);
  m.grade([[-1.24, 0.78], [-1.72, 0.74], [-1.98, 0.66]].map(([z, x]) => [-1, 0, 1].map((k): P3 => [k * x!, 1.09, z!])), { fora: [0, 1, 0] });
  m.tinta(T.carpete, 0.35);
  m.grade([0.55, 1.1].map((y) => [-1, 0, 1].map((k): P3 => [k * (y > 1 ? 0.8 : 0.52), y, -1.26])), { fora: [0, 0, -1] });
}

// ------------------------------------------------------------ volante

/** Eixo da coluna em espaço do carro, com Z local entrando nela, igual ao do volante. */
const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Parte que não gira: capa da coluna e alavancas. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 2).map(([x, y]) => [x, y - 0.012, z]);
    m.loft([capa(0.045, 0.1, 0.09), capa(0.052, 0.12, 0.11), capa(0.3, 0.14, 0.13)], 50);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.07], [l * 0.13, 0.03, 0.062], [l * 0.172, 0.036, 0.056]], (i) => [0.007, 0.0075, 0.0085][i]!, 6);
      m.tubo([[l * 0.172, 0.036, 0.056], [l * 0.205, 0.04, 0.051]], 0.0115, 7, { tampa: true });
    }
  });
}

/** Aro grosso, almofada em trapézio com insígnia, raios de lado com teclas e o raio de baixo em V prata. */
export function construirVolante(m: Malha) {
  const R = 0.184;
  m.tinta(T.plastico, 0.85);
  m.grade(
    faixa(0, 1, m.leve ? 16 : 34).map((k) => {
      const a = k * 2 * Math.PI;
      return faixa(0, 1, m.leve ? 5 : 8).slice(0, -1).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = R + 0.0142 * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), 0.0172 * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  // almofada: larga em cima, estreita embaixo
  const pad = macio([[-0.083, 0.052, 0.022], [0.083, 0.052, 0.022], [0.078, -0.012, 0.03], [0.044, -0.084, 0.018], [-0.044, -0.084, 0.018], [-0.078, -0.012, 0.03]], m.leve ? 1 : 3);
  const anel = (d: number, z: number, arco = 0) => (d ? deslocar(pad, d) : pad).map(([x, y]): P3 => [x, y, z - arco * (1 - (x / 0.083) ** 2)]);
  m.tinta(T.painelMedio, 0.9);
  m.grade([anel(-0.006, 0.034), anel(0, 0.02), anel(0, -0.008), anel(-0.004, -0.015, 0.002), anel(-0.014, -0.02, 0.004), anel(-0.036, -0.022, 0.006)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  m.tampa(anel(-0.036, -0.022, 0.006), [0, 0, -1]);
  if (m.leve) return;
  emblema(m, [0, 0.006, -0.0275], [0, 0, -1], 0.019, 14);
  for (const l of [1, -1]) {
    // raio de lado, um pouco caído, com o módulo de teclas e o filete prata
    m.tinta(T.plastico, 0.8);
    m.loft(([[0.07, 0.004, 0.036, 0.006], [0.12, 0.002, 0.034, 0.004], [0.158, 0.0, 0.026, 0.002], [0.178, 0.0, 0.03, 0.0]] as const).map(([x, y, h, z]) => retArredondado(0.018, h * 2, 0.007, 1).map(([u, v]): P3 => [l * x, y + v, z + u])), 50);
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([l * 0.112, 0.004, -0.0085], [0.054, 0.058, 0.01], 0.004);
    m.tinta(T.painelClaro, 0.9);
    for (const y of [0.021, 0.005]) for (const x of [0.1, 0.124]) m.caixa([l * x, y, -0.0145], [0.02, 0.0125, 0.004], 0);
    m.tinta(T.consolePrata, 1);
    m.caixa([l * 0.112, -0.0105, -0.0145], [0.052, 0.0035, 0.003], 0);
    m.tinta(T.painelClaro, 0.9);
    m.caixa([l * 0.112, -0.019, -0.0142], [0.044, 0.009, 0.004], 0);
    // perna prata do V
    m.tinta(T.consolePrata, 1);
    m.loft(([[0.043, -0.074, -0.009], [0.034, -0.12, -0.006], [0.025, -0.166, -0.002]] as const).map(([x, y, z]) => retArredondado(0.011, 0.012, 0.003, 1).map(([u, v]): P3 => [l * x + u, y, z + v])), 50);
  }
  m.loft([-0.03, 0.03].map((x) => retArredondado(0.011, 0.01, 0.003, 1).map(([u, v]): P3 => [x, -0.167 + v, -0.002 + u])), 50);
  m.tinta(T.plastico, 0.6);
  m.grade([[0.04, -0.075, 0.0], [0.024, -0.168, 0.004]].map(([x, y, z]) => [-x!, x!].map((q): P3 => [q, y!, z!])), { fora: [0, 0, -1] });
  m.tinta(T.plastico, 0.5);
  m.grade([circulo(0.05, 0.05, 14), circulo(0.064, 0.044, 14), circulo(0.064, 0.02, 14)], { fechaJ: true, fora: 'eixo', limiar: 40 });
}
