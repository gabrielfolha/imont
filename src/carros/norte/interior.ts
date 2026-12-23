/** Cabine: painel de três andares com faixa de couro, tela solta no centro, quadro digital largo e console alto. */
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
import { L, R, contorno, ralear, vaoTras } from './carroceria';
import { CAIXA_T, S_FIM, Z_FIM_TETO, calha, cintura, corpo, deTras, lado, naCaixa, noLado, parabrisa, teto } from './forma';
import { COURO, JANELAS, criarQuadro } from './mostradores';

export const X_MOTORISTA = 0.37;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.985, 0.335];
export const INCLINACAO_VOLANTE = 0.42;
/** Assoalho, bancos e pedais deste carro ficam mais altos. */
const ALTO = 0.075;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);

const QUADRO = { centro: [X_MOTORISTA, 0.953, 0.728] as P3, giro: 0.3, l: 0.262, a: 0.095 };
const planoQuadro = giro(QUADRO.giro, QUADRO.centro).multiply(DE_COSTAS);
export const painelVivo = (): PainelVivo => criarQuadro(planoQuadro.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.0012)), QUADRO.l, QUADRO.a);

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m, completo);
    portas(p, completo);
    bancoDianteiro(p, completo);
    paredeDosPes(m);
    if (completo) cinto(m);
  });
  tetoInterno(m, completo);
  painel(p, completo);
  assoalho(m);
  bancoTraseiro(p, completo);
  if (completo) {
    centro(p);
    consoleAlto(p);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

const FORRO = 0.034;
const S_TAMPA = deTras(0.6, 0.9)[0];
function forros(m: Malha, completo: boolean) {
  if (!completo) {
    // parada: uma pele só do assoalho ao teto, vista através do vidro escuro
    const w = contorno(true).vidros;
    m.tinta(T.forro, 0.7);
    m.painel(corpo, [...[1.0, 0.2, -0.6, -1.25].map((z) => lado(z, cintura.em(z) - 0.03)), ...L([[-1.75, 1.17], [-1.6, 1.46]]), ...faixa(Z_FIM_TETO + 0.03, 0.98, 6).map((z) => lado(z, calha.em(z) - 0.006))], { us: sZ([0.6, 0, -0.6, -1.2]), vs: [1.33], prof: FORRO, avesso: true, furos: [w.frente, w.tras, w.vigia].map((c) => deslocar(c, 0.01)) });
    m.tinta(T.carpete, 0.35);
    m.grade([-0.9, -1.75].map((z) => [0.5, 0.84].map((x): P3 => [Math.min(x, noLado(z, 0.8)[0] - 0.05), 0.8, z])), { fora: [0, 1, 0] });
    return;
  }
  const S = linhas(sZ([1.0, 0.8, 0.6, 0.4, 0.2, 0, -0.3, -0.6, -0.9, -1.2, -1.4, -1.6, -1.75]), faixa(S_TAMPA - 0.1, S_TAMPA, 1));
  const v = contorno().vidros;
  const vaos = [v.frente, v.tras, v.vigia].map((c) => deslocar(c, 0.004));
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(1.04, -1.25, 10).map((z) => lado(z, cintura.em(z) - 0.012)), ...L([[-1.5, 1.21], [-1.75, 1.19]]), ...R([[0.62, 1.19], [0.62, 1.3], [0.56, 1.46]]),
    ...L([[-1.62, 1.47]]), ...faixa(Z_FIM_TETO + 0.03, 1.02, 14).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: [1.2, 1.33, 1.44], prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, [[0.0085, 0.0085], [0.006, 0.013], [0, FORRO]], { paraDentro: true, escurecer: false });
  // caixa de roda traseira forrada e lateral do porta-malas
  m.tinta(T.carpete, 0.5);
  const arco = (x: number, mais: number) =>
    faixa(20, 164, 8).map((g): P3 => {
      const [z, y] = naCaixa(CAIXA_T, CAIXA_T.vao, g, mais);
      return [Math.min(x, noLado(z, y)[0] - 0.05), y, z];
    });
  m.grade([arco(0.78, 0.035), arco(0.55, 0.035), arco(0.53, 0.02), arco(0.528, -0.28)], { fora: [-0.3, 1, 0], limiar: 40 });
  m.painel(corpo, [...L([[-1.1, 0.4], [-1.75, 0.45]]), ...R([[0.62, 0.62], [0.62, 1.2]]), ...L([[-1.75, 1.2], [-1.1, 1.2]])], { us: S, vs: [0.7, 0.95], prof: 0.045, avesso: true });
  // alças no teto
  m.tinta(T.forro, 0.55);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.045), FORRO + d);
  for (const z of [0.0, -0.75]) m.tubo([q(z, 0), q(z - 0.012, 0.026), q(z - 0.15, 0.026), q(z - 0.162, 0)], 0.0075, 5);
}

