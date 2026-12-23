/** Cabine: painel largo com o quadro digital no centro, volante de miolo parado e console alto. */
import { Euler, Matrix4 } from 'three';
import { almofada, difusor } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { contorno, vaoTras } from './carroceria';
import { baseVidro, calha, corpo, deTras, lado, noLado, parabrisa, S_FIM, S_TAMPA, teto, Z_FIM_CALHA } from './forma';
import { criarPainelDigital, JANELAS } from './mostradores';

export const X_MOTORISTA = 0.365;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.872, 0.345];
export const INCLINACAO_VOLANTE = 0.42;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);

/** Plano das telas: X local para a direita do motorista, Z local para ele. */
const TELA = { centro: [0, 1.004, 0.857] as P3, giro: 0.2, l: 0.25, a: 0.0547 };
/** Quanto a capelinha do conta-giros desce e avança para aparecer por dentro do aro. */
const CAPELA: P3 = [0, -0.047, -0.047];
const GIROS = { centro: [X_MOTORISTA, 0.913, 0.6045] as P3, giro: 0.4, l: 0.146, a: 0.0274 };
const plano = (t: { centro: P3; giro: number }) => giro(t.giro, t.centro).multiply(DE_COSTAS);
export const painelVivo = (): PainelVivo =>
  criarPainelDigital({ onde: plano(TELA).multiply(new Matrix4().makeTranslation(0, 0, 0.0012)), l: TELA.l, a: TELA.a }, { onde: plano(GIROS).multiply(new Matrix4().makeTranslation(0, 0, 0.0012)), l: GIROS.l, a: GIROS.a });

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m, completo);
    portas(m, completo);
    bancoDianteiro(m, completo);
    paredeDosPes(m);
    if (completo) cinto(m);
  });
  tetoInterno(m, completo);
  painel(m, completo);
  assoalho(m);
  bancoTraseiro(m, completo);
  if (completo) {
    telas(p);
    miolo(p);
    consoleBaixo(p);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

const FORRO = 0.025;
function forros(m: Malha, completo: boolean) {
  const S = linhas(sZ([1.15, 1.0, 0.85, 0.7, 0.5, 0.3, 0.1, -0.1, -0.3, -0.5, -0.7, -0.9, -1.1, -1.3, -1.5, -1.65]), faixa(S_TAMPA - 0.12, S_TAMPA, 2));
  const VS = [1.05, 1.14, 1.23, 1.32];
  const v = contorno().vidrosLaterais;
  const vaos = [v.frente, v.tras, v.vigia].map((c) => deslocar(c, 0.006));
  const abaixo = (z: number) => baseVidro.em(Math.max(z, -1.4)) - 0.006;
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(1.1, -1.5, 14).map((z) => lado(z, abaixo(z))), lado(-1.68, 0.975), [S_TAMPA, 0.985], [S_TAMPA, 1.08], [S_TAMPA, 1.18], deTras(0.5, 1.24), deTras(0.485, 1.29), deTras(0.5, 1.318),
    ...faixa(Z_FIM_CALHA, 1.12, 22).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: VS, prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, [[0.0165, 0.0088], [0.0115, 0.0125], [0.005, 0.019], [0, FORRO]], { paraDentro: true, escurecer: false });
  // caixa de roda traseira forrada
  m.tinta(T.carpete, 0.5);
  const arco = (x: number, r = 0.4) =>
    faixa(24, 162, 9).map((g): P3 => {
      const [y, z] = [0.316 + r * Math.sin((g * Math.PI) / 180), -1.304 + r * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, noLado(z, y)[0] - 0.05), y, z];
    });
  m.grade([arco(0.77), arco(0.54), arco(0.52, 0.385), arco(0.518, 0.1)], { fora: [-0.3, 1, 0], limiar: 40 });
  // lateral do porta-malas
  m.painel(corpo, [lado(-1.1, 0.3), lado(-1.6, 0.3), [S_TAMPA, 0.5], [S_TAMPA, 0.985], lado(-1.5, 0.97), lado(-1.1, 0.985)], { us: S, vs: [0.5, 0.7, 0.85], prof: 0.045, avesso: true });
  if (!completo) return;
  // alça no teto
  m.tinta(T.forro, 0.55);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.045), FORRO + d);
  for (const z of [0.02, -0.72]) m.tubo([q(z, 0), q(z - 0.012, 0.026), q(z - 0.15, 0.026), q(z - 0.162, 0)], 0.0075, 6);
}

