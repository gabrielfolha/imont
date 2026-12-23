/** Cabine: painel largo na horizontal, tela alta no centro, quadro em hexágono e console com alavanca de couro. */
import { Euler, Matrix4 } from 'three';
import { almofada, difusor } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { arredondar, deslocar, faixa, fundo, limitar, misturar, normalDe, normalizar, retArredondado, soma } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { contorno, inverter, VAO_TRAS } from './carroceria';
import { adensar } from './detalhes';
import { baseVidro, calha, corpo, costas, lado, noLado, parabrisa, teto, Z_FIM_TETO } from './forma';
import { criarQuadro, JANELAS } from './mostradores';

export const X_MOTORISTA = 0.38;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 1.225, 0.545];
export const INCLINACAO_VOLANTE = 0.38;
const Y_PISO = 0.53;

const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);

/** Plano do quadro: X local para a direita do motorista, Z local para ele. */
const QUADRO = { centro: [X_MOTORISTA, 1.264, 0.8] as P3, giro: 0.24, l: 0.312, a: 0.117 };
const plano = (t: { centro: P3; giro: number }) => giro(t.giro, t.centro).multiply(DE_COSTAS);
export const painelVivo = (): PainelVivo => criarQuadro(plano(QUADRO).multiply(new Matrix4().makeTranslation(0, 0, 0.0012)), QUADRO.l, QUADRO.a);

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  if (!completo) return vulto(m);
  ambos(p, () => {
    forros(m);
    portas(m);
    bancoDianteiro(m);
    forroDaColuna(m);
    alcaDaColuna(m);
    cinto(m);
  });
  tetoInterno(m);
  painel(m);
  assoalho(m);
  bancoTraseiro(m);
  capelinha(m);
  centro(p);
  consoleCentral(p);
  coluna(m);
  pedais(m);
}

// ------------------------------------------------------------ cabine do carro parado

/** De fora se vê só o vulto pelo vidro: uma pele por peça. */
function vulto(m: Malha) {
  const cx = (c: P3, t: P3, rot?: [number, number, number]) => m.caixa(c, t, 0, rot);
  m.tinta(T.tecidoEscuroLado, 0.5);
  for (const x of [X_MOTORISTA, -X_MOTORISTA]) {
    cx([x, 0.82, 0.16], [0.5, 0.16, 0.54]);
    cx([x, 1.12, -0.2], [0.48, 0.56, 0.12], [-0.3, 0, 0]);
    cx([x, 1.49, -0.3], [0.25, 0.17, 0.08], [-0.2, 0, 0]);
  }
  cx([0, 0.86, -0.68], [1.3, 0.16, 0.48]);
  cx([0, 1.18, -0.98], [1.3, 0.56, 0.12], [-0.25, 0, 0]);
  for (const x of [-0.4, 0.4]) cx([x, 1.53, -1.05], [0.24, 0.13, 0.07], [-0.2, 0, 0]);
  m.tinta(T.painelMedio, 0.55);
  // painel e portas por dentro
  m.grade([-0.8, 0, 0.8].map((x): P3[] => [[1.12, 1.285], [0.8, 1.265], [0.735, 1.2], [0.74, 0.95]].map(([z, y]) => [x, y!, z!])), { fora: [0, 0.6, -1], limiar: 60 });
  m.caixa([X_MOTORISTA, 1.3, 0.76], [0.36, 0.11, 0.14], 0);
  m.caixa([0, 1.24, 0.725], [0.26, 0.14, 0.04], 0);
  for (const l of [1, -1]) m.grade([1.0, 0, -1.05].map((z): P3[] => [[l * (noLado(z, 1.26)[0] - 0.03), Math.min(1.3, baseVidro.em(Math.max(-0.93, z)) + 0.004), z], [l * 0.8, 1.1, z], [l * 0.8, 0.55, z]]), { fora: [-l, 0.2, 0], limiar: 60 });
  m.tinta(T.carpete, 0.3);
  cx([0, 0.52, -0.05], [1.6, 0.03, 2.1]);
  // forro do teto e costas
  m.tinta(T.tecidoLado, 0.6);
  const as = [-1, -0.6, 0, 0.6, 1];
  m.grade([0.02, 0.3, 0.7, 0.98].map((w) => as.map((a) => soma(teto.p(a, w), [0, -0.03, 0]))), { fora: [0, -1, 0], limiar: 60 });
  m.grade([-0.78, 0.78].map((x): P3[] => [[x, 1.33, -1.1], [x, 0.7, -1.1]]), { fora: [0, 0, 1], limiar: 60 });
}

// ------------------------------------------------------------ forros