function portas(p: Pecas, completo: boolean) {
  const m = p.paleta;
  if (!completo) {
    const S = sZ([0.5, 0, -0.5, -1]);
    m.tinta(T.painelEscuro, 0.6);
    m.painel(corpo, [...L([[1.0, 0.95], [0.86, 0.62], [0.8, 0.45], [-1.1, 0.45], [-1.32, 0.8]]), ...[-1.3, -0.6, 0.2, 1.0].map((z) => lado(z, cintura.em(z) - 0.02))], { us: S, vs: [0.8], prof: 0.058, avesso: true });
    p.placas.tinta(COURO, 0.6);
    for (const [de, ate] of [[0.78, -0.14], [-0.27, -1.06]] as const) p.placas.painel(corpo, L([[de, 0.86], [ate, 0.8], [ate, 1.0], [de, 0.99]]), { us: S, vs: [], prof: 0.061, avesso: true });
    return;
  }
  const S = sZ([0.95, 0.55, 0.15, -0.3, -0.7, -1.05]);
  const VS = [0.5, 0.66, 0.8, 0.9, 1.0];
  const P = 0.058;
  const alto = (z: number) => cintura.em(z) - 0.024;
  const cima = (de: number, ate: number) => faixa(de, ate, 4).map((z) => lado(z, alto(z)));
  const borda: P2[] = [[0, 0], [0.005, -0.006], [0.006, -0.014]];
  const folha = (alvo: Malha, c: P2[], prof: number) => alvo.painel(corpo, c, { us: S, vs: VS, prof, avesso: true, borda });
  for (const [de, ate] of [[0.82, -0.18], [-0.225, -1.1]] as const) {
    const y = (k: number) => misturar(de, ate, k);
    m.tinta(T.painelEscuro, 0.72);
    folha(m, [lado(de, 0.99), lado(y(0.5), 0.985), lado(ate, 1.0), ...cima(ate, de)], P + 0.006);
    // faixa de couro que cai para trás, em cima do apoio de braço
    p.placas.tinta(COURO, 0.62);
    folha(p.placas, [lado(de, 0.86), lado(y(0.45), 0.79), lado(ate, 0.81), lado(ate, 1.0), lado(y(0.5), 0.985), lado(de, 0.99)], P + 0.003);
    m.tinta(T.painelMedio, 0.6);
    folha(m, [lado(de, 0.34), lado(ate, 0.34), lado(ate, 0.812), lado(y(0.45), 0.792), lado(de, 0.862)], P);
  }
  // pilares entre as folhas, soleira e o canto do painel, que senão mostram a chapa
  m.tinta(T.painelMedio, 0.55);
  m.painel(corpo, L([[-0.15, 0.24], [-0.26, 0.24], [-0.26, 1.125], [-0.15, 1.12]]), { us: S, vs: VS, prof: P - 0.012, avesso: true });
  m.painel(corpo, L([[-1.06, 0.24], [-1.32, 0.3], [-1.32, 1.21], [-1.06, 1.19]]), { us: S, vs: VS, prof: P - 0.012, avesso: true });
  m.painel(corpo, L([[0.9, 0.26], [-1.1, 0.26], [-1.1, 0.4], [0.9, 0.4]]), { us: S, vs: [], prof: P - 0.012, avesso: true });
  m.painel(corpo, L([[0.89, 0.3], [0.81, 0.3], [0.81, 1.075], [1.04, 1.08], [1.04, 0.94], [0.95, 0.8], [0.9, 0.62]]), { us: S, vs: VS, prof: P - 0.004, avesso: true });
  // peitoril arredondado entre o forro e o vidro
  m.tinta(T.painelEscuro, 0.85);
  m.grade(
    faixa(0.98, -1.32, 12).map((z) => {
      const y = cintura.em(z);
      return ([[P + 0.006, y - 0.028], [P + 0.004, y - 0.004], [P - 0.012, y + 0.0105], [FORRO - 0.004, y + 0.0135], [0.009, y + 0.0145]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  const preso = (z: number, y: number, fazer: () => void, d = P + 0.006) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  for (const [z, l] of [[0.3, 1], [-0.6, 0.86]] as const) {
    // apoio de braço que nasce estreito na frente
    preso(z - 0.16, 0.775, () => {
      m.tinta(T.painelEscuro, 0.75);
      m.caixa([-0.02, 0, 0.032], [0.56 * l, 0.05, 0.072], 0.018, [0, 0, -0.05], ([x, y, q]) => [x, y, q > 0 ? q * (1 - 0.45 * suave((x / l - 0.02) / 0.26)) : q]);
      m.tinta(T.vazio, 0.3);
      m.caixa([0.09 * l, 0.022, 0.034], [0.16, 0.006, 0.034], 0, [0, 0, -0.05]);
    });
    // maçaneta: anel cromado oval numa placa preta brilhante
    preso(z + 0.18 * l, 0.955, () => {
      m.tinta(T.pretoBrilho, 0.8);
      m.caixa([-0.03, -0.004, 0.002], [0.26 * l, 0.084, 0.007], 0.003, [0, 0, 0.04], ([x, y, q]) => [x, y * (1 - 0.35 * suave((-x / l - 0.02) / 0.14)), q]);
      m.tinta(T.cromado, 0.9);
      const anel = (k: number, z1: number): P3[] => retArredondado(0.112 * k, 0.062 * (k > 0.9 ? k : k * 0.94), 0.028 * k, 3).map(([x, y]) => [x, y, z1]);
      m.grade([anel(1, 0.004), anel(0.98, 0.0115), anel(0.84, 0.0125), anel(0.76, 0.006)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
      m.caixa([0.005, 0.0, 0.0125], [0.07, 0.021, 0.007], 0.003);
    });
    if (l < 1) continue;
    // bolsa e alto-falante com moldura
    preso(z - 0.12, 0.47, () => {
      m.tinta(T.painelMedio, 0.6);
      m.caixa([0, 0, 0.018], [0.46 * l, 0.13, 0.042], 0.014);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.06, 0.02], [0.43 * l, 0.012, 0.026], 0.003);
    });
    preso(z + 0.33 * l, 0.56, () => {
      const f = (k: number, z1: number): P3[] => arredondar([[-0.075 * k, -0.105 * k, 0.03], [0.055 * k, -0.105 * k, 0.03], [0.065 * k, 0.1 * k, 0.03], [-0.045 * k, 0.1 * k, 0.03]], 0, 2).map(([x, y]) => [x, y, z1]);
      m.tinta(T.consolePrata, 0.7);
      m.grade([f(1.04, 0), f(1.03, 0.008), f(0.98, 0.008)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
      m.tinta(T.plastico, 0.5);
      m.tampa(f(0.98, 0.006), [0, 0, 1]);
    });
  }
  // teclas dos vidros
  preso(0.27, 0.775, () => {
    m.tinta(T.plastico, 0.9);
    for (const k of [-0.035, 0.0, 0.035]) m.caixa([k, 0.027, 0.044], [0.028, 0.006, 0.026], 0, [0, 0, -0.05]);
  });
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.262, 1.36), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.3, 0.42), 0.078);
  const meio = fundo(corpo, ...lado(-0.27, 1.1), 0.078);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, misturar3(meio, pe, 0.5), pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(T.forro, 0.8);
  const as = completo ? [-1, -0.94, -0.82, -0.5, 0, 0.5, 0.82, 0.94, 1] : [-1, -0.7, 0, 0.7, 1];
  const ws = completo ? [0.015, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 0.985] : [0.015, 0.3, 0.7, 0.985];
  const beira = (q: P3[]): P3[] => {
    const z = limitar(q[0]![2], Z_FIM_TETO + 0.02, 1);
    const b = fundo(corpo, ...lado(z, calha.em(z) - 0.04), z < 0 ? FORRO + 0.006 : FORRO - 0.004);
    return [[-b[0], b[1], q[0]![2]], ...q, [b[0], b[1], q[0]![2]]];
  };
  const filas = ws.map((w) => beira(as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.028))));
  // do fim do teto até a moldura do vidro de trás
  const y = 1.478;
  const mold = as.map((a): P3 => {
    const s = deTras(Math.abs(a) * 0.5, y)[0];
    return fundo(corpo, a < 0 ? 2 * S_FIM - s : s, tY(y), 0.03);
  });
  const quina = fundo(corpo, ...deTras(0.57, 1.45), FORRO - 0.006);
  m.grade([...filas, [[-quina[0], quina[1], quina[2]], ...mold, quina]], { fora: [0, -1, 0], limiar: 60 });
  if (!completo) return;
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.968, 0.02, 0.04], [0.968, 0.5], [0.968, 0.972, 0.05], [0.5, 0.978], [0.001, 0.978]], 0, 4);
  m.beirada(parabrisa, inteiro(pb), [[0, 0.0065], [0.01, 0.017], [0.045, 0.03], [0.09, 0.028]], { avesso: true, escurecer: false });
  // moldura inteira em volta do vidro de trás, de coluna a coluna
  const vidro = ralear(deslocar(vaoTras(), 0.004), 0.001);
  const meia = [...L([[-1.6, 1.2], [-1.6, 1.33], [-1.6, 1.47]]), ...R([[0.5, 1.505], [0.2, 1.507]])];
  const chao = R([[0.2, 1.2], [0.55, 1.2]]);
  const volta = (q: P2): P2 => [2 * S_FIM - q[0], q[1]];
  m.painel(corpo, [...meia, ...[...meia].reverse().map(volta), ...chao.map(volta).reverse(), ...chao].filter((q, i, l) => i === 0 || Math.hypot(q[0] - l[i - 1]![0], q[1] - l[i - 1]![1]) > 1e-4), { us: linhas(faixa(S_TAMPA - 0.1, 2 * S_FIM - S_TAMPA + 0.1, 8)), vs: [1.3, 1.4], prof: 0.036, avesso: true, furos: [deslocar(vidro, 0.02)] });
  m.beirada(corpo, vidro, [[0, 0.0065], [0.01, 0.024], [0.021, 0.036]], { avesso: true, escurecer: false });
  // forro da tampa, abaixo do vidro
  m.tinta(T.painelMedio, 0.5);
  m.painel(corpo, [[S_TAMPA, 0.76], [2 * S_FIM - S_TAMPA, 0.76], [2 * S_FIM - S_TAMPA, 1.22], [S_TAMPA, 1.22]], { us: faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, 4), vs: [0.95, 1.1], prof: 0.045, avesso: true });
  // para-sóis dobrados contra o teto e luz de cortesia
  m.tinta(T.forro, 0.6);
  for (const x of [-0.34, 0.34]) {
    const f = teto.p(x / 0.6, 0.05);
    m.caixa([x, f[1] - 0.05, f[2] - 0.045], [0.4, 0.016, 0.15], 0.007, [-0.2, 0, x > 0 ? -0.03 : 0.03]);
  }
  const c = teto.p(0, 0.1);
  m.tinta(T.forro, 0.5);
  m.caixa([0, c[1] - 0.038, c[2] - 0.03], [0.19, 0.018, 0.12], 0.007, [-0.14, 0, 0]);
  m.tinta(T.brancoFosco, 0.7);
  for (const x of [-0.05, 0.05]) m.caixa([x, c[1] - 0.047, c[2] - 0.03], [0.045, 0.006, 0.04], 0, [-0.14, 0, 0]);
}
/** Altura nominal na traseira para uma altura real. */
const tY = (y: number) => deTras(0.3, y)[1];

