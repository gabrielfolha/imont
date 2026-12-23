/** Cabine: painel largo com faixa de camurça e filete de cobre, tela em pé no centro, console alto e três fileiras de couro marrom. */
import { Euler, Matrix4 } from 'three';
import { difusor } from '../comum/cabine';
import { deslocar, faixa, fundo, limitar, misturar, misturar3, normalDe, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { macio, presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { contorno, FRESTA_D, ralo, VAO_B, VAO_C, vaoParabrisa, vaoTras } from './carroceria';
import { baseVidro, calha, corpo, deTras, lado, noLado, parabrisa, S_FIM, teto } from './forma';
import { C, criarQuadro, JANELAS } from './mostradores';

export const X_MOTORISTA = 0.375;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 1.055, 0.405];
export const INCLINACAO_VOLANTE = 0.42;

const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);
const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);

const QUADRO = { centro: [X_MOTORISTA, 1.0, 0.684] as P3, giro: 0.4, l: 0.264, a: 0.099 };
export const painelVivo = (): PainelVivo =>
  criarQuadro(giro(QUADRO.giro, QUADRO.centro).multiply(DE_COSTAS).multiply(new Matrix4().makeTranslation(0, 0, 0.0014)), QUADRO.l, QUADRO.a);

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m);
    portas(p, completo);
    bancoDianteiro(p, completo);
    bancoTerceiro(p);
    if (completo) paredeDosPes(m);
  });
  tetoInterno(m, completo);
  painel(p, completo);
  assoalho(m);
  bancoDoMeio(p, completo);
  centro(p, completo);
  console(p, completo);
  if (completo) {
    capela(m);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

const FORRO = 0.034;
function forros(m: Malha) {
  const S = sZ([0.9, 0.6, 0.3, -0.1, -0.5, -0.9, -1.3, -1.7, -1.95]);
  if (m.leve) {
    // parado: só as colunas e a faixa de cima, que se veem pelo vidro do outro lado
    m.tinta(T.painel, 0.85);
    const tiraPreta = (a: P2[], b: P2[]) => m.painel(corpo, [...a, ...b.reverse()], { us: [], vs: [], prof: FORRO - 0.01, avesso: true });
    const sobe = (f: (y: number) => number) => [1.19, 1.38, 1.57].map((y) => lado(f(y), y));
    tiraPreta(sobe(VAO_B[0]), sobe(VAO_B[1]));
    tiraPreta(sobe(VAO_C[0]), sobe(VAO_C[1]));
    tiraPreta([lado(-1.55, 1.52), lado(-1.7, 1.24)], [lado(-1.9, 1.56), lado(-2.08, 1.24)]);
    const zs = faixa(0.95, -1.86, 7);
    tiraPreta(zs.map((z) => lado(z, calha(z) - 0.006)), zs.map((z) => lado(z, calha(z) - 0.06)));
    return;
  }
  const v = contorno().vidros;
  const vaos = [v.frente, v.tras, v.fixo, v.vigia].map((c) => deslocar(c, 0.005));
  m.tinta(T.painel, 0.85);
  const alto: P2[] = [
    ...faixa(1.05, -1.9, 9).map((z) => lado(z, baseVidro.em(z) - 0.012)), lado(-2.1, 1.225), ...FRESTA_D.slice(1).filter((_, i) => i % 2 === 1).map(([y, z]) => lado(z, y)),
    ...faixa(-1.86, 1.0, 14).map((z) => lado(z, calha(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: [1.3, 1.45], prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, [[0.0105, 0.0063], [0, FORRO]], { paraDentro: true, escurecer: false });
  // lateral da terceira fileira, do banco do meio até a tampa, e a caixa de roda
  m.tinta(T.plasticoGasto, 0.6);
  m.painel(corpo, [lado(-1.24, 0.4), lado(-1.9, 0.4), [S_FIM - 0.66, 0.6], [S_FIM - 0.66, 1.05], lado(-2.0, 1.215), lado(-1.6, 1.21), lado(-1.24, 1.205)], { us: S, vs: [0.8, 1.0, 1.1], prof: 0.07, avesso: true });
  const arco = (x: number, r: number) => faixa(20, 165, 8).map((g): P3 => { const a = (g * Math.PI) / 180; return [x, 0.36 + r * Math.sin(a), -1.39 + r * 1.12 * Math.cos(a)]; });
  m.tinta(T.plasticoGasto, 0.45);
  m.grade([arco(0.82, 0.47), arco(0.645, 0.45), arco(0.622, 0.43), arco(0.62, 0.1)], { fora: [-0.3, 1, 0], limiar: 40 });
}

const DP = 0.062;
function portas(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const S = sZ([0.6, 0.3, 0, -0.45, -0.8]);
  const alto = (z: number) => baseVidro.em(z) - 0.02;
  const folha = (q: Malha, de: number, ate: number, y0: (z: number) => number, y1: (z: number) => number, prof: number, borda = false) =>
    q.painel(corpo, [...faixa(de, ate, 3).map((z) => lado(z, y0(z))), ...faixa(ate, de, 3).map((z) => lado(z, y1(z)))], { us: S, vs: [0.55, 0.7, 1.02, 1.1], prof, avesso: true, borda: borda && completo ? [[0, 0], [0.004, -0.012]] : undefined });
  if (m.leve) {
    // parado: forro inteiro liso até o vidro
    m.tinta(T.plasticoGasto, 0.7);
    const zs = faixa(1.0, -2.0, 6);
    m.painel(corpo, [...zs.map((z) => lado(z, baseVidro.em(z) + 0.006)), ...zs.slice().reverse().map((z) => lado(z, 0.75))], { us: [], vs: [], prof: 0.03, avesso: true });
    return;
  }
  for (const [de, ate] of [[0.86, -0.19], [-0.2, -1.25]] as const) {
    // capa de cima macia, faixa de couro que sobe para trás e bolsa de plástico
    const meio = (z: number) => misturar(0.955, 0.99, (de - z) / (de - ate));
    m.tinta(T.plasticoGasto, 0.85);
    folha(m, de, ate, meio, alto, DP + 0.012, true);
    p.placas.tinta(C.couro, 0.8);
    folha(p.placas, de, ate, () => 0.8, (z) => meio(z) + 0.004, DP + 0.006);
    m.tinta(T.plastico, 0.7);
    folha(m, de, ate, () => 0.38, () => 0.805, DP);
  }
  // colunas entre as folhas
  m.tinta(T.plasticoGasto, 0.7);
  for (const [a, b] of [[-0.14, -0.27], [-1.19, -1.3]] as const) m.painel(corpo, [lado(a, 0.36), lado(b, 0.36), lado(b, baseVidro.em(b) - 0.004), lado(a, baseVidro.em(a) - 0.004)], { us: [], vs: [0.55, 0.7, 0.9, 1.05], prof: DP - 0.02, avesso: true });
  // peitoril redondo entre o forro e o vidro
  m.tinta(T.plasticoGasto, 0.9);
  const zs = faixa(1.0, -2.0, 11);
  m.grade(
    zs.map((z) => {
      const y = baseVidro.em(z);
      return ([[DP + 0.012, y - 0.03], [DP + 0.006, y + 0.002], [DP - 0.02, y + 0.012], [0.011, y + 0.0125]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  // canto da frente, entre a porta e o painel
  m.tinta(T.plastico, 0.6);
  m.painel(corpo, [lado(1.12, 0.6), lado(0.84, 0.36), lado(0.84, 1.14), lado(1.02, 1.135)], { us: [], vs: [0.8, 1.0], prof: DP - 0.004, avesso: true });
  if (!completo) return;
  const preso = (z: number, y: number, fazer: () => void, d = DP + 0.006) => {
    const b = presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1));
    m.com(b, () => p.placas.com(b, fazer));
  };
  for (const [z, l] of [[0.3, 1], [-0.7, 0.9]] as const) {
    // apoio de braço com a concha do puxador
    preso(z - 0.14, 0.812, () => {
      m.tinta(T.plastico, 0.8);
      m.caixa([0, -0.012, 0.03], [0.6 * l, 0.075, 0.075], 0.024);
      m.tinta(T.vazio, 0.25);
      m.caixa([0.14 * l, 0.0255, 0.036], [0.16, 0.004, 0.036], 0);
    });
    // maçaneta: gota preta brilhante, contorno de cobre e alça acetinada
    preso(z + 0.18 * l, 1.045, () => {
      const gota = (k: number, d: number): P3[] => macio([[-0.12 * k, -0.012 * k, 0.02], [-0.05 * k, 0.042 * k, 0.03], [0.1 * k, 0.034 * k, 0.03], [0.115 * k, -0.02 * k, 0.03], [0.03 * k, -0.046 * k, 0.03]], 2).map(([x, y]) => [x, y, d]);
      p.placas.tinta(C.cobre, 0.95);
      p.placas.tampa(gota(1.05, 0.0085), [0, 0, 1]);
      m.tinta(T.pretoBrilho, 0.85);
      m.tampa(gota(0.99, 0.0095), [0, 0, 1]);
      m.tinta(T.ligaDiamante, 0.9);
      m.tubo([[-0.045, 0.006, 0.014], [-0.03, 0.026, 0.024], [0.05, 0.022, 0.026], [0.058, -0.018, 0.024], [-0.022, -0.026, 0.022]], 0.0062, 5, { fecha: true });
    }, DP + 0.012);
    // alto-falante com aro claro
    preso(z + 0.3 * l, 0.56, () => {
      const q = (k: number, d: number) => macio([[-0.09 * k, -0.13 * k, 0.04], [-0.07 * k, 0.13 * k, 0.05], [0.05 * k, 0.1 * k, 0.04], [0.09 * k, -0.12 * k, 0.04]], 2).map(([x, y]): P3 => [x, y, d]);
      m.tinta(T.ligaSombra, 0.6);
      m.tampa(q(1.02, 0.003), [0, 0, 1]);
      m.tinta(T.vazio, 0.3);
      m.tampa(q(0.97, 0.004), [0, 0, 1]);
    });
  }
  preso(0.2, 0.82, () => {
    m.tinta(T.ligaSombra, 0.8);
    for (const k of [-0.05, -0.015, 0.02, 0.055]) m.caixa([k, 0.0225, 0.04], [0.026, 0.006, 0.02], 0);
  });
  // cinto
  m.tinta(T.vazio, 0.8);
  const topo = fundo(corpo, ...lado(-0.23, 1.42), FORRO + 0.008);
  const meio = fundo(corpo, ...lado(-0.24, 1.05), 0.085);
  const pe = fundo(corpo, ...lado(-0.27, 0.45), 0.085);
  m.grade([topo, meio, pe].map((q) => [soma(q, [0, 0, 0.023]), soma(q, [0, 0, -0.023])]), { fora: [-1, 0, 0] });
}

const PRETO_MACIO = T.painelClaro;
function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(PRETO_MACIO, 0.8);
  const as = completo ? [-1, -0.9, -0.6, -0.2, 0.2, 0.6, 0.9, 1] : [-1, 0, 1];
  const ws = completo ? [0.015, 0.06, 0.15, 0.35, 0.6, 0.85, 0.985] : [0.015, 0.4, 0.985];
  const beira = (q: P3[]): P3[] => {
    const z = limitar(q[0]![2], -1.85, 1);
    const b = fundo(corpo, ...lado(z, calha(z) - 0.03), FORRO - 0.003);
    return [[-b[0], b[1], q[0]![2]], ...q, [b[0], b[1], q[0]![2]]];
  };
  const l = ws.map((w) => beira(as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.03))));
  const fim = l[l.length - 1]!;
  const mold = as.map((a): P3 => {
    const [s, t] = deTras(Math.abs(a) * 0.56, 1.49);
    return fundo(corpo, a < 0 ? 2 * S_FIM - s : s, t, 0.03);
  });
  const quina = fundo(corpo, ...lado(-1.98, 1.44), FORRO);
  const comQuina = (q: P3[]): P3[] => [[-quina[0], quina[1], quina[2]], ...q, quina];
  m.grade([...l, comQuina(fim.slice(1, -1).map((q, i) => misturar3(q, mold[i]!, 0.6))), comQuina(mold)], { fora: [0, -1, 0], limiar: 60 });
  const inteiro = (metade: readonly P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  m.beirada(parabrisa, ralo(m, parabrisa, inteiro(vaoParabrisa), undefined, 0.02).c, completo ? [[-0.022, 0.0065], [0.006, 0.02], [0.095, 0.036]] : [[-0.022, 0.0065], [0.095, 0.036]], { avesso: true, escurecer: false });
  m.beirada(corpo, ralo(m, corpo, deslocar(vaoTras(), 0.004), undefined, 0.02).c, completo ? [[-0.009, 0.0065], [0.01, 0.022], [0.07, 0.036]] : [[-0.009, 0.0065], [0.07, 0.036]], { avesso: true, escurecer: false });
  m.tinta(T.plasticoGasto, 0.5);
  const [t0, t1] = [S_FIM - 0.66, S_FIM + 0.66];
  m.painel(corpo, [[t0, 0.66], [t1, 0.66], [t1, 1.25], [t0, 1.25]], { us: faixa(t0, t1, 5), vs: completo ? [0.95, 1.1, 1.18] : [], prof: 0.04, avesso: true });
  if (!completo) return;
  // para-sóis e a central do teto com as luzes
  m.tinta(PRETO_MACIO, 0.7);
  for (const x of [-0.33, 0.33]) {
    const f = teto.p(x / 0.6, 0.04);
    m.caixa([x, f[1] - 0.05, f[2] - 0.055], [0.38, 0.016, 0.15], 0.006, [-0.16, 0, x > 0 ? -0.05 : 0.05]);
  }
  const c = teto.p(0, 0.08);
  const onde = giro(-0.2, [0, c[1] - 0.05, c[2] - 0.05]);
  m.com(onde, () => {
    m.caixa([0, 0.004, 0], [0.25, 0.034, 0.2], 0.014);
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, -0.0155, -0.005], [0.2, 0.006, 0.09], 0.002);
    m.tinta(T.brancoFosco, 0.8);
    for (const x of [-0.07, 0.07]) m.caixa([x, -0.0185, -0.005], [0.046, 0.004, 0.05], 0.0015);
  });
}

// ------------------------------------------------------------ painel

const PONTA = 0.79;
/** Altura do filete de cobre: baixo no centro, sobe para as portas. */
const yFilete = (x: number) => 0.888 + 0.06 * suave((Math.abs(x) - 0.12) / 0.66) + 0.02 * suave((Math.abs(x) - 0.66) / 0.12);
/** Leva um ponto [z, y] do perfil para a posição em X, com a curva do painel em planta e o fecho na porta. */
function noPainel(x: number, z: number, y: number): P3 {
  const f = Math.abs(x) / PONTA;
  const q: P3 = [x, y, z + (z < 0.9 ? 0.055 * f ** 3 : 0)];
  const parede = noLado(Math.min(q[2], 1.05), Math.min(y, 1.14))[0] - 0.045;
  return [limitar(x, -parede, parede), q[1], q[2]];
}
const Z_FACE = 0.735;

function painel(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const meia = completo ? [0, 0.13, 0.26, 0.4, 0.54, 0.66, 0.74, PONTA] : [0, 0.5, PONTA];
  const xs = [...meia.slice(1).reverse().map((x) => -x), ...meia];
  const faz = (q: Malha, l: number[], perfil: (x: number) => P2[], ao: number[], limiar = 40) => q.grade(l.map((x) => perfil(x).map(([z, y]) => noPainel(x, z, y))), { fora: [0, 0.4, -1], limiar, ao: (_i, j) => ao[j]! });
  const vidro = (x: number): P2 => { const w = parabrisa.p(limitar(Math.abs(x) / 0.8), 0.012); return [w[2] - 0.008, w[1] - 0.012]; };
  m.tinta(T.plasticoGasto, 0.8);
  if (!completo) faz(m, xs, (x) => [vidro(x), [0.8, 1.148], [Z_FACE + 0.004, 1.102]], [0.7, 1, 0.7]);
  else faz(m, xs, (x) => [vidro(x), [0.95, 1.162], [0.8, 1.148], [0.762, 1.138], [Z_FACE + 0.008, 1.122], [Z_FACE + 0.004, 1.102]], [0.7, 0.9, 1, 1, 0.9, 0.7]);
  if (!completo) {
    p.placas.tinta(C.camurca, 0.7);
    faz(p.placas, xs, () => [[Z_FACE + 0.004, 1.102], [Z_FACE - 0.015, 1.0], [Z_FACE, 0.9]], [0.7, 1, 0.8]);
    m.tinta(T.plastico, 0.5);
    faz(m, xs, () => [[Z_FACE, 0.9], [0.78, 0.72], [0.95, 0.6]], [0.6, 0.4, 0.1]);
    return;
  }
  // fenda das saídas de ar com o filete de cobre no meio
  m.tinta(T.vazio, 0.2);
  faz(m, xs, () => [[Z_FACE + 0.004, 1.102], [Z_FACE + 0.035, 1.098], [Z_FACE + 0.035, 1.068], [Z_FACE, 1.064]], [0.5, 0.2, 0.2, 0.5]);
  p.placas.tinta(C.cobre, 1);
  faz(p.placas, xs, () => [[Z_FACE + 0.02, 1.088], [Z_FACE - 0.002, 1.0865], [Z_FACE - 0.002, 1.0825], [Z_FACE + 0.02, 1.081]], [0.5, 1, 0.8, 0.4]);
  // camurça com um pesponto
  p.placas.tinta(C.camurca, 0.95);
  faz(p.placas, xs, (x) => { const y = yFilete(x) + 0.013; return [[Z_FACE, 1.064], [Z_FACE - 0.012, 1.054], [Z_FACE - 0.02, misturar(1.054, y, 0.45)], [Z_FACE - 0.012, y]]; }, [0.6, 1, 1, 0.8], 60);
  p.placas.tinta(C.cobre, 0.8);
  faz(p.placas, xs, (x) => { const y = misturar(1.054, yFilete(x) + 0.013, 0.45); return [[Z_FACE - 0.0208, y + 0.0011], [Z_FACE - 0.0208, y - 0.0011]]; }, [1, 1]);
  // régua acetinada e o filete de cobre que a acompanha por baixo
  m.tinta(T.aco, 0.9);
  faz(m, xs, (x) => { const y = yFilete(x); return [[Z_FACE - 0.012, y + 0.013], [Z_FACE - 0.03, y + 0.008], [Z_FACE - 0.033, y - 0.004]]; }, [0.7, 1, 1], 30);
  p.placas.tinta(C.cobre, 1);
  faz(p.placas, xs, (x) => { const y = yFilete(x); return [[Z_FACE - 0.033, y - 0.004], [Z_FACE - 0.033, y - 0.0095], [Z_FACE - 0.01, y - 0.013]]; }, [1, 0.9, 0.5], 30);
  // parte de baixo: plástico do lado do motorista, couro escuro no porta-luvas
  const baixo = (x: number): P2[] => [[Z_FACE - 0.01, yFilete(x) - 0.013], [Z_FACE + 0.018, 0.84], [Z_FACE + 0.03, 0.74], [Z_FACE + 0.06, 0.68], [0.95, 0.62]];
  m.tinta(T.plastico, 0.7);
  faz(m, xs.filter((x) => x >= -0.14), baixo, [0.4, 0.9, 0.7, 0.35, 0.08]);
  p.placas.tinta(C.couroLado, 0.8);
  faz(p.placas, xs.filter((x) => x <= -0.12), baixo, [0.4, 0.95, 0.75, 0.35, 0.08]);
  m.tinta(T.vazio, 0.25);
  const zl = noPainel(-0.42, Z_FACE + 0.022, 0.8)[2];
  m.caixa([-0.42, 0.79, zl - 0.004], [0.14, 0.028, 0.008], 0.003, [-0.1, 0, 0]);
  // saídas de ar das pontas
  for (const l of [1, -1]) {
    const c = noPainel(l * 0.665, Z_FACE - 0.004, 1.082);
    m.com(giro(0.05, c, l * -0.16), () => {
      m.tinta(T.plastico, 0.7);
      m.caixa([0, 0, 0.006], [0.15, 0.05, 0.02], 0.007);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0, -0.0035], [0.134, 0.035, 0.003], 0);
      m.tinta(T.plasticoGasto, 0.9);
      for (const y of [-0.009, 0.009]) m.caixa([0, y, -0.005], [0.13, 0.0025, 0.004], 0);
    });
    p.placas.tinta(C.cobre, 1);
    p.placas.com(giro(0.05, c, l * -0.16), () => p.placas.caixa([0, 0, -0.008], [0.13, 0.003, 0.005], 0));
  }
}

/** Capelinha sobre o quadro de instrumentos. */
function capela(m: Malha) {
  const arco = (l: number, y0: number, y1: number, z: number, r: number, zb = z): P3[] =>
    macio([[-l / 2 - 0.004, y0], [-l / 2, misturar(y0, y1, 0.6), 0.03], [-l / 2 + 0.05, y1, r], [l / 2 - 0.05, y1, r], [l / 2, misturar(y0, y1, 0.6), 0.03], [l / 2 + 0.004, y0]], 3).map(([x, y]) => [X_MOTORISTA + x, y, misturar(zb, z, suave((y - y0) / 0.12))]);
  m.tinta(T.plasticoGasto, 0.9);
  m.grade([arco(0.3, 0.95, 1.14, 0.86, 0.05, 0.74), arco(0.345, 0.945, 1.166, 0.75, 0.05, 0.72), arco(0.352, 0.94, 1.17, 0.648, 0.05, 0.664), arco(0.346, 0.942, 1.163, 0.638, 0.05, 0.656)], { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.plastico, 0.55);
  m.grade([arco(0.346, 0.942, 1.163, 0.638, 0.05, 0.656), arco(0.334, 0.946, 1.148, 0.646, 0.05, 0.66), arco(0.29, 0.95, 1.062, 0.715, 0.03, 0.665)], { fora: [0, -1, -0.3], limiar: 60, ao: (i) => [1, 0.7, 0.3][i]! });
  m.com(giro(QUADRO.giro, QUADRO.centro).multiply(DE_COSTAS), () => {
    m.tinta(T.pretoBrilho, 0.7);
    m.caixa([0, 0.008, -0.007], [QUADRO.l + 0.04, QUADRO.a + 0.034, 0.014], 0.003);
  });
}

/** Centro do painel: tela em pé, teclas, saídas de ar e comandos do ar. */
function centro(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const T0 = giro(0.13, [0, 1.066, 0.672]).multiply(DE_COSTAS);
  const ret = (l: number, a: number, r: number, z: number, dy = 0): P3[] => retArredondado(l, a, r, 2).map(([x, y]) => [x, y + dy, z]);
  m.com(T0, () => {
    m.tinta(T.ligaDiamante, 0.9);
    if (completo) m.loft([ret(0.25, 0.17, 0.01, -0.024), ret(0.268, 0.19, 0.012, -0.012), ret(0.268, 0.19, 0.012, 0), ret(0.262, 0.184, 0.01, 0.002)], 40);
    else m.caixa([0, 0, -0.01], [0.268, 0.19, 0.02], 0);
    m.tinta(T.pretoBrilho, 0.95);
    if (completo) m.tampa(ret(0.26, 0.182, 0.009, 0.0024), [0, 0, 1]);
    else m.retangulo([0, 0, 0.0024], 0.26, 0.182, [0, 0, 0]);
  });
  p.placas.com(T0, () => p.placas.retangulo([0, 0.0035, 0.0032], 0.246, 0.156, [0, 0, 0], JANELAS.tela));
  if (!completo) return;
  // bloco preto embaixo da tela, com teclas, moldura e duas saídas
  const B0 = giro(0.2, [0, 0.93, 0.692]).multiply(DE_COSTAS);
  m.com(B0, () => {
    const u = (k: number, z: number): P3[] => macio([[-0.146 * k, 0.05], [-0.146 * k, -0.012], [-0.1 * k, -0.04 * k, 0.05], [0.1 * k, -0.04 * k, 0.05], [0.146 * k, -0.012], [0.146 * k, 0.05]], 3).map(([x, y]) => [x, y, z]);
    m.tinta(T.plastico, 0.8);
    m.loft([u(1, -0.03), u(1, 0.006), u(0.97, 0.01)], 40);
    m.tinta(T.ligaDiamante, 0.9);
    m.caixa([0, 0.029, 0.012], [0.27, 0.031, 0.016], 0.005);
  });
  p.placas.com(B0, () => p.placas.retangulo([0, 0.029, 0.0205], 0.252, 0.0225, [0, 0, 0], JANELAS.botoes));
  m.com(giro(0.2, [0, 0.93, 0.692]), () => {
    for (const x of [-0.064, 0.064]) difusor(m, [x, -0.0095, -0.011], 0.12, 0.038);
  });
  // comandos do ar
  const K0 = giro(0.28, [0, 0.828, 0.712]).multiply(DE_COSTAS);
  m.com(K0, () => {
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, 0, 0], [0.275, 0.082, 0.03], 0.008);
    for (const x of [-0.114, 0.114]) {
      m.tinta(T.plastico, 0.9);
      m.loft([circulo(0.019, 0.012, 14), circulo(0.0175, 0.03, 14), circulo(0.0155, 0.032, 14)].map((c) => c.map((q): P3 => [q[0] + x, q[1] + 0.012, q[2]])), 45);
      m.tinta(T.ligaDiamante, 0.9);
      m.grade([0.0212, 0.0188].map((r, i) => circulo(r, 0.0158 + i * 0.003, 14).map((q): P3 => [q[0] + x, q[1] + 0.012, q[2]])), { fechaJ: true, fora: [0, 0, 1] });
    }
  });
  p.placas.com(K0, () => p.placas.retangulo([0, 0, 0.0156], 0.226, 0.07, [0, 0, 0], JANELAS.clima));
}

