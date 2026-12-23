/** Cabine de cockpit: quadro de três janelas, coluna central voltada para baixo, console alto e comandos no teto. */
import { Matrix4 } from 'three';
import { almofada } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { bancoDianteiro, bancoTraseiro } from './bancos';
import { contorno, vaoAlto, vaoTras } from './carroceria';
import { arcoVidro, baseVidro, beiraParabrisa, calha, corpo, deTras, EIXO_T, lado, noLado, parabrisa, S_FIM, S_TAMPA, teto, Y_ARCO, Z_FIM_CALHA } from './forma';
import { abaDoPainel, colunaCentral, consoleAlto, giro, saidaDoCanto } from './cockpit';
import { criarQuadro, VISORES } from './mostradores';
import { P_PORTA, portasDirigidas } from './portas';
import { costura } from './teclas';
import { consoleTeto, FUNDO_TETO, molduras, noTeto, vaosTeto } from './teto';

export const X_MOTORISTA = 0.385;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.915, 0.4];
export const INCLINACAO_VOLANTE = 0.4;

const PLANO_XY: Mapa = { sinal: 1, p: (u, v) => [u, v, 0] };
const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);

/** Plano das telas: X local para a direita do motorista, Z local para ele. */
const plano = (t: { centro: P3; giro: number }) => giro(t.giro, t.centro).multiply(DE_COSTAS);
const QUADRO = { centro: [X_MOTORISTA, 0.93, 0.668] as P3, giro: 0.36, l: 0.303, a: 0.101 };
const LAMINA = { centro: [X_MOTORISTA, 1.078, 0.787] as P3, giro: 0.24, l: 0.13, a: 0.0423 };
const sobre = (m: Matrix4, d: number) => m.clone().multiply(new Matrix4().makeTranslation(0, 0, d));
export const painelVivo = (): PainelVivo =>
  criarQuadro({ onde: sobre(plano(QUADRO), 0.0012), l: QUADRO.l, a: QUADRO.a }, { onde: sobre(plano(LAMINA), 0.0012), l: LAMINA.l, a: LAMINA.a });

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m, completo);
    portas(p, completo);
    if (completo) bancoDianteiro(p, X_MOTORISTA);
    else bancoDianteiroParado(m);
    paredeDosPes(m);
    if (completo) cinto(m);
  });
  tetoInterno(m, completo);
  painel(p, completo);
  assoalho(m);
  if (completo) bancoTraseiro(p);
  else bancoTraseiroParado(m);
  tampao(m);
  if (!completo) {
    consoleParado(m);
    colunaParada(m);
  } else {
    consoleAlto(p);
    colunaCentral(p);
    for (const l of [1, -1] as const) abaDoPainel(p, l);
    quadro(p);
    consoleTeto(p);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

const FORRO = 0.03;
/** Forro e colunas em grafite. O carro de cenário fica com a cor que já tinha. */
const corDoPainel = (m: Malha) => (m.leve ? T.painelEscuro : T.painelGrafite);
const corDoForro = (m: Malha) => (m.leve ? T.forro : T.forroEscuro);
function forros(m: Malha, completo: boolean) {
  const S = linhas(sZ([1.15, 1.0, 0.85, 0.7, 0.5, 0.3, 0.1, -0.1, -0.3, -0.5, -0.7, -0.9, -1.1, -1.3, -1.5, -1.65]), [S_TAMPA - 0.12, S_TAMPA]);
  const v = contorno().vidros;
  const vaos = [v.quebra, v.frente, v.tras, v.vigia].map((c) => deslocar(c, 0.006));
  const abaixo = (z: number) => baseVidro.em(z) - 0.006;
  m.tinta(corDoForro(m), 0.8);
  const alto: P2[] = [
    ...faixa(1.15, -1.7, 16).map((z) => lado(z, abaixo(z))), lado(-1.76, 1.0), [S_TAMPA, 1.0], [S_TAMPA, 1.09], [S_TAMPA, 1.19], [S_TAMPA, 1.29], deTras(0.533, 1.306),
    ...faixa(Z_FIM_CALHA, 1.15, 20).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: [1.05, 1.13, 1.22, 1.32, 1.42], prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, [[0.0165, 0.0088], [0.0085, 0.0135], [0, FORRO]], { paraDentro: true, escurecer: false });
  // caixa de roda traseira forrada
  m.tinta(T.carpete, 0.5);
  const arco = (x: number, r = 0.4) =>
    faixa(24, 162, 9).map((g): P3 => {
      const [y, z] = [Y_ARCO + r * Math.sin((g * Math.PI) / 180), EIXO_T + r * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, noLado(z, y)[0] - 0.05), y, z];
    });
  m.grade([arco(0.8), arco(0.59), arco(0.57, 0.385), arco(0.568, 0.1)], { fora: [-0.3, 1, 0], limiar: 40 });
  // lateral do porta-malas
  m.painel(corpo, [lado(-1.15, 0.3), lado(-1.65, 0.3), [S_TAMPA, 0.5], [S_TAMPA, 1.06], ...[-1.74, -1.6, -1.45, -1.3, -1.15].map((z) => lado(z, baseVidro.em(z) - 0.002))], { us: S, vs: [0.5, 0.7, 0.9], prof: 0.045, avesso: true });
  if (!completo) return;
  // alça no teto
  m.tinta(T.forroEscuro, 0.7);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.045), FORRO + d);
  for (const z of [0.04, -0.7]) m.tubo([q(z, 0), q(z - 0.012, 0.026), q(z - 0.15, 0.026), q(z - 0.162, 0)], 0.0075, 5);
}