function portas(m: Malha, completo: boolean) {
  const S = sZ([1.1, 0.95, 0.8, 0.65, 0.5, 0.35, 0.2, 0.05, -0.1, -0.3, -0.5, -0.7, -0.9, -1.05]);
  const VS = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  const P = 0.056;
  const alto = (z: number) => baseVidro.em(z) - 0.022;
  const cima = (de: number, ate: number) => faixa(de, ate, 5).map((z) => lado(z, alto(z)));
  // folha de cima escura, folha de baixo mais clara, com um degrau entre as duas
  const folha = (de: number, ate: number, y0: number, y1: number | null, prof: number) =>
    m.painel(corpo, arredondar([lado(de, y0), lado(ate, y0), ...(y1 === null ? cima(ate, de) : [lado(ate, y1), lado(de, y1)])].map((q) => [...q, 0.006])), { us: S, vs: VS, prof, avesso: true, borda: completo ? [[0, 0], [0.003, -0.002], [0.006, -0.012]] : undefined });
  m.tinta(T.painelEscuro, 0.8);
  folha(0.84, -0.17, 0.72, null, P + 0.008);
  folha(-0.185, -1.06, 0.72, null, P + 0.008);
  m.tinta(T.painelMedio, 0.62);
  folha(0.84, -0.17, 0.24, 0.735, P);
  folha(-0.185, -1.06, 0.24, 0.735, P);
  // pilares entre as folhas, que senão mostram a chapa
  m.painel(corpo, [lado(-0.14, 0.18), lado(-0.215, 0.18), lado(-0.215, 0.98), lado(-0.14, 0.98)], { us: S, vs: VS, prof: P - 0.012, avesso: true });
  m.painel(corpo, [lado(-1.02, 0.18), lado(-1.3, 0.18), lado(-1.3, 0.97), lado(-1.02, 0.98)], { us: S, vs: VS, prof: P - 0.012, avesso: true });
  m.painel(corpo, [lado(0.9, 0.17), lado(-1.1, 0.17), lado(-1.1, 0.3), lado(0.9, 0.3)], { us: S, vs: VS, prof: P - 0.012, avesso: true });
  m.painel(corpo, [lado(0.91, 0.24), lado(0.83, 0.24), lado(0.83, 0.935), lado(1.12, 0.93), lado(1.12, 0.75), lado(0.98, 0.64), lado(0.92, 0.52)], { us: S, vs: VS, prof: P - 0.004, avesso: true });
  // peitoril arredondado entre o forro e o vidro
  m.tinta(T.painelEscuro, 0.85);
  const zs = faixa(1.0, -1.5, 18);
  m.grade(
    zs.map((z) => {
      const y = baseVidro.em(Math.max(z, -1.4));
      return ([[P + 0.008, y - 0.026], [P + 0.006, y - 0.004], [P - 0.002, y + 0.0085], [P - 0.014, y + 0.0135], [FORRO - 0.004, y + 0.0145], [0.011, y + 0.0135]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  if (!completo) return;
  const preso = (z: number, y: number, fazer: () => void, d = P + 0.006) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  // tecido, apoio de braço com puxador, bolsa, alto-falante e maçaneta; Z local aponta para a cabine
  for (const [z, l] of [[0.24, 1], [-0.62, 0.84]] as const) {
    preso(z - 0.16, 0.655, () => {
      m.tinta(T.tecidoEscuro, 0.8);
      m.caixa([0, 0.012, 0.001], [0.46 * l, 0.1, 0.012], 0.006);
      m.tinta(T.painelEscuro, 0.75);
      m.caixa([-0.02, -0.052, 0.03], [0.5 * l, 0.04, 0.066], 0.016);
      m.tinta(T.vazio, 0.25);
      m.caixa([0.1 * l, -0.031, 0.034], [0.15, 0.004, 0.03], 0.001);
    });
    preso(z + 0.12 * l, 0.8, () => {
      m.tinta(T.vazio, 0.3);
      m.caixa([0, 0, 0.003], [0.125, 0.052, 0.006], 0.003);
      m.tinta(T.consolePrata, 0.9);
      m.caixa([-0.004, 0.002, 0.012], [0.088, 0.022, 0.009], 0.004);
    });
    preso(z - 0.08, 0.36, () => {
      m.tinta(T.painelMedio, 0.6);
      m.caixa([0, 0, 0.018], [0.5 * l, 0.11, 0.042], 0.014);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.05, 0.02], [0.47 * l, 0.012, 0.026], 0.003);
    });
  }
  preso(0.7, 0.45, () => {
    m.tinta(T.plastico, 0.6);
    m.loft([[0.082, 0], [0.081, 0.008], [0.072, 0.011], [0.055, 0.008]].map(([r, z]) => circulo(r!, z!, 20)), 50);
  });
  // teclas dos vidros no apoio
  preso(0.2, 0.655, () => {
    m.tinta(T.plastico, 0.8);
    for (const k of [-0.022, 0.022]) m.caixa([k, -0.029, 0.042], [0.03, 0.006, 0.02], 0.002, [0, 0, 0.1]);
  });
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.245, 1.2), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.27, 0.36), 0.075);
  const meio = fundo(corpo, ...lado(-0.25, 0.96), 0.075);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, misturar3(meio, pe, 0.5), pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(T.forro, 0.8);
  const as = [-1, -0.95, -0.85, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.85, 0.95, 1];
  const ws = [0.015, 0.05, 0.1, 0.2, 0.32, 0.45, 0.58, 0.7, 0.82, 0.92, 0.985];
  // a última coluna de cada lado desce até o forro das colunas
  const beira = (q: P3[]): P3[] => {
    const z = limitar(q[0]![2], Z_FIM_CALHA + 0.02, 1);
    const b = fundo(corpo, ...lado(z, calha.em(z) - 0.034), FORRO - 0.008);
    return [[-b[0], b[1], q[0]![2]], ...q, [b[0], b[1], q[0]![2]]];
  };
  const linhasTeto = ws.map((w) => beira(as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.028))));
  // do fim do teto até a moldura do vidro de trás
  const fim = linhasTeto[linhasTeto.length - 1]!;
  const mold = as.map((a): P3 => {
    const s = a < 0 ? 2 * S_FIM - deTras(-a * 0.5, 1.297)[0] : deTras(a * 0.5, 1.297)[0];
    return fundo(corpo, s, 1.297, 0.024);
  });
  const quina = (x: number, y: number) => fundo(corpo, ...deTras(x, y), FORRO - 0.006);
  const comQuina = (l: P3[], q: P3): P3[] => [[-q[0], q[1], q[2]], ...l, q];
  const passo = fim.slice(1, -1).map((q, i) => misturar3(q, mold[i]!, 0.6));
  m.grade([...linhasTeto, comQuina(passo, quina(0.565, 1.275)), comQuina(mold, quina(0.55, 1.24))], { fora: [0, -1, 0], limiar: 60 });
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.982, 0.02, 0.04], [0.982, 0.5], [0.982, 0.965, 0.05], [0.5, 0.968], [0.001, 0.968]], 0, 4);
  m.beirada(parabrisa, inteiro(pb), [[-0.0095, 0.0078], [0, 0.0088], [0.007, 0.0135], [0.03, 0.022], [0.06, 0.025], [0.1, 0.022]], { avesso: true, escurecer: false });
  m.beirada(corpo, deslocar(vaoTras(), 0.004), [[0, 0.0065], [0.006, 0.013], [0.02, 0.022], [0.05, 0.027], [0.105, 0.021]], { avesso: true, escurecer: false });
  // forro da tampa, abaixo do vidro
  m.tinta(T.painelMedio, 0.5);
  m.painel(corpo, [[S_TAMPA, 0.6], [2 * S_FIM - S_TAMPA, 0.6], [2 * S_FIM - S_TAMPA, 1.0], [S_TAMPA, 1.0]], { us: faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, 6), vs: [0.7, 0.8, 0.9], prof: 0.034, avesso: true });
  if (!completo) return;
  // para-sóis dobrados contra o teto
  m.tinta(T.forro, 0.6);
  for (const x of [-0.31, 0.31]) {
    const f = teto.p(x / 0.55, 0.05);
    m.caixa([x, f[1] - 0.048, f[2] - 0.045], [0.38, 0.016, 0.14], 0.007, [-0.2, 0, x > 0 ? -0.03 : 0.03]);
  }
  // luz de cortesia com dois botões, atrás do espelho
  const c = teto.p(0, 0.1);
  m.tinta(T.forro, 0.5);
  m.caixa([0, c[1] - 0.036, c[2] - 0.02], [0.17, 0.016, 0.1], 0.006, [-0.14, 0, 0]);
  m.tinta(T.brancoFosco, 0.7);
  m.caixa([0, c[1] - 0.0435, c[2] - 0.02], [0.08, 0.006, 0.045], 0.002, [-0.14, 0, 0]);
}