// ------------------------------------------------------------ painel

const MEIO_PAINEL = 0.8;
const PONTA_PAINEL = 0.85;
/** Trecho do painel tomado pela capela do quadro. */
const [CAP0, CAP1] = [X_MOTORISTA - 0.185, X_MOTORISTA + 0.185];
/** Altura do friso prateado: quase reto no meio e sobe para morrer nas portas. */
const yFriso = (x: number) => 0.882 + 0.022 * (Math.abs(x) / 0.6) ** 2 + 0.085 * suave((Math.abs(x) - 0.62) / 0.2);

/** Leva um perfil [z, y] para o x dado, sem furar a porta. As pontas avançam um pouco para o vidro. */
const noPainel = (x: number, l: readonly P2[]): P3[] =>
  l.map(([z, y]): P3 => {
    const f = limitar(Math.abs(x) / MEIO_PAINEL);
    const q = z < 0.76 ? z + 0.05 * f ** 3 : z;
    const parede = noLado(Math.min(q, 1.04), y)[0] - 0.028;
    return [limitar(x, -parede, parede), y, q];
  });
const fundoDoPainel = (x: number): P2[] => {
  const w = parabrisa.p(limitar(x / 0.8, -0.985, 0.985), 0.004);
  return [[w[2] - 0.012, w[1] - 0.014], [misturar(w[2], 0.95, 0.5), misturar(w[1], 1.082, 0.75)], [0.95, 1.08]];
};