/** Console alto: laterais de couro com régua de cobre, base da alavanca, porta-copos e apoio de braço. */
function console(p: Pecas, completo: boolean) {
  const m = p.paleta;
  m.tinta(T.plastico, 0.45);
  m.caixa([0, 0.54, 0.16], [0.22, 0.34, 0.98], 0.012);
  if (!completo) {
    p.placas.tinta(C.couro, 0.9);
    p.placas.caixa([0, 0.75, 0.1], [0.24, 0.07, 0.86], 0);
    return;
  }
  // descida do painel até a base da alavanca
  p.placas.tinta(C.couro, 0.95);
  const perfil: P2[] = [[0.72, 0.8], [0.6, 0.778], [0.5, 0.752], [0.38, 0.738], [0.1, 0.735], [-0.02, 0.735]];
  for (const l of [1, -1]) {
    p.placas.grade(perfil.map(([z, y]): P3[] => [[l * 0.136, y - 0.1, z], [l * 0.137, y - 0.012, z], [l * 0.13, y, z], [l * 0.108, y, z], [l * 0.102, y - 0.02, z]]), { fora: [l * 0.3, 1, 0], limiar: 40, ao: (_i, j) => [0.3, 0.9, 1, 1, 0.3][j]! });
    p.placas.tinta(C.cobre, 1);
    p.placas.grade(perfil.slice(2).map(([z, y]): P3[] => [[l * 0.1125, y + 0.0015, z], [l * 0.109, y + 0.0035, z], [l * 0.104, y + 0.0015, z], [l * 0.1025, y - 0.006, z]]), { fora: [0, 1, 0], limiar: 50 });
    p.placas.tinta(C.couro, 0.95);
  }
  // apoio de braço
  p.placas.tinta(C.couro, 1);
  const sec = (z: number, l: number, a: number, y: number): P3[] => retArredondado(l, a, 0.022, 2).map(([x, h]) => [x, y + h, z]);
  p.placas.loft([sec(0.005, 0.18, 0.05, 0.768), sec(-0.012, 0.212, 0.076, 0.768), sec(-0.3, 0.214, 0.08, 0.772), sec(-0.33, 0.19, 0.06, 0.768)], 50);
  p.placas.tinta(C.cobre, 0.9);
  for (const l of [1, -1]) p.placas.grade([-0.02, -0.16, -0.3].map((z): P3[] => [[l * 0.077, 0.8092 + (z < -0.2 ? 0.003 : z < -0.1 ? 0.0015 : 0), z], [l * 0.0752, 0.8092 + (z < -0.2 ? 0.003 : z < -0.1 ? 0.0015 : 0), z]]), { fora: [0, 1, 0] });
  // tampo preto brilhante, nicho do carregador e porta-copos
  m.tinta(T.pretoBrilho, 0.9);
  m.grade([[0.66, 0.722], [0.56, 0.7], [0.5, 0.714], [0.28, 0.722], [0.02, 0.722]].map(([z, y]): P3[] => [[-0.104, y!, z!], [0.104, y!, z!]]), { fora: [0, 1, 0], limiar: 20 });
  m.tinta(T.vazio, 0.15);
  m.caixa([0, 0.75, 0.7], [0.19, 0.055, 0.06], 0.004);
  for (const z of [0.09, 0.185]) {
    m.com(giro(-Math.PI / 2, [0, 0.7225, z]), () => {
      m.tinta(T.ligaSombra, 0.8);
      m.grade([circulo(0.043, 0, 14), circulo(0.0395, 0.0015, 14)], { fechaJ: true, fora: [0, 0, 1] });
      m.tinta(T.vazio, 0.2);
      m.tampa(circulo(0.0395, 0.001, 14), [0, 0, 1]);
    });
  }
  p.placas.retangulo([0, 0.7226, 0.385], 0.19, 0.19, [-Math.PI / 2 - 0.036, 0, Math.PI], JANELAS.cambio);
  // alavanca: moldura clara, coifa de couro com costura e manopla grossa
  const quadrado = (l: number, a: number, y: number, z: number, r = 0.012): P3[] => retArredondado(l, a, r, 2).map(([x, h]) => [x, y, z + h]);
  m.tinta(T.ligaDiamante, 0.9);
  m.grade([quadrado(0.092, 0.118, 0.722, 0.41), quadrado(0.09, 0.116, 0.7285, 0.41), quadrado(0.081, 0.107, 0.7285, 0.41), quadrado(0.079, 0.105, 0.724, 0.41)], { fechaJ: true, fora: [0, 1, 0], limiar: 40 });
  p.placas.tinta(C.preto, 0.95);
  p.placas.grade([quadrado(0.079, 0.105, 0.7255, 0.41), quadrado(0.07, 0.088, 0.742, 0.412), quadrado(0.046, 0.052, 0.772, 0.418, 0.016), quadrado(0.03, 0.032, 0.796, 0.422, 0.012)], { fechaJ: true, fora: 'eixo', limiar: 60, ao: (i) => [0.4, 0.8, 1, 0.8][i]! });
  p.placas.tinta(C.cobre, 1);
  for (const x of [-0.006, 0.006]) p.placas.grade(([[0.743, 0.3675], [0.772, 0.3915], [0.795, 0.4055]] as P2[]).map(([y, z]): P3[] => [[x - 0.001, y, z - 0.0008], [x + 0.001, y, z - 0.0008]]), { fora: [0, 0.3, -1], limiar: 80 });
  m.tinta(T.ligaDiamante, 0.9);
  m.tubo([[0, 0.792, 0.421], [0, 0.804, 0.423]], 0.0165, 10);
  m.tinta(T.plastico, 1);
  m.loft(([[0.802, 0.0165, 0.018, 0.423], [0.83, 0.019, 0.021, 0.424], [0.866, 0.0245, 0.028, 0.42], [0.892, 0.0265, 0.032, 0.414], [0.906, 0.022, 0.027, 0.411], [0.913, 0.01, 0.013, 0.41]] as const).map(([y, a, b, z]) => circulo(1, 0, 12).map(([u, v]): P3 => [u * a, y, z + v * b])), 70);
}