// ------------------------------------------------------------ painel

const MEIO_PAINEL = 0.79;
/** Até onde a malha vai: a ponta entra no forro da porta. */
const PONTA_PAINEL = 0.832;
/** Perfil do painel a uma distância do centro: tampo largo, testa que cai para trás e vão embaixo. */
function perfilPainel(x: number): P3[] {
  const f = limitar(Math.abs(x) / MEIO_PAINEL);
  const w = parabrisa.p(f * 0.985, 0.012);
  const canto = 0.05 * f ** 3;
  const y0 = w[1] - 0.012;
  const zb = w[2] - 0.012;
  const prat = x < -0.16 ? 1 : 0;
  return (
    [
      [zb, y0], [misturar(zb, 0.95, 0.5), misturar(y0, 0.977, 0.6)], [0.95, 0.977], [0.83, 0.973], [0.74, 0.962], [0.685, 0.944], [0.645, 0.915], [0.62, 0.875], [0.604, 0.825], [0.6, 0.79],
      [0.605, 0.778], [0.62, 0.772], [0.655 + prat * 0.015, 0.762], [0.665 + prat * 0.02, 0.7], [0.67, 0.6], [0.78, 0.5],
    ] as P2[]
  ).map(([z, y]): P3 => {
    const q: P3 = [x, y - (z < 0.7 ? canto * 0.25 : 0), z + (z < 0.7 ? canto : 0)];
    const parede = noLado(Math.min(q[2], 1.15), q[1])[0] - 0.024;
    return [limitar(x, -parede, parede), q[1], q[2]];
  });
}

