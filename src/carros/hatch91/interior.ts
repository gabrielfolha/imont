/** Cabine: forros, painel, bancos, console e volante. */
import { Euler, Matrix4 } from 'three';
import { almofada, difusor, preencher } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { JANELA, T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { criarPonteiros } from '../comum/ponteiros';
import { presoNoCorpo, vaoPorta, vaoTraseiro, vaoVidroTras } from './carroceria';
import { CINTURA, corpo, parabrisa, sDeZ, tCalha, tampa, teto, zColunaA, zColunaC } from './forma';

export const X_MOTORISTA = 0.36;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.848, 0.262];
export const INCLINACAO_VOLANTE = 0.42;
const lat = (z: number, t: number): P2 => [sDeZ(z), t];

const QUADRO = { centro: [X_MOTORISTA, 0.844, 0.4475] as P3, largura: 0.318, altura: 0.108, giro: [0.16, Math.PI, 0] as const };

/** Velocímetro até 200 km/h e conta-giros até 7000 rpm, sobre os mostradores do atlas (768 x 256). */
export function painelVivo(): PainelVivo {
  const m = new Matrix4().makeRotationFromEuler(new Euler(...QUADRO.giro)).setPosition(...(QUADRO.centro as [number, number, number]));
  m.multiply(new Matrix4().makeTranslation(0, 0, 0.0014));
  const em = (x: number, y: number): P2 => [(x / 768 - 0.5) * QUADRO.largura, (0.5 - y / 256) * QUADRO.altura];
  const raio = (112 / 256) * QUADRO.altura;
  return criarPonteiros(m, [
    { centro: em(210, 130), raio, ler: (l) => l.velocidade / 200 },
    { centro: em(558, 130), raio, ler: (l) => l.rpm / 7000 },
    { centro: em(384, 186), raio: (52 / 256) * QUADRO.altura, ler: (l) => l.combustivel ?? 0.75 },
  ]);
}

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
  bancoTraseiro(m);
  if (completo) {
    quadroInstrumentos(p);
    consoleCentral(p);
    pedais(m);
  }
}

// ------------------------------------------------------------ forros

function forros(m: Malha, completo: boolean) {
  const S = linhas([1.2, 0.5, 0.35, 0.2, 0.05, -0.1, -0.3, -0.5, -0.7, -0.9, -1.1, -1.3, -1.5].map(sDeZ));
  // colunas e moldura das janelas
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(CINTURA - 0.004, 1.25, 5).map((t) => lat(zColunaA(t) - 0.004, t)),
    ...faixa(0.075, -1.19, 6).map((z) => lat(z, tCalha(z) - 0.004)),
    ...faixa(1.2, CINTURA - 0.004, 5).map((t) => lat(zColunaC(t) + 0.02, t)),
  ];
  m.painel(corpo, alto, { us: S, vs: faixa(0.95, 1.25, 4), prof: 0.036, avesso: true, furos: [vaoPorta, vaoTraseiro] });
  for (const v of [vaoPorta, vaoTraseiro])
    m.beirada(corpo, v, [[0.012, 0.0135], [0.006, 0.018], [0.0015, 0.027], [0, 0.036]], { paraDentro: true, escurecer: false });
  // caixa de roda traseira forrada
  m.tinta(T.carpete, 0.5);
  const arco = (x: number) => faixa(5, 175, 9).map((g): P3 => [x, 0.302 + 0.37 * Math.sin((g * Math.PI) / 180), -1.18 + 0.37 * Math.cos((g * Math.PI) / 180)]);
  m.grade([arco(0.74), arco(0.5), arco(0.48).map((q): P3 => [0.49, q[1] - 0.02, q[2]]), arco(0.48).map((q): P3 => [0.488, 0.25, q[2]])], { fora: [-0.3, 1, 0], limiar: 40 });
  if (!completo) return;
  // alça no teto
  m.tinta(T.painelClaro, 0.6);
  const q = (z: number, d: number) => fundo(corpo, sDeZ(z), tCalha(z) - 0.045, 0.036 + d);
  m.tubo([q(-0.12, 0), q(-0.13, 0.025), q(-0.27, 0.025), q(-0.28, 0)], 0.007, 6);
}