const FORRO = 0.034;
function forros(m: Malha) {
  const S = [1.1, 0.95, 0.8, 0.6, 0.4, 0.2, 0, -0.25, -0.5, -0.75, -0.95].map((z) => lado(z, 1.4)[0]);
  const VS = [1.35, 1.45, 1.55, 1.65, 1.72];
  const v = contorno().vidros;
  const abaixo = (z: number) => baseVidro.em(limitar(z, -0.93, 0.95)) - 0.006;
  const vaos = [v.frente, v.tras, v.vigia].map((c) => adensar(deslocar(c, 0.006), 0.08));
  m.tinta(T.tecidoLado, 0.75);
  const alto: P2[] = [...faixa(1.08, -0.92, 12).map((z) => lado(z, abaixo(z))), lado(-1.09, 1.43), lado(-1.08, 1.6), ...faixa(-1.05, 1.02, 20).map((z) => lado(z, calha.em(z) - 0.008))];
  m.painel(corpo, alto, { us: S, vs: VS, prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, [[0.0115, 0.0035], [0.007, 0.013], [0, FORRO]], { paraDentro: true, escurecer: false });
}

const P = 0.062;
function portas(m: Malha) {
  const S = [0.75, 0.45, 0.15, -0.35, -0.65, -0.9].map((z) => lado(z, 1.0)[0]);
  const VS = [0.7, 0.9, 1.08];
  const alto = (z: number) => baseVidro.em(limitar(z, -0.93, 0.95)) - 0.022;
  const folha = (de: number, ate: number, y0: number, y1: number | null, prof: number) =>
    m.painel(corpo, arredondar([lado(de, y0), lado(ate, y0), ...(y1 === null ? faixa(ate, de, 6).map((z) => lado(z, alto(z))) : [lado(ate, y1), lado(de, y1)])].map((q) => [...q, 0.006])), { us: S, vs: VS, prof, avesso: true, borda: [[0, 0], [0.003, -0.002], [0.006, -0.012]] });
  m.tinta(T.painelEscuro, 0.8);
  folha(0.93, -0.1, 1.045, null, P + 0.008);
  folha(-0.125, -1.0, 1.06, null, P + 0.008);
  m.tinta(T.painelMedio, 0.6);
  folha(0.93, -0.1, 0.545, 1.06, P);
  folha(-0.125, -1.0, 0.6, 1.075, P);
  // o que fica entre as folhas e em volta delas
  m.painel(corpo, [lado(-0.08, 0.5), lado(-0.145, 0.5), lado(-0.145, 1.27), lado(-0.08, 1.265)], { us: S, vs: VS, prof: P - 0.012, avesso: true });
  m.painel(corpo, [lado(1.1, 0.5), lado(-1.05, 0.5), lado(-1.05, 0.62), lado(1.1, 0.62)], { us: S, vs: VS, prof: P - 0.012, avesso: true });
  m.painel(corpo, [lado(1.08, 0.55), lado(0.9, 0.55), lado(0.9, 1.21), lado(1.08, 1.225)], { us: S, vs: VS, prof: P - 0.006, avesso: true });
  m.painel(corpo, [lado(-0.96, 0.5), lado(-1.1, 0.5), lado(-1.1, 1.42), lado(-0.96, 1.4)], { us: S, vs: VS, prof: P - 0.012, avesso: true });
  // peitoril arredondado entre a porta e o vidro
  m.tinta(T.painelEscuro, 0.85);
  m.grade(
    faixa(1.02, -1.06, 16).map((z) => {
      const y = baseVidro.em(limitar(z, -0.93, 0.95));
      return ([[P + 0.008, y - 0.026], [P + 0.005, y - 0.003], [P - 0.006, y + 0.009], [FORRO - 0.004, y + 0.0125], [0.011, y + 0.0115]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  const preso = (z: number, y: number, fazer: () => void, d = P + 0.006) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  for (const [z, l] of [[0.32, 1], [-0.55, 0.8]] as const) {
    // apoio de braço, bolsa funda, puxador prata
    preso(z - 0.08, 0.985, () => {
      m.tinta(T.tecidoEscuro, 0.8);
      m.caixa([0, 0.0, 0.035], [0.52 * l, 0.05, 0.08], 0.018);
      m.tinta(T.consolePrata, 0.8);
      m.caixa([-0.06 * l, 0.012, 0.0775], [0.3 * l, 0.008, 0.004], 0);
      m.tinta(T.plastico, 0.7);
      m.caixa([-0.12 * l, 0.028, 0.04], [0.14, 0.008, 0.045], 0);
    });
    preso(z + 0.14 * l, 1.115, () => {
      m.tinta(T.vazio, 0.3);
      m.caixa([0, 0, 0.003], [0.13, 0.05, 0.006], 0);
      m.tinta(T.consolePrata, 0.9);
      m.caixa([-0.004, 0.002, 0.013], [0.09, 0.02, 0.009], 0.004);
    });
    preso(z - 0.02, 0.7, () => {
      m.tinta(T.painelEscuro, 0.55);
      m.caixa([0, 0, 0.02], [0.55 * l, 0.13, 0.045], 0.014);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.058, 0.022], [0.5 * l, 0.016, 0.028], 0);
    });
  }
  preso(0.72, 0.76, () => {
    m.tinta(T.plastico, 0.6);
    m.loft([[0.085, 0], [0.084, 0.008], [0.074, 0.011], [0.055, 0.008]].map(([r, z]) => circulo(r!, z!, 16)), 50);
  });
}

/** Forro da coluna da frente: fecha o vão entre a moldura do para-brisa e a lateral. */
function forroDaColuna(m: Malha) {
  m.tinta(T.tecidoLado, 0.72);
  m.grade(
    [0.0, 0.05, 0.15, 0.35, 0.6, 0.85, 0.97, 1.2].map((q): P3[] => {
      const v = Math.min(q, 0.97);
      const n = normalDe(parabrisa, 0.93, v);
      // a última linha passa por trás do forro do teto
      const a = soma(soma(parabrisa.p(0.93, v), n, -0.032), [-0.1, 0.12, -0.3], q - v);
      const z = Math.max(0.3, a[2]);
      const b = fundo(corpo, ...lado(z, calha.em(z) - 0.035), FORRO - 0.002);
      const meio: P3 = [misturar(a[0], b[0], 0.55) - 0.012, misturar(a[1], b[1], 0.55) - 0.006, misturar(a[2], b[2], 0.55) - 0.016];
      return [a, meio, b];
    }),
    { fora: [-0.6, -0.2, -0.8], limiar: 70 },
  );
}

/** Alça grande de subir, na coluna da frente e no teto. */
function alcaDaColuna(m: Malha) {
  m.tinta(T.plastico, 0.7);
  const q = (z: number, y: number, d: number) => fundo(corpo, ...lado(z, y), FORRO + d);
  const c = (z: number) => calha.em(z) - 0.045;
  m.tubo([q(0.92, c(0.92), 0), q(0.9, c(0.9), 0.03), q(0.8, c(0.8), 0.036), q(0.7, c(0.7), 0.03), q(0.685, c(0.685), 0)], 0.0095, 6);
  for (const z of [-0.55]) m.tubo([q(z, c(z), 0), q(z - 0.012, c(z), 0.028), q(z - 0.17, c(z), 0.028), q(z - 0.182, c(z), 0)], 0.0085, 6);
}

function cinto(m: Malha) {
  const topo = fundo(corpo, ...lado(-0.125, 1.55), FORRO + 0.008);
  m.tinta(T.plastico, 0.6);
  m.caixa(topo, [0.018, 0.06, 0.036], 0);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.16, 0.7), 0.085);
  const meio = fundo(corpo, ...lado(-0.14, 1.24), 0.085);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha) {
  m.tinta(T.tecidoLado, 0.8);
  const as = [-1, -0.9, -0.7, -0.4, 0, 0.4, 0.7, 0.9, 1];
  const ws = [0.018, 0.06, 0.13, 0.25, 0.45, 0.65, 0.85, 0.97];
  const linhasTeto = ws.map((w): P3[] => {
    const l = as.map((a) => soma(teto.p(a, w), normalDe(teto, limitar(a, -0.98, 0.98), w), -0.03));
    const z = limitar(l[0]![2], Z_FIM_TETO + 0.03, 0.98);
    const b = fundo(corpo, ...lado(z, calha.em(z) - 0.03), FORRO - 0.003);
    return [[-b[0], b[1], l[0]![2]], ...l, [b[0], b[1], l[0]![2]]];
  });
  // emenda com a moldura de cima do para-brisa
  linhasTeto.unshift(linhasTeto[0]!.map((q, j, l): P3 => {
    const a = limitar(as[limitar(j - 1, 0, as.length - 1)]! * 0.96, -0.95, 0.95);
    const f = soma(parabrisa.p(a, 0.955), normalDe(parabrisa, a, 0.955), -0.031);
    return j === 0 || j === l.length - 1 ? [q[0], q[1] - 0.012, q[2] + 0.02] : f;
  }));
  m.grade(linhasTeto, { fora: [0, -1, 0], limiar: 60 });
  const inteiro = (metade: P2[]) => [...metade, ...inverter(metade).map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.968, 0.02, 0.04], [0.968, 0.5], [0.968, 0.965, 0.05], [0.5, 0.968], [0.001, 0.968]], 0, 3);
  m.beirada(parabrisa, inteiro(pb), [[0, 0.001], [0.004, 0.013], [0.02, 0.026], [0.05, 0.034]], { avesso: true, escurecer: false });
  // costas da cabine por dentro, com a moldura do vidro
  const vao = [...VAO_TRAS, ...inverter(VAO_TRAS.filter(([x]) => x > 1e-6)).map(([x, y]): P2 => [-x, y])];
  m.painel(costas, [[-0.78, 0.6], [0.78, 0.6], [0.78, 1.36], [0.66, 1.74], [0, 1.765], [-0.66, 1.74], [-0.78, 1.36]], { us: [-0.4, 0, 0.4], vs: [1.3, 1.5, 1.7], prof: 0.03, avesso: true, furos: [vao] });
  m.beirada(costas, vao, [[0, 0.03], [0.006, 0.02], [0.012, 0.008]], { paraDentro: true, avesso: false, escurecer: false });
  // para-sóis e luz de cortesia com porta-óculos
  m.tinta(T.tecidoLado, 0.65);
  for (const x of [-0.33, 0.33]) {
    const f = teto.p(x / 0.6, 0.06);
    m.caixa([x, f[1] - 0.036, f[2] - 0.075], [0.38, 0.014, 0.15], 0.005, [-0.2, 0, x > 0 ? -0.03 : 0.03]);
  }
  const c = teto.p(0, 0.16);
  m.tinta(T.plastico, 0.7);
  m.caixa([0, c[1] - 0.045, c[2]], [0.17, 0.03, 0.17], 0.01, [-0.16, 0, 0]);
  m.tinta(T.consolePrata, 0.8);
  m.caixa([0, c[1] - 0.0605, c[2] + 0.03], [0.15, 0.005, 0.02], 0.002, [-0.16, 0, 0]);
}