function painel(m: Malha, completo: boolean) {
  const xs = [...faixa(0, 0.75, 8), PONTA_PAINEL];
  const todos = linhas(xs, xs.map((x) => -x));
  m.tinta(T.painelEscuro, 0.7);
  m.grade(todos.map(perfilPainel), { fora: [0, 0.5, -1], limiar: 34, ao: (_i, j) => [0.62, 0.7, 0.75, 0.78, 0.8, 0.8, 0.78, 0.72, 0.62, 0.5, 0.35, 0.2, 0.22, 0.25, 0.15, 0.08][j]! });
  if (!completo) return;
  // tampa do porta-luvas e trinco redondo
  m.tinta(T.painelMedio, 0.45);
  m.caixa([-0.44, 0.68, 0.676], [0.5, 0.15, 0.014], 0.006, [-0.06, 0, 0]);
  m.tinta(T.plastico, 0.6);
  m.com(giro(0.05, [-0.44, 0.7, 0.667]).multiply(DE_COSTAS), () => {
    m.loft([circulo(0.036, -0.004, 16), circulo(0.035, 0.003, 16), circulo(0.028, 0.0045, 16)], 50);
    m.tinta(T.painelMedio, 0.8);
    m.caixa([0, 0.006, 0.006], [0.05, 0.012, 0.008], 0.003);
  });
  // capa dos joelhos do motorista
  m.tinta(T.plastico, 0.5);
  m.caixa([X_MOTORISTA + 0.02, 0.68, 0.655], [0.46, 0.16, 0.03], 0.01, [-0.05, 0, 0]);
  // saídas de ar dos cantos, em moldura prata
  for (const l of [1, -1]) {
    const c: P3 = [l * 0.675, 0.868, 0.652];
    m.com(giro(0.36, c, l * -0.15), () => {
      m.tinta(T.consolePrata, 0.8);
      m.caixa([0, -0.004, 0.006], [0.132, 0.112, 0.02], 0.009);
      difusor(m, [0, 0.014, -0.0065], 0.108, 0.058);
      m.tinta(T.plastico, 0.7);
      m.caixa([0, -0.036, -0.006], [0.1, 0.022, 0.006], 0.003);
    });
  }
}