function pedais(m: Malha) {
  ([[0.42, 0.5, 0.11, 0.06], [0.27, 0.49, 0.055, 0.15], [0.63, 0.47, 0.07, 0.2]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(T.borracha, 0.5);
    m.caixa([x, y, 0.86], [l, a, 0.014], 0.003, [0.6, 0, 0]);
    if (i === 2) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.87], [x, 0.66, 0.92]], 0.007, 4);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.35);
  const perfil: P2[] = m.leve ? [[1.0, 0.86], [0.92, 0.47], [0.4, 0.37], [-1.28, 0.44], [-2.26, 0.54]] : [[1.0, 0.86], [0.985, 0.62], [0.92, 0.47], [0.76, 0.385], [0.4, 0.37], [-0.55, 0.37], [-0.62, 0.43], [-1.28, 0.44], [-1.34, 0.52], [-2.26, 0.54]];
  m.grade(perfil.map(([z, y]) => (m.leve ? [-0.85, 0.85] : [-0.85, -0.4, 0, 0.4, 0.85]).map((x): P3 => { const meia = z > 0.98 ? 0.6 : z < -1.1 ? 0.55 : 0.84; return [limitar(x, -meia, meia), y, z]; })), { fora: [0, 1, -0.2], limiar: 60 });
}