// ------------------------------------------------------------ painel

const PONTA = 0.84;
/** Meia largura do rebaixo onde mora o quadro de instrumentos. */
const REBAIXO = 0.186;
/** Perfil do painel: tampo, testa em duas faixas com um friso entre elas, e o vão dos pés. */
function perfilPainel(x: number, rebaixo = false): P3[] {
  const f = limitar(Math.abs(x) / 0.78);
  const w = parabrisa.p(f * 0.985, 0.014);
  const canto = 0.05 * f ** 4;
  const y0 = Math.min(w[1] - 0.012, 1.315);
  const zb = w[2] - 0.012;
  return (
    [
      [zb, y0], [misturar(zb, 0.92, 0.6), 1.288], [0.9, 1.284], [0.8, 1.277], [0.752, 1.262], [0.736, 1.238], [0.742, 1.221], [0.756, 1.216],
      [0.752, 1.207], [0.733, 1.196], [0.722, 1.16], [0.72, 1.085], [0.732, 1.066], [0.748, 1.061], [0.744, 1.052], [0.728, 1.04], [0.724, 1.0], [0.74, 0.968], [0.8, 0.95], [0.84, 0.75], [0.96, 0.62],
    ] as P2[]
  ).map(([z, y], i): P3 => {
    const k = z < 0.9 ? canto : 0;
    const parede = noLado(Math.min(z + k, 1.03), y)[0] - 0.03;
    return [limitar(x, -parede, parede), rebaixo && i > 1 && i < 9 ? 1.2 : y, z + k];
  });
}

