/** Cabine: painel em dois tons com saídas de ar redondas, quadro de luz azul, visor azul-escuro e câmbio manual. */
import { Euler, Matrix4 } from 'three';
import { almofada } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva } from '../comum/curva';
import { macio, presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { contorno, vaoTras } from './carroceria';
import { baseVidro, calha, corpo, deTras, EIXO_T, lado, noLado, parabrisa, peVidro, S_FIM, S_TAMPA, teto, tt, Y_ARCO, Z_FIM_CALHA } from './forma';
import { criarQuadro, JANELAS } from './mostradores';

export const X_MOTORISTA = 0.36;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.922, 0.335];
export const INCLINACAO_VOLANTE = 0.42;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'YXZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);

/** Quadro de instrumentos: X local para a direita do motorista, Z local para ele. */
const QUADRO = { centro: [X_MOTORISTA, 0.8925, 0.629] as P3, giro: 0.42, l: 0.302, a: 0.1258 };
const noQuadro = () => giro(QUADRO.giro, QUADRO.centro).multiply(DE_COSTAS);
export const painelVivo = (): PainelVivo => criarQuadro(noQuadro().multiply(new Matrix4().makeTranslation(0, 0, 0.0012)), QUADRO.l, QUADRO.a);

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
    capelinha(m);
    torre(p);
    radio(p);
    consoleBaixo(p);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

const FORRO = 0.032;
function forros(m: Malha, completo: boolean) {
  const S = linhas(sZ(completo ? [0.9, 0.7, 0.45, 0.1, -0.35, -0.8, -1.1, -1.3, -1.5] : [0.7, 0.2, -0.4, -1.0]), [S_TAMPA]);
  const VS = completo ? [1.09, 1.19, 1.29, 1.37] : [1.2];
  const v = contorno(m.leve).vidrosLaterais;
  const vaos = [v.frente, v.tras, v.vigia].map((c) => deslocar(c, 0.006));
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(0.98, -1.5, completo ? 9 : 4).map((z) => lado(z, baseVidro.em(limitar(z, -1.5, 0.75)) - 0.006)), [S_TAMPA, tt(1.05)], [S_TAMPA, tt(1.18)], [S_TAMPA, tt(1.35)], lado(-1.37, calha.em(-1.37) - 0.004), lado(-1.33, calha.em(-1.33) - 0.004),
    ...faixa(Z_FIM_CALHA, 0.98, completo ? 18 : 8).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: VS, prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, completo ? [[0.0105, 0.0105], [0.004, 0.016], [0, FORRO]] : [[0.0105, 0.0105], [0, FORRO]], { paraDentro: true, escurecer: false });
  // caixa de roda traseira forrada
  m.tinta(T.carpete, 0.5);
  const arco = (x: number, r = 0.402) =>
    faixa(14, 164, completo ? 10 : 5).map((g): P3 => {
      const [y, z] = [Y_ARCO + r * Math.sin((g * Math.PI) / 180), EIXO_T + r * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, noLado(z, y)[0] - 0.05), y, z];
    });
  m.grade([arco(0.82), arco(0.52), arco(0.5, 0.385), arco(0.498, 0.1)], { fora: [-0.3, 1, 0], limiar: 40 });
  if (!completo) return;
  m.painel(corpo, [lado(-1.05, 0.69), lado(-1.25, 0.695), lado(-1.37, 0.686), lado(-1.47, 0.64), lado(-1.57, 0.565), [S_TAMPA, tt(0.48)], [S_TAMPA, tt(1.075)], lado(-1.45, 1.07), lado(-1.05, 1.035)], { us: S, vs: [0.7, 0.85], prof: 0.045, avesso: true });
  // alça no teto
  m.tinta(T.forro, 0.55);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.042), FORRO + d);
  for (const z of [0.02, -0.66]) m.tubo([q(z, 0), q(z - 0.012, 0.026), q(z - 0.15, 0.026), q(z - 0.162, 0)], 0.0075, 5);
}