function painel(p: Pecas, completo: boolean) {
  const m = p.paleta;
  if (!completo) {
    const l = [-PONTA_PAINEL, -0.68, 0, 0.68, PONTA_PAINEL];
    m.tinta(T.painelEscuro, 0.7);
    m.grade(l.map((x) => noPainel(x, [fundoDoPainel(x)[0]!, [0.95, 1.08], [0.725, 1.07], [0.685, 1.02]])), { fora: [0, 0.6, -1], limiar: 38 });
    m.grade(l.map((x) => noPainel(x, [[0.66, yFriso(x)], [0.69, 0.75], [0.8, 0.53]])), { fora: [0, -0.1, -1], limiar: 38, ao: (_i, j) => [0.6, 0.4, 0.2][j]! });
    p.placas.tinta(COURO, 0.65);
    p.placas.grade(l.map((x) => noPainel(x, [[0.685, 1.02], [0.645, 0.97], [0.66, yFriso(x)]])), { fora: [0, 0.2, -1], limiar: 60 });
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, 1.05, 0.64], [0.27, 0.17, 0.02], 0, [0.14, 0, 0]);
    m.tinta(T.painelEscuro, 0.7);
    m.caixa([X_MOTORISTA, 1.07, 0.72], [0.34, 0.05, 0.16], 0);
    m.caixa([0, 0.5, 0.1], [0.24, 0.32, 1.0], 0);
    return;
  }
  const direita = [-PONTA_PAINEL, -0.76, -0.68, -0.55, -0.38, -0.2, 0, CAP0];
  const esquerda = [CAP1, 0.62, 0.68, 0.76, PONTA_PAINEL];
  for (const l of [direita, esquerda]) {
    // tampo macio com a testa arredondada e a fenda de ar por baixo
    m.tinta(T.painelEscuro, 0.75);
    m.grade(l.map((x) => noPainel(x, [...fundoDoPainel(x), [0.8, 1.078], [0.725, 1.07], [0.688, 1.05], [0.681, 1.034], [0.69, 1.024], [0.712, 1.021]])), { fora: [0, 0.6, -1], limiar: 38, ao: (_i, j) => [0.6, 0.72, 0.76, 0.8, 0.8, 0.74, 0.6, 0.4, 0.1][j]! });
    p.placas.tinta(COURO, 0.7);
    p.placas.grade(l.map((x) => noPainel(x, [[0.7, 1.015], [0.672, 1.012], [0.65, 0.994], [0.64, 0.96], [0.643, 0.925], [0.656, yFriso(x) + 0.008]])), { fora: [0, 0.2, -1], limiar: 60, ao: (_i, j) => [0.2, 0.62, 0.78, 0.74, 0.62, 0.4][j]! });
  }
  // capela funda do quadro: a testa sobe em arco e o vão recua
  const us = [-1, -0.95, -0.86, -0.7, -0.4, 0, 0.4, 0.7, 0.86, 0.95, 1];
  m.tinta(T.plastico, 0.9);
  m.grade(
    us.map((u) => {
      const x = X_MOTORISTA + u * 0.185;
      const k = suave((1 - Math.abs(u)) / 0.16);
      const h = 0.03 * (1 - Math.abs(u) ** 3.2);
      const z = (a: number, b: number) => misturar(a, b, k);
      return noPainel(x, [
        ...fundoDoPainel(x), [0.8, 1.078 + h * 0.5], [z(0.725, 0.7), 1.07 + h], [z(0.688, 0.64), 1.05 + h * 1.25], [z(0.681, 0.63), 1.034 + h * 1.3], [z(0.69, 0.64), 1.024 + h * 1.2],
        [z(0.7, 0.735), 1.012 + h * 0.6], [z(0.648, 0.748), 0.985], [z(0.642, 0.73), 0.925], [z(0.646, 0.705), 0.9], [0.656, yFriso(x) + 0.008],
      ]);
    }),
    { fora: [0, 0.6, -1], limiar: 40, ao: (_i, j) => [0.6, 0.72, 0.76, 0.85, 0.9, 0.9, 0.75, 0.5, 0.2, 0.25, 0.3, 0.45, 0.5][j]! },
  );
  // friso prateado de porta a porta e a parte de baixo
  const todos = [-PONTA_PAINEL, -0.8, -0.74, -0.68, -0.6, -0.4, 0, 0.4, 0.6, 0.68, 0.74, 0.8, PONTA_PAINEL];
  m.tinta(T.liga, 0.9);
  m.grade(todos.map((x) => noPainel(x, [[0.66, yFriso(x) + 0.01], [0.64, yFriso(x) + 0.009], [0.633, yFriso(x) + 0.002], [0.637, yFriso(x) - 0.007], [0.662, yFriso(x) - 0.009]])), { fora: [0, 0, -1], limiar: 50 });
  m.tinta(T.painelMedio, 0.6);
  m.grade(todos.map((x) => noPainel(x, [[0.658, yFriso(x) - 0.007], [0.672, yFriso(x) - 0.018], [0.684, 0.82], [0.692, 0.72], [0.715, 0.62], [0.8, 0.53]])), { fora: [0, -0.1, -1], limiar: 38, ao: (_i, j) => [0.25, 0.4, 0.45, 0.32, 0.18, 0.08][j]! });
  m.com(planoQuadro, () => {
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, 0, -0.006], [QUADRO.l + 0.024, QUADRO.a + 0.016, 0.0125], 0.004);
  });
  // friso fino na fenda de ar e os difusores dos cantos
  m.tinta(T.cromado, 0.7);
  m.grade([-0.66, -0.5, -0.34, -0.17].map((x) => noPainel(x, [[0.684, 1.026], [0.678, 1.022], [0.684, 1.018]])), { fora: [0, 0, -1], limiar: 60 });
  for (const l of [1, -1]) {
    m.com(giro(0.1, [l * 0.715, 1.02, 0.7], l * -0.22), () => difusor(m, [0, 0, 0], 0.13, 0.034));
    m.tinta(T.plastico, 0.6);
    const w = parabrisa.p(l * 0.93, 0.03);
    m.caixa([w[0] - l * 0.02, 1.083, 0.9], [0.09, 0.008, 0.05], 0.003, [0, l * 0.5, 0]);
  }
  // porta-luvas com puxador rebaixado
  m.tinta(T.painelMedio, 0.5);
  m.caixa([-0.45, 0.755, 0.692], [0.5, 0.17, 0.014], 0.007, [-0.1, 0, 0]);
  m.tinta(T.vazio, 0.4);
  m.caixa([-0.45, 0.8, 0.682], [0.13, 0.02, 0.006], 0.003, [-0.1, 0, 0]);
  // comutador dos faróis à esquerda do volante
  m.tinta(T.plastico, 0.7);
  m.com(giro(0.15, [0.645, 0.855, 0.692], -0.2).multiply(DE_COSTAS), () => {
    m.loft([circulo(0.032, -0.004, 14), circulo(0.031, 0.004, 14), circulo(0.02, 0.006, 14), circulo(0.0185, 0.014, 14)], 45);
  });
}