/** Cápsula do quadro digital no centro do tampo e a capelinha do conta-giros atrás do volante. */
function telas(p: Pecas) {
  const m = p.paleta;
  const xs = linhas([0.262, 0.256, 0.24, 0.21, 0.17, 0.142, 0.08, 0].flatMap((x) => [x, -x]));
  const h = (x: number) => 0.078 * Math.max(0, 1 - (Math.abs(x) / 0.263) ** 2.6) ** 0.62;
  const capa = (x: number): P3[] => {
    const k = h(x);
    const b = 0.968;
    const r = 0.05 * (Math.abs(x) / 0.263) ** 2;
    return ([[0.853, 0.0], [0.876, 0.03], [0.884, 0.88], [0.8455, 0.925], [0.8405, 0.965], [0.846, 1.01], [0.875, 1.035], [0.95, 0.98], [1.03, 0.62], [1.085, 0.0]] as P2[]).map(([z, q]): P3 => [x, b + k * q, z + r]);
  };
  m.tinta(T.plastico, 0.85);
  m.grade(xs.map(capa), { fora: [0, 0.6, -1], limiar: 40, ao: (_i, j) => [0.6, 0.35, 0.3, 0.5, 0.95, 1, 1, 1, 0.9, 0.6][j]! });
  // miolo recuado em volta da tela
  m.com(plano(TELA), () => {
    m.tinta(T.pretoBrilho, 0.7);
    m.caixa([0, 0, -0.006], [TELA.l + 0.014, TELA.a + 0.007, 0.0125], 0.002);
  });
  // capelinha do conta-giros
  const arco = (l: number, y0: number, y1: number, z: number, r: number): P3[] =>
    arredondar([[-l / 2 - 0.012, y0], [-l / 2, y1, r], [l / 2, y1, r], [l / 2 + 0.012, y0]], 0, 5).map(([x, y]) => [X_MOTORISTA + x, y + CAPELA[1], z + CAPELA[2]]);
  m.tinta(T.painelEscuro, 0.85);
  m.grade([arco(0.14, 0.94, 0.962, 0.8, 0.02), arco(0.17, 0.935, 0.982, 0.72, 0.03), arco(0.18, 0.92, 0.9865, 0.655, 0.03), arco(0.182, 0.91, 0.9875, 0.632, 0.03), arco(0.178, 0.91, 0.984, 0.627, 0.028), arco(0.168, 0.915, 0.978, 0.631, 0.024)], { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.plastico, 0.4);
  m.grade([arco(0.168, 0.915, 0.978, 0.631, 0.024), arco(0.152, 0.93, 0.9745, 0.662, 0.01)], { fora: [0, -1, -0.3], limiar: 60 });
  m.com(plano(GIROS), () => {
    m.tinta(T.pretoBrilho, 0.6);
    m.caixa([0, -0.004, -0.006], [0.17, 0.046, 0.0125], 0.003);
  });
}

/** Miolo prata do painel: duas saídas de ar, tela âmbar, botões e porta-objetos. */
function miolo(p: Pecas) {
  const m = p.paleta;
  const onde = giro(0.36, [0, 0.862, 0.616]);
  m.com(onde, () => {
    m.tinta(T.consolePrata, 0.85);
    m.caixa([0, 0, 0.008], [0.296, 0.188, 0.04], 0.012, undefined, ([x, y, z]) => [x * (1 - 0.12 * (0.5 - y / 0.188)), y, z]);
    for (const x of [0.067, -0.067]) difusor(m, [x, 0.052, -0.0135], 0.128, 0.05);
    m.tinta(T.plastico, 0.6);
    m.caixa([0, -0.004, -0.0115], [0.17, 0.046, 0.006], 0.003);
    // gaveta com puxador
    m.tinta(T.plastico, 0.5);
    m.caixa([0, -0.06, -0.012], [0.19, 0.044, 0.008], 0.004);
    m.tinta(T.consolePrata, 0.9);
    m.caixa([0, -0.044, -0.0175], [0.04, 0.006, 0.006], 0.002);
    // pisca-alerta e trava
    for (const [x, cor] of [[-0.103, T.pecaVermelha], [0.103, T.plastico]] as const) {
      m.tinta(cor, 0.85);
      m.com(new Matrix4().makeRotationY(Math.PI).setPosition(x, -0.022, -0.0125), () => m.loft([circulo(0.0115, 0, 14), circulo(0.0115, 0.004, 14), circulo(0.009, 0.006, 14)], 45));
    }
  });
  p.placas.com(onde, () => p.placas.retangulo([0, -0.004, -0.0152], 0.15, 0.0375, [0, Math.PI, 0], JANELAS.relogio));
}

/** Console: prateleira, rádio, ar, alavanca do câmbio manual e freio de mão. */
function consoleBaixo(p: Pecas) {
  const m = p.paleta;
  m.tinta(T.painelMedio, 0.7);
  m.caixa([0, 0.764, 0.578], [0.288, 0.024, 0.08], 0.01, [0.06, 0, 0]);
  const onde = giro(0.2, [0, 0.64, 0.598]);
  m.com(onde, () => {
    m.tinta(T.plastico, 0.6);
    m.caixa([0, -0.03, 0.03], [0.262, 0.32, 0.07], 0.014, undefined, ([x, y, z]) => [x * (1 - 0.14 * (0.5 - y / 0.32)), y, z]);
    m.tinta(T.vazio, 0.3);
    m.caixa([0, 0.022, -0.0045], [0.2, 0.158, 0.004], 0.0015);
    // botões do rádio e do ar
    for (const [x, y, r] of [[0.0735, 0.0555, 0.0125], [-0.0735, 0.0555, 0.0125], [0.063, -0.0195, 0.0165], [-0.063, -0.0195, 0.0165]] as const) {
      m.tinta(T.painelMedio, 0.9);
      m.com(new Matrix4().makeRotationY(Math.PI).setPosition(x, y, -0.007), () => {
        m.loft([circulo(r, -0.002, 16), circulo(r * 0.94, 0.011, 16), circulo(r * 0.8, 0.013, 16)], 45);
        if (r > 0.015) m.caixa([0, 0, 0.015], [r * 0.4, r * 1.8, 0.007], 0.002, [0, 0, 0.5]);
      });
    }
    // porta-treco embaixo
    m.tinta(T.vazio, 0.12);
    m.caixa([0, -0.115, -0.0045], [0.18, 0.075, 0.003], 0.001);
  });
  p.placas.com(onde, () => {
    p.placas.retangulo([0, 0.056, -0.0072], 0.192, 0.066, [0, Math.PI, 0], JANELAS.radio);
    p.placas.retangulo([0, -0.02, -0.0072], 0.192, 0.05, [0, Math.PI, 0], JANELAS.clima);
  });
  // túnel, moldura, coifa e alavanca
  m.tinta(T.plastico, 0.45);
  m.caixa([0, 0.4, 0.33], [0.19, 0.12, 0.46], 0.022, [0.04, 0, 0]);
  m.caixa([0, 0.38, -0.08], [0.17, 0.1, 0.5], 0.022);
  m.tinta(T.consolePrata, 0.7);
  m.caixa([0, 0.4665, 0.35], [0.11, 0.006, 0.17], 0.0025, [0.04, 0, 0]);
  m.tinta(T.tecidoEscuroLado, 0.5);
  m.loft(([[0.467, 0.044, 0.362], [0.482, 0.038, 0.366], [0.498, 0.026, 0.371], [0.514, 0.016, 0.373], [0.53, 0.0095, 0.3725]] as const).map(([y, r, z]) => circulo(r, 0, 12).map(([u, v]): P3 => [-0.008 + u, y, z + v])), 60);
  m.tinta(T.aco, 0.7);
  m.tubo([[-0.008, 0.465, 0.385], [-0.008, 0.56, 0.366]], 0.0065, 8);
  // manopla: pera cromada com frente escura
  m.tinta(T.cromado, 0.85);
  const pega = [[0.53, 0.011, 0.012], [0.55, 0.0165, 0.017], [0.585, 0.0175, 0.02], [0.61, 0.024, 0.029], [0.63, 0.028, 0.034], [0.646, 0.024, 0.029], [0.654, 0.012, 0.015]];
  m.loft(pega.map(([y, a, b]) => circulo(1, 0, 14).map(([u, v]): P3 => [-0.008 + u * a!, y!, 0.378 - (y! - 0.465) * 0.2 + v * b!])), 70);
  m.tinta(T.plastico, 0.8);
  m.loft([[0.545, 0.0155], [0.59, 0.017], [0.622, 0.0235]].map(([y, a]) => circulo(1, 0, 10).map(([u, v]): P3 => [-0.008 + u * a! * 0.82, y!, 0.374 - (y! - 0.465) * 0.2 + v * a! * 0.95 - 0.0062])), 70);
  p.placas.retangulo([-0.008, 0.6547, 0.3402], 0.0215, 0.027, [-Math.PI / 2, 0, Math.PI], JANELAS.cambio);
  // freio de mão e porta-copos
  m.tinta(T.plastico, 0.5);
  m.tubo([[0.035, 0.42, -0.24], [0.035, 0.452, -0.12], [0.035, 0.482, -0.01]], (i) => [0.012, 0.0125, 0.015][i]!, 9, { tampa: true });
  m.tinta(T.cromado, 0.7);
  m.tubo([[0.035, 0.482, -0.01], [0.035, 0.4865, 0.004]], 0.0085, 8, { tampa: true });
  m.tinta(T.vazio, 0.15);
  for (const z of [0.09, 0.18]) m.com(giro(-Math.PI / 2, [-0.02, 0.4325, z]), () => m.loft([circulo(0.036, -0.004, 14), circulo(0.036, 0.0, 14)], 40));
}

function pedais(m: Malha) {
  // embreagem, freio e acelerador, mais o apoio do pé esquerdo
  ([[0.46, 0.36, 0.055, 0.055], [0.365, 0.36, 0.055, 0.055], [0.265, 0.35, 0.052, 0.15], [0.6, 0.33, 0.07, 0.16]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(T.borracha, 0.4);
    m.caixa([x, y, 0.76], [l, a, 0.014], 0.004, [0.62, 0, 0]);
    if (i === 3) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.77], [x, 0.5, 0.82], [x, 0.62, 0.8]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = [[0.98, 0.72], [0.96, 0.52], [0.9, 0.38], [0.72, 0.245], [0.5, 0.236], [0, 0.236], [-0.6, 0.24], [-0.68, 0.33], [-1.15, 0.36], [-1.2, 0.4], [-1.88, 0.42]];
  const xs = [-0.85, -0.45, -0.17, -0.12, 0, 0.12, 0.17, 0.45, 0.85];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        const tunel = 0.12 * suave((0.17 - Math.abs(x)) / 0.05) * suave((0.95 - z) / 0.15) * suave((z + 0.75) / 0.12);
        // o assoalho para nas caixas de roda
        const meia = z > 0.88 ? 0.6 : z < -1.1 ? 0.53 : 0.85;
        return [limitar(x, -meia, meia), y + tunel, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
}

/** Fecho entre o assoalho e a porta, na frente da caixa de roda. */
function paredeDosPes(m: Malha) {
  m.tinta(T.carpete, 0.25);
  m.grade(([[0.86, 0.7], [0.62, 0.89], [0.58, 0.99]] as P2[]).map(([x, z]) => [0.2, 0.5, 0.82].map((y): P3 => [x, y, z])), { fora: [-1, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const PANO = { lado: T.tecidoEscuroLado, miolo: T.tecidoEscuro, listra: T.tecidoEscuro };

function bancoDianteiro(m: Malha, completo: boolean) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.14), -Math.sin(0.14)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  almofada(m, [a(-0.34, 0.43, 0.42, 0.05, 0), a(-0.31, 0.435, 0.48, 0.12, 0.014), a(-0.14, 0.445, 0.52, 0.145, 0.032), a(0.06, 0.462, 0.52, 0.15, 0.03), a(0.16, 0.474, 0.5, 0.135, 0.012), a(0.2, 0.466, 0.46, 0.08, 0)], 0.6, 3, 0.6, PANO);
  const inc = 0.36;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.44, -0.32];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  almofada(m, [e(0, 0.42, 0.06, 0), e(0.04, 0.47, 0.13, 0.014), e(0.2, 0.51, 0.14, 0.044), e(0.4, 0.5, 0.125, 0.036), e(0.54, 0.45, 0.105, 0.014), e(0.6, 0.39, 0.085, 0), e(0.625, 0.33, 0.04, 0)], 0.56, 3, 0.65, PANO);
  // apoio de cabeça com hastes
  const c0 = soma(soma(pe, sobe, 0.735), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, [ap(-0.08, 0.18, 0.03), ap(-0.065, 0.235, 0.08), ap(0.0, 0.262, 0.1), ap(0.055, 0.25, 0.09), ap(0.078, 0.215, 0.06), ap(0.086, 0.16, 0.025)], 0.5, 1, 0.7, PANO, 24);
  if (!completo) return;
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.58), [l, 0, 0]), soma(soma(pe, sobe, 0.69), [l, 0, 0.006])], 0.0055, 6);
  m.tinta(T.plastico, 0.35);
  for (const l of [-0.25, 0.25]) m.caixa([x + l, 0.39, -0.12], [0.03, 0.09, 0.4], 0.012);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.3, -0.06], [0.03, 0.13, 0.46], 0.008);
}