function portas(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const S = sZ([1.1, 0.95, 0.8, 0.65, 0.5, 0.35, 0.2, 0.05, -0.1, -0.3, -0.5, -0.7, -0.9, -1.05]);
  const VS = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
  const P = P_PORTA;
  const alto = (z: number) => baseVidro.em(z) - 0.022;
  const cima = (de: number, ate: number) => faixa(de, ate, 4).map((z) => lado(z, alto(z)));
  // folha de cima escura que ondula, miolo de couro e a folha de baixo
  const folha = (pts: P2[], prof: number) =>
    m.painel(corpo, arredondar(pts.map((q) => [...q, 0.01]), 0, 2), { us: S, vs: VS, prof, avesso: true });
  const porta = (de: number, ate: number) => {
    const onda = (y0: number, y1: number) => faixa(ate, de, 4).map((z, i) => lado(z, misturar(y0, y1, suave(i / 4))));
    m.tinta(T.painelEscuro, 0.8);
    folha([...onda(0.8, 0.875), ...cima(de, ate)], P + 0.01);
    m.tinta(T.couro, 0.7);
    folha([...onda(0.665, 0.69), ...onda(0.808, 0.883).reverse()], P + 0.002);
    m.tinta(T.painelMedio, 0.62);
    folha([lado(ate, 0.25), lado(de, 0.25), ...onda(0.675, 0.7).reverse()], P);
  };
  if (completo) portasDirigidas(p, S.filter((_, i) => i % 2), [0.45, 0.6, 0.75, 0.9]);
  else {
    porta(0.84, -0.14);
    porta(-0.165, -1.04);
  }
  // pilares e soleira entre as folhas, que senão mostram a chapa
  if (completo) m.tinta(T.plasticoFosco, 0.6);
  const resto = (pts: P2[], prof = P - 0.012) => m.painel(corpo, pts, { us: S, vs: VS, prof, avesso: true });
  resto([lado(-0.115, 0.18), lado(-0.19, 0.18), lado(-0.19, 1.05), lado(-0.115, 1.05)]);
  resto([lado(-1.0, 0.18), lado(-1.3, 0.18), lado(-1.3, 1.1), lado(-1.15, 1.085), lado(-1.0, 1.065)]);
  resto([lado(0.9, 0.17), lado(-1.1, 0.17), lado(-1.1, 0.3), lado(0.9, 0.3)]);
  resto([lado(0.91, 0.24), lado(0.83, 0.24), lado(0.83, 1.015), lado(1.15, 1.0), lado(1.12, 0.8), lado(0.98, 0.68), lado(0.92, 0.55)], P - 0.004);
  // peitoril arredondado entre o forro e o vidro
  m.tinta(corDoPainel(m), 0.85);
  m.grade(
    faixa(1.06, -1.68, 18).map((z) => {
      const y = baseVidro.em(z);
      return ([[P + 0.01, y - 0.026], [P + 0.007, y - 0.003], [P - 0.006, y + 0.011], [FORRO - 0.004, y + 0.0145], [0.011, y + 0.0135]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.232, 1.2), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.25, 0.36), 0.075);
  const meio = fundo(corpo, ...lado(-0.23, 1.0), 0.08);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, misturar3(meio, pe, 0.5), pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha, completo: boolean) {
  const as = [-1, -0.93, -0.78, -0.55, -0.28, 0, 0.28, 0.55, 0.78, 0.93, 1];
  const wf = 0.985;
  const ws = [0.015, 0.05, 0.1, 0.2, 0.32, 0.45, 0.58, 0.7, 0.8, 0.9, wf];
  const forro = corDoForro(m);
  m.tinta(forro, 0.8);
  const vaos = completo ? vaosTeto(0.019).map((c) => c.map(noTeto)) : [];
  const alto = (folga: number, prof: number) => vaoAlto(folga).map(([a, w]) => fundo(teto, a, w, prof));
  m.painel(teto, [...as.map((a): P2 => [a, ws[0]!]), ...ws.slice(1, -1).map((w): P2 => [1, w]), ...[...as].reverse().map((a): P2 => [a, wf]), ...ws.slice(1, -1).reverse().map((w): P2 => [-1, w])], { us: as, vs: ws, prof: FUNDO_TETO, avesso: true, furos: [...vaos, vaoAlto(0.02)] });
  // da beirada do teto até o forro das colunas
  const atrasDaMoldura = (z: number, l: number, zFinal: number) =>
    ([[calha.em(z) - 0.03, 0.003], [arcoVidro.em(z) - 0.006, 0.012]] as P2[]).map(([y, d]): P3 => {
      const b = fundo(corpo, ...lado(z, y), FORRO - d);
      return [l * b[0], b[1], zFinal];
    });
  const beira = (w: number, l: number, a = 1): P3[] => {
    const q = teto.p(l * a, w);
    const z = limitar(q[2], Z_FIM_CALHA + 0.02, 1);
    // no dirigido a tira entra um pouco por trás do forro, para a emenda não deixar passar luz
    const topo = completo ? fundo(teto, l * a * 0.972, w, FUNDO_TETO - 0.0015) : soma(q, normalDe(teto, l * 0.999 * a, w), -FUNDO_TETO);
    return [topo, ...atrasDaMoldura(z, l, q[2])];
  };
  // e, na frente, do para-brisa até o forro da coluna, pela coluna inteira
  const pilar = (v: number, l: number): P3[] => {
    const z = beiraParabrisa(v)[2];
    return [fundo(parabrisa, l * misturar(1.035, 0.96, suave((v - 0.65) / 0.31)), v, 0.031), ...atrasDaMoldura(z, l, z)];
  };
  for (const l of [1, -1]) m.grade([...[0.05, 0.3, 0.55, 0.8, 0.96].map((v) => pilar(v, l)), beira(0.022, l, 0.9), ...ws.map((w) => beira(w, l))], { fora: [-l, -1, 0], limiar: 60 });
  if (completo) molduras(m);
  // moldura do para-brisa: aba estreita para a coluna não roubar vista
  m.tinta(forro, 0.8);
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, -0.02], [0.5, -0.02], [0.8, 0.0], [0.972, 0.02, 0.04], [0.972, 0.5], [0.972, 0.965, 0.05], [0.5, 0.968], [0.001, 0.968]], 0, 3);
  m.beirada(parabrisa, inteiro(pb), [[-0.005, 0.0078], [0, 0.0088], [0.006, 0.015], [0.03, 0.028], [0.075, 0.03]], { avesso: true, escurecer: false });
  // vidro de trás partido: moldura de cima, travessa atrás do aerofólio e moldura de baixo
  m.grade([alto(0, 0.0015), alto(0.004, 0.015), alto(0.02, FUNDO_TETO)], { fechaJ: true, fora: [0, -1, 0], limiar: 60 });
  const largos = [-1, -0.5, 0, 0.5, 1];
  m.grade(
    [
      largos.map((a) => fundo(teto, a, wf, FUNDO_TETO)),
      largos.map((a) => { const s = deTras(Math.abs(a) * 0.525, 1.287)[0]; return fundo(corpo, a < 0 ? 2 * S_FIM - s : s, 1.287, 0.022); }),
    ],
    { fora: [0, -1, 0.6], limiar: 60 },
  );
  m.beirada(corpo, deslocar(vaoTras(), 0.004), [[0, 0.0065], [0.003, 0.014], [0.014, 0.03], [0.04, 0.032], [0.085, 0.02]], { avesso: true, escurecer: false });
  // forro da tampa, abaixo do vidro
  m.tinta(T.painelMedio, 0.5);
  m.painel(corpo, [[S_TAMPA, 0.6], [2 * S_FIM - S_TAMPA, 0.6], [2 * S_FIM - S_TAMPA, 1.06], [S_TAMPA, 1.06]], { us: faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, 6), vs: [0.75, 0.9], prof: 0.034, avesso: true });
}