function painel(m: Malha) {
  const [r0, r1] = [X_MOTORISTA - REBAIXO, X_MOTORISTA + REBAIXO];
  const cortes: [number, boolean][] = [[-PONTA, false], [-0.78, false], [-0.72, false], [-0.36, false], [0, false], [r0, false], [r0 + 0.001, true], [r1 - 0.001, true], [r1, false], [0.72, false], [0.78, false], [PONTA, false]];
  m.tinta(T.painelMedio, 0.8);
  m.grade(cortes.map(([x, r]) => perfilPainel(x, r)), { fora: [0, 0.5, -1], limiar: 34, ao: (_i, j) => [0.6, 0.75, 0.8, 0.85, 0.9, 0.8, 0.3, 0.2, 0.3, 0.8, 0.9, 0.7, 0.3, 0.2, 0.4, 0.8, 0.7, 0.4, 0.2, 0.12, 0.08][j]! });
  // costura clara no alto da faixa do passageiro e trinco do porta-luvas
  m.tinta(T.consolePrata, 0.7);
  m.caixa([-0.41, 1.058, 0.7275], [0.44, 0.0045, 0.006], 0);
  m.tinta(T.plastico, 0.8);
  m.caixa([-0.26, 1.1, 0.718], [0.075, 0.026, 0.008], 0.003);
  m.tinta(T.vazio, 0.3);
  m.caixa([-0.26, 1.098, 0.7135], [0.058, 0.012, 0.002], 0);
  // saídas de ar em pé nas duas pontas, com moldura prata
  for (const l of [1, -1]) {
    const c: P3 = [l * 0.722, 1.142, 0.742];
    m.com(giro(0.05, c, l * -0.22), () => {
      m.tinta(T.consolePrata, 0.85);
      m.caixa([0, 0, 0], [0.086, 0.155, 0.035], 0.012);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.003, -0.0165], [0.062, 0.128, 0.004], 0);
      m.tinta(T.plastico, 0.9);
      for (let i = 0; i < 5; i++) m.caixa([0, -0.046 + i * 0.0245, -0.02], [0.058, 0.005, 0.012], 0, [0.35, 0, 0]);
    });
  }
}