/** Tela solta do centro, teclas, difusor largo e comando do ar. */
function centro(p: Pecas) {
  const m = p.paleta;
  const onde = giro(0.14, [0, 1.052, 0.634]);
  m.com(onde, () => {
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, 0.004, 0.007], [0.268, 0.166, 0.018], 0.006);
    m.tinta(T.consolePrata, 0.95);
    m.caixa([0, -0.083, 0.006], [0.276, 0.007, 0.026], 0);
    for (const l of [-1, 1]) m.caixa([l * 0.1355, 0.002, 0.008], [0.004, 0.168, 0.018], 0);
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, -0.098, 0.006], [0.27, 0.024, 0.024], 0.006);
    m.tinta(T.consolePrata, 0.9);
    m.caixa([0, -0.1125, 0.008], [0.262, 0.005, 0.026], 0);
  });
  p.placas.com(onde, () => {
    p.placas.retangulo([0, 0.006, -0.0026], 0.25, 0.1545, [0, Math.PI, 0], JANELAS.tela);
    p.placas.retangulo([0, -0.0975, -0.0066], 0.236, 0.0165, [0, Math.PI, 0], JANELAS.teclas);
  });
  // difusor em trapézio embaixo da tela
  m.com(giro(0.12, [0, 0.916, 0.634]), () => {
    m.tinta(T.plastico, 0.7);
    m.caixa([0, 0, 0.012], [0.29, 0.058, 0.03], 0.012, undefined, ([x, y, z]) => [x * (1 - 0.1 * (0.5 - y / 0.058)), y, z]);
    for (const x of [-0.066, 0.066]) difusor(m, [x, 0.003, -0.004], 0.125, 0.04);
  });
  // ar-condicionado
  const ar = giro(0.42, [0, 0.832, 0.648]);
  m.com(ar, () => {
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, 0, 0.012], [0.302, 0.078, 0.034], 0.008);
    for (const x of [-0.122, 0.122]) {
      m.com(new Matrix4().makeRotationY(Math.PI).setPosition(x, 0.006, -0.005), () => {
        m.tinta(T.cromado, 0.9);
        m.loft([circulo(0.0205, -0.002, 14), circulo(0.0205, 0.006, 14), circulo(0.018, 0.008, 14)], 45);
        m.tinta(T.plastico, 0.9);
        m.loft([circulo(0.0165, 0.006, 14), circulo(0.0158, 0.0165, 14), circulo(0.013, 0.018, 14)], 45);
      });
    }
  });
  p.placas.com(ar, () => p.placas.retangulo([0, 0.001, -0.0058], 0.2, 0.05, [0, Math.PI, 0], JANELAS.clima));
}