function portas(m: Malha, completo: boolean) {
  const S = linhas([0.7, 0.55, 0.4, 0.25, 0.1, -0.1, -0.3, -0.5, -0.7, -0.9, -1.1, -1.25].map(sDeZ));
  const VS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.845];
  const P = 0.052;
  m.tinta(T.painel, 0.85);
  m.painel(corpo, arredondar([lat(0.6, 0.2), lat(-0.575, 0.2), lat(-0.575, 0.858), lat(0.6, 0.858)].map((q) => [...q, 0.01])), { us: S, vs: VS, prof: P, avesso: true });
  m.painel(corpo, [lat(-0.56, 0.2), lat(-1.655, 0.2), lat(-1.655, 0.862), lat(-0.56, 0.858)], { us: S, vs: VS, prof: P - 0.003, avesso: true });
  m.painel(corpo, [lat(0.83, 0.2), lat(0.585, 0.2), lat(0.585, 0.858), lat(0.83, 0.835)], { us: S, vs: VS, prof: P - 0.003, avesso: true });
  // peitoril arredondado entre o forro e o vidro
  const zs = faixa(0.62, -1.655, 14);
  m.grade(
    zs.map((z) => ([[P, 0.852], [P - 0.001, 0.866], [P - 0.007, 0.8745], [P - 0.018, 0.878], [0.013, 0.878]] as P2[]).map(([d, t]) => fundo(corpo, sDeZ(z), t, d))),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  // faixa de tecido
  m.tinta(T.tecido, 0.85);
  m.painel(corpo, arredondar([lat(0.4, 0.6), lat(-0.5, 0.56), lat(-0.5, 0.8), lat(0.42, 0.8)].map((q) => [...q, 0.03])), { us: S, vs: VS, prof: P + 0.004, avesso: true });
  m.painel(corpo, arredondar([lat(-0.66, 0.6), lat(-1.12, 0.6), lat(-1.12, 0.8), lat(-0.66, 0.8)].map((q) => [...q, 0.03])), { us: S, vs: VS, prof: P + 0.004, avesso: true });
  if (!completo) return;
  // peças coladas no forro: Z local aponta para a cabine
  const preso = (z: number, t: number, fazer: () => void) => m.com(presoNoCorpo(sDeZ(z), t, P + 0.004).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  m.tinta(T.painelClaro, 0.65);
  // braço com puxador, bolsa de mapas, alto-falante, maçaneta e manivela
  preso(-0.1, 0.63, () => m.caixa([0, 0, 0.026], [0.42, 0.045, 0.055], 0.016));
  preso(-0.08, 0.33, () => {
    m.caixa([0, 0, 0.02], [0.52, 0.085, 0.042], 0.012);
    m.tinta(T.vazio, 0.2);
    m.caixa([0, 0.036, 0.02], [0.49, 0.016, 0.026], 0.004);
  });
  preso(0.44, 0.4, () => {
    m.tinta(T.plastico, 0.6);
    m.loft([[0.075, 0], [0.074, 0.008], [0.066, 0.011], [0.05, 0.009]].map(([r, z]) => circulo(r!, z!, 18)), 50);
  });
  preso(0.27, 0.73, () => {
    m.tinta(T.plastico, 0.7);
    m.caixa([0, 0, 0.004], [0.12, 0.055, 0.012], 0.008);
    m.tinta(T.aco, 0.7);
    m.caixa([-0.006, 0.004, 0.014], [0.08, 0.018, 0.008], 0.003);
  });
  preso(0.13, 0.55, () => {
    m.tinta(T.plastico, 0.7);
    m.loft([circulo(0.022, 0, 12), circulo(0.02, 0.012, 12)], 40);
    m.caixa([-0.045, -0.02, 0.018], [0.1, 0.016, 0.009], 0.004, [0, 0, 0.42]);
    m.loft([circulo(0.011, 0.02, 10), circulo(0.012, 0.045, 10), circulo(0.008, 0.05, 10)].map((r) => r.map((q) => soma(q, [-0.085, -0.038, 0]))), 50);
  });
  // pino da trava
  m.tinta(T.plastico, 0.8);
  const pino = fundo(corpo, sDeZ(-0.49), 0.878, 0.03);
  m.tubo([pino, soma(pino, [0, 0.022, 0])], 0.0045, 7, { tampa: true });
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, sDeZ(-0.622), 1.14, 0.045);
  m.caixa(topo, [0.018, 0.05, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, sDeZ(-0.63), 0.36, 0.07);
  const linha = [soma(topo, [-0.012, 0, 0]), misturar3(topo, pe, 0.5), pe];
  m.grade(linha.map((q) => [soma(q, [-0.006, 0, 0.023]), soma(q, [-0.006, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(T.forro, 0.8);
  const as = [-1, -0.95, -0.85, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.85, 0.95, 1];
  const ws = [0.02, 0.06, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 0.99];
  m.grade(ws.map((w) => as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.03))), { fora: [0, -1, 0], limiar: 60 });
  // molduras internas do para-brisa e do vidro traseiro
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.965, 0.03, 0.04], [0.965, 0.5], [0.965, 0.955, 0.05], [0.5, 0.96], [0.001, 0.96]], 0, 4);
  m.beirada(parabrisa, inteiro(pb), [[0, 0.0095], [0.006, 0.017], [0.03, 0.03], [0.075, 0.042], [0.13, 0.034]], { avesso: true, escurecer: false });
  m.beirada(tampa, inteiro(vaoVidroTras.map(([a, v]): P2 => [a * 0.985, v])), [[0, 0.0095], [0.006, 0.018], [0.03, 0.028], [0.1, 0.034], [0.16, 0.03]], { avesso: true, escurecer: false });
  if (!completo) return;
  // para-sóis dobrados contra o teto
  m.tinta(T.forro, 0.6);
  for (const x of [-0.31, 0.31]) {
    const f = teto.p(x / 0.6, 0.08);
    m.caixa([x, f[1] - 0.052, f[2] - 0.03], [0.4, 0.016, 0.135], 0.007, [-0.16, 0, x > 0 ? -0.02 : 0.02]);
  }
  // luz de cortesia
  const c = teto.p(0, 0.45);
  m.tinta(T.brancoFosco, 0.7);
  m.caixa([0, c[1] - 0.035, c[2]], [0.09, 0.014, 0.045], 0.005);
}

// ------------------------------------------------------------ painel

function painel(m: Malha, completo: boolean) {
  const xs = [-0.712, -0.7, -0.6, -0.45, -0.3, -0.14, -0.12, 0, 0.12, 0.186, 0.192, 0.36, 0.528, 0.534, 0.6, 0.7, 0.712];
  const secao = (x: number): P3[] => {
    const f = limitar(Math.abs(x) / 0.715);
    const w = parabrisa.p(f, 0.012);
    const zb = w[2] - 0.012;
    const ponta = Math.abs(x) > 0.705 ? 0.012 : 0;
    // o lado do passageiro recua e forma uma prateleira
    const prat = x < -0.13 ? 1 : 0;
    // vão atrás da aba dos instrumentos
    const vao = x > 0.19 && x < 0.53 ? 0.05 : 0;
    return (
      [
        [zb, w[1] - 0.012], [misturar(zb, 0.48, 0.35), 0.9], [0.5, 0.902], [0.452 + vao, 0.9], [0.432 + vao, 0.89], [0.426 + vao, 0.87],
        [0.434 + prat * 0.012 + vao, 0.8], [0.44 + prat * 0.05 + vao * 0.6, 0.775], [0.44 + prat * 0.05, 0.748], [0.42, 0.742],
        [0.408, 0.732], [0.408, 0.69], [0.42, 0.672], [0.6, 0.63], [0.72, 0.62],
      ] as P2[]
    ).map(([z, y]): P3 => [x, y - ponta, z + ponta]);
  };
  m.tinta(T.painel, 0.6);
  m.grade(xs.map(secao), { fora: [0, 0.5, -1], limiar: 32, ao: (_i, j) => [0.7, 0.7, 0.7, 0.7, 0.65, 0.6, 0.5, 0.3, 0.2, 0.55, 0.5, 0.4, 0.3, 0.15, 0.1][j]! });
  if (!completo) return;
  // tampa do porta-luvas
  m.tinta(T.painelClaro, 0.5);
  m.caixa([-0.41, 0.711, 0.406], [0.46, 0.05, 0.012], 0.005, [0.05, 0, 0]);
  m.tinta(T.plastico, 0.6);
  m.caixa([-0.41, 0.723, 0.399], [0.05, 0.014, 0.008], 0.003);
  for (const x of [-0.625, 0.632]) difusor(m, [x, 0.838, 0.423], 0.075, 0.046);
}

function quadroInstrumentos(p: Pecas) {
  const m = p.paleta;
  const x0 = X_MOTORISTA;
  // aba: arco que nasce no tampo e avança para o motorista
  const arco = (l: number, y0: number, y1: number, z: number, r: number): P3[] =>
    arredondar([[-l / 2, y0], [-l / 2, y1, r], [l / 2, y1, r], [l / 2, y0]], 0, 5).map(([x, y]) => [x0 + x, y, z]);
  m.tinta(T.painel, 0.85);
  m.grade(
    [arco(0.33, 0.8, 0.897, 0.6, 0.03), arco(0.35, 0.79, 0.924, 0.53, 0.035), arco(0.362, 0.782, 0.935, 0.455, 0.035), arco(0.364, 0.776, 0.935, 0.4, 0.035), arco(0.358, 0.779, 0.93, 0.392, 0.032), arco(0.346, 0.785, 0.922, 0.394, 0.028)],
    { fora: [0, 1, 0], limiar: 60 },
  );
  // parede interna da aba, escura
  m.tinta(T.plastico, 0.35);
  m.grade([arco(0.346, 0.785, 0.922, 0.394, 0.028), arco(0.318, 0.788, 0.902, 0.452, 0.02)], { fora: [0, -1, -0.3], limiar: 60 });
  m.caixa([x0, 0.782, 0.422], [0.352, 0.012, 0.066], 0.005, [0.05, 0, 0]);
  // mostradores inclinados para o motorista
  p.placas.retangulo(QUADRO.centro, QUADRO.largura, QUADRO.altura, QUADRO.giro, JANELA.instrumentos);
  // coluna de direção com capa e duas alavancas
  const n: P3 = [0, -Math.sin(INCLINACAO_VOLANTE), Math.cos(INCLINACAO_VOLANTE)];
  const e = EIXO_VOLANTE;
  m.tinta(T.plastico, 0.55);
  const secao = (d: number, l: number, a: number): P3[] => {
    const c = soma(e, n, d);
    return retArredondado(l, a, 0.018, 3).map(([x, y]) => [c[0] + x, c[1] + y * n[2], c[2] - y * n[1]]);
  };
  m.loft([secao(0.022, 0.07, 0.07), secao(0.03, 0.095, 0.09), secao(0.14, 0.105, 0.105), secao(0.24, 0.11, 0.12)], 50);
  for (const l of [1, -1]) {
    const c = soma(e, n, 0.055);
    m.tubo([[c[0] + l * 0.04, c[1] + 0.012, c[2]], [c[0] + l * 0.1, c[1] + 0.02, c[2] - 0.006], [c[0] + l * 0.165, c[1] + 0.03, c[2] - 0.016]], (i) => [0.0055, 0.0055, 0.0075][i]!, 7, { tampa: true });
  }
}

function consoleCentral(p: Pecas) {
  const m = p.paleta;
  m.tinta(T.painel, 0.55);
  // miolo do painel, avançado para o motorista
  m.caixa([0, 0.8, 0.434], [0.232, 0.168, 0.05], 0.012);
  m.caixa([0, 0.57, 0.5], [0.224, 0.32, 0.17], 0.02, [0.12, 0, 0]);
  difusor(m, [0.055, 0.854, 0.408], 0.094, 0.042);
  difusor(m, [-0.055, 0.854, 0.408], 0.094, 0.042);
  p.placas.retangulo([0, 0.8, 0.4085], 0.186, 0.047, [0, Math.PI, 0], JANELA.radio);
  p.placas.retangulo([0, 0.748, 0.4085], 0.186, 0.044, [0, Math.PI, 0], JANELA.clima);
  // cinzeiro
  m.tinta(T.plastico, 0.5);
  m.caixa([0, 0.665, 0.405], [0.15, 0.05, 0.02], 0.006, [0.12, 0, 0]);
  // alavanca de câmbio: coifa sanfonada, haste e bola
  const base0: P3 = [0, 0.352, 0.17];
  m.tinta(T.plastico, 0.4);
  const sanfona = faixa(0, 1, 8).map((k, i) => {
    const l = misturar(0.12, 0.026, k ** 0.7) + (i % 2 ? 0.01 : 0);
    return retArredondado(l, l * 1.15, l * 0.35, 3).map(([x, z]): P3 => [x, base0[1] + k * 0.075, base0[2] + z - k * 0.012]);
  });
  m.loft(sanfona, 50);
  m.tinta(T.aco, 0.6);
  m.tubo([[0, 0.42, 0.158], [0, 0.55, 0.128]], 0.006, 8);
  m.tinta(T.plastico, 0.75);
  const topo: P3 = [0, 0.572, 0.124];
  m.loft(faixa(-1, 1, 8).map((k) => circulo(Math.max(0.004, 0.0235 * Math.sqrt(1 - k * k * 0.98)), 0, 12).map(([a, b]): P3 => [topo[0] + a, topo[1] + k * 0.027, topo[2] + b])), 90);
  // freio de mão
  m.tinta(T.plastico, 0.45);
  m.caixa([0, 0.35, -0.2], [0.07, 0.03, 0.2], 0.01);
  m.tubo([[0, 0.36, -0.28], [0, 0.4, -0.16], [0, 0.438, -0.06]], (i) => [0.01, 0.0115, 0.0135][i]!, 8, { tampa: true });
  m.tinta(T.aco, 0.6);
  m.tubo([[0, 0.438, -0.06], [0, 0.4425, -0.049]], 0.007, 7, { tampa: true });
}

function pedais(m: Malha) {
  [[0.47, 0.07], [0.375, 0.07], [0.272, 0.05]].forEach(([x, l], i) => {
    m.tinta(T.borracha, 0.4);
    m.caixa([x!, 0.37, 0.655], [l!, i === 2 ? 0.12 : 0.055, 0.014], 0.004, [0.7, 0, 0]);
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x!, 0.37, 0.665], [x!, 0.5, 0.71], [x!, 0.64, 0.7]], 0.006, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = [[0.77, 0.66], [0.8, 0.5], [0.78, 0.36], [0.63, 0.228], [0.5, 0.226], [0, 0.226], [-0.6, 0.23], [-0.63, 0.32], [-1.02, 0.34]];
  const xs = [-0.76, -0.4, -0.13, -0.095, 0, 0.095, 0.13, 0.4, 0.76];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        const tunel = 0.125 * suave((0.14 - Math.abs(x)) / 0.05) * suave((0.62 - z) / 0.1) * suave((z + 0.75) / 0.12);
        return [x, y + tunel, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
}

// ------------------------------------------------------------ bancos

const PANO = { lado: T.tecidoLado, miolo: T.tecido, listra: T.tecidoListra };

function bancoDianteiro(m: Malha, completo: boolean) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.1), -Math.sin(0.1)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  almofada(m, [a(-0.4, 0.4, 0.4, 0.05, 0), a(-0.37, 0.405, 0.46, 0.11, 0.012), a(-0.2, 0.41, 0.49, 0.13, 0.024), a(0.0, 0.42, 0.49, 0.135, 0.022), a(0.09, 0.428, 0.48, 0.125, 0.01), a(0.13, 0.42, 0.45, 0.08, 0)], 0.62, 5, 0.6, PANO);
  // encosto reclinado
  const inc = 0.34;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.4, -0.37];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  almofada(m, [e(0, 0.42, 0.06, 0), e(0.04, 0.46, 0.12, 0.012), e(0.2, 0.49, 0.125, 0.03), e(0.4, 0.485, 0.115, 0.028), e(0.55, 0.44, 0.1, 0.012), e(0.61, 0.38, 0.085, 0), e(0.635, 0.32, 0.04, 0)], 0.6, 5, 0.65, PANO);
  // apoio de cabeça com hastes
  const c0 = soma(soma(pe, sobe, 0.755), f, 0.012);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  almofada(m, [ap(-0.075, 0.17, 0.03), ap(-0.06, 0.225, 0.075), ap(0.0, 0.25, 0.09), ap(0.055, 0.235, 0.08), ap(0.075, 0.18, 0.035)], 0.5, 1, 0.7, PANO);
  if (!completo) return;
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.6), [l, 0, 0]), soma(soma(pe, sobe, 0.7), [l, 0, 0.004])], 0.0055, 6);
  // trilhos e base
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.29, -0.12], [0.03, 0.12, 0.46], 0.008);
}

