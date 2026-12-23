/** Cabine: quadro fundo de dois mostradores, console em escudo com saídas de ar em asa e couro escuro com costura clara. */
import { Euler, Matrix4 } from 'three';
import { almofada } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { contorno, vaoVigia } from './carroceria';
import { baseVidro, calha, corpo, EIXO_T, lado, noLado, parabrisa, teto, vigia, Y_ARCO, Z_BICO } from './forma';
import { criarPainel, JANELAS, QUADRO } from './mostradores';

export const X_MOTORISTA = 0.375;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.88, 0.36];
export const INCLINACAO_VOLANTE = 0.42;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
/** Plano visto pelo motorista: X para a direita dele, Y para cima e Z para ele. */
const olhar = (rx: number, c: P3, ry = 0) => giro(rx, c, ry).multiply(new Matrix4().makeRotationY(Math.PI));

const GIRO_QUADRO = 0.4;
const C_QUADRO: P3 = [X_MOTORISTA, 0.868, 0.672];
const PLANO_QUADRO = olhar(GIRO_QUADRO, C_QUADRO);
const GIRO_CONSOLE = 0.5;
const C_CONSOLE: P3 = [0, 0.8, 0.605];
const PLANO_CONSOLE = olhar(GIRO_CONSOLE, C_CONSOLE);
const PLANO_TELA = olhar(0.3, [0, 0.948, 0.7]);
export const painelVivo = (): PainelVivo => criarPainel(PLANO_QUADRO);

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m, completo);
    portas(m, completo);
    bancoDianteiro(m);
    if (completo) {
      paredeDosPes(m);
      cinto(m);
    }
  });
  tetoInterno(m, completo);
  painel(m, completo);
  assoalho(m, completo);
  bancoTraseiro(m, completo);
  if (completo) {
    quadro(p);
    telaDoMeio(p);
    escudo(p);
    tunel(p);
    coluna(m);
    pedais(m);
  }
}

// ------------------------------------------------------------ peças pequenas