function bancoTraseiro(m: Malha, completo: boolean) {
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  almofada(m, [s(-1.06, 0.45, 1.04, 0.06), s(-0.95, 0.453, 1.08, 0.155), s(-0.87, 0.458, 1.27, 0.165), s(-0.76, 0.465, 1.3, 0.17, 0.008), s(-0.64, 0.472, 1.28, 0.15), s(-0.6, 0.46, 1.22, 0.08)], 0.88, 6, 0.5, PANO);
  const inc = 0.42;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.47, -1.02];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  // estreito embaixo para não entrar na caixa de roda
  almofada(m, [e(0, 1.02, 0.06), e(0.04, 1.07, 0.13), e(0.25, 1.09, 0.14), e(0.42, 1.18, 0.12), e(0.5, 1.12, 0.09), e(0.52, 1.06, 0.04)], 0.88, 6, 0.6, PANO);
  // três apoios de cabeça baixos
  for (const x of completo ? [-0.38, 0, 0.38] : [-0.38, 0.38]) {
    const c0 = soma(soma(pe, sobe, 0.565), f, 0.01);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    almofada(m, [ap(-0.055, 0.2, 0.03), ap(-0.04, 0.25, 0.07), ap(0.02, 0.25, 0.075), ap(0.045, 0.2, 0.03)], 0.5, 1, 0.65, PANO);
  }
  // tampão do porta-malas e fundo atrás do encosto
  m.tinta(T.carpete, 0.75);
  m.grade([[-1.2, 0.68], [-1.45, 0.65], [-1.7, 0.59], [-1.76, 0.575]].map(([z, x]) => [-1, -0.5, 0, 0.5, 1].map((k): P3 => [k * x!, 0.945, z!])), { fora: [0, 1, 0] });
  m.tinta(T.carpete, 0.35);
  m.caixa([0, 0.62, -1.27], [1.56, 0.66, 0.02], 0.005);
}