/** Capelinha do quadro: hexágono largo que avança sobre o volante. */
function capelinha(m: Malha) {
  const boca = (kx: number, ky: number, z: number): P3[] =>
    arredondar(([[-0.186, 1.192], [-0.186, 1.262], [-0.124, 1.338], [0.124, 1.338], [0.186, 1.262], [0.186, 1.192]] as const).map(([x, y], i) => [x * kx, 1.2 + (y - 1.2) * ky, i === 0 || i === 5 ? 0 : 0.03]), 0, 3).map(([x, y]) => [X_MOTORISTA + x, y, z]);
  m.tinta(T.painelMedio, 0.85);
  m.grade([boca(1.1, 0.55, 0.96), boca(1.08, 0.9, 0.85), boca(1.05, 1.0, 0.76), boca(1.02, 1.005, 0.705), boca(1.0, 0.99, 0.696), boca(0.955, 0.94, 0.702)], { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.plastico, 0.5);
  m.grade([boca(0.955, 0.94, 0.702), boca(0.86, 0.87, 0.785)], { fora: [0, -1, -0.3], limiar: 60 });
  m.com(plano(QUADRO), () => {
    m.tinta(T.pretoBrilho, 0.6);
    m.caixa([0, -0.004, -0.008], [QUADRO.l + 0.03, QUADRO.a + 0.03, 0.016], 0.002);
  });
  // batente de baixo, entre o quadro e a coluna
  m.tinta(T.painelMedio, 0.5);
  m.caixa([X_MOTORISTA, 1.205, 0.735], [0.36, 0.02, 0.1], 0.006, [0.1, 0, 0]);
}

/** Centro do painel: tela com dois botões, saídas de ar com pisca-alerta, ar e partida. */
function centro(p: Pecas) {
  const m = p.paleta;
  const tela = giro(0.1, [0, 1.25, 0.698]);
  const botao = (x: number, y: number, z: number, r: number) =>
    m.com(new Matrix4().makeRotationY(Math.PI).setPosition(x, y, z), () => {
      m.tinta(T.consolePrata, 0.9);
      m.loft([circulo(r, -0.004, 14), circulo(r * 0.96, 0.008, 14), circulo(r * 0.8, 0.01, 14)], 45);
      m.tinta(T.plastico, 0.9);
      m.tampa(circulo(r * 0.74, 0.0106, 12), [0, 0, 1]);
    });
  m.com(tela, () => {
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, 0, 0.02], [0.27, 0.166, 0.04], 0.007);
    m.tinta(T.consolePrata, 0.8);
    for (let i = 0; i < 8; i++) m.caixa([-0.0945 + i * 0.027, -0.0705, -0.0008], [0.0235, 0.009, 0.003], 0);
    botao(0.119, -0.045, -0.001, 0.0118);
    botao(-0.119, -0.045, -0.001, 0.0118);
  });
  p.placas.com(tela, () => p.placas.retangulo([0, 0.012, -0.0008], 0.212, 0.1193, [0, Math.PI, 0], JANELAS.tela));
  // moldura prata em trapézio com os dois difusores
  m.com(giro(0.12, [0, 1.12, 0.705]), () => {
    m.tinta(T.consolePrata, 0.85);
    m.caixa([0, 0, 0.014], [0.3, 0.062, 0.034], 0.01, undefined, ([x, y, z]) => [x * (1 - 0.1 * (0.5 - y / 0.062)), y, z]);
    difusor(m, [0.076, 0.003, -0.0065], 0.104, 0.04);
    difusor(m, [-0.076, 0.003, -0.0065], 0.104, 0.04);
    m.tinta(T.plastico, 0.9);
    m.caixa([0, 0.003, -0.004], [0.034, 0.04, 0.006], 0.002);
    m.tinta(T.pecaVermelha, 0.9);
    m.grade([[[0, 0.013, -0.0074], [0.0095, -0.004, -0.0074]], [[0, 0.013, -0.0074], [-0.0095, -0.004, -0.0074]]], { fora: [0, 0, -1] });
  });
  const ar = giro(0.16, [0, 1.052, 0.712]);
  m.com(ar, () => {
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, 0, 0.012], [0.232, 0.05, 0.03], 0.005);
  });
  p.placas.com(ar, () => p.placas.retangulo([0, 0, -0.0036], 0.216, 0.034, [0, Math.PI, 0], JANELAS.clima));
  // coluna de baixo com a partida
  m.tinta(T.plastico, 0.7);
  m.caixa([0, 0.965, 0.75], [0.226, 0.13, 0.07], 0.012, [0.2, 0, 0]);
  botao(0.068, 0.99, 0.709, 0.0165);
  botao(-0.068, 0.99, 0.709, 0.0125);
}