// ------------------------------------------------------------ painel

const MEIO_PAINEL = 0.8;
/** Até onde a malha vai: a ponta entra no forro da porta. */
const PONTA_PAINEL = 0.86;
/** Perfil do painel a uma distância do centro: tampo, lábio de couro, canaleta e rolo de baixo. */
function perfilPainel(x: number, completo = false): P3[] {
  const f = limitar(Math.abs(x) / MEIO_PAINEL);
  const w = parabrisa.p(f * 0.985, misturar(-0.008, 0.012, suave((f - 0.45) / 0.5)));
  const canto = 0.06 * f ** 3;
  const y0 = w[1] - 0.014;
  // recuo atrás do volante, para o lábio não tapar o quadro
  const vao = 0.055 * suave(((completo ? 0.186 : 0.179) - Math.abs(x - X_MOTORISTA)) / (completo ? 0.01 : 0.02));
  // e atrás da coluna do meio, que tem tela funda e saídas de ar
  const meio = completo ? 0.07 * suave((0.15 - Math.abs(x)) / 0.02) : 0;
  const zb = w[2] - 0.012;
  return (
    [
      [zb, y0], [misturar(zb, 0.98, 0.5), misturar(y0, 1.026, 0.6)], [0.98, 1.026], [0.86, 1.026], [0.77, 1.019], [0.712, 1.003], [0.682, 0.982], [0.674, 0.962],
      [0.69, 0.95], [0.686, 0.918], [0.664, 0.908], [0.628, 0.888], [0.604, 0.855], [0.597, 0.815], [0.603, 0.78], [0.625, 0.768], [0.67, 0.76], [0.675, 0.6], [0.78, 0.5],
    ] as P2[]
  ).map(([z, y], j): P3 => {
    const q: P3 = [x, y - (z < 0.72 ? canto * 0.25 : 0), z + (z < 0.72 ? canto : 0) + (j > 5 && j < 13 ? vao : 0) + (j > 7 && j < 16 ? meio : 0)];
    const parede = noLado(Math.min(q[2], 1.2), q[1])[0] - 0.024;
    return [limitar(x, -parede, parede), q[1], q[2]];
  });
}