/** Tecla ou plaquinha de dez triângulos, no plano XY da base corrente. */
function tecla(m: Malha, c: P3, l: number, a: number, h: number, gira = 0) {
  const [k, s] = [Math.cos(gira), Math.sin(gira)];
  const anel = (f: number, z: number): P3[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => {
    const [x, y] = [(i * l * f) / 2, (j * a * f) / 2];
    return [c[0] + x * k - y * s, c[1] + x * s + y * k, c[2] + z];
  });
  m.grade([anel(1, 0), anel(0.93, h)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
  m.quad(...([0, 1, 2, 3].map((i) => m.vert(anel(0.93, h)[i]!, [0, 0, 1])) as [number, number, number, number]));
}

/** Botão redondo com aro. */
function botao(m: Malha, c: P3, r: number, h: number, aro: number, meio: number, n = 14) {
  const a = (k: number, z: number): P3[] => circulo(r * k, z, n).map(([x, y, q]) => [c[0] + x, c[1] + y, c[2] + q]);
  m.tinta(aro, 0.95);
  m.grade([a(1, 0), a(0.97, h), a(0.78, h * 1.05)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
  m.tinta(meio, 0.9);
  m.tampa(a(0.78, h * 1.02), [0, 0, 1]);
}

/** Saída de ar num polígono qualquer: moldura prateada, fundo escuro e aletas deitadas. */
function saida(m: Malha, poligono: readonly (readonly [number, number, number])[], aletas: number, larga = 0.0075) {
  const p = arredondar(poligono, 0, 3);
  const anel = (d: number, z: number): P3[] => deslocar(p, d).map(([x, y]) => [x, y, z]);
  m.tinta(T.consolePrata, 0.95);
  m.grade([anel(0.001, -0.012), anel(0, 0.0045), anel(-larga * 0.35, 0.0075), anel(-larga, 0.004), anel(-larga - 0.001, -0.004)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
  const dentro = anel(-larga, -0.013);
  m.tinta(T.vazio, 0.15);
  m.tampa(dentro, [0, 0, 1]);
  const ys = dentro.map((q) => q[1]);
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  // corta o polígono na altura de cada aleta
  const corte = (y: number) => {
    const xs: number[] = [];
    dentro.forEach((a, i) => {
      const b = dentro[(i + 1) % dentro.length]!;
      if ((a[1] - y) * (b[1] - y) < 0) xs.push(misturar(a[0], b[0], (y - a[1]) / (b[1] - a[1])));
    });
    return [Math.min(...xs), Math.max(...xs)] as const;
  };
  m.tinta(T.plastico, 0.95);
  for (let i = 0; i < aletas; i++) {
    const y = misturar(y0, y1, (i + 0.5) / aletas);
    const [a, b] = corte(y);
    m.grade([a, b].map((x): P3[] => [[x, y + 0.0045, -0.01], [x, y + 0.0012, 0.0015], [x, y - 0.0016, 0.0012], [x, y - 0.001, -0.01]]), { fora: [0, 0.3, 1], limiar: 40 });
  }
  const c = corte((y0 + y1) / 2);
  m.tinta(T.consolePrata, 0.9);
  tecla(m, [(c[0] + c[1]) / 2, (y0 + y1) / 2 + 0.002, 0.001], 0.007, 0.03, 0.004);
}

// ------------------------------------------------------------ forros

const FORRO = 0.032;
function forros(m: Malha, completo: boolean) {
  const S = linhas(sZ([1.0, 0.8, 0.6, 0.4, 0.2, 0, -0.2, -0.4, -0.6, -0.8, -1.0, -1.2]), [-1.35, -1.5, -1.6].map((z) => lado(z, 0.9)[0]));
  const v = contorno().vidrosLaterais;
  const vaos = [v.frente, v.tras, v.vigia].map((c) => deslocar(c, 0.005));
  const pe = (z: number) => baseVidro.em(Math.max(z, -1.4)) - 0.006;
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(1.1, Z_BICO, completo ? 11 : 6).map((z) => lado(z, pe(z))), lado(-1.6, 1.095), lado(-1.7, 1.1),
    ...faixa(-1.69, 1.12, completo ? 20 : 11).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us: S, vs: completo ? [1.08, 1.17, 1.26, 1.34] : [1.17, 1.3], prof: FORRO, avesso: true, furos: vaos });
  for (const c of vaos) m.beirada(corpo, c, completo ? [[0.0115, 0.0105], [0.007, 0.013], [0, FORRO]] : [[0.008, 0.011], [0, FORRO]], { paraDentro: true, escurecer: false });
  if (!completo) return;
  // caixa de roda traseira forrada
  m.tinta(T.carpete, 0.5);
  const arco = (x: number, r = 0.4) =>
    faixa(-12, 162, 8).map((g): P3 => {
      const [y, z] = [Y_ARCO + r * Math.sin((g * Math.PI) / 180), EIXO_T + r * Math.cos((g * Math.PI) / 180)];
      return [Math.min(x, noLado(z, y)[0] - 0.012), y, z];
    });
  m.grade([arco(1), arco(0.54), arco(0.52, 0.385), arco(0.518, 0.1)], { fora: [-0.3, 1, 0], limiar: 40 });
  // alça no teto
  m.tinta(T.forro, 0.55);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.045), FORRO + d);
  for (const z of [0.02, -0.72]) m.tubo([q(z, 0), q(z - 0.012, 0.026), q(z - 0.15, 0.026), q(z - 0.162, 0)], 0.0075, 5);
}

function portas(m: Malha, completo: boolean) {
  const S = sZ([0.95, 0.75, 0.55, 0.35, 0.15, -0.05, -0.3, -0.5, -0.7, -0.9, -1.05]);
  const VS = [0.45, 0.6, 0.75, 0.87];
  const P = 0.056;
  const alto = (z: number) => baseVidro.em(z) - 0.022;
  const n = completo ? 4 : 1;
  const folha = (pts: P2[], prof: number) => m.painel(corpo, arredondar(pts.map((q) => [...q, 0.006]), 0, completo ? 2 : 1), { us: S, vs: VS, prof, avesso: true, borda: completo ? [[0, 0], [0.004, -0.002], [0.006, -0.012]] : undefined });
  /** Divisa da folha de cima: sobe para trás como o vinco de fora. */
  const cinta = (z: number) => misturar(0.79, 0.86, limitar((0.84 - z) / 2));
  // folha de cima lisa, mais para dentro que a de baixo
  m.tinta(T.painelEscuro, 0.85);
  folha([lado(0.84, cinta(0.84)), ...faixa(0.84, -0.19, n).map((z) => lado(z, alto(z))), lado(-0.19, cinta(-0.19))], P + 0.009);
  folha([lado(-0.24, cinta(-0.24)), ...faixa(-0.24, -1.13, n).map((z) => lado(z, alto(z))), lado(-1.11, cinta(-1.1))], P + 0.009);
  if (!completo) {
    // forro de baixo num pano só, para não se ver o chão pela janela
    m.tinta(T.painelMedio, 0.5);
    m.grade([0.92, 0.3, -0.35, -0.86, -0.95, -1.34].map((z) => [z > -0.9 ? 0.25 : 0.68, baseVidro.em(z) - 0.01].map((y) => fundo(corpo, ...lado(z, y), P + 0.004))), { fora: [-1, 0, 0], limiar: 60 });
    // caixa de roda de trás, em dois planos
    m.grade([[0.24, -0.9], [0.72, -0.98], [0.72, -1.34]].map(([y, z]) => [0.5, 0.88].map((x): P3 => [x, y!, z!])), { fora: [0, 1, 1], limiar: 30 });
  }
  if (completo) {
    m.tinta(T.painelMedio, 0.7);
    folha([lado(0.84, 0.25), lado(0.84, cinta(0.84) + 0.012), lado(-0.19, cinta(-0.19) + 0.012), lado(-0.19, 0.29)], P);
    folha([lado(-0.24, 0.29), lado(-0.24, cinta(-0.24) + 0.012), lado(-1.1, cinta(-1.1) + 0.012), lado(-1.02, 0.68), lado(-0.88, 0.48), lado(-0.76, 0.32)], P);
    // batentes entre as folhas, que senão mostram a chapa
    const batente = (pts: P2[], d = 0.012) => m.painel(corpo, pts, { us: S, vs: VS, prof: P - d, avesso: true });
    m.tinta(T.plastico, 0.6);
    batente([lado(-0.17, 0.2), lado(-0.26, 0.2), lado(-0.26, 0.99), lado(-0.17, 0.98)]);
    batente([lado(-0.7, 0.2), lado(-0.74, 0.3), lado(-0.87, 0.5), lado(-1.01, 0.72), lado(-1.07, 1.05), lado(-1.42, 1.09), lado(-1.42, 0.72), lado(-0.98, 0.3)]);
    batente([lado(0.9, 0.17), lado(-0.95, 0.17), lado(-0.75, 0.32), lado(0.9, 0.27)]);
    batente([lado(0.905, 0.24), lado(0.83, 0.24), lado(0.83, 0.9), lado(1.12, 0.87), lado(1.12, 0.77), lado(0.98, 0.66), lado(0.92, 0.52)], 0.004);
  }
  // peitoril arredondado entre a folha e o vidro
  m.tinta(T.painelEscuro, 0.9);
  const perfil: P2[] = completo ? [[P + 0.009, -0.026], [P + 0.006, 0.005], [P - 0.006, 0.0195], [FORRO - 0.006, 0.0255], [0.0112, 0.0245]] : [[P + 0.009, -0.026], [P, 0.012], [0.0112, 0.0245]];
  m.grade(faixa(1.0, -1.44, completo ? 16 : 8).map((z) => perfil.map(([d, h]) => fundo(corpo, ...lado(z, baseVidro.em(Math.max(z, -1.4)) + h), d))), { fora: [-0.3, 1, 0], limiar: 60 });
  if (!completo) return;
  const preso = (z: number, y: number, fazer: () => void, d = P + 0.004) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  for (const [z, l] of [[0.24, 1], [-0.64, 0.82]] as const) {
    // apoio de braço que nasce estufado e termina no puxador prateado
    preso(z - 0.1, 0.64, () => {
      const secao = (x: number, h: number, e: number, dy: number): P3[] => ([[-0.5, 0], [-0.42, 0.8], [0, 1], [0.38, 0.92], [0.5, 0.5], [0.52, 0]] as P2[]).map(([a, b]) => [x, dy + a * h, b * e]);
      m.tinta(T.painelEscuro, 0.9);
      m.grade([secao(-0.3 * l, 0.09, 0.03, 0.01), secao(-0.24 * l, 0.105, 0.062, 0.004), secao(-0.05 * l, 0.1, 0.066, 0), secao(0.1 * l, 0.075, 0.062, 0.006), secao(0.25 * l, 0.06, 0.05, 0.02), secao(0.33 * l, 0.05, 0.015, 0.034)], { fora: [0, 0, 1], limiar: 60, ao: (_i, j) => [0.4, 0.8, 1, 1, 0.8, 0.6][j]! });
      m.tinta(T.calota, 0.9);
      m.tubo([[-0.06 * l, 0.036, 0.066], [0.08 * l, 0.038, 0.071], [0.2 * l, 0.045, 0.062], [0.3 * l, 0.058, 0.03]], (i) => [0.006, 0.009, 0.009, 0.006][i]!, 6, { tampa: true });
      m.tinta(T.plastico, 0.9);
      for (const k of l === 1 ? [0, 0.035, 0.07] : [0.03]) tecla(m, [0.09 * l + k, 0.052, 0.045], 0.026, 0.018, 0.008);
    });
    // maçaneta prateada na concha
    preso(z + 0.33 * l, 0.775 + 0.02 * (1 - l), () => {
      const concha = (k: number, d: number): P3[] => circulo(1, 0, 16).map(([a, b]) => [a * 0.062 * k, b * 0.032 * k, d]);
      m.tinta(T.plastico, 0.7);
      m.grade([concha(1.08, 0), concha(1, 0.007), concha(0.88, 0.005), concha(0.03, 0.001)], { fechaJ: true, fora: [0, 0, 1], limiar: 50, ao: (i) => [0.8, 1, 0.5, 0.2][i]! });
      m.tinta(T.calota, 1);
      m.caixa([-0.012, 0.002, 0.011], [0.082, 0.021, 0.009], 0.0045, [0, 0.06, 0.05]);
    });
    // bolsa de baixo e alto-falante
    preso(z - 0.1, 0.4, () => {
      m.tinta(T.painelMedio, 0.7);
      m.caixa([0, 0, 0.018], [0.5 * l, 0.12, 0.044], 0.016);
      m.tinta(T.vazio, 0.15);
      tecla(m, [0, 0.052, 0.0405], 0.46 * l, 0.012, 0.0004);
    });
  }
  preso(0.7, 0.42, () => {
    m.tinta(T.plastico, 0.7);
    m.grade([[0.088, 0], [0.086, 0.009], [0.076, 0.011], [0.002, 0.007]].map(([r, z]) => circulo(r!, z!, 18)), { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
  });
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.25, 1.23), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.28, 0.36), 0.078);
  const meio = fundo(corpo, ...lado(-0.255, 0.98), 0.078);
  m.grade([soma(topo, [-0.012, 0, 0]), meio, misturar3(meio, pe, 0.5), pe].map((q) => [soma(q, [-0.003, 0, 0.023]), soma(q, [-0.003, 0, -0.023])]), { fora: [-1, 0, 0] });
  m.tinta(T.consolePrata, 0.8);
  const fivela = misturar3(meio, pe, 0.32);
  m.caixa(soma(fivela, [-0.006, 0, 0]), [0.006, 0.05, 0.05], 0.003);
}

function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(T.forro, 0.8);
  const as = completo ? [-1, -0.95, -0.82, -0.6, -0.3, 0, 0.3, 0.6, 0.82, 0.95, 1] : [-1, -0.8, -0.4, 0, 0.4, 0.8, 1];
  const ws = completo ? [-0.012, 0.06, 0.16, 0.3, 0.45, 0.6, 0.75, 0.88, 0.985] : [-0.012, 0.2, 0.45, 0.7, 0.985];
  // a última coluna de cada lado desce até o forro das colunas
  const beira = (q: P3[]): P3[] => {
    const z = limitar(q[0]![2], -1.6, 1);
    const b = fundo(corpo, ...lado(z, calha.em(z) - 0.03), FORRO - 0.003);
    return [[-b[0], b[1], q[0]![2]], ...q, [b[0], b[1], q[0]![2]]];
  };
  // a última fileira passa por trás da moldura do vidro de trás
  const fim = as.map((a) => fundo(vigia, a * 0.985, 0.965, 0.03));
  m.grade([...ws.map((w) => beira(as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.028)))), beira(fim)], { fora: [0, -1, 0], limiar: 60 });
  // da coluna de trás até a moldura do vidro
  for (const l of [1, -1])
    m.grade(faixa(0.965, 0.0, completo ? 7 : 3).map((v): P3[] => {
      const q = fundo(vigia, 0.985, v, 0.03);
      const b = fundo(corpo, ...lado(q[2], calha.em(Math.max(q[2], -1.72)) - 0.03), FORRO - 0.003);
      return [[l * b[0], b[1], b[2]], [l * q[0], q[1], q[2]]];
    }), { fora: [-l, -1, 0.3], limiar: 60 });
  // molduras do para-brisa e do vidro de trás
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.97, 0.02, 0.04], [0.97, 0.5], [0.97, 0.967, 0.05], [0.5, 0.97], [0.001, 0.97]], 0, completo ? 3 : 1);
  m.beirada(parabrisa, inteiro(pb), completo ? [[0, 0.0065], [0.006, 0.014], [0.022, 0.024], [0.062, 0.026]] : [[0, 0.0065], [0.062, 0.026]], { avesso: true, escurecer: false });
  m.tinta(T.plastico, 0.7);
  m.beirada(vigia, deslocar(vaoVigia(), 0.004), completo ? [[0, 0.0065], [0.006, 0.014], [0.03, 0.026], [0.09, 0.034]] : [[0, 0.0065], [0.09, 0.034]], { avesso: true, escurecer: false });
  if (!completo) return;
  // para-sóis dobrados contra o teto
  m.tinta(T.forro, 0.6);
  for (const x of [-0.33, 0.33]) {
    const f = teto.p(x / 0.6, 0.05);
    m.caixa([x, f[1] - 0.046, f[2] - 0.04], [0.38, 0.016, 0.14], 0.007, [-0.22, 0, x > 0 ? -0.04 : 0.04]);
  }
  // luz de cortesia atrás do espelho
  const c = teto.p(0, 0.1);
  m.tinta(T.forro, 0.5);
  m.caixa([0, c[1] - 0.036, c[2] - 0.02], [0.17, 0.016, 0.1], 0.006, [-0.14, 0, 0]);
  m.tinta(T.brancoFosco, 0.7);
  m.caixa([0, c[1] - 0.0435, c[2] - 0.02], [0.08, 0.006, 0.045], 0.002, [-0.14, 0, 0]);
}