/** Fecho entre o assoalho e a porta, na frente da caixa de roda. */
function paredeDosPes(m: Malha) {
  m.tinta(T.carpete, 0.3);
  m.grade(([[0.85, 0.8], [0.66, 0.95], [0.58, 1.01]] as P2[]).map(([x, z]) => [0.36, 0.65, 0.95].map((y): P3 => [x, y, z])), { fora: [-1, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

interface Secao { c: P3; l: number; e: number; aba: number }
/** Almofada de couro: volta lisa e, no miolo da frente, o acolchoado em losangos do atlas. */
function almofada(p: Pecas, frente: P3, secoes: Secao[], miolo: number, acolchoado: readonly [number, number] | null, o: { voltas?: number; ao?: number; cor?: number } = {}) {
  const m = p.placas;
  const n = m.leve ? 8 : (o.voltas ?? 18);
  if (m.leve) {
    // parado: três seções bastam para o volume visto pelo vidro
    secoes = [secoes[1]!, secoes[secoes.length - 2]!, secoes[secoes.length - 1]!];
    acolchoado = null;
  }
  const ao = o.ao ?? 0.95;
  const pot = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  m.tinta(o.cor ?? C.couro, ao);
  m.loft(
    secoes.map((s) =>
      faixa(0, 1, n).slice(0, n).map((k): P3 => {
        const a = k * 2 * Math.PI;
        const x = (s.l / 2) * pot(Math.cos(a), 0.45);
        let d = (s.e / 2) * pot(Math.sin(a), 0.55);
        if (Math.sin(a) > 0.05) d += s.aba * suave((Math.abs(x) / (s.l / 2) - miolo * 0.95) / (0.9 - miolo * 0.95)) * suave(Math.sin(a) * 2);
        return soma([s.c[0] + x, s.c[1], s.c[2]], frente, d);
      }),
    ),
    70,
  );
  if (!acolchoado) return;
  const [u0, v0, u1, v1] = JANELAS.matelasse;
  const uso = secoes.slice(acolchoado[0], acolchoado[1] + 1);
  let q = 0;
  const alturas = uso.map((s, i) => (q += i ? Math.hypot(...([0, 1, 2].map((k) => s.c[k]! - uso[i - 1]!.c[k]!) as [number, number, number])) : 0));
  const total = Math.max(0.32, q);
  m.grade(
    uso.map((s, i) => [-1, 0, 1].map((x): P3 => soma([s.c[0] + (x * miolo * s.l) / 2, s.c[1], s.c[2]], frente, s.e / 2 + 0.0035 + (x ? 0 : 0.003)))),
    { fora: frente, limiar: 60, uv: (i, j) => [misturar(u0, u1, 0.04 + 0.46 * j), misturar(v0, v1, 0.02 + (0.96 * alturas[i]!) / total)] },
  );
}

function encosto(p: Pecas, pe: P3, inc: number, medidas: readonly (readonly [number, number, number, number])[], miolo: number, acolchoado: readonly [number, number] | null, voltas?: number) {
  const frente: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  almofada(p, frente, medidas.map(([h, l, e, aba]) => ({ c: soma(pe, sobe, h), l, e, aba })), miolo, acolchoado, { voltas });
  return { frente, sobe };
}

function bancoDianteiro(p: Pecas, completo: boolean) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.15), -Math.sin(0.15)];
  const a = (z: number, y: number, l: number, e: number, aba: number): Secao => ({ c: [x, y, z], l, e, aba });
  almofada(p, cima, [a(-0.22, 0.625, 0.42, 0.06, 0), a(-0.18, 0.63, 0.49, 0.13, 0.012), a(0.0, 0.64, 0.52, 0.15, 0.034), a(0.18, 0.66, 0.52, 0.15, 0.028), a(0.3, 0.674, 0.5, 0.13, 0.01), a(0.345, 0.664, 0.45, 0.07, 0)], 0.56, [1, 3]);
  const { frente, sobe } = encosto(p, [x, 0.645, -0.2], 0.34, [[0, 0.42, 0.06, 0], [0.05, 0.47, 0.13, 0.014], [0.22, 0.52, 0.14, 0.046], [0.42, 0.51, 0.125, 0.036], [0.56, 0.45, 0.105, 0.012], [0.62, 0.36, 0.06, 0]], 0.54, [1, 3]);
  const c0 = soma(soma([x, 0.645, -0.2], sobe, 0.735), frente, 0.025);
  almofada(p, frente, ([[-0.085, 0.2, 0.05], [-0.06, 0.262, 0.1], [0.03, 0.27, 0.1], [0.075, 0.23, 0.07], [0.09, 0.17, 0.03]] as const).map(([h, l, e]) => ({ c: soma(c0, sobe, h), l, e, aba: 0 })), 0.5, null, { voltas: 14 });
  if (!completo) return;
  const m = p.paleta;
  m.tinta(T.aco, 0.6);
  for (const l of [-0.05, 0.05]) m.tubo([0.6, 0.66].map((h) => soma(soma([x + l, 0.645, -0.2], sobe, h), frente, 0.01)), 0.006, 5);
  m.tinta(T.plastico, 0.4);
  for (const l of [-0.255, 0.255]) m.caixa([x + l, 0.56, 0.04], [0.03, 0.12, 0.44], 0.01);
}

function bancoDoMeio(p: Pecas, completo: boolean) {
  const cima: P3 = [0, Math.cos(0.12), -Math.sin(0.12)];
  const lugares: readonly (readonly [number, number])[] = completo ? [[0.39, 0.44], [0, 0.32], [-0.39, 0.44]] : [[0.31, 0.6], [-0.31, 0.6]];
  for (const [x, l] of lugares) {
    const a = (z: number, y: number, k: number, e: number, aba = 0): Secao => ({ c: [x, y, z], l: l * k, e, aba });
    almofada(p, cima, [a(-1.09, 0.66, 0.9, 0.05), a(-1.05, 0.665, 1, 0.13), a(-0.86, 0.675, 1.03, 0.14, 0.014), a(-0.66, 0.69, 1.02, 0.12, 0.006), a(-0.62, 0.68, 0.94, 0.06)], 0.58, x ? [1, 3] : null, { ao: 0.85, voltas: 14 });
    const pe: P3 = [x, 0.69, -1.07];
    const { frente, sobe } = encosto(p, pe, 0.4, [[0, l * 0.9, 0.05, 0], [0.04, l, 0.12, 0.006], [0.26, l * 1.02, 0.12, 0.02], [0.5, l * 1.0, 0.1, 0.008], [0.56, l * 0.86, 0.05, 0]], 0.56, x ? [1, 3] : null, 14);
    if (!completo && !x) continue;
    const c0 = soma(soma(pe, sobe, 0.63), frente, 0.012);
    almofada(p, frente, ([[-0.065, 0.2, 0.04], [-0.045, 0.25, 0.08], [0.035, 0.25, 0.075], [0.06, 0.2, 0.03]] as const).map(([h, w, e]) => ({ c: soma(c0, sobe, h), l: w * (x ? 1 : 0.9), e, aba: 0 })), 0.5, null, { ao: 0.85, voltas: 12 });
  }
}

function bancoTerceiro(p: Pecas) {
  const x = 0.27;
  const cima: P3 = [0, Math.cos(0.1), -Math.sin(0.1)];
  const a = (z: number, y: number, l: number, e: number): Secao => ({ c: [x, y, z], l, e, aba: 0 });
  almofada(p, cima, [a(-1.86, 0.66, 0.46, 0.05), a(-1.82, 0.665, 0.5, 0.12), a(-1.5, 0.69, 0.5, 0.11), a(-1.46, 0.68, 0.46, 0.05)], 0.6, null, { ao: 0.7, voltas: 12 });
  const pe: P3 = [x, 0.68, -1.86];
  const { frente, sobe } = encosto(p, pe, 0.34, [[0, 0.46, 0.05, 0], [0.04, 0.5, 0.1, 0], [0.4, 0.5, 0.09, 0], [0.45, 0.42, 0.04, 0]], 0.6, null, 12);
  const c0 = soma(pe, sobe, 0.52);
  almofada(p, frente, ([[-0.06, 0.18, 0.03], [-0.04, 0.23, 0.07], [0.035, 0.22, 0.06], [0.05, 0.18, 0.03]] as const).map(([h, w, e]) => ({ c: soma(c0, sobe, h), l: w, e, aba: 0 })), 0.5, null, { ao: 0.8, voltas: 12 });
}

// ------------------------------------------------------------ volante

const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Capa da coluna e alavancas: não giram. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.55);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.03, 2).map(([x, y]) => [x, y - 0.026, z]);
    m.loft([capa(0.052, 0.1, 0.08), capa(0.06, 0.13, 0.1), capa(0.2, 0.14, 0.105), capa(0.32, 0.14, 0.11)], 50);
    for (const l of [1, -1]) {
      m.tinta(T.plastico, 0.95);
      m.tubo([[l * 0.05, 0.014, 0.085], [l * 0.13, 0.03, 0.078], [l * 0.16, 0.035, 0.074]], (i) => [0.009, 0.0105, 0.012][i]!, 7, { tampa: true });
      m.tubo([[l * 0.163, 0.036, 0.074], [l * 0.195, 0.041, 0.07]], 0.0128, 8, { tampa: true });
    }
  });
}