function painel(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const xs = [...faixa(0, 0.77, 6), PONTA_PAINEL];
  const todos = linhas(xs, xs.map((x) => -x), completo ? [0.199, 0.209, 0.561, 0.571, 0.13, 0.15, -0.13, -0.15] : [0.205, 0.226, 0.544, 0.565]);
  m.tinta(corDoPainel(m), 0.7);
  m.grade(todos.map((x) => perfilPainel(x, completo)), { fora: [0, 0.5, -1], limiar: 34, ao: (_i, j) => [0.62, 0.7, 0.75, 0.78, 0.8, 0.82, 0.8, 0.5, 0.2, 0.3, 0.6, 0.78, 0.76, 0.7, 0.5, 0.25, 0.15, 0.15, 0.08][j]! });
  if (!completo) return;
  // filete de metal dentro da canaleta, só do lado do passageiro
  m.tinta(T.aco, 0.8);
  m.grade(faixa(-0.79, -0.17, 5).map((x) => { const q = perfilPainel(x); return [soma(q[9]!, [0, 0.004, -0.002]), soma(q[9]!, [0, 0.0005, -0.009]), soma(q[10]!, [0, 0.001, -0.001])]; }), { fora: [0, 0.4, -1], limiar: 30 });
  // porta-luvas: tampa com fresta em volta e puxador de metal
  const luvas: Mapa = { sinal: 1, p: (u, v) => [-u, v, 0.672 + 0.09 * (0.76 - v)] };
  const tampa = arredondar([[0.215, 0.628, 0.02], [0.7, 0.628, 0.02], [0.71, 0.757, 0.012], [0.21, 0.757, 0.012]], 0, 3);
  m.tinta(T.plasticoFosco, 0.62);
  m.painel(luvas, tampa, { us: [], vs: [], prof: -0.012, borda: [[0, 0], [0.0022, 0.0012], [0.003, 0.004], [0.003, 0.02]] });
  m.tinta(T.metalEscovado, 0.8);
  m.caixa([-0.46, 0.742, 0.657], [0.1, 0.012, 0.01], 0.004, [-0.06, 0, 0]);
  // capa dos joelhos do motorista
  m.tinta(T.plasticoFosco, 0.55);
  m.caixa([X_MOTORISTA + 0.02, 0.7, 0.66], [0.48, 0.16, 0.03], 0.01, [-0.05, 0, 0]);
  for (const l of [1, -1] as const) saidaDoCanto(m, l);
  // emendas costuradas do tampo: ao longo do lábio do passageiro e atravessando de trás para a frente
  const labio = (x: number, k: number): P3 => { const q = perfilPainel(x, true); return soma(misturar3(q[4]!, q[5]!, k), [0, 0.0012, -0.0003]); };
  costura(p, faixa(-0.76, -0.24, 8).map((x) => labio(x, 0.7)), () => [0, 0.97, -0.25]);
  for (const x of [-0.235, -0.224]) costura(p, [3, 4, 5, 6, 7].map((j) => soma(perfilPainel(x, true)[j]!, [0, 0.001, -0.0008])), (i) => normalizar([[0, 1, 0], [0, 1, -0.15], [0, 0.95, -0.4], [0, 0.6, -0.8], [0, 0.3, -1]][i] as unknown as P3), false, 0.0045);
}