/** Console alto: nicho do celular, trilhos, moldura brilhante, alavanca e apoio de braço. */
function consoleAlto(p: Pecas) {
  const m = p.paleta;
  // nicho escuro embaixo do ar
  m.tinta(T.vazio, 0.4);
  m.caixa([0, 0.7, 0.7], [0.25, 0.2, 0.03], 0.004);
  m.tinta(T.plastico, 0.45);
  m.caixa([0, 0.625, 0.58], [0.24, 0.02, 0.22], 0.004);
  // trilhos laterais que descem do painel até o apoio
  for (const l of [-1, 1]) {
    m.tinta(T.painelMedio, 0.65);
    const trilho: [number, number, number][] = [[0.68, 0.8, 0.136], [0.6, 0.74, 0.134], [0.5, 0.69, 0.13], [0.3, 0.655, 0.126], [0.1, 0.645, 0.122], [-0.06, 0.645, 0.12]];
    m.loft(trilho.map(([z, y, x]) => ([[-0.012, 0.0], [-0.008, 0.008], [0.008, 0.008], [0.014, 0], [0.02, -0.36], [-0.012, -0.36]] as P2[]).map(([a, b]): P3 => [l * (x + a), Math.max(0.29, y + b), z])), 45);
  }
  m.tinta(T.plastico, 0.4);
  m.caixa([0, 0.46, 0.25], [0.24, 0.3, 0.68], 0.01);
  // moldura preta brilhante com aro prata em volta da coifa
  m.tinta(T.pretoBrilho, 0.85);
  m.caixa([0, 0.622, 0.27], [0.232, 0.028, 0.4], 0.006, [-0.06, 0, 0]);
  const y = (z: number) => 0.6365 + (z - 0.27) * 0.06;
  const aro = (k: number, h: number): P3[] => retArredondado(0.128 * k, 0.17 * k, 0.026 * k, 3).map(([x, z]) => [x + 0.022, y(0.34 + z) + h, 0.34 + z]);
  m.tinta(T.consolePrata, 0.95);
  m.grade([aro(1.0, 0), aro(0.99, 0.005), aro(0.92, 0.005), aro(0.89, 0.001)], { fechaJ: true, fora: [0, 1, 0], limiar: 45 });
  m.tinta(T.plastico, 0.55);
  m.loft([aro(0.89, 0.001), aro(0.72, 0.022), aro(0.36, 0.055), aro(0.17, 0.078)], 55, false);
  p.placas.retangulo([-0.073, y(0.34) + 0.0012, 0.34], 0.042, 0.13, [-Math.PI / 2 - 0.06, 0, Math.PI], JANELAS.cambio);
  // manopla de couro
  m.tinta(T.plastico, 0.95);
  const pega = [[0.7, 0.014, 0.014], [0.735, 0.016, 0.017], [0.765, 0.0175, 0.02], [0.79, 0.022, 0.028], [0.81, 0.024, 0.031], [0.824, 0.02, 0.026], [0.831, 0.01, 0.013]];
  m.loft(pega.map(([h, a, b]) => circulo(1, 0, 12).map(([u, v]): P3 => [0.022 + u * a!, h!, 0.345 - (h! - 0.7) * 0.16 + v * b!])), 70);
  m.tinta(T.cromado, 0.8);
  m.loft([circulo(1, 0, 10), circulo(1, 0, 10)].map((c, i) => c.map(([u, v]): P3 => [0.022 + u * 0.0155, 0.704 + i * 0.008, 0.345 + v * 0.0155])), 60);
  // teclas de freio de estacionamento e modos, porta-copos
  m.tinta(T.plastico, 0.9);
  for (const x of [-0.075, -0.037, 0.002, 0.041, 0.08]) m.caixa([x, y(0.21) + 0.002, 0.215], [0.034, 0.006, 0.03], 0, [-0.06, 0, 0]);
  m.tinta(T.vazio, 0.2);
  for (const x of [-0.05, 0.05]) m.com(giro(-Math.PI / 2, [x, y(0.12) + 0.0025, 0.13]), () => m.loft([circulo(0.04, -0.004, 14), circulo(0.04, 0.0, 14)], 40));
  // apoio de braço estofado
  p.placas.tinta(COURO, 0.55);
  p.placas.caixa([0, 0.672, -0.235], [0.215, 0.06, 0.34], 0.022);
  m.tinta(T.plastico, 0.4);
  m.caixa([0, 0.5, -0.22], [0.21, 0.3, 0.36], 0.012);
}