function portas(m: Malha, completo: boolean) {
  const S = sZ(completo ? [0.6, 0.35, 0.1, -0.2, -0.5, -0.8] : [0.4, -0.2, -0.7]);
  const VS = completo ? [0.5, 0.7, 0.85] : [0.7];
  const P = 0.054;
  const alto = (z: number) => baseVidro.em(Math.min(z, 0.75)) - 0.02;
  if (!completo) {
    m.tinta(T.tecido, 0.7);
    m.painel(corpo, [lado(1.0, 0.24), lado(-1.3, 0.24), ...faixa(-1.3, 1.0, 4).map((z) => lado(z, alto(z)))], { us: S, vs: VS, prof: P, avesso: true });
    return;
  }
  const cima = (de: number, ate: number) => faixa(de, ate, 4).map((z) => lado(z, alto(z)));
  const folha = (de: number, ate: number, y0: number, y1: number | null, prof: number) =>
    m.painel(corpo, arredondar([lado(de, y0), lado(ate, y0), ...(y1 === null ? cima(ate, de) : [lado(ate, y1), lado(de, y1)])].map((q) => [...q, 0.006]), 0, 2), { us: S, vs: VS, prof, avesso: true, borda: [[0, 0], [0.004, -0.002], [0.006, -0.012]] });
  // folha de cima escura, folha de baixo clara: os mesmos dois tons do painel
  m.tinta(T.painel, 0.8);
  folha(0.8, -0.16, 0.76, null, P + 0.008);
  folha(-0.18, -1.12, 0.76, null, P + 0.008);
  m.tinta(T.tecido, 0.68);
  folha(0.8, -0.16, 0.25, 0.775, P);
  // a de trás acaba na diagonal da caixa de roda
  m.painel(corpo, [[-0.18, 0.25], [-0.8, 0.25], [-0.875, 0.33], [-0.91, 0.47], [-0.98, 0.575], [-1.0, 0.595], [-1.0, 0.775], [-0.18, 0.775]].map(([z, y]) => lado(z!, y!)), { us: S, vs: VS, prof: P, avesso: true, borda: [[0, 0], [0.004, -0.002], [0.006, -0.012]] });
  // pilares e pé da cabine, que senão mostram a chapa
  m.tinta(T.painelMedio, 0.55);
  const tapa = (d: number, ...pts: P2[]) => m.painel(corpo, pts.map(([z, y]) => lado(z, y)), { us: S, vs: VS, prof: d, avesso: true });
  tapa(P - 0.012, [-0.13, 0.2], [-0.21, 0.2], [-0.21, 0.99], [-0.13, 0.99]);
  tapa(P - 0.012, [-0.96, 0.55], [-1.07, 0.645], [-1.17, 0.685], [-1.3, 0.69], [-1.3, 1.03], [-0.96, 1.03]);
  tapa(P - 0.012, [0.85, 0.2], [-0.84, 0.2], [-0.86, 0.31], [0.85, 0.31]);
  tapa(P - 0.004, [0.87, 0.24], [0.77, 0.24], [0.77, 0.965], [1.0, 0.965], [1.0, 0.62], [0.89, 0.42]);
  // peitoril arredondado entre o forro e o vidro
  m.tinta(T.painel, 0.85);
  m.grade(
    faixa(0.86, -1.5, 14).map((z) => {
      const y = baseVidro.em(limitar(z, -1.5, 0.75));
      return ([[P + 0.008, y - 0.026], [P + 0.005, y - 0.003], [P - 0.006, y + 0.0105], [FORRO - 0.004, y + 0.0135], [0.0105, y + 0.0125]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  const preso = (z: number, y: number, fazer: () => void, d = P + 0.006) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  for (const [z, l] of [[0.24, 1], [-0.62, 0.84]] as const) {
    preso(z - 0.16, 0.69, () => {
      m.tinta(T.tecidoEscuroLado, 0.85);
      m.caixa([0, 0.012, 0.001], [0.46 * l, 0.11, 0.012], 0.006);
      m.tinta(T.painelMedio, 0.8);
      m.caixa([-0.02, -0.062, 0.03], [0.5 * l, 0.045, 0.066], 0.016);
    });
    // puxador prata em diagonal, que sai do apoio
    preso(z + 0.13 * l, 0.71, () => {
      m.tinta(T.calota, 0.85);
      m.tubo([[0.03, -0.07, 0.012], [0.028, -0.05, 0.05], [0.0, 0.03, 0.056], [-0.012, 0.075, 0.046], [-0.016, 0.09, 0.012]], 0.0085, 6);
    });
    preso(z + 0.06 * l, 0.845, () => {
      m.tinta(T.vazio, 0.3);
      m.caixa([0, 0, 0.003], [0.12, 0.05, 0.006], 0.003);
      m.tinta(T.calota, 0.9);
      m.caixa([-0.004, 0.002, 0.012], [0.084, 0.02, 0.009], 0.004);
    });
    if (z < 0) continue;
    preso(z - 0.08, 0.37, () => {
      m.tinta(T.painelMedio, 0.6);
      m.caixa([0, 0, 0.018], [0.5 * l, 0.11, 0.042], 0.014);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.05, 0.02], [0.47 * l, 0.012, 0.026], 0.003);
    });
  }
  const alto2 = (z: number, y: number, r: number, d: number) =>
    preso(z, y, () => {
      m.tinta(T.plastico, 0.65);
      m.grade([[1, 0], [0.97, 0.008], [0.84, 0.01], [0.7, 0.006], [0.02, 0.0075]].map(([k, q]) => circulo(r * k!, q!, 14)), { fechaJ: true, fora: [0, 0, 1], limiar: 50, ao: (i) => [0.5, 1, 1, 0.5, 0.8][i]! });
    }, d);
  alto2(0.68, 0.45, 0.078, P + 0.004);
  // tweeter no pé da coluna, à vista do motorista
  alto2(0.715, 1.012, 0.03, 0.03);
  preso(0.12, 0.69, () => {
    m.tinta(T.plastico, 0.85);
    for (const k of [-0.022, 0.022]) for (const q of [0.016, 0.05]) m.caixa([k, -0.0395, q], [0.034, 0.007, 0.024], 0, [0, 0, 0.1]);
  });
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.24, 1.2), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.26, 0.36), 0.075);
  const meio = fundo(corpo, ...lado(-0.245, 0.98), 0.075);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, misturar3(meio, pe, 0.5), pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(T.forro, 0.8);
  const as = completo ? [-1, -0.94, -0.8, -0.5, 0, 0.5, 0.8, 0.94, 1] : [-1, -0.5, 0.5, 1];
  const ws = completo ? [0.015, 0.06, 0.14, 0.26, 0.4, 0.55, 0.7, 0.85, 0.985] : [0.015, 0.45, 0.985];
  // a última coluna de cada lado desce até o forro das colunas
  const beira = (q: P3[]): P3[] => {
    const z = limitar(q[0]![2], Z_FIM_CALHA + 0.02, 1);
    const b = fundo(corpo, ...lado(z, calha.em(z) - 0.03), FORRO - 0.003);
    return [[-b[0], b[1], q[0]![2]], ...q, [b[0], b[1], q[0]![2]]];
  };
  const linhasTeto = ws.map((w) => beira(as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.028))));
  // na frente encosta no fim da moldura do para-brisa
  linhasTeto.unshift(beira(as.map((a) => fundo(parabrisa, a, 0.985, 0.014))));
  // do fim do teto até a moldura do vidro de trás
  const fim = linhasTeto[linhasTeto.length - 1]!;
  const mold = as.map((a): P3 => {
    const s = a < 0 ? 2 * S_FIM - deTras(-a * 0.46, 1.33)[0] : deTras(a * 0.46, 1.33)[0];
    return fundo(corpo, s, tt(1.33), 0.026);
  });
  const quina = (x: number, y: number) => fundo(corpo, ...deTras(x, y), FORRO - 0.001);
  const comQuina = (l: P3[], q: P3): P3[] => [[-q[0], q[1], q[2]], ...l, q];
  const passo = fim.slice(1, -1).map((q, i) => misturar3(q, mold[i]!, 0.6));
  const meio = fim.slice(1, -1).map((q, i) => misturar3(q, mold[i]!, 0.25));
  m.grade([...linhasTeto, comQuina(meio, fundo(corpo, ...lado(-1.35, calha.em(-1.35) - 0.03), FORRO - 0.003)), comQuina(passo, quina(0.56, 1.33)), comQuina(mold, quina(0.54, 1.29))], { fora: [0, -1, 0], limiar: 60 });
  if (!completo) return;
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([...[0.001, 0.4, 0.65, 0.82].map((a) => [a, peVidro(a) + 0.004]), [0.968, 0.025, 0.02], [0.968, 0.5], [0.968, 0.965, 0.05], [0.5, 0.968], [0.001, 0.968]], 0, 3);
  m.beirada(parabrisa, inteiro(pb), [[0, 0.0065], [0.008, 0.016], [0.03, 0.028], [0.075, 0.034]], { avesso: true, escurecer: false });
  m.beirada(corpo, deslocar(vaoTras(), 0.004), [[0, 0.0065], [0.004, 0.016], [0.02, 0.03]], { avesso: true, escurecer: false });
  // colunas de trás, dos lados do vidro
  m.painel(corpo, [[S_TAMPA - 0.01, tt(1.06)], [2 * S_FIM - S_TAMPA + 0.01, tt(1.06)], [2 * S_FIM - S_TAMPA + 0.01, tt(1.352)], [S_TAMPA - 0.01, tt(1.352)]], { us: faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, 8), vs: [tt(1.15), tt(1.25)], prof: 0.029, avesso: true, furos: [deslocar(vaoTras(), 0.018)] });
  // forro da tampa, abaixo do vidro
  m.tinta(T.painelMedio, 0.5);
  m.painel(corpo, [[S_TAMPA, tt(0.6)], [2 * S_FIM - S_TAMPA, tt(0.6)], [2 * S_FIM - S_TAMPA, tt(1.08)], [S_TAMPA, tt(1.08)]], { us: faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, 4), vs: [0.7, 0.85, 0.95].map(tt), prof: 0.034, avesso: true });
  // para-sóis dobrados contra o teto e luz de cortesia
  m.tinta(T.forro, 0.6);
  for (const x of [-0.3, 0.3]) {
    const f = teto.p(x / 0.57, 0.05);
    m.caixa([x, f[1] - 0.03, f[2] - 0.075], [0.36, 0.014, 0.14], 0.006, [-0.2, 0, x > 0 ? -0.04 : 0.04]);
  }
  const c = teto.p(0, 0.1);
  m.tinta(T.forro, 0.5);
  m.caixa([0, c[1] - 0.036, c[2] - 0.02], [0.17, 0.016, 0.1], 0.006, [-0.2, 0, 0]);
  m.tinta(T.brancoFosco, 0.7);
  m.caixa([0, c[1] - 0.0435, c[2] - 0.02], [0.08, 0.006, 0.045], 0.002, [-0.2, 0, 0]);
}