/** Capelinha de couro sobre o quadro, molduras das três janelas e a lâmina de projeção. */
function quadro(p: Pecas) {
  const m = p.paleta;
  const n = 11;
  const capa = (l: number, y0: number, y1: number, z: number): P3[] =>
    faixa(-1, 1, n).map((k): P3 => [X_MOTORISTA + (k * l) / 2, y0 + (y1 - y0) * Math.max(0, 1 - Math.abs(k) ** 3.4) ** 0.7, z + 0.03 * Math.abs(k) ** 3]);
  m.tinta(T.painelGrafite, 0.88);
  m.grade([capa(0.32, 1.015, 1.027, 0.86), capa(0.37, 1.0, 1.046, 0.76), capa(0.392, 0.945, 1.044, 0.68), capa(0.396, 0.9, 1.034, 0.636), capa(0.388, 0.9, 1.026, 0.6255), capa(0.374, 0.9, 1.017, 0.632)], { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.plastico, 0.4);
  m.grade([capa(0.374, 0.9, 1.017, 0.632), capa(0.332, 0.89, 0.985, 0.692)], { fora: [0, -1, -0.3], limiar: 60 });
  m.com(plano(QUADRO), () => {
    m.tinta(T.pretoBrilho, 0.6);
    const fundoQuadro = arredondar([[-0.158, -0.048, 0.02], [-0.05, -0.0535, 0.05], [0.05, -0.0535, 0.05], [0.158, -0.048, 0.02], [0.172, 0.062, 0.01], [-0.172, 0.062, 0.01]], 0, 3);
    m.painel(PLANO_XY, fundoQuadro, { us: [], vs: [], prof: 0.0008 });
    // bandeja acetinada que segue o pé das janelas
    m.tinta(T.metalFosco, 0.85);
    const pe = faixa(-0.166, 0.166, 8);
    const baixo = (x: number) => -0.0535 + 0.006 * (Math.abs(x) / 0.166) ** 2;
    m.grade(([[0, -0.0004], [-0.0012, 0.004], [-0.004, 0.009], [-0.014, 0.024], [-0.04, 0.03]] as const).map(([dy, z]) => pe.map((x): P3 => [x * (1 + z * 1.6), baixo(x) + dy, z])), { fora: [0, 0.6, 1], limiar: 50 });
    for (const x of [-0.118, 0.118]) m.caixa([x, -0.0615, 0.0185], [0.036, 0.01, 0.006], 0.002, [-0.9, 0, 0]);
    // aros metálicos nas duas janelas de fora; a do meio fica solta entre elas
    const local = (l: readonly (readonly number[])[]) => arredondar(l.map(([x, y]) => [(x! / 768 - 0.5) * QUADRO.l, (0.5 - y! / 256) * QUADRO.a, 0.012]), 0, 3);
    for (const j of [VISORES.esquerdo, VISORES.direito]) {
      const c = local(j);
      const anel = (d: number, z: number) => deslocar(c, d).map(([x, y]): P3 => [x, y, z]);
      m.tinta(T.metalEscovado, 0.95);
      m.grade([anel(0.0062, 0.0005), anel(0.0058, 0.0062), anel(0.0038, 0.0082), anel(0.0014, 0.0076), anel(-0.0008, 0.0008)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    }
  });
  // lâmina de projeção: vidro fino que sobe atrás da capelinha
  p.vidro.corVertice(0.02, 0.026, 0.03, 0.1);
  const lam = arredondar([[-0.085, -0.045, 0], [0.085, -0.045, 0], [0.078, 0.034, 0.012], [-0.078, 0.034, 0.012]], 0, 3).map(([x, y]): P3 => [x, y, 0]);
  p.vidro.com(plano(LAMINA), () => p.vidro.tampa(lam, [0, 0, 1]));
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.4);
}

// ------------------------------------------------------------ coluna e console do carro de cenário

function colunaParada(m: Malha) {
  m.com(giro(0.5, [0, 0.842, 0.592]), () => {
    m.tinta(T.painelEscuro, 0.8);
    m.caixa([0, 0, 0.04], [0.36, 0.37, 0.09], 0.022, undefined, ([x, y, z]) => [x * (1 - 0.2 * (0.5 - y / 0.37)), y, z]);
  });
}

function consoleParado(m: Malha) {
  // perfil do lado: [z, altura do tampo, meia largura do tampo]
  const tampo = [[0.56, 0.69, 0.1], [0.46, 0.668, 0.098], [0.3, 0.646, 0.092], [0.08, 0.628, 0.088], [-0.02, 0.622, 0.088]] as const;
  const secao = ([z, y, l]: readonly [number, number, number]): P3[] => {
    const meio: P2[] = [[l, y], [l + 0.034, y - 0.052], [l + 0.034, 0.3]];
    return [...meio.map(([x, h]): P3 => [-x, h, z]).reverse(), ...meio.map(([x, h]): P3 => [x, h, z])];
  };
  m.tinta(T.painelEscuro, 0.6);
  m.grade([...tampo.map(secao), secao([-0.42, 0.6, 0.075])], { fora: [0, 1, 0], limiar: 30, ao: (_i, j) => [0.15, 0.6, 0.75, 0.75, 0.6, 0.15][j]! });
  m.tinta(T.couroLado, 0.8);
  m.loft([[-0.02, 0.652, 0.07, 0.03], [-0.04, 0.662, 0.082, 0.055], [-0.2, 0.668, 0.084, 0.062], [-0.36, 0.666, 0.08, 0.06], [-0.4, 0.655, 0.066, 0.035]].map(([z, y, l, a]) => retArredondado(l! * 2, a!, a! * 0.42, 1).map(([x, h]): P3 => [x, y! + h, z!])), 60);
}

function pedais(m: Malha) {
  // automático: freio largo e acelerador comprido, mais o apoio do pé esquerdo
  ([[0.42, 0.38, 0.115, 0.055], [0.28, 0.37, 0.052, 0.15], [0.62, 0.35, 0.07, 0.16]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(i === 2 ? T.borracha : T.aco, 0.5);
    m.caixa([x, y, 0.8], [l, a, 0.014], 0.004, [0.62, 0, 0]);
    if (i === 2) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.81], [x, 0.52, 0.86], [x, 0.64, 0.84]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = [[1.02, 0.74], [1.0, 0.54], [0.93, 0.4], [0.75, 0.262], [0.5, 0.252], [0, 0.252], [-0.62, 0.256], [-0.7, 0.34], [-1.18, 0.37], [-1.23, 0.41], [-1.92, 0.43]];
  const xs = [-0.86, -0.45, -0.17, 0, 0.17, 0.45, 0.86];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        // o assoalho para nas caixas de roda
        const meia = z > 0.92 ? 0.62 : z < -1.14 ? 0.58 : 0.86;
        return [limitar(x, -meia, meia), y, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
}

/** Fecho entre o assoalho e a porta, na frente da caixa de roda. */
function paredeDosPes(m: Malha) {
  m.tinta(T.carpete, 0.25);
  m.grade(([[0.87, 0.74], [0.63, 0.93], [0.6, 1.03]] as P2[]).map(([x, z]) => [0.2, 0.5, 0.85].map((y): P3 => [x, y, z])), { fora: [-1, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const PANO = { lado: T.couro, miolo: T.couro, listra: T.couro };

function bancoDianteiroParado(m: Malha) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.15), -Math.sin(0.15)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  const assento = [a(-0.3, 0.44, 0.42, 0.05, 0), a(-0.27, 0.445, 0.48, 0.12, 0.014), a(-0.1, 0.456, 0.52, 0.145, 0.034), a(0.1, 0.474, 0.52, 0.15, 0.032), a(0.2, 0.486, 0.5, 0.135, 0.014), a(0.245, 0.478, 0.46, 0.08, 0)];
  almofada(m, assento, 0.6, 0, 0.6, PANO, 16);
  const inc = 0.36;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.45, -0.28];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  const encosto = [e(0, 0.42, 0.06, 0), e(0.04, 0.47, 0.13, 0.014), e(0.2, 0.51, 0.14, 0.048), e(0.4, 0.5, 0.125, 0.04), e(0.52, 0.46, 0.108, 0.016), e(0.585, 0.4, 0.085, 0), e(0.612, 0.33, 0.04, 0)];
  almofada(m, encosto, 0.56, 0, 0.65, PANO, 16);
  // apoio de cabeça sobre a barra cromada
  const c0 = soma(soma(pe, sobe, 0.725), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, [ap(-0.08, 0.18, 0.03), ap(-0.062, 0.235, 0.08), ap(0.0, 0.255, 0.1), ap(0.055, 0.24, 0.09), ap(0.08, 0.2, 0.055), ap(0.087, 0.14, 0.025)], 0.5, 0, 0.7, PANO, 14);
}

function bancoTraseiroParado(m: Malha) {
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  const assento = [s(-1.1, 0.46, 1.1, 0.06), s(-0.99, 0.463, 1.14, 0.155), s(-0.91, 0.468, 1.3, 0.165), s(-0.8, 0.475, 1.34, 0.17, 0.008), s(-0.67, 0.482, 1.32, 0.15), s(-0.63, 0.47, 1.26, 0.08)];
  almofada(m, assento, 0.88, 0, 0.5, PANO);
  const inc = 0.42;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.48, -1.06];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  // estreito embaixo para não entrar na caixa de roda
  const encosto = [e(0, 1.08, 0.06), e(0.04, 1.12, 0.13), e(0.25, 1.15, 0.14), e(0.42, 1.24, 0.12), e(0.5, 1.18, 0.09), e(0.52, 1.1, 0.04)];
  almofada(m, encosto, 0.88, 0, 0.6, PANO);
  // apoios de cabeça baixos, para o vidro de trás ficar livre
  for (const x of [-0.36, 0.36]) {
    const c0 = soma(soma(pe, sobe, 0.545), f, 0.01);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    almofada(m, [ap(-0.055, 0.2, 0.03), ap(-0.035, 0.24, 0.07), ap(0.02, 0.24, 0.075), ap(0.042, 0.19, 0.03)], 0.5, 0, 0.65, PANO, 14);
  }
}

/** Tampão do porta-malas e fundo atrás do encosto. */
function tampao(m: Malha) {
  m.tinta(T.carpete, 0.75);
  m.grade([[-1.26, 0.7], [-1.5, 0.68], [-1.75, 0.62], [-1.85, 0.6]].map(([z, x]) => [-1, 0, 1].map((k): P3 => [k * x!, 0.985, z!])), { fora: [0, 1, 0] });
  m.tinta(T.carpete, 0.35);
  m.caixa([0, 0.64, -1.32], [1.6, 0.69, 0.02], 0);
}

// ------------------------------------------------------------ volante

const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Capa da coluna de direção e alavancas de seta e limpador: não giram. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 3).map(([x, y]) => [x, y - 0.012, z]);
    m.loft([capa(0.052, 0.09, 0.09), capa(0.058, 0.115, 0.11), capa(0.16, 0.125, 0.12), capa(0.26, 0.13, 0.13)], 50);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.075], [l * 0.12, 0.024, 0.07], [l * 0.17, 0.03, 0.062]], (i) => [0.007, 0.0075, 0.0085][i]!, 7, { tampa: true });
      m.tinta(T.aco, 0.8);
      m.tubo([[l * 0.17, 0.03, 0.062], [l * 0.178, 0.0312, 0.0605]], 0.0092, 8);
      m.tinta(T.plastico, 0.5);
      m.tubo([[l * 0.178, 0.0312, 0.0605], [l * 0.198, 0.034, 0.057]], 0.0105, 8, { tampa: true });
    }
  });
}