// ------------------------------------------------------------ painel

const MEIO_PAINEL = 0.79;
/** Até onde a malha vai: a ponta entra no forro da porta. */
const PONTA_PAINEL = 0.86;
const MEIO_ESCUDO = 0.2;
/** Perfil a uma distância do centro: tampo largo, testa que cai para o passageiro e vão embaixo. */
function perfilPainel(x: number, completo: boolean): P3[] {
  const f = limitar(Math.abs(x) / MEIO_PAINEL);
  const w = parabrisa.p(f * 0.985, 0.014);
  const canto = 0.05 * f ** 3;
  const y0 = w[1] - 0.012;
  const zb = w[2] - 0.006;
  // o quadro e o console do meio ficam em nichos da testa
  const nicho = (y: number) => {
    if (!completo || y < 0.785) return -1;
    if (Math.abs(x) <= MEIO_ESCUDO - 0.004) return C_CONSOLE[2] + (y - C_CONSOLE[1]) * Math.tan(GIRO_CONSOLE) + 0.045;
    if (x >= MEIO_ESCUDO && Math.abs(x - X_MOTORISTA) <= 0.176) return C_QUADRO[2] + (y - C_QUADRO[1]) * Math.tan(GIRO_QUADRO) + 0.03;
    return -1;
  };
  const estufa = x < -MEIO_ESCUDO ? 1 : 0;
  return (
    [
      [zb, y0], [misturar(zb, 0.95, 0.5), misturar(y0, 0.976, 0.62)], [0.95, 0.976], [0.83, 0.976], [0.74, 0.966], [0.685 - estufa * 0.008, 0.947], [0.645 - estufa * 0.014, 0.915], [0.62 - estufa * 0.016, 0.875], [0.606 - estufa * 0.012, 0.83], [0.6, 0.79],
      [0.607, 0.777], [0.625, 0.77], [0.66, 0.755], [0.672, 0.69], [0.68, 0.6], [0.78, 0.5],
    ] as P2[]
  ).map(([z0, y]): P3 => {
    const z = Math.max(z0, nicho(y));
    const q: P3 = [x, y - (z < 0.7 ? canto * 0.25 : 0), z + (z < 0.7 ? canto : 0)];
    const parede = noLado(Math.min(q[2], 1.15), q[1])[0] - 0.012;
    return [limitar(x, -parede, parede), q[1], q[2]];
  });
}