function pedais(m: Malha) {
  ([[0.415, 0.435, 0.115, 0.055], [0.27, 0.425, 0.055, 0.15], [0.61, 0.4, 0.075, 0.17]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(T.borracha, 0.4);
    m.caixa([x, y, 0.79], [l, a, 0.014], 0.004, [0.62, 0, 0]);
    if (i === 2) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.8], [x, 0.58, 0.85], [x, 0.7, 0.83]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = [[1.0, 0.8], [0.98, 0.6], [0.92, 0.45], [0.74, 0.305], [0.5, 0.295], [0, 0.295], [-0.6, 0.3], [-0.68, 0.4], [-1.15, 0.43], [-1.2, 0.6], [-2.0, 0.62]];
  const xs = m.leve ? [-0.85, 0, 0.85] : [-0.85, -0.45, -0.17, -0.12, 0.12, 0.17, 0.45, 0.85];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        const tunel = 0.12 * suave((0.17 - Math.abs(x)) / 0.05) * suave((0.95 - z) / 0.15) * suave((z + 0.75) / 0.12);
        const meia = z > 0.86 ? 0.58 : z < -0.95 ? 0.54 : 0.83;
        return [limitar(x, -meia, meia), y + tunel, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
}

/** Fecho entre o assoalho e a porta, na frente da caixa de roda. */
function paredeDosPes(m: Malha) {
  m.tinta(T.carpete, 0.25);
  m.grade(([[0.84, 0.68], [0.6, 0.85], [0.57, 1.01]] as P2[]).map(([x, z]) => [0.27, 0.58, 0.9].map((y): P3 => [x, y, z])), { fora: [-1, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const PANO = { lado: COURO, miolo: COURO, listra: COURO };
/** Almofada de couro; na versão parada vira um bloco chanfrado de três ou quatro seções. */
function estofado(c: Malha, secoes: SecaoAlmofada[], miolo: number, gomos: number, ao: number, voltas: number) {
  if (!c.leve) return almofada(c, secoes, miolo, gomos, ao, PANO, voltas);
  const n = secoes.length;
  const quais = [...new Set([1, n >> 1, n - 2])];
  c.tinta(COURO, ao);
  c.loft(quais.map((i) => {
    const s = secoes[i]!;
    return ([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.2], [0.42, 0.5], [-0.42, 0.5], [-0.5, 0.2]] as P2[]).map(([x, d]): P3 => soma([s.c[0] + x * s.l, s.c[1], s.c[2]], s.frente, d * (s.e + s.aba)));
  }), 40);
}

function bancoDianteiro(p: Pecas, completo: boolean) {
  const [m, c] = [p.paleta, p.placas];
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.14), -Math.sin(0.14)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y + ALTO, z], frente: cima, l, e, aba });
  estofado(c, [a(-0.34, 0.43, 0.43, 0.05, 0), a(-0.31, 0.435, 0.49, 0.12, 0.016), a(-0.14, 0.445, 0.53, 0.145, 0.036), a(0.06, 0.462, 0.53, 0.15, 0.034), a(0.17, 0.474, 0.51, 0.135, 0.014), a(0.21, 0.466, 0.47, 0.08, 0)], 0.58, 3, 0.42, 16);
  const inc = 0.34;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.44 + ALTO, -0.325];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  estofado(c, [e(0, 0.42, 0.06, 0), e(0.04, 0.48, 0.13, 0.016), e(0.2, 0.52, 0.14, 0.05), e(0.42, 0.51, 0.125, 0.04), e(0.56, 0.45, 0.105, 0.014), e(0.62, 0.38, 0.085, 0), e(0.645, 0.32, 0.04, 0)], 0.54, 3, 0.46, 16);
  const c0 = soma(soma(pe, sobe, 0.75), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  estofado(c, [ap(-0.085, 0.18, 0.03), ap(-0.065, 0.24, 0.08), ap(0.03, 0.262, 0.1), ap(0.078, 0.215, 0.06), ap(0.088, 0.16, 0.025)], 0.5, 1, 0.5, 16);
  if (!completo) return;
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.6), [l, 0, 0]), soma(soma(pe, sobe, 0.7), [l, 0, 0.006])], 0.0055, 5);
  m.tinta(T.plastico, 0.35);
  for (const l of [-0.255, 0.255]) m.caixa([x + l, 0.39 + ALTO, -0.12], [0.03, 0.1, 0.4], 0.012);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.3 + ALTO, -0.06], [0.03, 0.13, 0.46], 0.008);
}

function bancoTraseiro(p: Pecas, completo: boolean) {
  const [m, c] = [p.paleta, p.placas];
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y + ALTO, z], frente: cima, l, e, aba });
  estofado(c, [s(-1.05, 0.45, 0.98, 0.06), s(-0.95, 0.453, 1.0, 0.155), s(-0.86, 0.458, 1.16, 0.165), s(-0.75, 0.465, 1.28, 0.17, 0.008), s(-0.63, 0.472, 1.27, 0.15), s(-0.59, 0.46, 1.22, 0.08)], 0.86, 4, 0.36, 14);
  const inc = 0.4;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.47 + ALTO, -1.0];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  estofado(c, [e(0, 0.98, 0.06), e(0.04, 1.02, 0.13), e(0.24, 1.04, 0.14), e(0.45, 1.16, 0.12), e(0.58, 1.1, 0.09), e(0.605, 1.04, 0.04)], 0.88, 4, 0.42, 14);
  for (const x of completo ? [-0.38, 0, 0.38] : [-0.38, 0.38]) {
    const c0 = soma(soma(pe, sobe, 0.65), f, 0.01);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    estofado(c, [ap(-0.055, 0.2, 0.03), ap(-0.03, 0.25, 0.075), ap(0.03, 0.245, 0.07), ap(0.05, 0.19, 0.03)], 0.5, 1, 0.45, 12);
  }
  // cobertura do porta-malas e fundo atrás do encosto
  m.tinta(T.carpete, 0.75);
  m.grade([[-1.26, 0.68], [-1.5, 0.66], [-1.75, 0.63], [-1.92, 0.58]].map(([z, x]) => [-1, 0, 1].map((k): P3 => [k * x!, 1.09, z!])), { fora: [0, 1, 0] });
  if (!completo) return;
  m.tinta(T.carpete, 0.35);
  m.caixa([0, 0.76, -1.3], [1.36, 0.66, 0.02], 0.005);
}