/** O que gira: aro de couro de base reta, miolo almofadado, raios e a base em alumínio. */
export function construirVolante(m: Malha) {
  const R = 0.184;
  const eixo = (a: number, r = R): P2 => {
    const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
    return [x, y < -0.148 ? -0.148 + (y + 0.148) * 0.22 : y];
  };
  const aro = (de: number, ate: number, n: number, e: number, lados: number, extra = 0) =>
    faixa(de, ate, n).map((g) => {
      const a = (g * Math.PI) / 180;
      const [x, y] = eixo(a);
      const [x1, y1] = eixo(a + 0.01);
      const [tx, ty] = [x1 - x, y1 - y];
      const l = Math.hypot(tx, ty);
      // pega mais gorda às dez para as duas
      const gordo = 1 + 0.12 * Math.exp(-(((Math.abs(Math.sin(a) - 0.42) * 3) ** 2)));
      return faixa(0, 1, lados).slice(0, lados).map((k): P3 => {
        const b = k * 2 * Math.PI;
        const d = (e * gordo + extra) * Math.cos(b);
        return [x + (ty / l) * d, y - (tx / l) * d, (e * 1.18 * gordo + extra) * Math.sin(b)];
      });
    });
  m.tinta(T.couroLado, 0.9);
  m.grade(aro(-90, 270, m.leve ? 18 : 38, 0.0145, m.leve ? 5 : 8), { fechaJ: true, fora: 'eixo', limiar: 80 });
  if (!m.leve) {
    m.tinta(T.aco, 0.9);
    m.grade(aro(-112, -68, 6, 0.0145, 8, 0.0007), { fechaJ: true, fora: 'eixo', limiar: 80 });
  }
  // miolo almofadado: escudo no parado, trapézio largo com emenda no dirigido
  const escudo = m.leve
    ? arredondar([[-0.078, 0.05], [0.078, 0.05], [0.068, -0.03], [0.036, -0.076], [-0.036, -0.076], [-0.068, -0.03]], 0.022, 1)
    : arredondar([[-0.093, 0.053, 0.012], [-0.03, 0.06, 0.06], [0.03, 0.06, 0.06], [0.093, 0.053, 0.012], [0.082, -0.02, 0.05], [0.046, -0.079, 0.018], [-0.046, -0.079, 0.018], [-0.082, -0.02, 0.05]], 0, 3);
  const anel = (k: number, z: number): P3[] => escudo.map(([x, y]) => [x * k, y * k, z]);
  m.tinta(T.couroLado, 0.85);
  m.grade([anel(0.9, 0.04), anel(1, 0.03), anel(1, 0.0), anel(0.95, -0.012), anel(0.8, -0.0185), anel(0.45, -0.0225), anel(0.02, -0.0235)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  // raios de lado, com o filete de alumínio embaixo, e os dois da base
  const raio = (l: number, de: P2, ate: P2, h0: number, h1: number, z0: number, e: number) => {
    const n = normalizar([-(ate[1] - de[1]), ate[0] - de[0], 0]);
    m.loft(faixa(0, 1, 3).map((k) => {
      const c: P3 = [misturar(de[0], ate[0], k), misturar(de[1], ate[1], k), misturar(z0, 0, k)];
      const h = misturar(h0, h1, suave(k));
      return retArredondado(2 * h, 2 * e, e * 0.8, m.leve ? 1 : 2).map(([u, v]): P3 => [l * (c[0] + n[0] * u), c[1] + n[1] * u, c[2] + v]);
    }), 60, false);
  };
  for (const l of [1, -1]) {
    m.tinta(m.leve ? T.plastico : T.plasticoFosco, 0.8);
    raio(l, [0.062, 0.014], [0.182, 0.018], 0.027, 0.021, 0.004, 0.011);
    m.tinta(T.aco, 0.9);
    raio(l, [0.064, -0.02], [0.18, -0.012], 0.006, 0.005, 0.0, 0.012);
    raio(l, [0.03, -0.062], [0.058, -0.152], 0.0105, 0.0125, 0.006, 0.009);
    if (m.leve) continue;
    // teclas em cunha, duas a duas, numa moldura fina de metal
    m.tinta(T.metalEscovado, 0.9);
    m.caixa([l * 0.1215, 0.0165, -0.0058], [0.055, 0.0425, 0.0045], 0.0022, undefined, ([x, y, z]) => [x, y * (1 - 0.22 * (l * x / 0.055 + 0.5)), z]);
    m.tinta(T.plasticoFosco, 0.95);
    for (const [x, y] of [[0.1085, 0.0265], [0.1345, 0.025], [0.1085, 0.0068], [0.1345, 0.0083]] as const) m.caixa([l * x, y, -0.0078], [0.0245, x < 0.12 ? 0.0178 : 0.0148, 0.0058], 0.002);
  }
  // insígnia da família
  const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * Math.sin(q * 2 * Math.PI), k * Math.cos(q * 2 * Math.PI) - 0.006, z]);
  m.tinta(T.cromado, 0.9);
  m.grade([hex(0.021, -0.02), hex(0.021, -0.0258), hex(0.0165, -0.0268), hex(0.0155, -0.022)], { fechaJ: true, fora: [0, 0, -1], limiar: 20 });
  m.caixa([0, -0.006, -0.0252], [0.0045, 0.03, 0.003], 0, [0, 0, 0.52]);
}