const SOMBRA_PAINEL = [0.62, 0.72, 0.8, 0.86, 0.9, 0.9, 0.88, 0.82, 0.72, 0.6, 0.4, 0.22, 0.22, 0.25, 0.15, 0.08];
function painel(m: Malha, completo: boolean) {
  const E = MEIO_ESCUDO;
  const xs = completo ? linhas([-PONTA_PAINEL, -0.76, -0.62, -0.46, -0.32, -E - 0.003, -E + 0.004, 0, E - 0.004, E, X_MOTORISTA, X_MOTORISTA + 0.174, X_MOTORISTA + 0.18, 0.65, 0.76, PONTA_PAINEL]) : [-PONTA_PAINEL, -0.5, 0, 0.5, PONTA_PAINEL];
  m.tinta(T.painelEscuro, 0.8);
  m.grade(xs.map((x) => (completo ? perfilPainel(x, true) : perfilPainel(x, false).filter((_, j) => [0, 2, 5, 9, 13].includes(j)))), { fora: [0, 0.5, -1], limiar: 34, ao: completo ? (_i, j) => SOMBRA_PAINEL[j]! : undefined });
  if (!completo) return;
  // porta-luvas e filete prateado que atravessa o lado do passageiro
  m.tinta(T.painelMedio, 0.6);
  m.caixa([-0.46, 0.688, 0.672], [0.46, 0.15, 0.014], 0.006, [-0.06, 0, 0]);
  m.tinta(T.vazio, 0.3);
  m.caixa([-0.46, 0.742, 0.6655], [0.1, 0.016, 0.006], 0.002, [-0.06, 0, 0]);
  // capa dos joelhos e botão dos faróis
  m.tinta(T.painelMedio, 0.6);
  m.caixa([X_MOTORISTA + 0.02, 0.69, 0.655], [0.46, 0.15, 0.03], 0.01, [-0.05, 0, 0]);
  m.com(olhar(0.25, [0.62, 0.795, 0.626], -0.12), () => {
    m.tinta(T.plastico, 0.8);
    tecla(m, [0, 0, 0], 0.085, 0.07, 0.007);
    botao(m, [0, 0.002, 0.007], 0.021, 0.01, T.consolePrata, T.plastico);
  });
  // saídas de ar altas nas pontas
  for (const l of [1, -1])
    m.com(olhar(0.36, [l * 0.694, 0.893, 0.654], l * -0.2), () => {
      const alta = ([[-0.036, 0.052, 0.012], [0.04, 0.046, 0.012], [0.03, -0.052, 0.012], [-0.028, -0.046, 0.012]] as const).map(([x, y, r]) => [x * -l, y, r] as const);
      saida(m, l === 1 ? alta.reverse() : alta, 6);
    });
}