/** Console alto entre os bancos: alavanca com coifa, seletor de tração, freio de mão e descansa-braço. */
function consoleCentral(p: Pecas) {
  const m = p.paleta;
  m.tinta(T.painelMedio, 0.55);
  const lados: Par4[] = [[0.76, 0.93, 0.12, 0.55], [0.62, 0.9, 0.122, 0.54], [0.44, 0.872, 0.12, 0.54], [0.1, 0.868, 0.115, 0.54], [-0.36, 0.86, 0.11, 0.54]];
  m.grade(lados.map(([z, y, l, b]): P3[] => [[-l - 0.012, b, z], [-l, y - 0.015, z], [-l + 0.012, y, z], [l - 0.012, y, z], [l, y - 0.015, z], [l + 0.012, b, z]]), { fora: [0, 1, 0], limiar: 40, ao: (_i, j) => [0.2, 0.7, 0.9, 0.9, 0.7, 0.2][j]! });
  m.tampa(([[-0.122, 0.54], [-0.11, 0.86], [0.11, 0.86], [0.122, 0.54]] as const).map(([x, y]): P3 => [x, y, -0.36]), [0, 0, -1]);
  // base da alavanca com aro prata
  const base = giro(-Math.PI / 2 - 0.08, [0.004, 0.884, 0.47]);
  m.com(base, () => {
    const r = (k: number, z: number): P3[] => arredondar([[-0.055, -0.075], [0.055, -0.075], [0.062, 0.03], [0.04, 0.075], [-0.04, 0.075], [-0.062, 0.03]], 0.008, 2).map(([x, y]) => [x * k, y * k, z]);
    m.tinta(T.consolePrata, 0.9);
    m.grade([r(1, -0.012), r(1, 0.004), r(0.93, 0.006), r(0.88, 0.002)], { fechaJ: true, fora: [0, 0, 1], limiar: 35 });
    m.tinta(T.plastico, 0.6);
    m.tampa(r(0.88, 0.002), [0, 0, 1]);
  });
  p.placas.retangulo([0.03, 0.8875, 0.478], 0.036, 0.09, [-Math.PI / 2 + 0.08, 0, Math.PI], JANELAS.marchas);
  // coifa franzida e manopla de couro
  m.tinta(T.tecidoEscuroLado, 0.75);
  const eixo = (y: number): P3 => [-0.006, y, 0.47 - (y - 0.88) * 0.28];
  const anel = (y: number, a: number, b: number, onda = 0): P3[] => faixa(0, 1, 12).slice(0, 12).map((k, i) => { const q = eixo(y); const w = 1 + (i % 2 ? onda : -onda); return [q[0] + a * w * Math.cos(k * 6.2832), y, q[2] + b * w * Math.sin(k * 6.2832)]; });
  m.loft([anel(0.884, 0.04, 0.05), anel(0.91, 0.034, 0.042, 0.06), anel(0.94, 0.025, 0.029, 0.05), anel(0.965, 0.0165, 0.018)], 50, false);
  m.tinta(T.cromado, 0.85);
  m.loft([anel(0.963, 0.0175, 0.019), anel(0.98, 0.0185, 0.0205)], 50, false);
  m.tinta(T.plastico, 0.9);
  m.loft([anel(0.979, 0.019, 0.021), anel(1.0, 0.021, 0.026), anel(1.03, 0.0255, 0.034), anel(1.05, 0.025, 0.033), anel(1.063, 0.017, 0.023), anel(1.066, 0.002, 0.002)], 70);
  // seletor redondo de tração
  const sel: P3 = [-0.03, 0.872, 0.26];
  m.com(giro(-Math.PI / 2, sel), () => {
    m.tinta(T.consolePrata, 0.9);
    m.loft([circulo(0.036, 0, 20), circulo(0.035, 0.012, 20), circulo(0.029, 0.017, 20)], 40);
  });
  p.placas.retangulo([sel[0], sel[1] + 0.0176, sel[2]], 0.04, 0.04, [-Math.PI / 2, 0, Math.PI], JANELAS.seletor);
  // freio de mão, porta-copos e descansa-braço
  m.tinta(T.plastico, 0.6);
  m.tubo([[0.065, 0.872, 0.06], [0.065, 0.905, 0.17], [0.065, 0.925, 0.3]], (i) => [0.013, 0.0135, 0.0165][i]!, 8, { tampa: true });
  m.tinta(T.cromado, 0.7);
  m.tubo([[0.065, 0.925, 0.3], [0.065, 0.9275, 0.315]], 0.0085, 7, { tampa: true });
  m.tinta(T.vazio, 0.15);
  for (const z of [0.09, 0.17]) m.com(giro(-Math.PI / 2, [-0.035, 0.869, z]), () => m.loft([circulo(0.036, -0.003, 14), circulo(0.036, 0.0, 14)], 40));
  m.tinta(T.tecidoEscuro, 0.8);
  m.caixa([0, 0.95, -0.17], [0.2, 0.09, 0.36], 0.025);
}
type Par4 = readonly [number, number, number, number];