// ------------------------------------------------------------ volante

const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Capa da coluna e alavancas, que não giram. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number, y = -0.006): P3[] => retArredondado(l, a, 0.026, 3).map(([x, h]) => [x, h + y, z]);
    m.loft([capa(0.055, 0.1, 0.1), capa(0.062, 0.125, 0.12), capa(0.16, 0.14, 0.13), capa(0.3, 0.16, 0.14, -0.01)], 50);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.08], [l * 0.12, 0.024, 0.076], [l * 0.17, 0.032, 0.068]], (i) => [0.007, 0.0075, 0.0085][i]!, 6, { tampa: true });
      m.tubo([[l * 0.17, 0.032, 0.068], [l * 0.196, 0.036, 0.064]], 0.0112, 8, { tampa: true });
    }
  });
}

/** O que gira: aro grosso, almofada larga em cima, dois raios deitados com teclas e o raio metálico em U embaixo. */
export function construirVolante(m: Malha) {
  const RA = 0.186;
  m.tinta(T.plastico, 0.95);
  m.grade(
    faixa(0, 1, m.leve ? 12 : 34).map((k) => {
      const a = k * 2 * Math.PI;
      const n = m.leve ? 3 : 8;
      return faixa(0, 1, n).slice(0, n).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = RA + 0.0152 * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), 0.018 * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  const almo = (k: number, z: number): P3[] => arredondar([[-0.07, 0.056, 0.02], [0.07, 0.056, 0.02], [0.084, 0.016, 0.02], [0.05, -0.062, 0.026], [-0.05, -0.062, 0.026], [-0.084, 0.016, 0.02]], 0, 3).map(([x, y]) => [x * k, y * k, z]);
  m.tinta(T.painelMedio, 0.95);
  if (m.leve) {
    m.caixa([0, 0, 0.01], [0.14, 0.11, 0.05], 0);
    m.caixa([0, 0.012, 0.01], [0.34, 0.04, 0.02], 0);
    return;
  }
  m.grade([almo(0.92, 0.05), almo(1, 0.03), almo(1, 0.004), almo(0.95, -0.007), almo(0.78, -0.013), almo(0.4, -0.0165)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  m.tampa(almo(0.4, -0.0165), [0, 0, -1]);
  for (const l of [1, -1]) {
    // raio deitado: corpo escuro, moldura prata e quatro teclas
    m.tinta(T.plastico, 0.8);
    m.loft(([[0.07, 0.016, 0.028, 0.02], [0.12, 0.012, 0.024, 0.014], [0.176, 0.01, 0.03, 0.006]] as const).map(([x, y, h, z]) => retArredondado(0.018, 2 * h, 0.008, 2).map(([u, v]): P3 => [l * x, y + v, z + u])), 60);
    m.tinta(T.consolePrata, 0.95);
    const placa = (k: number, z: number): P3[] => arredondar([[l * 0.081, 0.038, 0.01], [l * 0.158, 0.034, 0.012], [l * 0.164, 0.008, 0.01], [l * 0.146, -0.014, 0.012], [l * 0.088, -0.012, 0.008]], 0, 2).map(([x, y]) => [misturar(l * 0.122, x, k), misturar(0.012, y, k), z]);
    m.grade([placa(1, 0.004), placa(1, -0.004), placa(0.95, -0.0062), placa(0.86, -0.0062), placa(0.84, -0.004)], { fechaJ: true, fora: [0, 0, -1], limiar: 45 });
    m.tinta(T.plastico, 0.95);
    m.tampa(placa(0.85, -0.0045), [0, 0, -1]);
    m.tinta(T.painelMedio, 1);
    for (const [x, y] of [[0.103, 0.021], [0.136, 0.02], [0.105, 0.001], [0.134, 0.001]] as const) m.caixa([l * x, y, -0.0058], [0.025, 0.014, 0.004], 0);
    // perna do U
    m.tinta(T.consolePrata, 0.9);
    m.loft(([[0.034, -0.05, 0.014, 0.012], [0.042, -0.095, 0.0105, 0.004], [0.05, -0.14, 0.0095, 0.003], [0.062, -0.174, 0.013, 0.002]] as const).map(([x, y, h, z]) => retArredondado(2 * h, 0.014, 0.004, 2).map(([u, v]): P3 => [l * (x + u), y, z + v])), 45);
  }
  m.loft([-0.06, 0, 0.06].map((x) => retArredondado(0.016, 0.013, 0.004, 2).map(([u, v]): P3 => [x, -0.169 + u - (x ? 0 : 0.006), 0.002 + v])), 45);
  // insígnia: a mesma da grade, em barra cromada
  const hex = (k: number, z: number): P3[] => ([[-0.03, 0.001], [-0.023, 0.012], [0.023, 0.012], [0.03, 0.001], [0.017, -0.012], [-0.017, -0.012]] as P2[]).map(([x, y]) => [x * k, 0.02 + y * k, z]);
  m.tinta(T.cromado, 0.95);
  m.grade([hex(1, -0.013), hex(1, -0.0185), hex(0.88, -0.0195), hex(0.82, -0.016)], { fechaJ: true, fora: [0, 0, -1], limiar: 20 });
  for (const [x, k] of [[0.005, 1], [-0.008, 0.75]] as const) for (const l of [-1, 1]) m.caixa([x + l * 0.0042 * k, 0.02, -0.0185], [0.0026, 0.0135 * k, 0.003], 0.0006, [0, 0, l * 0.62]);
}