/** Capelinha funda com dois mostradores, cada um no seu tubo de aro prateado. */
function quadro(p: Pecas) {
  const m = p.paleta;
  const forma = arredondar([[-0.142, -0.08, 0.03], [0.142, -0.08, 0.03], [0.17, -0.01, 0.05], [0.152, 0.075, 0.04], [0, 0.082, 0.2], [-0.152, 0.075, 0.04], [-0.17, -0.01, 0.05]], 0, 3);
  const beira = (y: number) => 0.03 + 0.055 * limitar((y + 0.08) / 0.16);
  const volta = (d: number, z: (y: number) => number): P3[] => deslocar(forma, d).map(([x, y]) => [x, y, z(y)]);
  p.placas.com(PLANO_QUADRO, () => p.placas.retangulo([0, 0, 0], QUADRO.l, QUADRO.a, [0, 0, 0], JANELAS.quadro));
  m.com(PLANO_QUADRO, () => {
    m.tinta(T.vazio, 0.5);
    m.tampa(volta(0, () => -0.0012), [0, 0, 1]);
    m.tinta(T.painelEscuro, 1);
    m.grade([volta(-0.001, () => -0.001), volta(0, (y) => beira(y) - 0.006), volta(0.004, beira), volta(0.012, (y) => beira(y) - 0.004), volta(0.018, () => -0.045).map(([x, y, z]): P3 => [x, y + 0.03 * suave(y / 0.07), z])], { fechaJ: true, fora: [0, 0, 1], limiar: 50, ao: (i) => [0.3, 0.75, 1, 1, 0.6][i]! });
    for (const l of [-1, 1]) {
      const anel = (r: number, z: number): P3[] => circulo(QUADRO.raio * r, z, 26).map(([x, y, q]) => [x + l * QUADRO.x, y, q]);
      m.tinta(T.plastico, 0.8);
      m.grade([anel(1.0, 0.0006), anel(1.02, 0.012), anel(1.1, 0.0125), anel(1.12, 0.0005)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
      m.tinta(T.calota, 1);
      m.grade([anel(1.0, 0.0115), anel(1.03, 0.0145), anel(1.065, 0.0125)], { fechaJ: true, fora: [0, 0, 1], limiar: 60 });
      m.tinta(T.plastico, 0.9);
      const pino = (r: number, z: number): P3[] => circulo(r, z, 12).map(([x, y, q]) => [x + l * QUADRO.x, y, q]);
      m.grade([pino(0.0095, 0.001), pino(0.009, 0.011), pino(0.0005, 0.0118)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    }
  });
}

/** Tela alta com viseira no meio do tampo e duas grelhas prateadas inclinadas. */
function telaDoMeio(p: Pecas) {
  const m = p.paleta;
  const X = 0.212;
  const xs = [-1, -0.97, -0.88, -0.7, -0.4, 0, 0.4, 0.7, 0.88, 0.97, 1].map((k) => k * X);
  const h = (x: number) => 0.045 * Math.max(0, 1 - (Math.abs(x) / X) ** 3.2) ** 0.6;
  m.tinta(T.painelEscuro, 0.95);
  m.grade(
    xs.map((x) => {
      const r = 0.035 * (Math.abs(x) / X) ** 2;
      return ([[0.715, 0.55], [0.652, 0.66], [0.644, 0.85], [0.65, 1], [0.69, 1.03], [0.78, 0.8], [0.88, 0]] as P2[]).map(([z, k]): P3 => [x, 0.965 + h(x) * k + (k ? 0 : 0.002), z + r]);
    }),
    { fora: [0, 0.6, -1], limiar: 40, ao: (_i, j) => [0.2, 0.7, 1, 1, 1, 1, 0.9][j]! },
  );
  m.com(PLANO_TELA, () => {
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, 0, -0.006], [0.29, 0.098, 0.012], 0.003);
    m.tinta(T.plastico, 0.9);
    const aro = (d: number, z: number): P3[] => deslocar(retArredondado(0.172, 0.09, 0.006, 2), d).map(([x, y]) => [x, y, z]);
    m.grade([aro(0.004, 0), aro(0.003, 0.005), aro(0, 0.005), aro(-0.001, 0.0005)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    // grelhas dos tweeters
    for (const l of [-1, 1]) {
      const g = ([[0.098, -0.04, 0.004], [0.118, -0.04, 0.004], [0.139, 0.034, 0.004], [0.117, 0.034, 0.004]] as const).map(([x, y, r]) => [x * l, y, r] as const);
      const anel = (d: number, z: number): P3[] => deslocar(arredondar(l === 1 ? g : [...g].reverse(), 0, 2), d).map(([x, y]) => [x, y, z]);
      m.tinta(T.calota, 0.95);
      m.grade([anel(0.0005, 0), anel(0, 0.004), anel(-0.003, 0.004), anel(-0.0035, 0.002)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
      m.tinta(T.ligaSombra, 0.55);
      m.tampa(anel(-0.003, 0.0022), [0, 0, 1]);
    }
  });
  p.placas.com(PLANO_TELA, () => p.placas.retangulo([0, 0, 0.0012], 0.168, 0.086, [0, 0, 0], JANELAS.tela));
}

/** Escudo do meio: saídas de ar em asa, rádio preto com botão grande, ar e porta-treco. */
function escudo(p: Pecas) {
  const m = p.paleta;
  m.com(PLANO_CONSOLE, () => {
    const linhasY: [number, number][] = [[-0.255, 0.102], [-0.2, 0.106], [-0.14, 0.116], [-0.085, 0.14], [-0.04, 0.168], [0.03, 0.19], [0.085, 0.204], [0.118, 0.208]];
    m.tinta(T.painelMedio, 0.9);
    m.grade(
      linhasY.map(([y, w]): P3[] => {
        const d = -0.06 + Math.min(0, y + 0.02) * 0.62;
        return [[-w - 0.014, y, d], [-w - 0.004, y, -0.008], [-w, y, 0], [-w * 0.5, y, 0.008], [w * 0.5, y, 0.008], [w, y, 0], [w + 0.004, y, -0.008], [w + 0.014, y, d]];
      }),
      { fora: [0, 0, 1], limiar: 45, ao: (_i, j) => [0.3, 0.8, 1, 1, 1, 1, 0.8, 0.3][j]! },
    );
    // filetes prateados que descem das saídas até o console
    m.tinta(T.consolePrata, 0.95);
    for (const l of [-1, 1])
      m.grade(([[-0.06, 0.152], [-0.1, 0.127], [-0.14, 0.111], [-0.2, 0.101], [-0.255, 0.097]] as P2[]).map(([y, x]) => [[l * (x + 0.006), y, 0.001], [l * (x + 0.004), y, 0.0075], [l * (x - 0.004), y, 0.0095], [l * (x - 0.006), y, 0.002]]), { fora: [0, 0, 1], limiar: 40 });
    for (const l of [-1, 1]) {
      const asa = ([[0.107, 0.066, 0.01], [0.196, 0.09, 0.014], [0.16, -0.052, 0.016], [0.104, -0.036, 0.01]] as const).map(([x, y, r]) => [x * l, y, r] as const);
      m.com(new Matrix4().makeTranslation(0, 0, 0.0075), () => saida(m, l === 1 ? asa : [...asa].reverse(), 7));
    }
    // rádio
    m.tinta(T.pretoBrilho, 0.95);
    m.caixa([0, 0.006, 0.008], [0.198, 0.1, 0.014], 0.004);
    botao(m, [0, -0.006, 0.015], 0.0295, 0.013, T.calota, T.plastico, 22);
    m.tinta(T.calota, 1);
    m.tampa(circulo(0.009, 0.0295, 10).map(([x, y, z]): P3 => [x, y - 0.006, z]), [0, 0, 1]);
    // pisca-alerta e trava, na testa em cima do rádio
    m.tinta(T.pecaVermelha, 0.9);
    tecla(m, [-0.017, 0.083, 0.0075], 0.03, 0.017, 0.005);
    m.tinta(T.plasticoGasto, 0.9);
    tecla(m, [0.017, 0.083, 0.0075], 0.03, 0.017, 0.005);
    // ar
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, -0.098, 0.008], [0.206, 0.05, 0.012], 0.004);
    for (const x of [-0.079, 0.079]) botao(m, [x, -0.098, 0.0135], 0.0175, 0.013, T.calota, T.plastico);
    // fileira de teclas e porta-treco
    m.tinta(T.plastico, 0.95);
    for (const x of [-0.063, -0.021, 0.021, 0.063]) tecla(m, [x, -0.143, 0.006], 0.038, 0.016, 0.005);
    m.tinta(T.vazio, 0.14);
    tecla(m, [0, -0.198, 0.0072], 0.165, 0.066, 0.0008);
  });
  p.placas.com(PLANO_CONSOLE, () => {
    p.placas.retangulo([0, 0.006, 0.0156], 0.19, 0.094, [0, 0, 0], JANELAS.radio);
    p.placas.retangulo([0, -0.098, 0.0146], 0.186, 0.0465, [0, 0, 0], JANELAS.clima);
  });
}

/** Túnel: alavanca do automático, freio de mão em Z, porta-copos e apoio de braço. */
function tunel(p: Pecas) {
  const m = p.paleta;
  const altos: [number, number, number][] = [[0.52, 0.572, 0.098], [0.43, 0.532, 0.1], [0.3, 0.506, 0.102], [0.15, 0.496, 0.1], [0, 0.492, 0.096], [-0.42, 0.49, 0.092]];
  m.tinta(T.painelMedio, 0.75);
  m.grade(altos.map(([z, y, w]): P3[] => [[w + 0.03, 0.24, z], [w + 0.012, y - 0.05, z], [w + 0.002, y - 0.006, z], [w - 0.008, y, z], [-w + 0.008, y, z], [-w - 0.002, y - 0.006, z], [-w - 0.012, y - 0.05, z], [-w - 0.03, 0.24, z]]), { fora: [0, 1, 0], limiar: 40, ao: (_i, j) => [0.25, 0.7, 1, 1, 1, 1, 0.7, 0.25][j]! });
  // moldura prateada do câmbio, régua das marchas, coifa e manopla
  const inc = -Math.PI / 2 + 0.2;
  const prato = new Matrix4().makeRotationX(inc).setPosition(-0.005, 0.514, 0.345).multiply(new Matrix4().makeRotationZ(Math.PI));
  m.com(prato, () => {
    const r = (d: number, z: number): P3[] => deslocar(retArredondado(0.142, 0.196, 0.018, 3), d).map(([x, y]) => [x, y, z]);
    m.tinta(T.consolePrata, 1);
    m.grade([r(0, -0.01), r(0, 0.003), r(-0.003, 0.005), r(-0.012, 0.005), r(-0.013, 0.001)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.pretoBrilho, 0.8);
    m.tampa(r(-0.0125, 0.0015), [0, 0, 1]);
    m.tinta(T.plastico, 0.7);
    const coifa = (l: number, a: number, x: number, y: number, z: number): P3[] => retArredondado(l, a, l * 0.3, 2).map(([u, v]) => [u + x, v + y, z]);
    m.loft([coifa(0.076, 0.13, -0.014, 0, 0.001), coifa(0.062, 0.1, -0.014, 0, 0.018), coifa(0.042, 0.062, -0.014, 0.004, 0.034), coifa(0.026, 0.032, -0.014, 0.008, 0.05)], 35);
  });
  p.placas.com(prato, () => p.placas.retangulo([0.047, 0.01, 0.0024], 0.03, 0.12, [0, 0, 0], [JANELAS.marchas[0], JANELAS.marchas[1], JANELAS.marchas[0] + 0.0586, JANELAS.marchas[3]]));
  const eixo = (y: number): P3 => [0.009, y, 0.35 - (y - 0.55) * 0.22];
  m.tinta(T.cromado, 0.85);
  m.loft([[0.55, 0.009, 0.01], [0.585, 0.0105, 0.012], [0.605, 0.019, 0.022], [0.632, 0.0235, 0.03], [0.652, 0.0215, 0.028], [0.664, 0.011, 0.016]].map(([y, a, b]) => circulo(1, 0, 10).map(([u, v]): P3 => soma(eixo(y!), [u * a!, 0, v * b!]))), 70);
  m.tinta(T.plastico, 0.95);
  m.loft([[0.6, 0.0165, 0.02], [0.628, 0.0225, 0.0285], [0.655, 0.019, 0.025]].map(([y, a, b]) => circulo(1, 0, 10).map(([u, v]): P3 => soma(eixo(y!), [u * a! * 0.86, 0.004, v * b! - 0.0035]))), 70);
  // freio de mão
  m.tinta(T.plastico, 0.8);
  m.tubo([[0.066, 0.47, 0.155], [0.066, 0.545, 0.115], [0.066, 0.572, 0.12], [0.066, 0.6, 0.165], [0.066, 0.648, 0.245]], (i) => [0.017, 0.018, 0.0195, 0.0165, 0.0155][i]!, 9, { tampa: true });
  m.tinta(T.cromado, 0.9);
  m.tubo([[0.066, 0.648, 0.245], [0.066, 0.656, 0.2585]], 0.0125, 9, { tampa: true });
  // porta-copos, botão de partida e apoio de braço
  for (const [x, z] of [[-0.022, 0.035], [-0.022, 0.107]] as const)
    m.com(giro(-Math.PI / 2, [x, 0.4945, z]), () => {
      m.tinta(T.plasticoGasto, 0.9);
      m.grade([circulo(0.041, 0, 16), circulo(0.039, 0.004, 16), circulo(0.0355, 0.002, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
      m.tinta(T.vazio, 0.2);
      m.tampa(circulo(0.0357, 0.0022, 16), [0, 0, 1]);
    });
  m.com(giro(-Math.PI / 2, [-0.055, 0.4985, 0.185]), () => botao(m, [0, 0, 0], 0.0155, 0.006, T.consolePrata, T.plastico));
  m.tinta(T.tecidoEscuroLado, 0.9);
  m.caixa([0, 0.566, -0.215], [0.168, 0.07, 0.34], 0.03);
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.5, -0.215], [0.16, 0.08, 0.325], 0.01);
  // fechos dos cintos
  for (const l of [-1, 1]) {
    m.tinta(T.plastico, 0.7);
    m.caixa([l * 0.128, 0.485, -0.24], [0.022, 0.09, 0.036], 0.006, [0.1, 0, l * -0.12]);
    m.tinta(T.pecaVermelha, 0.9);
    m.caixa([l * 0.1225, 0.5305, -0.236], [0.014, 0.006, 0.028], 0.002, [0.1, 0, l * -0.12]);
  }
}

function pedais(m: Malha) {
  // automático: freio largo e acelerador comprido, mais o apoio do pé esquerdo
  ([[0.415, 0.36, 0.11, 0.055], [0.27, 0.35, 0.052, 0.15], [0.605, 0.33, 0.07, 0.16]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(T.borracha, 0.45);
    m.caixa([x, y, 0.76], [l, a, 0.014], 0.004, [0.62, 0, 0]);
    if (i === 2) return;
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.77], [x, 0.5, 0.82], [x, 0.62, 0.8]], 0.007, 5);
  });
}

function assoalho(m: Malha, completo: boolean) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = completo ? [[0.98, 0.72], [0.96, 0.52], [0.9, 0.38], [0.72, 0.245], [0.5, 0.236], [-0.6, 0.24], [-0.68, 0.33], [-1.15, 0.36], [-1.2, 0.4], [-1.3, 0.42]] : [[0.98, 0.72], [0.72, 0.245], [-0.6, 0.24], [-0.68, 0.33], [-1.25, 0.38]];
  const xs = completo ? [-0.85, -0.17, -0.12, 0.12, 0.17, 0.85] : [-0.85, 0.85];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        const alto = 0.12 * suave((0.17 - Math.abs(x)) / 0.05) * suave((0.95 - z) / 0.15) * suave((z + 0.75) / 0.12);
        // o assoalho para nas caixas de roda
        const meia = z > 0.88 ? 0.6 : z < -0.85 ? 0.53 : 0.83;
        return [limitar(x, -meia, meia), y + alto, z];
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

const COURO = { lado: T.tecidoEscuroLado, miolo: T.tecidoEscuro, listra: T.tecidoEscuro };
/** Vulto da almofada, para o carro parado: quatro seções de oito lados. */
function bloco(m: Malha, secoes: SecaoAlmofada[], ao: number) {
  const n = secoes.length;
  m.tinta(T.tecidoEscuroLado, ao);
  m.loft([...new Set([0, 1, n >> 1, n - 2, n - 1])].map((i) => {
    const s = secoes[i]!;
    return ([[-1, -0.6], [-0.7, -1], [0.7, -1], [1, -0.6], [1, 0.6], [0.7, 1], [-0.7, 1], [-1, 0.6]] as const).map(([x, d]): P3 => soma([s.c[0] + (x * s.l) / 2, s.c[1], s.c[2]], s.frente, (d * s.e) / 2));
  }), 60);
}
/** Almofada de couro com duas costuras claras na divisa entre o miolo e as abas. */
function couro(m: Malha, secoes: SecaoAlmofada[], miolo: number, gomos: number, ao: number, voltas = 18, costuras: number[] = [-1, 1]) {
  if (m.leve) return bloco(m, secoes, ao);
  almofada(m, secoes, miolo, gomos, ao, COURO, voltas);
  m.tinta(T.tecidoListra, 0.95);
  for (const k of costuras)
    m.grade(secoes.slice(1, -1).map((s) => [-0.0024, 0.0024].map((d): P3 => soma([s.c[0] + (k * miolo * s.l) / 2 + d, s.c[1], s.c[2]], s.frente, s.e / 2 + 0.0062))), { fora: secoes[1]!.frente, limiar: 80 });
}

function bancoDianteiro(m: Malha) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.14), -Math.sin(0.14)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  couro(m, [a(-0.35, 0.43, 0.42, 0.05, 0), a(-0.31, 0.435, 0.48, 0.12, 0.014), a(-0.12, 0.445, 0.515, 0.145, 0.034), a(0.07, 0.463, 0.515, 0.15, 0.032), a(0.17, 0.474, 0.49, 0.13, 0.012), a(0.205, 0.464, 0.45, 0.07, 0)], 0.6, 3, 0.7);
  const inc = 0.36;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.44, -0.33];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  couro(m, [e(0, 0.42, 0.06, 0), e(0.04, 0.46, 0.13, 0.014), e(0.2, 0.505, 0.14, 0.048), e(0.4, 0.51, 0.125, 0.04), e(0.53, 0.46, 0.105, 0.016), e(0.6, 0.38, 0.085, 0), e(0.625, 0.31, 0.04, 0)], 0.56, 3, 0.75);
  // apoio de cabeça com hastes
  const c0 = soma(soma(pe, sobe, 0.735), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  const cabeca = [ap(-0.085, 0.19, 0.03), ap(-0.07, 0.25, 0.08), ap(0.0, 0.275, 0.1), ap(0.06, 0.255, 0.088), ap(0.088, 0.17, 0.03)];
  if (m.leve) return bloco(m, cabeca, 0.75);
  almofada(m, cabeca, 0.62, 1, 0.75, COURO, 18);
  m.tinta(T.aco, 0.8);
  for (const l of [-0.06, 0.06]) m.tubo([soma(soma(pe, sobe, 0.58), [l, 0, 0]), soma(soma(pe, sobe, 0.69), [l, 0, 0.006])], 0.006, 6);
  m.tinta(T.plastico, 0.35);
  for (const l of [-0.25, 0.25]) m.caixa([x + l, 0.39, -0.12], [0.03, 0.09, 0.4], 0.012);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.3, -0.06], [0.03, 0.13, 0.46], 0.008);
}