function bancoTraseiro(m: Malha) {
  const cima: P3 = normalizar([0, 1, -0.12]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  almofada(m, [s(-1.06, 0.4, 0.92, 0.06), s(-0.86, 0.408, 0.97, 0.155), s(-0.78, 0.413, 1.17, 0.165), s(-0.75, 0.415, 1.2, 0.17, 0.008), s(-0.64, 0.42, 1.18, 0.15), s(-0.605, 0.41, 1.14, 0.08)], 0.86, 9, 0.5, PANO);
  const inc = 0.42;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.42, -1.03];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  // estreito embaixo para não entrar na caixa de roda
  almofada(m, [e(0, 0.92, 0.06), e(0.04, 0.96, 0.13), e(0.25, 0.99, 0.14), e(0.44, 1.07, 0.12), e(0.5, 1.06, 0.09), e(0.52, 1.01, 0.04)], 0.86, 9, 0.6, PANO);
  // tampão do porta-malas e fundo atrás do encosto
  m.tinta(T.carpete, 0.75);
  m.caixa([0, 0.884, -1.45], [1.44, 0.014, 0.44], 0.005, [-0.03, 0, 0]);
  m.tinta(T.vazio, 0.1);
  m.caixa([0, 0.56, -1.25], [1.46, 0.64, 0.02], 0.005);
  m.caixa([0, 0.7, -1.7], [1.3, 0.4, 0.01], 0.003);
}