function pedais(m: Malha) {
  ([[0.42, 0.7, 0.115, 0.055], [0.275, 0.69, 0.052, 0.15], [0.62, 0.65, 0.07, 0.16]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(T.borracha, 0.4);
    m.caixa([x, y, 0.93], [l, a, 0.014], 0, [0.6, 0, 0]);
    if (i === 2) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.94], [x, 0.95, 0.98]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.3);
  const perfil: P2[] = [[1.1, 1.0], [1.08, 0.82], [1.0, 0.66], [0.85, Y_PISO], [0, Y_PISO], [-0.45, Y_PISO], [-0.52, 0.6], [-1.1, 0.62]];
  const xs = [-0.84, -0.4, -0.13, 0, 0.13, 0.4, 0.84];
  m.grade(perfil.map(([z, y]) => xs.map((x): P3 => [limitar(x, z > 0.95 ? -0.7 : -0.84, z > 0.95 ? 0.7 : 0.84), y, z])), { fora: [0, 1, -0.2], limiar: 60 });
  for (const l of [1, -1]) m.grade(([[0.85, 0.9], [0.78, 1.02], [0.68, 1.1]] as P2[]).map(([x, z]) => [0.5, 0.8, 1.1].map((y): P3 => [x * l, y, z])), { fora: [-l, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const PANO = { lado: T.tecidoEscuroLado, miolo: T.tecidoEscuro, listra: T.tecidoLado };

function bancoDianteiro(m: Malha) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.16), -Math.sin(0.16)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  almofada(m, [a(-0.1, 0.8, 0.44, 0.06, 0), a(-0.06, 0.805, 0.5, 0.13, 0.014), a(0.12, 0.818, 0.53, 0.15, 0.034), a(0.32, 0.836, 0.53, 0.155, 0.03), a(0.42, 0.848, 0.51, 0.135, 0.012), a(0.46, 0.838, 0.46, 0.08, 0)], 0.6, 3, 0.6, PANO, 16);
  const inc = 0.34;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.83, -0.115];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  almofada(m, [e(0, 0.43, 0.06, 0), e(0.04, 0.48, 0.13, 0.016), e(0.2, 0.52, 0.14, 0.048), e(0.4, 0.51, 0.125, 0.04), e(0.53, 0.45, 0.1, 0.012), e(0.59, 0.36, 0.045, 0)], 0.56, 3, 0.65, PANO, 16);
  const c0 = soma(soma(pe, sobe, 0.705), f, 0.012);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, [ap(-0.075, 0.18, 0.03), ap(-0.06, 0.24, 0.08), ap(0.02, 0.265, 0.095), ap(0.07, 0.235, 0.065), ap(0.082, 0.17, 0.025)], 0.5, 1, 0.7, PANO, 14);
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.56), [l, 0, 0]), soma(soma(pe, sobe, 0.66), [l, 0, 0.006])], 0.0055, 5);
  m.tinta(T.plastico, 0.35);
  for (const l of [-0.26, 0.26]) m.caixa([x + l, 0.74, 0.12], [0.03, 0.11, 0.42], 0.012);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.62, 0.15], [0.03, 0.18, 0.5], 0);
}