function bancoTraseiro(m: Malha, completo: boolean) {
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  couro(m, [s(-1.07, 0.45, 1.0, 0.06), s(-0.96, 0.453, 1.04, 0.155), s(-0.87, 0.458, 1.25, 0.165), s(-0.75, 0.466, 1.3, 0.17, 0.008), s(-0.64, 0.472, 1.28, 0.15), s(-0.6, 0.46, 1.22, 0.08)], 0.86, completo ? 5 : 1, 0.6, 20, [-0.62, -0.2, 0.2, 0.62]);
  const inc = 0.42;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.47, -1.03];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  // estreito embaixo para não entrar na caixa de roda
  couro(m, [e(0, 0.98, 0.06), e(0.04, 1.03, 0.13), e(0.27, 1.06, 0.14), e(0.44, 1.16, 0.12), e(0.54, 1.14, 0.09), e(0.57, 1.08, 0.04)], 0.86, completo ? 5 : 1, 0.7, 20, [-0.62, -0.2, 0.2, 0.62]);
  for (const x of completo ? [-0.36, 0, 0.36] : [-0.36, 0.36]) {
    const c0 = soma(soma(pe, sobe, 0.615), f, 0.01);
    const k = x ? 1 : 0.8;
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h * k)[1], soma(c0, sobe, h)[2]], frente: f, l: l * k, e: g, aba: 0 });
    const cabeca = [ap(-0.06, 0.2, 0.03), ap(-0.045, 0.25, 0.075), ap(0.025, 0.25, 0.08), ap(0.055, 0.19, 0.03)];
    if (m.leve) bloco(m, cabeca, 0.75);
    else almofada(m, cabeca, 0.62, 1, 0.75, COURO);
  }
  // tampão atrás do encosto, até o pé do vidro
  m.tinta(T.carpete, 0.85);
  m.grade([-1.27, -1.42, -1.57, -1.7, -1.83].map((z) => {
    const y = z < -1.6 ? 1.106 : 1.078;
    const x = z > -1.72 ? fundo(corpo, ...lado(z, y), 0.04)[0] : 0.6;
    return [-1, 0, 1].map((k): P3 => [k * x, y, z]);
  }), { fora: [0, 1, 0] });
  m.tinta(T.carpete, 0.35);
  // parede atrás do encosto: estreita entre as caixas de roda, até a chapa acima delas
  m.grade([[0.33, 0], [0.735, 0], [0.75, 1], [0.95, 1], [1.08, 1]].map(([y, k]) => [-1, 1].map((l): P3 => [l * (k ? noLado(-1.32, y!)[0] - 0.03 : 0.56), y!, -1.32])), { fora: [0, 0, 1] });
}