// ------------------------------------------------------------ volante

/** Volante no referencial dele: +Z entra na coluna, o motorista está em -Z. */
export function construirVolante(m: Malha) {
  const R = 0.186;
  m.tinta(T.plastico, 0.8);
  m.tubo(circulo(R, 0, 36), 0.0142, 8, { fecha: true });
  // almofada central em barriga com dois raios largos
  m.tinta(T.painel, 0.8);
  const contorno = (k: number): P2[] =>
    arredondar([[-0.178, 0.02], [-0.085, 0.03, 0.03], [-0.06, 0.052, 0.02], [0.06, 0.052, 0.02], [0.085, 0.03, 0.03], [0.178, 0.02], [0.178, -0.012], [0.09, -0.032, 0.03], [0.065, -0.066, 0.025], [-0.065, -0.066, 0.025], [-0.09, -0.032, 0.03], [-0.178, -0.012]], 0, 3).map(
      ([x, y]): P2 => [x * (Math.abs(x) > 0.15 ? 1 : k), y * k],
    );
  const camada = (k: number, z: (x: number) => number): P3[] => contorno(k).map(([x, y]) => [x, y, z(Math.abs(x))]);
  // os raios saem no plano do aro e o centro afunda um pouco
  const zb = (x: number) => 0.03 * suave((0.16 - x) / 0.08);
  m.grade([camada(0.94, (x) => zb(x) + 0.016), camada(1, (x) => zb(x) + 0.01), camada(1, (x) => zb(x) - 0.004), camada(0.95, (x) => zb(x) - 0.01), camada(0.86, (x) => zb(x) - 0.0125)], { fechaJ: true, fora: 'eixo', limiar: 60 });
  preencher(m, camada(0.86, (x) => zb(x) - 0.0125), [0, 0, -1]);
  preencher(m, camada(0.94, (x) => zb(x) + 0.016), [0, 0, 1]);
  // emblema no centro e cubo
  m.tinta(T.calotaEscura, 0.8);
  m.caixa([0, 0.0, 0.0165], [0.034, 0.02, 0.004], 0.0015);
  m.tinta(T.plastico, 0.6);
  m.loft([circulo(0.034, 0.035, 14), circulo(0.036, 0.075, 14)], 50);
}