// ------------------------------------------------------------ painel

const MEIO_PAINEL = 0.76;
/** Até onde a malha vai: a ponta entra no forro da porta. */
const PONTA_PAINEL = 0.8;
/** Face do painel que olha para os bancos: z em cada altura, no centro. */
const face = new Curva([[0.58, 0.69], [0.7, 0.655], [0.775, 0.634], [0.82, 0.63], [0.87, 0.64], [0.915, 0.662], [0.95, 0.692], [0.975, 0.732]]);
/** As pontas recuam para a frente e encostam nas portas. */
const recuoPonta = (x: number) => 0.045 * limitar(Math.abs(x) / MEIO_PAINEL, 0, 1.1) ** 3;
const encosta = (x: number, y: number, z: number): P3 => {
  const parede = noLado(limitar(z, -1, 1.05), y)[0] - 0.024;
  return [limitar(x, -parede, parede), y, z];
};
/** Mapa (x, y) da face, para colar peças. */
const fachada: Mapa = { sinal: -1, p: (x, y) => encosta(x, y, face.em(y) + recuoPonta(x)) };

function perfilPainel(x: number): P3[] {
  const f = limitar(Math.abs(x) / MEIO_PAINEL);
  const w = parabrisa.p(f * 0.98, peVidro(f * 0.98) + 0.004);
  const [y0, zb] = [w[1] - 0.012, w[2] - 0.012];
  return [
    encosta(x, y0, zb), encosta(x, misturar(y0, 0.994, 0.5), misturar(zb, 0.93, 0.5)), encosta(x, 0.994, 0.92), encosta(x, 0.99, 0.8),
    ...[0.975, 0.95, 0.915, 0.87, 0.82, 0.79].map((y) => fachada.p(x, y)),
    encosta(x, 0.782, face.em(0.78) + 0.012 + recuoPonta(x)), encosta(x, 0.7, 0.672 + recuoPonta(x)), encosta(x, 0.6, 0.69 + recuoPonta(x) * 0.5), encosta(x, 0.52, 0.8),
  ];
}