// ------------------------------------------------------------ volante

/** Eixo da coluna em espaço do carro, com Z local entrando nela, igual ao do volante. */
const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Capa da coluna e as duas alavancas. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.55);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 3).map(([x, y]) => [x, y - 0.012, z]);
    m.loft([capa(0.044, 0.09, 0.09), capa(0.05, 0.115, 0.11), capa(0.16, 0.13, 0.115), capa(0.3, 0.135, 0.12)], 50);
    m.tinta(T.plastico, 0.8);
    for (const l of [1, -1]) {
      m.tubo([[l * 0.05, 0.012, 0.075], [l * 0.12, 0.024, 0.07], [l * 0.165, 0.032, 0.062]], (i) => [0.007, 0.0075, 0.0085][i]!, 7, { tampa: true });
      m.tubo([[l * 0.165, 0.032, 0.062], [l * 0.196, 0.038, 0.058]], 0.0115, 8, { tampa: true });
    }
  });
}

/** Volante que gira inteiro: almofada em trapézio com filete prata, raios de cima prateados e os de baixo em V. */
export function construirVolante(m: Malha) {
  const R = 0.184;
  const nA = m.leve ? 18 : 30;
  const nB = m.leve ? 4 : 7;
  m.tinta(T.plastico, 0.9);
  m.grade(
    faixa(0, 1, nA).map((k) => {
      const a = k * 2 * Math.PI;
      // pega mais grossa às dez para as duas
      const g = 0.0152 + 0.0022 * Math.max(0, Math.cos(4 * (a - Math.PI * 0.18))) * (Math.sin(a) > -0.2 ? 1 : 0);
      return faixa(0, 1, nB).slice(0, nB).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = R + g * Math.cos(b);
        return [r * Math.cos(a), r * Math.sin(a), g * 1.15 * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  if (m.leve) {
    m.caixa([0, -0.005, 0.01], [0.3, 0.05, 0.02], 0);
    return;
  }
  const almofadaDoMeio = (d: number, z: number): P3[] => deslocar(arredondar([[-0.05, -0.068, 0.022], [0.05, -0.068, 0.022], [0.075, 0.03, 0.026], [0.055, 0.052, 0.022], [-0.055, 0.052, 0.022], [-0.075, 0.03, 0.026]], 0, 3), d).map(([x, y]) => [x, y, z]);
  const n = almofadaDoMeio(0, 0).length;
  m.tinta(T.plastico, 0.95);
  m.grade([almofadaDoMeio(0.004, 0.034), almofadaDoMeio(0.004, 0.0), almofadaDoMeio(0, -0.007), almofadaDoMeio(-0.008, -0.0145), almofadaDoMeio(-0.028, -0.02), Array.from({ length: n }, (): P3 => [0, -0.004, -0.0215])], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  m.tinta(T.consolePrata, 1);
  m.grade([almofadaDoMeio(0.0085, 0.004), almofadaDoMeio(0.0075, -0.0045), almofadaDoMeio(0.002, -0.0062), almofadaDoMeio(0.001, -0.002)], { fechaJ: true, fora: [0, 0, -1], limiar: 40 });
  for (const l of [1, -1]) {
    // raio de cima, prateado, com o comando redondo
    const secao = (x: number, y: number, h: number, z: number, e: number): P3[] => retArredondado(2 * e, h, e * 0.8, 1).map(([u, v]) => [l * x, y + v, z + u]);
    m.tinta(T.consolePrata, 0.95);
    m.loft([secao(0.062, 0.006, 0.06, 0.004, 0.009), secao(0.1, 0.006, 0.05, 0.0, 0.009), secao(0.14, 0.008, 0.036, -0.001, 0.008), secao(0.176, 0.01, 0.044, 0.002, 0.007)], 60);
    m.com(new Matrix4().makeRotationY(Math.PI).setPosition(l * 0.108, 0.007, -0.0085), () => {
      m.tinta(T.plastico, 0.95);
      m.grade([circulo(0.021, -0.002, 14), circulo(0.02, 0.004, 14), circulo(0.011, 0.0048, 14)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
      m.tinta(T.consolePrata, 1);
      m.grade([circulo(0.011, 0.0048, 14), circulo(0.0095, 0.006, 14), circulo(0.0004, 0.006, 14)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    });
    // raio de baixo, escuro
    m.tinta(T.plastico, 0.85);
    m.loft(
      ([[0.055, -1.08, 0.026, 0.01, 0.01], [0.1, -1.12, 0.017, 0.006, 0.0095], [0.145, -1.14, 0.0165, 0.001, 0.009], [0.178, -1.15, 0.026, 0.0, 0.008]] as const).map(([r, ang, meia, z, e]) => {
        const [c, s] = [Math.cos(ang), Math.sin(ang)];
        return retArredondado(2 * e, 2 * meia, e * 0.8, 1).map(([u, v]): P3 => [l * (r * c - v * s), r * s + v * c, z + u]);
      }),
      60,
    );
  }
  // insígnia
  const hex = (k: number, z: number): P3[] => ([[1, 0], [0.62, 1], [-0.62, 1], [-1, 0], [-0.62, -1], [0.62, -1]] as P2[]).map(([x, y]) => [x * 0.024 * k, y * 0.0115 * k + 0.012, z]);
  m.tinta(T.cromado, 0.95);
  m.grade([hex(1, -0.017), hex(1, -0.0235), hex(0.82, -0.0245), hex(0.78, -0.0215)], { fechaJ: true, fora: [0, 0, -1], limiar: 20 });
  for (const l of [1, -1]) m.caixa([l * 0.0036, 0.012, -0.0232], [0.0026, 0.016, 0.002], 0.0006, [0, 0, l * -0.45]);
  // fundo do cubo, visto por trás
  m.tinta(T.plastico, 0.5);
  m.grade([circulo(0.045, 0.046, 14), circulo(0.066, 0.036, 14), circulo(0.066, 0.02, 14)], { fechaJ: true, fora: 'eixo', limiar: 40 });
}

/** Volante assado na malha do carro parado. */
export const volanteParado = (m: Malha) => m.com(EIXO, () => construirVolante(m));