// ------------------------------------------------------------ volante

/** Eixo da coluna em espaço do carro, com Z local entrando nela, igual ao do volante. */
const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Miolo que não gira: almofada com insígnia, teclas dos dois lados, capa da coluna e alavancas. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    const anel = (k: number, z: number): P3[] => {
      const n = 24;
      return faixa(0, 1, n).slice(0, n).map((q) => {
        const a = q * 2 * Math.PI;
        const e = (v: number) => Math.sign(v) * Math.abs(v) ** 0.82;
        return [0.082 * k * e(Math.cos(a)), 0.078 * k * e(Math.sin(a)) - 0.003, z];
      });
    };
    m.tinta(T.painelEscuro, 0.9);
    m.grade([anel(0.92, 0.03), anel(1, 0.016), anel(1, -0.004), anel(0.95, -0.013), anel(0.8, -0.0185), anel(0.4, -0.022), anel(0.02, -0.0225)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
    // teclas em meia-lua
    for (const l of [1, -1]) {
      m.tinta(T.plastico, 0.8);
      const arco = (r: number, z: number, folga = 0) => faixa(-0.62 + folga, 0.62 - folga, 8).map((a): P3 => [l * r * Math.cos(a) * 1.02, r * Math.sin(a) * 1.05 + 0.002, z]);
      m.grade([arco(0.079, 0.012), arco(0.081, -0.012), arco(0.084, -0.0145, 0.01), arco(0.106, -0.0095, 0.02), arco(0.109, -0.006), arco(0.109, 0.014)], { fora: [0, 0, -1], limiar: 50 });
      for (const [i, y] of [-0.044, -0.015, 0.015, 0.044].entries()) {
        m.tinta(i % 2 ? T.consolePrata : T.painelMedio, 0.9);
        m.caixa([l * (0.0965 - Math.abs(y) * 0.28), y, -0.0135], [0.0165, 0.02, 0.005], 0.002, [0, l * 0.2, l * y * 9]);
      }
    }
    // insígnia
    const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * Math.sin(q * 2 * Math.PI), k * Math.cos(q * 2 * Math.PI) + 0.012, z]);
    m.tinta(T.cromado, 0.9);
    m.grade([hex(0.021, -0.02), hex(0.021, -0.0245), hex(0.0165, -0.0255), hex(0.0155, -0.021)], { fechaJ: true, fora: [0, 0, -1], limiar: 20 });
    m.caixa([0, 0.012, -0.024], [0.0045, 0.03, 0.003], 0.001, [0, 0, 0.52]);
    // capa da coluna
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 3).map(([x, y]) => [x, y - 0.006, z]);
    m.loft([capa(0.05, 0.1, 0.1), capa(0.056, 0.125, 0.12), capa(0.16, 0.135, 0.13), capa(0.3, 0.14, 0.14)], 50);
    // alavancas de seta e limpador, atrás dos raios
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.075], [l * 0.12, 0.026, 0.07], [l * 0.17, 0.034, 0.062]], (i) => [0.007, 0.0075, 0.0085][i]!, 8, { tampa: true });
      m.tubo([[l * 0.17, 0.034, 0.062], [l * 0.196, 0.038, 0.058]], 0.0112, 9, { tampa: true });
    }
  });
}