/** Volante inteiro, que gira de uma vez: aro de couro, almofada em escudo, teclas e raio de baixo em V. */
export function construirVolante(m: Malha) {
  const R = 0.186;
  const leve = m.leve;
  m.tinta(T.plastico, 1);
  const nv = leve ? 14 : 32;
  const nt = leve ? 3 : 8;
  m.grade(
    faixa(0, 1, nv).slice(0, nv).map((k) => {
      const a = k * 2 * Math.PI;
      // mais grosso na altura das mãos
      const g = 1 + 0.12 * Math.exp(-(((Math.abs(Math.cos(a)) - 0.9) / 0.25) ** 2));
      return faixa(0, 1, nt).slice(0, nt).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = R + 0.0158 * g * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), 0.0175 * g * Math.sin(b)];
      });
    }),
    { fechaI: true, fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  // almofada: larga em cima, estreita embaixo
  const escudo = (k: number, z: number): P3[] =>
    macio([[-0.076, 0.046, 0.03], [0, 0.066, 0.08], [0.076, 0.046, 0.03], [0.07, -0.024, 0.03], [0.04, -0.066, 0.025], [-0.04, -0.066, 0.025], [-0.07, -0.024, 0.03]], leve ? 1 : 3).map(([x, y]) => [x * k, y * k, z]);
  m.tinta(T.plastico, 0.95);
  if (leve) m.grade([escudo(1, 0.01), escudo(0.7, -0.021)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  else m.grade([escudo(0.9, 0.034), escudo(1, 0.018), escudo(1, -0.004), escudo(0.94, -0.014), escudo(0.7, -0.021), escudo(0.02, -0.024)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  // raios de lado, com moldura clara e teclas
  for (const l of [1, -1]) {
    const raio = (x: number, h: number, y: number, z: number, e: number): P3[] => retArredondado(e, h, e * 0.45, 1).map(([u, v]) => [l * x, y + v, z + u]);
    m.tinta(T.plastico, 0.9);
    if (leve) {
      m.caixa([l * 0.12, 0.012, 0.006], [0.13, 0.05, 0.02], 0);
      continue;
    }
    m.loft([raio(0.055, 0.05, 0.01, 0.008, 0.026), raio(0.12, 0.05, 0.012, 0.006, 0.022), raio(0.176, 0.062, 0.018, 0.002, 0.018)], 60);
    const placa = (k: number, z: number): P3[] => macio([[0.076, -0.022, 0.006], [0.079, 0.036, 0.006], [0.146, 0.031, 0.02], [0.152, 0.012, 0.01], [0.138, -0.018, 0.01]], 2).map(([x, y]) => [l * (0.112 + (x - 0.112) * k), 0.008 + (y - 0.008) * k, z]);
    m.tinta(T.ligaDiamante, 0.95);
    m.grade([placa(1, -0.004), placa(1, -0.0095), placa(0.86, -0.011)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
    m.tinta(T.pretoBrilho, 0.9);
    m.tampa(placa(0.86, -0.0112), [0, 0, -1]);
    m.tinta(T.plasticoGasto, 1);
    for (const [x, y, a, b] of [[0.097, 0.018, 0.022, 0.018], [0.097, -0.004, 0.022, 0.018], [0.124, 0.007, 0.022, 0.03]] as const) m.caixa([l * x, y, -0.0125], [a, b, 0.004], 0);
  }
  // raio de baixo: duas pernas com filete claro por dentro
  for (const l of [1, -1]) {
    const perna = (y: number, x: number, w: number, z: number): P3[] => retArredondado(w, 0.02, 0.006, 1).map(([u, v]) => [l * (x + u), y, z + v]);
    m.tinta(T.plastico, 0.9);
    if (leve) {
      m.caixa([l * 0.04, -0.113, 0.005], [0.03, 0.126, 0.02], 0);
      continue;
    }
    m.loft([perna(-0.05, 0.046, 0.034, 0.008), perna(-0.12, 0.04, 0.028, 0.006), perna(-0.176, 0.036, 0.034, 0.002)], 60);
    m.tinta(T.ligaDiamante, 0.95);
    m.grade(([[-0.066, 0.0315, 0.006], [-0.12, 0.0285, 0.006], [-0.158, 0.0235, 0.008], [-0.166, 0, 0.011]] as const).map(([y, x, w]): P3[] => [[l * x, y, 0.004], [l * x, y, -0.0065], [l * (x + (x ? w : 0)), y + (x ? 0 : -w), -0.007]]), { fora: [0, 0, -1], limiar: 60 });
  }
  if (leve) return;
  // plaqueta com o hexágono do jogo
  m.tinta(T.ligaDiamante, 1);
  m.caixa([0, 0.022, -0.0215], [0.066, 0.019, 0.007], 0.003);
  m.tinta(T.pretoBrilho, 1);
  m.caixa([0, 0.022, -0.0245], [0.058, 0.0125, 0.003], 0);
  m.tinta(T.cromado, 1);
  const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * 1.35 * Math.cos(q * 2 * Math.PI), k * Math.sin(q * 2 * Math.PI) + 0.022, z]);
  m.grade([hex(0.0052, -0.0262), hex(0.0036, -0.0265)], { fechaJ: true, fora: [0, 0, -1], limiar: 20 });
}