function bancoTraseiro(m: Malha) {
  const cima: P3 = normalizar([0, 1, -0.14]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  almofada(m, [s(-0.93, 0.85, 1.28, 0.06), s(-0.85, 0.855, 1.36, 0.15), s(-0.66, 0.868, 1.38, 0.165, 0.006), s(-0.5, 0.882, 1.36, 0.15), s(-0.45, 0.872, 1.28, 0.07)], 0.9, 5, 0.5, PANO, 16);
  const inc = 0.3;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.88, -0.86];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, [e(0, 1.28, 0.06), e(0.04, 1.36, 0.13), e(0.3, 1.38, 0.13), e(0.5, 1.32, 0.1), e(0.55, 1.22, 0.04)], 0.9, 5, 0.6, PANO, 16);
  for (const x of [-0.42, 0, 0.42]) {
    const c0 = soma(soma(pe, sobe, 0.62), f, 0.0);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    almofada(m, [ap(-0.06, 0.19, 0.03), ap(-0.045, 0.24, 0.07), ap(0.03, 0.24, 0.075), ap(0.06, 0.18, 0.03)], 0.5, 1, 0.65, PANO, 12);
  }
}

// ------------------------------------------------------------ volante

const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);
/** Capa da coluna e as duas alavancas, que não giram. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 2).map(([x, y]) => [x, y - 0.012, z]);
    m.loft([capa(0.05, 0.1, 0.1), capa(0.058, 0.125, 0.115), capa(0.2, 0.14, 0.13), capa(0.32, 0.14, 0.14)], 50);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.02, 0.075], [l * 0.13, 0.034, 0.07], [l * 0.18, 0.042, 0.062]], (i) => [0.007, 0.0075, 0.0085][i]!, 7, { tampa: true });
      m.tubo([[l * 0.18, 0.042, 0.062], [l * 0.206, 0.046, 0.058]], 0.0112, 8, { tampa: true });
    }
  });
}

/** Aro de couro, miolo redondo grande, dois raios com teclas e o raio de baixo prata vazado. */
export function construirVolante(m: Malha, completo = true) {
  const R = 0.183;
  const [voltas, gomos] = completo ? [36, 8] : [14, 3];
  m.tinta(T.plastico, 0.85);
  m.grade(
    faixa(0, 1, voltas).map((k) => {
      const a = k * 2 * Math.PI;
      return faixa(0, 1, gomos).slice(0, gomos).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = R + 0.0155 * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), 0.018 * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  const n = completo ? 24 : 8;
  m.tinta(T.painelMedio, 0.9);
  m.grade([circulo(0.068, 0.04, n), circulo(0.074, 0.02, n), circulo(0.074, 0.0, n), circulo(0.07, -0.009, n), circulo(0.055, -0.014, n), circulo(0.002, -0.0155, n)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  for (const l of [1, -1]) {
    m.tinta(T.plastico, 0.85);
    m.loft(([[0.06, 0.03, 0.012], [0.12, 0.027, 0.008], [0.176, 0.022, 0.004]] as const).map(([x, h, z]) => retArredondado(0.02, h * 2, 0.008, 2).map(([u, v]): P3 => [l * x, v - 0.002, z + u])), 50);
    if (!completo) continue;
    m.tinta(T.consolePrata, 0.85);
    m.caixa([l * 0.123, 0.028, 0.0], [0.09, 0.005, 0.014], 0.002, [0, l * -0.06, l * -0.05]);
    for (const [i, x] of [0.094, 0.12, 0.146].entries()) {
      m.tinta(i === 1 ? T.painelEscuro : T.painelMedio, 1);
      m.caixa([l * x, 0.008, -0.0035 - i * 0.0018], [0.02, 0.018, 0.006], 0);
      m.caixa([l * x, -0.015, -0.003 - i * 0.0018], [0.02, 0.012, 0.006], 0);
    }
  }
  // raio de baixo: duas pernas claras com a janela escura no meio
  m.tinta(T.consolePrata, 0.9);
  for (const l of [1, -1])
    m.loft(([[-0.06, 0.05, 0.011], [-0.115, 0.041, 0.009], [-0.176, 0.038, 0.004]] as const).map(([y, x, z]) => retArredondado(0.02, 0.018, 0.005, 1).map(([u, v]): P3 => [l * x + u, y, z + v])), 50);
  if (!completo) return;
  m.tinta(T.plastico, 0.4);
  m.caixa([0, -0.12, 0.012], [0.066, 0.105, 0.008], 0.002);
  // insígnia no miolo
  m.tinta(T.cromado, 0.9);
  for (const [y, a, h] of [[0.014, 0.019, 0.007], [0.002, 0.0135, 0.007], [-0.0105, 0.0075, 0.0085]] as const) m.caixa([0, y, -0.0165], [a * 2, h, 0.003], 0.001, [0, 0, 0.05]);
}