/** Saída de ar redonda: aro prata largo, copo escuro e aletas em pé. */
function saidaRedonda(m: Malha, onde: Matrix4, r: number, aro: number) {
  m.com(onde, () => {
    const n = 22;
    m.tinta(T.calota, 0.95);
    m.grade([circulo(r + aro, -0.012, n), circulo(r + aro * 0.92, 0.005, n), circulo(r + aro * 0.4, 0.0095, n), circulo(r - 0.001, 0.001, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tinta(T.plastico, 0.6);
    m.grade([circulo(r, 0.0012, n), circulo(r * 0.86, 0.002, n), circulo(r * 0.82, -0.012, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.vazio, 0.15);
    m.tampa(circulo(r * 0.84, -0.011, 16), [0, 0, 1]);
    m.tinta(T.plastico, 0.8);
    for (const x of [-0.42, 0, 0.42]) {
      const h = Math.sqrt(1 - x * x) * r * 0.8;
      m.caixa([x * r, 0, -0.002], [0.007, h * 2, 0.018], 0.0025, [0, x * 0.5, 0]);
    }
  });
}

function painel(m: Malha, completo: boolean) {
  const xs = completo ? [...faixa(0, 0.72, 7), PONTA_PAINEL] : [0, 0.4, PONTA_PAINEL];
  const todos = linhas(xs, xs.map((x) => -x));
  m.tinta(T.painel, 0.72);
  m.grade(todos.map(perfilPainel), { fora: [0, 0.5, -1], limiar: 34, ao: (_i, j) => [0.62, 0.72, 0.78, 0.82, 0.82, 0.8, 0.76, 0.7, 0.6, 0.45, 0.2, 0.25, 0.18, 0.08][j]! });
  if (!completo) {
    m.tinta(T.tecidoListra, 0.8);
    for (const l of [1, -1]) m.painel(fachada, [[l * 0.12, 0.8], [l * 0.72, 0.8], [l * 0.72, 0.945], [l * 0.12, 0.945]], { us: [l * 0.4], vs: [0.87], prof: -0.004 });
    return;
  }
  // dois grandes painéis claros: em volta do quadro e na frente do passageiro
  const claro = (pts: (readonly number[])[], prof = -0.0045) =>
    m.painel(fachada, macio([...pts, pts[0]!.slice(0, 2)], 3).slice(0, -1), { us: linhas(faixa(-0.72, 0.72, 12)), vs: [0.83, 0.87, 0.9, 0.93], prof, borda: [[0, 0], [0.0025, 0.0012], [0.0035, 0.006]] });
  m.tinta(T.tecidoListra, 0.95);
  claro([[0.4, 0.7985], [0.11, 0.7985, 0.02], [0.118, 0.955, 0.03], [0.4, 0.962], [0.6, 0.958, 0.05], [0.752, 0.93, 0.05], [0.755, 0.7985, 0.03]]);
  claro([[-0.4, 0.8115], [-0.11, 0.8115, 0.01], [-0.12, 0.95, 0.04], [-0.35, 0.963], [-0.6, 0.957, 0.05], [-0.752, 0.93, 0.05], [-0.755, 0.8115, 0.02]]);
  // filete fosco sob o painel do passageiro, com o nome do airbag só insinuado
  m.tinta(T.consolePrata, 0.8);
  claro([[-0.4, 0.789], [-0.112, 0.789, 0.006], [-0.112, 0.809, 0.004], [-0.4, 0.809], [-0.598, 0.809], [-0.598, 0.789]], -0.0075);
  // porta-luvas com puxador escuro
  m.tinta(T.painelClaro, 0.5);
  m.caixa([-0.4, 0.695, 0.676], [0.5, 0.15, 0.02], 0.008, [-0.1, 0, 0]);
  m.tinta(T.vazio, 0.3);
  m.caixa([-0.4, 0.735, 0.662], [0.13, 0.036, 0.008], 0.004, [-0.1, 0, 0]);
  // capa dos joelhos, porta-treco e botão dos faróis
  m.tinta(T.painelClaro, 0.5);
  m.caixa([X_MOTORISTA + 0.06, 0.7, 0.665], [0.6, 0.15, 0.03], 0.01, [-0.1, 0, 0]);
  m.tinta(T.vazio, 0.2);
  m.caixa([0.62, 0.68, 0.65], [0.16, 0.05, 0.008], 0.004, [-0.1, 0, 0]);
  m.com(giro(0.1, [0.63, 0.745, 0.647]).multiply(DE_COSTAS), () => {
    m.tinta(T.plastico, 0.8);
    m.loft([circulo(0.027, -0.002, 16), circulo(0.026, 0.007, 16), circulo(0.022, 0.01, 16)], 50);
    m.tinta(T.brancoFosco, 0.7);
    m.caixa([0, 0.012, 0.0105], [0.003, 0.012, 0.002], 0.0005);
  });
  // saídas redondas nos cantos
  for (const l of [1, -1]) {
    const c = fachada.p(l * 0.662, 0.868);
    saidaRedonda(m, giro(0.24, [c[0], c[1], c[2] - 0.004], l * -0.22).multiply(DE_COSTAS), 0.05, 0.021);
    // desembaçador do vidro lateral
    m.tinta(T.vazio, 0.4);
    m.painel(fachada, arredondar([[l * 0.55, 0.915], [l * 0.6, 0.918], [l * 0.61, 0.942], [l * 0.565, 0.944]].map((q) => [...q, 0.004]), 0, 2), { us: [], vs: [], prof: -0.0052 });
  }
  // grelha comprida no tampo, junto do vidro
  m.tinta(T.vazio, 0.4);
  for (const l of [1, -1]) m.grade(faixa(0.06, 0.6, 5).map((x) => [0.932, 0.95].map((z): P3 => [l * x, 0.9965, z])), { fora: [0, 1, 0] });
  m.tinta(T.plastico, 0.8);
  m.com(new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.994, 0.9), () => m.loft([circulo(0.011, 0, 10), circulo(0.009, 0.006, 10), circulo(0.004, 0.009, 10)], 60));
}

/** Capela do quadro: sextavada, aba saltada em cima e fundo preto em volta do mostrador. */
function capelinha(m: Malha) {
  m.com(noQuadro(), () => {
    /** Contorno sextavado: estreito em cima, largo no terço de baixo. */
    const anel = (k: number, z: (y: number) => number, dy = 0): P3[] =>
      arredondar([[0.098, 0.074, 0.03], [0.155, 0.024, 0.045], [0.16, -0.045, 0.03], [0.12, -0.073, 0.03], [-0.12, -0.073, 0.03], [-0.16, -0.045, 0.03], [-0.155, 0.024, 0.045], [-0.098, 0.074, 0.03]].map(([x, y, r]) => [x! * k, y! * k + dy, r! * k]), 0, 3).map(([x, y]) => [x, y, z(y)]);
    // a aba avança em cima e quase some embaixo
    const aba = (y: number) => 0.012 + 0.04 * suave((y + 0.075) / 0.15);
    m.tinta(T.painelMedio, 0.8);
    m.grade([anel(1.2, () => -0.07, 0.004), anel(1.16, (y) => aba(y) * 0.4 - 0.012, 0.003), anel(1.12, (y) => aba(y) - 0.004, 0.002), anel(1.09, (y) => aba(y)), anel(1.055, (y) => aba(y) - 0.003)], { fechaJ: true, fora: 'eixo', limiar: 50, ao: (i) => [0.4, 0.7, 0.95, 1, 0.7][i]! });
    m.tinta(T.plastico, 0.45);
    m.grade([anel(1.055, (y) => aba(y) - 0.003), anel(1.0, () => 0.0005)], { fechaJ: true, fora: 'dentro', limiar: 60 });
    m.tinta(T.pretoBrilho, 0.5);
    m.tampa(anel(1.02, () => 0), [0, 0, 1]);
  });
}

/** Torre do meio: língua escura que avança, com as duas saídas redondas, teclas, visor azul e três botões cromados. */
function torre(p: Pecas) {
  const m = p.paleta;
  const onde = giro(0.3, [0, 0.862, 0.604]);
  m.com(onde.clone().multiply(DE_COSTAS), () => {
    const contornoTorre = (k: number, z: number, d = 0): P3[] =>
      arredondar([[-0.128, 0.112, 0.045], [-0.134, 0.0, 0.02], [-0.126, -0.075, 0.03], [-0.062, -0.121, 0.035], [0.062, -0.121, 0.035], [0.126, -0.075, 0.03], [0.134, 0.0, 0.02], [0.128, 0.112, 0.045]].map(([x, y, r]) => [x! * k, y! * k + d, r!]), 0, 3).map(([x, y]) => [x, y, z]);
    m.tinta(T.painel, 0.85);
    m.grade([contornoTorre(1.09, -0.075), contornoTorre(1.045, -0.012), contornoTorre(1.0, 0.0), contornoTorre(0.96, 0.0025)], { fechaJ: true, fora: 'eixo', limiar: 50, ao: (i) => [0.35, 0.8, 1, 1][i]! });
    m.tampa(contornoTorre(0.96, 0.0025), [0, 0, 1]);
    // moldura prata em oito deitado
    m.tinta(T.calota, 0.95);
    const oito = (d: number, z: number): P3[] => arredondar([[-0.126 - d, 0.112 + d, 0.05], [-0.126 - d, 0.006 - d, 0.05], [0.126 + d, 0.006 - d, 0.05], [0.126 + d, 0.112 + d, 0.05]], 0, 5).map(([x, y]) => [x, y, z]);
    m.grade([oito(0, 0.002), oito(-0.0015, 0.0068), oito(-0.005, 0.0082)], { fechaJ: true, fora: 'eixo', limiar: 50 });
    m.tampa(oito(-0.005, 0.0082), [0, 0, 1]);
  });
  for (const x of [-0.061, 0.061]) saidaRedonda(m, onde.clone().multiply(DE_COSTAS).multiply(new Matrix4().makeTranslation(x, 0.059, 0.008)), 0.0445, 0.0105);
  p.placas.com(onde, () => {
    p.placas.retangulo([0, -0.0145, -0.0042], 0.216, 0.026, [0, Math.PI, 0], JANELAS.teclas);
    // visor em escudo: a janela do atlas é cortada num trapézio de cantos redondos
    const forma = arredondar([[-0.1, 0.019, 0.004], [-0.092, -0.008, 0.012], [-0.05, -0.0215, 0.012], [0.05, -0.0215, 0.012], [0.092, -0.008, 0.012], [0.1, 0.019, 0.004]], 0, 3);
    const [u0, v0, u1, v1] = JANELAS.visor;
    p.placas.tampa(forma.map(([x, y]): P3 => [x, y - 0.05, -0.0044]), [0, 0, -1], ([x, y]) => [misturar(u1, u0, (x + 0.1) / 0.2), misturar(v0, v1, (y + 0.05 + 0.0215) / 0.0405)]);
  });
  // botões giratórios em arco, com aro cromado
  ([[-0.083, -0.0825], [0, -0.094], [0.083, -0.0825]] as const).forEach(([x, y], i) => {
    const b = onde.clone().multiply(DE_COSTAS).multiply(new Matrix4().makeTranslation(x, y, 0.002));
    m.com(b, () => {
      m.tinta(T.cromado, 0.95);
      m.grade([circulo(0.0225, 0, 18), circulo(0.0215, 0.009, 18), circulo(0.019, 0.0115, 18), circulo(0.0175, 0.011, 18)], { fechaJ: true, fora: 'eixo', limiar: 45 });
    });
    const [u0, v0, u1, v1] = JANELAS.botoes[i]!;
    p.placas.com(b, () => p.placas.tampa(circulo(0.0178, 0.011, 14), [0, 0, 1], ([a, c]) => [misturar(u0, u1, 0.5 + a / 0.0356), misturar(v0, v1, 0.5 + c / 0.0356)]));
  });
}

/** Rádio e gaveta, na moldura clara embaixo da torre. */
function radio(p: Pecas) {
  const m = p.paleta;
  const onde = giro(0.12, [0, 0.658, 0.612]);
  m.com(onde, () => {
    m.tinta(T.painelClaro, 0.75);
    m.caixa([0, 0, 0.04], [0.25, 0.185, 0.09], 0.012, undefined, ([x, y, z]) => [x * (1 - 0.06 * (0.5 - y / 0.185)), y, z]);
    m.tinta(T.vazio, 0.2);
    m.caixa([0, -0.047, -0.0055], [0.196, 0.062, 0.004], 0.0015);
    m.tinta(T.plastico, 0.6);
    m.caixa([0, 0.0255, -0.007], [0.2, 0.062, 0.006], 0.002);
  });
  p.placas.com(onde, () => p.placas.retangulo([0, 0.0255, -0.0106], 0.194, 0.056, [0, Math.PI, 0], JANELAS.radio));
}

/** Console: porta-copos, manopla prata com coifa e freio de mão. */
function consoleBaixo(p: Pecas) {
  const m = p.paleta;
  m.tinta(T.painelClaro, 0.6);
  // rampa clara que desce do rádio até os bancos
  const secao = (z: number, y: number, l: number): P3[] => ([[-l, 0.24], [-l * 0.96, y - 0.014], [-l * 0.88, y], [l * 0.88, y], [l * 0.96, y - 0.014], [l, 0.24]] as P2[]).map(([x, h]) => [x, h, z]);
  m.grade([secao(0.7, 0.55, 0.135), secao(0.6, 0.47, 0.13), secao(0.5, 0.41, 0.118), secao(0.3, 0.395, 0.105), secao(0.08, 0.39, 0.095), secao(-0.05, 0.375, 0.085), secao(-0.3, 0.36, 0.08), secao(-0.31, 0.25, 0.08)], { fora: [0, 1, -0.2], limiar: 40, ao: (_i, j) => [0.2, 0.7, 0.9, 0.9, 0.7, 0.2][j]! });
  m.tinta(T.vazio, 0.2);
  for (const x of [-0.044, 0.044]) m.com(giro(-Math.PI / 2 - 0.07, [x, 0.4015, 0.405]), () => {
    m.tinta(T.painelMedio, 0.6);
    m.grade([circulo(0.039, 0, 16), circulo(0.0385, 0.002, 16), circulo(0.035, 0.002, 16), circulo(0.033, -0.003, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tinta(T.vazio, 0.2);
    m.tampa(circulo(0.034, -0.001, 14), [0, 0, 1]);
  });
  // coifa e moldura
  const cz = 0.215;
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.396, cz], [0.135, 0.012, 0.16], 0.005);
  const dobra = (l: number, y: number, dz: number, amassa: number): P3[] => retArredondado(l, l * 1.1, l * 0.3, 3).map(([x, z], i) => [x * (1 + amassa * (i % 2 ? 1 : -1)), y, cz + dz + z * (1 + amassa * (i % 2 ? 1 : -1))]);
  m.tinta(T.carpete, 0.8);
  m.grade([dobra(0.118, 0.4, 0, 0), dobra(0.11, 0.418, 0.001, 0.03), dobra(0.092, 0.43, 0.003, -0.03), dobra(0.078, 0.452, 0.005, 0.03), dobra(0.05, 0.476, 0.008, -0.02), dobra(0.03, 0.5, 0.01, 0)], { fechaJ: true, fora: 'eixo', limiar: 60 });
  // manopla comprida: frente e topo prata, costas escuras
  const eixo = (y: number) => cz + 0.01 + (y - 0.5) * 0.1;
  const pega = [[0.496, 0.014, 0.015], [0.52, 0.0165, 0.018], [0.555, 0.0165, 0.02], [0.585, 0.02, 0.025], [0.606, 0.0225, 0.029], [0.619, 0.021, 0.027], [0.6265, 0.015, 0.02]] as const;
  m.tinta(T.calota, 0.9);
  m.loft(pega.map(([y, a, b]) => circulo(1, 0, 14).map(([u, v]): P3 => [u * a, y, eixo(y) + v * b])), 70);
  m.tinta(T.plastico, 0.85);
  m.loft(pega.slice(0, 5).map(([y, a, b]) => circulo(1, 0, 10).map(([u, v]): P3 => [u * a * 0.92, y, eixo(y) - b * 0.32 + v * b * 0.78])), 70);
  p.placas.retangulo([0, 0.6272, eixo(0.6265)], 0.027, 0.034, [-Math.PI / 2, 0, Math.PI], JANELAS.cambio);
  // freio de mão
  m.tinta(T.plastico, 0.55);
  m.caixa([0.0, 0.372, -0.18], [0.06, 0.03, 0.12], 0.01);
  m.tubo([[0.0, 0.375, -0.22], [0.0, 0.412, -0.1], [0.0, 0.446, 0.01]], (i) => [0.012, 0.0125, 0.015][i]!, 9, { tampa: true });
  m.tinta(T.calota, 0.8);
  m.tubo([[0.0, 0.446, 0.01], [0.0, 0.4505, 0.023]], 0.0085, 8, { tampa: true });
}

function pedais(m: Malha) {
  // embreagem, freio e acelerador, mais o apoio do pé esquerdo
  ([[0.445, 0.36, 0.055, 0.05], [0.352, 0.36, 0.055, 0.05], [0.262, 0.35, 0.045, 0.11], [0.58, 0.34, 0.07, 0.15]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(T.borracha, 0.45);
    m.caixa([x, y, 0.75], [l, a, 0.014], 0.004, [0.62, 0, 0]);
    if (i === 3) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.76], [x, 0.5, 0.81], [x, 0.62, 0.79]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = m.leve ? [[0.92, 0.7], [0.7, 0.26], [-0.6, 0.26], [-1.15, 0.38], [-1.76, 0.43]] : [[0.94, 0.72], [0.92, 0.52], [0.86, 0.38], [0.7, 0.258], [0.45, 0.25], [-0.6, 0.255], [-0.68, 0.34], [-1.15, 0.38], [-1.2, 0.42], [-1.76, 0.43]];
  const xs = m.leve ? [-0.78, 0, 0.78] : [-0.8, -0.45, -0.15, 0, 0.15, 0.45, 0.8];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        const meia = z > 0.86 ? 0.52 : z > 0.8 ? 0.6 : z < -1.1 ? 0.51 : 0.735;
        return [limitar(x, -meia, meia), y, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
  // fecho entre o assoalho e a porta, na frente da caixa de roda
  m.tinta(T.carpete, 0.25);
  for (const l of [1, -1]) m.grade(([[0.768, 0.69], [0.6, 0.84], [0.52, 0.95]] as P2[]).map(([x, z]) => [0.22, 0.5, 0.8].map((y): P3 => [l * x, y, z])), { fora: [-l, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

/** Miolo escuro com gomos e laterais mais claras. */
const PANO = { lado: T.tecido, miolo: T.tecidoEscuroLado, listra: T.tecidoEscuro };
/** Almofada do carro completo; no parado, um bloco de três fatias com a faixa escura no meio. */
function banco(m: Malha, l: SecaoAlmofada[], miolo: number, gomos: number, ao: number, voltas: number) {
  if (!m.leve) return almofada(m, l, miolo, gomos, ao, PANO, voltas);
  const tres = [l[1]!, l[Math.floor(l.length * 0.6)]!, l[l.length - 2]!];
  const p = (q: SecaoAlmofada, x: number, d: number): P3 => soma([q.c[0] + (x * q.l) / 2, q.c[1], q.c[2]], q.frente, d);
  m.tinta(PANO.lado, ao);
  m.loft(tres.map((q) => [p(q, -1, -q.e * 0.5), p(q, 1, -q.e * 0.5), p(q, 1, q.e * 0.3 + q.aba), p(q, 0.8, q.e * 0.5 + q.aba), p(q, -0.8, q.e * 0.5 + q.aba), p(q, -1, q.e * 0.3 + q.aba)]), 60);
  m.tinta(PANO.miolo, ao);
  m.grade(tres.map((q) => [p(q, -miolo, q.e * 0.5 + q.aba + 0.003), p(q, miolo, q.e * 0.5 + q.aba + 0.003)]), { fora: tres[1]!.frente, limiar: 60 });
}

function bancoDianteiro(m: Malha, completo: boolean) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.16), -Math.sin(0.16)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  const v = 16;
  banco(m, [a(-0.31, 0.45, 0.42, 0.05, 0), a(-0.28, 0.455, 0.47, 0.12, 0.014), a(-0.1, 0.466, 0.5, 0.145, 0.03), a(0.09, 0.484, 0.5, 0.15, 0.028), a(0.19, 0.496, 0.48, 0.13, 0.012), a(0.225, 0.488, 0.44, 0.07, 0)], 0.6, 3, 0.6, v);
  const inc = 0.34;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.46, -0.29];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  banco(m, [e(0, 0.4, 0.06, 0), e(0.04, 0.45, 0.13, 0.014), e(0.2, 0.49, 0.14, 0.042), e(0.4, 0.48, 0.125, 0.034), e(0.53, 0.43, 0.105, 0.014), e(0.585, 0.37, 0.085, 0), e(0.61, 0.31, 0.04, 0)], 0.56, 3, 0.65, v);
  // apoio de cabeça com hastes
  const c0 = soma(soma(pe, sobe, 0.715), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  banco(m, [ap(-0.075, 0.18, 0.03), ap(-0.06, 0.23, 0.08), ap(0.0, 0.255, 0.1), ap(0.055, 0.24, 0.085), ap(0.082, 0.16, 0.025)], 0.5, 1, 0.7, 14);
  if (!completo) return;
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.57), [l, 0, 0]), soma(soma(pe, sobe, 0.67), [l, 0, 0.006])], 0.0055, 5);
  m.tinta(T.plastico, 0.35);
  for (const l of [-0.24, 0.24]) m.caixa([x + l, 0.4, -0.09], [0.03, 0.09, 0.4], 0.012);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.18, 0.18]) m.caixa([x + l, 0.31, -0.04], [0.03, 0.12, 0.44], 0);
}

function bancoTraseiro(m: Malha, completo: boolean) {
  const v = 12;
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  banco(m, [s(-1.02, 0.475, 0.96, 0.06), s(-0.92, 0.48, 1.0, 0.155), s(-0.84, 0.485, 1.18, 0.165), s(-0.73, 0.492, 1.24, 0.17, 0.008), s(-0.62, 0.5, 1.22, 0.15), s(-0.58, 0.488, 1.16, 0.08)], 0.88, 6, 0.5, v);
  const inc = 0.42;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.5, -0.99];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  // estreito embaixo para não entrar na caixa de roda
  banco(m, [e(0, 0.95, 0.06), e(0.04, 0.99, 0.13), e(0.25, 1.02, 0.14), e(0.42, 1.12, 0.12), e(0.51, 1.04, 0.05)], 0.88, 6, 0.6, v);
  for (const x of completo ? [-0.36, 0.36] : []) {
    const c0 = soma(soma(pe, sobe, 0.555), f, 0.01);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    banco(m, [ap(-0.055, 0.2, 0.03), ap(-0.04, 0.25, 0.07), ap(0.02, 0.25, 0.075), ap(0.045, 0.2, 0.03)], 0.5, 1, 0.65, 12);
  }
  // tampão do porta-malas e fundo atrás do encosto
  m.tinta(T.carpete, 0.75);
  m.grade([[-1.17, 0.66], [-1.4, 0.62], [-1.56, 0.55], [-1.64, 0.52]].map(([z, x]) => [-1, 0, 1].map((k): P3 => [k * x!, 0.985, z!])), { fora: [0, 1, 0] });
  m.tinta(T.carpete, 0.35);
  m.caixa([0, 0.68, -1.24], [1.42, 0.62, 0.02], 0);
}

// ------------------------------------------------------------ volante

const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Capa da coluna, chave e alavancas: não giram. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.55);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 3).map(([x, y]) => [x, y - 0.012, z]);
    m.loft([capa(0.052, 0.09, 0.085), capa(0.06, 0.115, 0.108), capa(0.16, 0.125, 0.12), capa(0.3, 0.13, 0.13)], 50);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.085], [l * 0.12, 0.024, 0.08], [l * 0.165, 0.03, 0.072]], (i) => [0.007, 0.0075, 0.0085][i]!, 7, { tampa: true });
      m.tubo([[l * 0.165, 0.03, 0.072], [l * 0.192, 0.034, 0.068]], 0.0108, 8, { tampa: true });
    }
    m.tinta(T.aco, 0.7);
    m.com(new Matrix4().makeRotationY(-Math.PI / 2).setPosition(-0.066, -0.03, 0.13), () => m.loft([circulo(0.014, 0, 10), circulo(0.013, 0.005, 10)], 45));
  });
}