/** O que gira: aro grosso, anel atrás do miolo e dois raios em V. */
export function construirVolante(m: Malha) {
  const R = 0.188;
  m.tinta(T.plastico, 0.85);
  // aro ovalado, mais grosso na mão
  m.grade(
    faixa(0, 1, 38).map((k) => {
      const a = k * 2 * Math.PI;
      return faixa(0, 1, 8).slice(0, 8).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = R + 0.0148 * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), 0.0175 * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  // raio: nasce largo atrás do miolo, afina e abre de novo no aro
  for (const l of [1, -1])
    m.loft(
      ([[0.05, -0.18, 0.042, 0.03, 0.013], [0.095, -0.23, 0.038, 0.027, 0.012], [0.135, -0.29, 0.031, 0.012, 0.0095], [0.165, -0.33, 0.034, 0.003, 0.009], [0.183, -0.35, 0.05, 0.0, 0.008]] as const).map(([r, ang, meia, z, e]) => {
        const [c, s] = [Math.cos(ang), Math.sin(ang)];
        return retArredondado(2 * e, 2 * meia, e * 0.9, 2).map(([u, v]): P3 => [l * (r * c - v * s), r * s + v * c, z + u]);
      }),
      60,
    );
  m.tinta(T.plastico, 0.5);
  m.grade([circulo(0.052, 0.044, 18), circulo(0.072, 0.04, 18), circulo(0.072, 0.02, 18), circulo(0.05, 0.018, 18)], { fechaJ: true, fora: 'eixo', limiar: 40 });
}