/** O que gira: aro grosso, almofada grande em escudo, dois raios com teclas e o raio largo de baixo. */
export function construirVolante(m: Malha) {
  const leve = m.leve;
  const R = 0.184;
  m.tinta(T.plastico, 0.9);
  const [nk, nq] = leve ? [14, 3] : [38, 7];
  m.grade(
    faixa(0, 1, nk).map((k) => {
      const a = k * 2 * Math.PI;
      return faixa(0, 1, nq).slice(0, nq).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = R + 0.0148 * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), 0.0175 * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  // almofada: topo largo e arredondado, base estreita
  const alm = (k: number, z: number): P3[] => arredondar([[-0.083, 0.062, 0.04], [-0.096, 0.006, 0.03], [-0.052, -0.076, 0.03], [0.052, -0.076, 0.03], [0.096, 0.006, 0.03], [0.083, 0.062, 0.04]].map(([x, y, r]) => [x! * k, y! * k, r! * k]), 0, leve ? 1 : 3).map(([x, y]) => [x, y, z]);
  m.tinta(T.painelMedio, 0.9);
  m.grade(leve ? [alm(1, 0.03), alm(0.9, -0.01), alm(0.02, -0.019)] : [alm(0.9, 0.045), alm(1, 0.03), alm(1, 0.004), alm(0.95, -0.007), alm(0.8, -0.0135), alm(0.4, -0.0185), alm(0.02, -0.019)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  if (leve) {
    m.tinta(T.plastico, 0.85);
    for (const l of [1, -1]) m.caixa([l * 0.13, -0.02, 0.003], [0.1, 0.055, 0.018], 0);
    m.tinta(T.painelClaro, 0.85);
    m.caixa([0, -0.12, 0.005], [0.08, 0.13, 0.016], 0);
    return;
  }
  {
    // insígnia: disco preto de aro cromado com os três traços
    const disco = (r: number, z: number): P3[] => circulo(r, z, 20).map(([x, y, q]) => [x, y + 0.008, q]);
    m.tinta(T.cromado, 0.95);
    m.grade([disco(0.0255, -0.016), disco(0.025, -0.0215), disco(0.0225, -0.0225), disco(0.0215, -0.0205)], { fechaJ: true, fora: [0, 0, -1], limiar: 30 });
    m.tinta(T.pretoBrilho, 0.9);
    m.tampa(disco(0.022, -0.0208), [0, 0, -1]);
    m.tinta(T.cromado, 0.95);
    for (const k of [-1, 0, 1]) m.caixa([k * 0.0095, 0.008, -0.0218], [0.0042, 0.021, 0.003], 0.001, [0, 0, 0.45]);
  }
  // raios dos lados, caídos, com a tecla da buzina
  for (const l of [1, -1]) {
    m.tinta(T.plastico, 0.85);
    m.loft(
      ([[0.075, -0.1, 0.034, 0.012, 0.011], [0.115, -0.13, 0.03, 0.01, 0.011], [0.15, -0.16, 0.026, 0.004, 0.0095], [0.178, -0.18, 0.032, 0.0, 0.008]] as const).map(([r, ang, meia, z, e]) => {
        const [c, s] = [Math.cos(ang), Math.sin(ang)];
        return retArredondado(2 * e, 2 * meia, e * 0.9, 2).map(([u, v]): P3 => [l * (r * c - v * s), r * s + v * c, z + u]);
      }),
      60,
    );
    m.tinta(T.painelMedio, 0.95);
    m.caixa([l * 0.121, -0.024, -0.003], [0.05, 0.03, 0.008], 0.003, [0, l * 0.08, l * -0.14]);
    m.caixa([l * 0.121, 0.003, -0.0025], [0.044, 0.007, 0.006], 0.002, [0, l * 0.08, l * -0.14]);
  }
  // raio de baixo, largo, mais claro
  m.tinta(T.painelClaro, 0.85);
  const baixo = (y: number, meia: number, z: number, e: number): P3[] => ([[-meia, z + e], [-meia, z], [-meia * 0.6, z - e * 0.5], [meia * 0.6, z - e * 0.5], [meia, z], [meia, z + e]] as P2[]).map(([x, q]) => [x, y, q]);
  m.loft([baixo(-0.06, 0.046, 0.004, 0.016), baixo(-0.095, 0.042, 0.004, 0.014), baixo(-0.135, 0.036, 0.0, 0.012), baixo(-0.176, 0.042, -0.006, 0.012)], 40);
}
