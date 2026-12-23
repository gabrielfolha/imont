/** Cabine: painel largo com quadro à esquerda, console de moldura prata, portas de lata aparente e bancos de tecido. */
import { Euler, Matrix4 } from 'three';
import { almofada, difusor, preencher } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { Curva } from '../comum/curva';
import { presoEm } from '../comum/lataria';
import { arredondar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { criarPonteiros } from '../comum/ponteiros';
import { vaoD, vaoQ, vaoT, vaoVidroTras } from './carroceria';
import { CINTURA, corpo, lado, noLado, parabrisa, sDeZ, tampa, teto, zColunaA, zColunaC, S_FIM, Z_FIM_TETO } from './forma';
import { BOTOES, CLIMA, QUADRO, TANQUE, VELOCIMETRO, VOLTA_DO_TANQUE } from './mostradores';

export const X_MOTORISTA = 0.335;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.905, 0.295];
export const INCLINACAO_VOLANTE = 0.46;
const lat = (z: number, t: number): P2 => [sDeZ(z), t];

const MOSTRADOR = { centro: [X_MOTORISTA, 0.898, 0.492] as P3, largura: 0.324, altura: 0.108, giro: [0.24, Math.PI, 0] as const };

/** Só o velocímetro anda: no lugar do conta-giros esse carro tem um lembrete do cinto. */
export function painelVivo(): PainelVivo {
  const { centro, largura, altura, giro } = MOSTRADOR;
  const m = new Matrix4().makeRotationFromEuler(new Euler(...giro)).setPosition(...(centro as [number, number, number]));
  m.multiply(new Matrix4().makeTranslation(0, 0, 0.0014));
  const em = ([x, y, r]: readonly [number, number, number]) => ({ centro: [(x / 768 - 0.5) * largura, (0.5 - y / 256) * altura] as P2, raio: (r / 256) * altura });
  return criarPonteiros(m, [
    { ...em(VELOCIMETRO), ler: (l) => l.velocidade / 200 },
    { ...em(TANQUE), ler: (l) => l.combustivel ?? 0.75, angulo: (k) => VOLTA_DO_TANQUE * (2 * limitar(k) - 1) },
  ]);
}

export function construirInterior(p: Pecas, completo: boolean) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m, completo);
    portas(p, completo);
    bancoDianteiro(m, completo);
    if (completo) cinto(m);
  });
  tetoInterno(m, completo);
  painel(m, completo);
  assoalho(m);
  bancoTraseiro(m, completo);
  if (completo) {
    quadroInstrumentos(p);
    consoleCentral(p);
    cambio(m);
    pedais(m);
    tralhas(p);
  }
}

// ------------------------------------------------------------ forros

const T_FORRO = 1.398;

function forros(m: Malha, completo: boolean) {
  const S = linhas((completo ? [1.2, 0.5, 0.35, 0.2, 0.05, -0.1, -0.3, -0.5, -0.7, -0.9, -1.1, -1.3, -1.5] : [0.4, 0, -0.5, -1, -1.4]).map(sDeZ));
  m.tinta(T.forro, 0.8);
  const alto: P2[] = [
    ...faixa(CINTURA - 0.004, T_FORRO, 5).map((t) => lat(zColunaA(t) + 0.008, t)),
    ...faixa(0.2, -1.2, 5).map((z) => lat(z, T_FORRO)),
    ...faixa(T_FORRO - 0.02, CINTURA - 0.004, 5).map((t) => lat(zColunaC(t) + 0.024, t)),
  ];
  m.painel(corpo, alto, { us: S, vs: faixa(1.05, 1.35, 3), prof: 0.034, avesso: true, furos: [vaoD, vaoT, vaoQ] });
  for (const v of completo ? [vaoD, vaoT, vaoQ] : [])
    m.beirada(corpo, v, [[0.012, 0.0135], [0.006, 0.018], [0.0015, 0.027], [0, 0.034]], { paraDentro: true, escurecer: false });
  // sanca entre o forro lateral e o teto
  m.grade((completo ? faixa(0.27, -1.22, 8) : [0.27, -0.5, -1.22]).map((z) => {
    const a = fundo(corpo, sDeZ(z), T_FORRO - 0.004, 0.034);
    const w = (0.29 - z) / (0.29 - Z_FIM_TETO);
    const b = soma(teto.p(0.9, w), normalDe(teto, 0.9, w), -0.0255);
    return [a, misturar3(a, [b[0], a[1], b[2]], 0.35), misturar3(b, [a[0], b[1], a[2]], 0.35), b].map((q): P3 => [q[0], q[1], z]);
  }), { fora: [-1, -1, 0], limiar: 80 });
  // caixa de roda traseira forrada
  m.tinta(T.carpete, 0.5);
  const arco = (x: number, r = 0.366) => faixa(5, 175, completo ? 9 : 5).map((g): P3 => [x, 0.312 + r * Math.sin((g * Math.PI) / 180), -1.1805 + r * Math.cos((g * Math.PI) / 180)]);
  m.grade([arco(0.74), arco(0.49), arco(0.48, 0.35), arco(0.478).map((q): P3 => [0.478, 0.25, q[2]])], { fora: [-0.3, 1, 0], limiar: 40 });
}

const P_PORTA = 0.05;

function portas(p: Pecas, completo: boolean) {
  const m = p.paleta;
  const S = linhas((completo ? [0.7, 0.55, 0.4, 0.25, 0.1, -0.1, -0.3, -0.5, -0.7, -0.9, -1.1, -1.25] : [0.5, 0, -0.5, -1]).map(sDeZ));
  const VS = completo ? [0.38, 0.47, 0.56, 0.65, 0.74, 0.82] : [0.5, 0.7];
  // parte de cima da porta em lata pintada, como sai de fábrica
  const zs = faixa(0.66, -1.62, completo ? 14 : 6);
  const ombro = (completo ? [[P_PORTA - 0.006, 0.83], [P_PORTA - 0.004, 0.9], [P_PORTA - 0.006, 0.94], [P_PORTA - 0.011, 0.957], [P_PORTA - 0.02, 0.9655], [0.013, 0.968]] : [[P_PORTA - 0.006, 0.83], [P_PORTA - 0.006, 0.945], [0.013, 0.968]]) as P2[];
  p.pintura.grade(zs.map((z) => ombro.map(([d, t]) => fundo(corpo, sDeZ(z), t, d))), { fora: [-1, 0.3, 0], limiar: 60, ao: (_i, j) => (j === 0 ? 0.4 : 0.75) });
  // forro da porta em tecido, com a base de plástico
  const forro = (a: number, b: number, za: number) => {
    m.tinta(T.tecido, 0.8);
    m.painel(corpo, arredondar([lat(a, 0.43), lat(b, 0.43), lat(b, 0.846), lat(za, 0.846)].map((q) => [...q, 0.012])), { us: S, vs: VS, prof: P_PORTA + 0.002, avesso: true, borda: [[0, 0], [0.002, 0.003], [0.0025, 0.012]] });
    m.tinta(T.painel, 0.7);
    m.painel(corpo, [lat(a + 0.01, 0.2), lat(b - 0.01, 0.2), lat(b - 0.01, 0.434), lat(a + 0.01, 0.434)], { us: S, vs: [0.32], prof: P_PORTA, avesso: true });
  };
  if (completo) {
    forro(0.6, -0.185, 0.55);
    forro(-0.29, -0.985, -0.29);
  }
  // batente e lateral atrás das portas
  m.tinta(completo ? T.painel : T.tecidoLado, 0.5);
  m.painel(corpo, [lat(0.84, 0.2), lat(-1.655, 0.2), lat(-1.655, 0.84), lat(0.84, 0.84)], { us: S, vs: VS, prof: P_PORTA - 0.004, avesso: true });
  if (!completo) return;

  // peças coladas no forro: Z local aponta para a cabine
  const preso = (z: number, y: number, fazer: () => void) => m.com(presoEm(corpo, ...lado(z, y), P_PORTA + 0.004).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  for (const [dz, frente] of [[0, true], [-0.74, false]] as const) {
    // concha da maçaneta com o gatilho
    preso(0.33 + dz, 0.79, () => {
      m.tinta(T.plastico, 0.75);
      m.caixa([0, 0, 0.003], [0.092, 0.062, 0.01], 0.005);
      m.tinta(T.vazio, 0.15);
      m.caixa([0, 0.005, 0.0075], [0.066, 0.034, 0.003], 0.001);
      m.tinta(T.plastico, 0.9);
      m.caixa([0.012, 0.003, 0.0125], [0.044, 0.024, 0.006], 0.0025);
    });
    // manivela do vidro
    preso(0.2 + dz, 0.665, () => {
      m.tinta(T.plastico, 0.8);
      m.loft([circulo(0.021, 0, 12), circulo(0.019, 0.014, 12)], 40);
      m.caixa([-0.045, 0.034, 0.02], [0.112, 0.017, 0.01], 0.004, [0, 0, -0.64]);
      m.loft([circulo(0.0105, 0.022, 10), circulo(0.0115, 0.044, 10), circulo(0.007, 0.05, 10)].map((r) => r.map((q) => soma(q, [-0.086, 0.064, 0]))), 50);
    });
    // puxador em arco, que também é apoio de braço
    m.tinta(T.plastico, 0.85);
    const q = (z: number, y: number, d: number) => fundo(corpo, ...lado(z, y), P_PORTA + d);
    m.tubo([q(0.09 + dz, 0.655, 0), q(0.07 + dz, 0.652, 0.034), q(-0.04 + dz, 0.632, 0.046), q(-0.13 + dz, 0.618, 0.034), q(-0.145 + dz, 0.615, 0)], (i) => [0.012, 0.0135, 0.0155, 0.0135, 0.012][i]!, 7);
    if (frente) {
      // porta-treco estreito embaixo
      preso(0.12, 0.36, () => {
        m.tinta(T.painelClaro, 0.6);
        m.caixa([0, 0, 0.018], [0.6, 0.1, 0.038], 0.01);
        m.tinta(T.vazio, 0.2);
        m.caixa([0, 0.044, 0.018], [0.57, 0.016, 0.024], 0.004);
      });
    }
    // pino da trava
    m.tinta(T.plastico, 0.8);
    const pino = fundo(corpo, sDeZ((frente ? -0.13 : -0.9)), 0.966, 0.03);
    m.tubo([pino, soma(pino, [0, 0.024, 0])], 0.0045, 6, { tampa: true });
  }
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, sDeZ(-0.245), 1.25, 0.043);
  m.caixa(topo, [0.018, 0.05, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, sDeZ(-0.26), 0.36, 0.066);
  m.grade([soma(topo, [-0.012, 0, 0]), misturar3(topo, pe, 0.5), pe].map((q) => [soma(q, [-0.006, 0, 0.023]), soma(q, [-0.006, 0, -0.023])]), { fora: [-1, 0, 0] });
}

function tetoInterno(m: Malha, completo: boolean) {
  m.tinta(T.forro, 0.8);
  const as = completo ? [-1, -0.9, -0.7, -0.4, 0, 0.4, 0.7, 0.9, 1] : [-1, -0.6, 0, 0.6, 1];
  const ws = completo ? [0.02, 0.08, 0.2, 0.4, 0.6, 0.8, 0.98] : [0.02, 0.5, 0.98];
  m.grade(ws.map((w) => as.map((a) => soma(teto.p(a * 0.98, w), normalDe(teto, a * 0.98 || 1e-3, w), -0.026))), { fora: [0, -1, 0], limiar: 60 });
  // molduras internas do para-brisa e do vidro traseiro
  const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
  const pb = arredondar([[0.001, 0.0], [0.965, 0.03, 0.04], [0.965, 0.5], [0.965, 0.955, 0.05], [0.5, 0.96], [0.001, 0.96]], 0, completo ? 4 : 1);
  m.beirada(parabrisa, inteiro(pb), completo ? [[0, 0.0095], [0.006, 0.017], [0.03, 0.03], [0.075, 0.042], [0.13, 0.034]] : [[0, 0.0095], [0.1, 0.036]], { avesso: true, escurecer: false });
  m.beirada(tampa, inteiro(vaoVidroTras.map(([a, v]): P2 => [a * 0.985, v])), completo ? [[0, 0.0095], [0.006, 0.018], [0.03, 0.028], [0.1, 0.034], [0.16, 0.03]] : [[0, 0.0095], [0.12, 0.032]], { avesso: true, escurecer: false });
  if (!completo) return;
  // para-sóis dobrados contra o teto e a luz de cortesia
  m.tinta(T.forro, 0.6);
  for (const x of [-0.29, 0.29]) {
    const f = teto.p(x / 0.6, 0.08);
    m.caixa([x, f[1] - 0.044, f[2] - 0.03], [0.36, 0.014, 0.125], 0.006, [-0.12, 0, x > 0 ? -0.02 : 0.02]);
  }
  const c = teto.p(0, 0.42);
  m.tinta(T.brancoFosco, 0.7);
  m.caixa([0, c[1] - 0.031, c[2]], [0.09, 0.014, 0.045], 0.005);
}

// ------------------------------------------------------------ painel

/** Largura livre entre as portas em cada altura. */
const cabeAte = (x: number, y: number, z: number) => Math.sign(x) * Math.min(Math.abs(x), noLado(Math.min(z, 0.69), y)[0] - P_PORTA + 0.012);

function painel(m: Malha, completo: boolean) {
  const xs = completo ? [-0.72, -0.66, -0.5, -0.33, -0.16, 0, 0.128, 0.134, 0.33, 0.534, 0.54, 0.62, 0.72] : [-0.72, -0.35, 0, 0.35, 0.72];
  const secao = (x: number): P3[] => {
    const w = parabrisa.p(Math.min(1, Math.abs(x) / 0.66), 0.012);
    const zb = w[2] - 0.012;
    // atrás da aba dos instrumentos o painel recua
    const v = completo && x > 0.13 && x < 0.537 ? 0.09 : 0;
    // do lado do passageiro o rosto de cima é uma almofada mais saltada
    const b = x < -0.13 ? 0.012 : 0;
    return (
      [
        [zb, w[1] - 0.012], [misturar(zb, 0.52, 0.45), 0.966], [0.53, 0.96], [0.474 + v, 0.956], [0.452 + v, 0.947], [0.442 + v - b * 0.6, 0.93], [0.436 + v - b, 0.895], [0.442 + v * 0.7 - b * 0.4, 0.866],
        [0.458 + v * 0.3, 0.859], [0.446, 0.851], [0.436, 0.83], [0.438, 0.775], [0.455, 0.732], [0.49, 0.705], [0.6, 0.68], [0.73, 0.66],
      ] as P2[]
    ).map(([z, y]): P3 => [cabeAte(x, y, z), y, z]);
  };
  m.tinta(T.painel, 0.75);
  m.grade(xs.map(secao), { fora: [0, 0.5, -1], limiar: 34, ao: (_i, j) => [0.7, 0.85, 0.9, 0.9, 0.9, 0.85, 0.75, 0.5, 0.15, 0.55, 0.75, 0.65, 0.5, 0.35, 0.15, 0.1][j]! });
  if (!completo) return;
  // tampa do porta-luvas: rebaixo fino com puxador
  m.tinta(T.vazio, 0.2);
  m.caixa([-0.4, 0.786, 0.4385], [0.43, 0.104, 0.008], 0.003, [0.04, 0, 0]);
  m.tinta(T.painel, 0.85);
  m.caixa([-0.4, 0.786, 0.436], [0.422, 0.096, 0.012], 0.005, [0.04, 0, 0]);
  m.tinta(T.plastico, 0.7);
  m.caixa([-0.4, 0.818, 0.4275], [0.07, 0.018, 0.008], 0.003, [0.04, 0, 0]);
  // tampinha quadrada no tampo, bem no meio
  m.tinta(T.painel, 0.7);
  m.caixa([-0.12, 0.9585, 0.545], [0.05, 0.004, 0.05], 0.0015, [0.05, 0, 0]);
  // saídas de ar da ponta: a pequena desembaça o vidro, a grande fica ao lado do quadro
  difusor(m, [0.602, 0.933, 0.436], 0.07, 0.026, 0.12);
  difusor(m, [0.602, 0.887, 0.43], 0.092, 0.05);
  difusor(m, [-0.6, 0.905, 0.42], 0.092, 0.05);
}

function quadroInstrumentos(p: Pecas) {
  const m = p.paleta;
  const x0 = X_MOTORISTA;
  // aba larga e chata, de cantos moles, que nasce no tampo do painel
  const arco = (l: number, y0: number, y1: number, z: number, r: number): P3[] =>
    arredondar([[-l / 2, y0], [-l / 2, y1, r], [l / 2, y1, r], [l / 2, y0]], 0, 5).map(([x, y]) => [x0 + x, y, z]);
  m.tinta(T.painel, 0.9);
  m.grade(
    [arco(0.36, 0.86, 0.952, 0.66, 0.03), arco(0.39, 0.856, 0.986, 0.57, 0.045), arco(0.406, 0.848, 0.998, 0.49, 0.05), arco(0.41, 0.84, 0.999, 0.428, 0.05), arco(0.405, 0.842, 0.996, 0.419, 0.048), arco(0.393, 0.846, 0.989, 0.42, 0.044)],
    { fora: [0, 1, 0], limiar: 60 },
  );
  // parede interna, escura, afunilando até o vidro dos mostradores
  m.tinta(T.plastico, 0.4);
  m.grade([arco(0.393, 0.846, 0.989, 0.42, 0.044), arco(0.336, 0.843, 0.958, 0.482, 0.03), arco(0.33, 0.843, 0.955, 0.51, 0.026)], { fora: [0, -1, -0.3], limiar: 60 });
  m.caixa([x0, 0.84, 0.462], [0.4, 0.014, 0.09], 0.005, [0.1, 0, 0]);
  m.tinta(T.vazio, 0.2);
  m.caixa([x0, 0.896, 0.522], [0.36, 0.13, 0.006], 0.001, [0.24, 0, 0]);
  p.placas.retangulo(MOSTRADOR.centro, MOSTRADOR.largura, MOSTRADOR.altura, MOSTRADOR.giro, QUADRO);

  // coluna de direção com capa, duas alavancas e a chave pendurada
  const n: P3 = [0, -Math.sin(INCLINACAO_VOLANTE), Math.cos(INCLINACAO_VOLANTE)];
  const e = EIXO_VOLANTE;
  m.tinta(T.plastico, 0.55);
  const secao = (d: number, l: number, a: number): P3[] => {
    const c = soma(e, n, d);
    return retArredondado(l, a, 0.018, 3).map(([x, y]) => [c[0] + x, c[1] + y * n[2], c[2] - y * n[1]]);
  };
  m.loft([secao(0.034, 0.07, 0.07), secao(0.042, 0.095, 0.085), secao(0.13, 0.105, 0.1), secao(0.21, 0.11, 0.11)], 50);
  for (const l of [1, -1]) {
    const c = soma(e, n, 0.062);
    m.tubo([[c[0] + l * 0.04, c[1] + 0.012, c[2]], [c[0] + l * 0.1, c[1] + 0.018, c[2] - 0.006], [c[0] + l * 0.165, c[1] + 0.024, c[2] - 0.014]], (i) => [0.0055, 0.0055, 0.0075][i]!, 7, { tampa: true });
  }
  const c = soma(soma(e, n, 0.09), [-0.062, -0.02, 0]);
  m.tinta(T.aco, 0.8);
  m.caixa(c, [0.03, 0.009, 0.016], 0.003);
  m.tubo([soma(c, [-0.014, -0.002, -0.002]), soma(c, [-0.018, -0.03, -0.004])], 0.0016, 5);
  m.tinta(T.pecaVermelha, 0.8);
  m.caixa(soma(c, [-0.019, -0.05, -0.004]), [0.022, 0.04, 0.006], 0.002, [0, 0.4, 0.1]);
}

/** Console de moldura prata: botões e relógio, dois difusores, comandos do ar e a chapa cega do rádio que não veio. */
function consoleCentral(p: Pecas) {
  const m = p.paleta;
  const n = normalizar([0, 0.17, -1]);
  const b = base([0, 0.758, 0.424], n);
  m.com(b, () => {
    const L = 0.272;
    const A = 0.246;
    const anel = (dl: number, da: number, z: number, r: number): P3[] => retArredondado(L + dl, A + da, r, 4).map(([x, y]) => [x * (1 - 0.1 * (0.5 - y / A)), y, z]);
    m.tinta(T.painel, 0.5);
    m.grade([anel(-0.01, -0.01, -0.09, 0.02), anel(0, 0, -0.012, 0.022)], { fechaJ: true, fora: 'eixo', limiar: 60 });
    m.tinta(T.consolePrata, 0.95);
    m.grade([anel(0, 0, -0.012, 0.022), anel(0, 0, 0.0035, 0.022), anel(-0.006, -0.006, 0.007, 0.02)], { fechaJ: true, fora: 'eixo', limiar: 60 });
    m.tampa(anel(-0.006, -0.006, 0.007, 0.02), [0, 0, 1]);
    // rebaixo escuro dos comandos e chapa do rádio
    m.tinta(T.plastico, 0.6);
    m.caixa([0, -0.031, 0.0075], [0.214, 0.056, 0.004], 0.0015);
    m.tinta(T.painelClaro, 0.6);
    m.caixa([0, -0.088, 0.008], [0.186, 0.05, 0.005], 0.002);
    // botões giratórios do ar
    for (const x of [-0.0703, 0.0703]) {
      m.tinta(T.plastico, 0.9);
      m.loft([circulo(0.0165, 0.009, 14), circulo(0.0155, 0.021, 14), circulo(0.013, 0.0225, 14)].map((r) => r.map((q) => soma(q, [x, -0.031, 0]))), 40);
      m.tinta(T.brancoFosco, 0.8);
      m.caixa([x * 1.06, -0.0245, 0.0232], [0.0022, 0.013, 0.001], 0.0003, [0, 0, x > 0 ? -0.6 : 0.5]);
    }
  });
  p.placas.com(b, () => {
    p.placas.retangulo([0, 0.0975, 0.0078], 0.214, 0.031, [0, 0, 0], BOTOES);
    p.placas.retangulo([0, -0.031, 0.0101], 0.208, 0.052, [0, 0, 0], CLIMA);
  });
  for (const x of [-0.055, 0.055]) {
    const y = 0.041;
    difusor(m, [x, 0.758 + y * 0.986 + 0.0013, 0.424 + y * 0.168 - 0.0105], 0.1, 0.066, 0.17);
  }
  // túnel de carpete embaixo do console
  m.tinta(T.carpete, 0.5);
  m.caixa([0, 0.52, 0.56], [0.21, 0.3, 0.14], 0.02, [-0.28, 0, 0]);
}

function cambio(m: Malha) {
  // coifa quadrada em degraus, haste e bola
  const pe: P3 = [0, 0.366, 0.15];
  m.tinta(T.plastico, 0.65);
  m.caixa([pe[0], pe[1] - 0.004, pe[2]], [0.15, 0.014, 0.17], 0.005);
  const degraus: P3[][] = [];
  for (let i = 0; i < 7; i++) {
    const l = misturar(0.128, 0.03, (i / 6) ** 0.85);
    const anel = (k: number, y: number) => retArredondado(l * k, l * 1.14 * k, l * 0.22, 2).map(([x, z]): P3 => [x, pe[1] + y, pe[2] + z - i * 0.0035]);
    degraus.push(anel(1, i * 0.0135 + 0.003), anel(0.97, i * 0.0135 + 0.012));
  }
  m.loft(degraus, 35);
  m.tubo([[0, 0.45, 0.128], [0, 0.5, 0.118], [0, 0.545, 0.108]], (i) => [0.0125, 0.0085, 0.01][i]!, 8);
  m.tinta(T.plastico, 0.95);
  const topo: P3 = [0, 0.566, 0.103];
  m.loft(faixa(-1, 1, 8).map((k) => circulo(Math.max(0.004, 0.026 * Math.sqrt(1 - k * k * 0.98)), 0, 12).map(([a, b]): P3 => [topo[0] + a, topo[1] + k * 0.025, topo[2] + b])), 90);
  // freio de mão entre os bancos
  m.tinta(T.plastico, 0.55);
  m.caixa([0, 0.37, -0.22], [0.066, 0.03, 0.2], 0.01);
  m.tubo([[0, 0.375, -0.3], [0, 0.42, -0.17], [0, 0.462, -0.05]], (i) => [0.01, 0.0115, 0.0145][i]!, 8, { tampa: true });
  m.tinta(T.aco, 0.7);
  m.tubo([[0, 0.462, -0.05], [0, 0.466, -0.039]], 0.0065, 7, { tampa: true });
}

function pedais(m: Malha) {
  [[0.44, 0.066], [0.345, 0.066], [0.25, 0.048]].forEach(([x, l], i) => {
    m.tinta(T.borracha, 0.45);
    m.caixa([x!, 0.4, 0.64], [l!, i === 2 ? 0.12 : 0.052, 0.014], 0.004, [0.7, 0, 0]);
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x!, 0.4, 0.65], [x!, 0.53, 0.7], [x!, 0.68, 0.69]], 0.006, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.32);
  const perfil: P2[] = [[0.775, 0.7], [0.8, 0.52], [0.78, 0.38], [0.62, 0.25], [0.48, 0.247], [0, 0.247], [-0.55, 0.25], [-0.6, 0.34], [-1.02, 0.36]];
  const xs = m.leve ? [-0.705, 0, 0.705] : [-0.705, -0.4, -0.135, -0.1, 0, 0.1, 0.135, 0.4, 0.705];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        const tunel = 0.115 * suave((0.145 - Math.abs(x)) / 0.05) * suave((0.62 - z) / 0.1) * suave((z + 0.7) / 0.12);
        return [x, y + tunel, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
  if (m.leve) return;
  // tapetes de borracha
  for (const x of [-X_MOTORISTA, X_MOTORISTA]) {
    m.tinta(T.borracha, 0.4);
    m.caixa([x, 0.253, 0.33], [0.36, 0.008, 0.44], 0.003);
  }
}

// ------------------------------------------------------------ bancos

const PANO = { lado: T.tecidoEscuroLado, miolo: T.tecido, listra: T.tecidoEscuro };

function bancoDianteiro(m: Malha, completo: boolean) {
  const x = X_MOTORISTA + 0.005;
  const inc0 = 0.13;
  const cima: P3 = [0, Math.cos(inc0), -Math.sin(inc0)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  const assento = [a(-0.42, 0.455, 0.4, 0.05, 0), a(-0.39, 0.46, 0.45, 0.11, 0.01), a(-0.2, 0.468, 0.485, 0.13, 0.018), a(-0.02, 0.482, 0.485, 0.135, 0.018), a(0.075, 0.492, 0.47, 0.125, 0.008), a(0.115, 0.482, 0.44, 0.08, 0)];
  almofada(m, completo ? assento : assento.filter((_, i) => i !== 2), 0.62, completo ? 4 : 1, 0.65, PANO, 16);
  // encosto alto e reto, com o apoio de cabeça separado
  const inc = 0.3;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.46, -0.385];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  const encosto = [e(0, 0.42, 0.06, 0), e(0.04, 0.455, 0.115, 0.01), e(0.22, 0.48, 0.12, 0.024), e(0.42, 0.475, 0.11, 0.022), e(0.57, 0.43, 0.095, 0.01), e(0.625, 0.37, 0.08, 0), e(0.648, 0.31, 0.04, 0)];
  almofada(m, completo ? encosto : encosto.filter((_, i) => i !== 3 && i !== 5), 0.6, completo ? 4 : 1, 0.7, PANO, 16);
  const c0 = soma(soma(pe, sobe, 0.75), f, 0.012);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  const apoio = [ap(-0.06, 0.17, 0.03), ap(-0.047, 0.22, 0.07), ap(0.0, 0.24, 0.082), ap(0.045, 0.225, 0.072), ap(0.06, 0.17, 0.03)];
  if (!completo) {
    m.tinta(T.tecidoEscuroLado, 0.75);
    return m.caixa(c0, [0.23, 0.1, 0.075], 0.024, [-inc, 0, 0]);
  }
  almofada(m, apoio, 0.5, 1, 0.75, PANO, 16);
  m.tinta(T.aco, 0.6);
  for (const l of [-0.055, 0.055]) m.tubo([soma(soma(pe, sobe, 0.62), [l, 0, 0]), soma(soma(pe, sobe, 0.71), [l, 0, 0.004])], 0.0055, 5);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.33, -0.14], [0.03, 0.15, 0.46], 0.008);
}

function bancoTraseiro(m: Malha, completo: boolean) {
  if (!completo) {
    m.tinta(T.tecido, 0.55);
    m.caixa([0, 0.46, -0.82], [0.98, 0.15, 0.44], 0.03, [0.1, 0, 0]);
    m.caixa([0, 0.7, -1.13], [1.0, 0.52, 0.13], 0.03, [-0.4, 0, 0]);
    return tampao(m);
  }
  const cima: P3 = normalizar([0, 1, -0.12]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  const assento = [s(-1.06, 0.445, 0.9, 0.06), s(-0.86, 0.453, 0.93, 0.155), s(-0.79, 0.458, 1.12, 0.165), s(-0.75, 0.46, 1.18, 0.17, 0.008), s(-0.64, 0.465, 1.16, 0.15), s(-0.605, 0.455, 1.12, 0.08)];
  almofada(m, assento, 0.86, 7, 0.55, PANO, 16);
  const inc = 0.4;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.465, -1.03];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  const encosto = [e(0, 0.9, 0.06), e(0.04, 0.93, 0.13), e(0.22, 0.95, 0.14), e(0.42, 1.06, 0.12), e(0.48, 1.05, 0.09), e(0.5, 1.0, 0.04)];
  almofada(m, encosto, 0.86, 7, 0.65, PANO, 16);
  tampao(m);
}

function tampao(m: Malha) {
  // tampão do porta-malas e fundo atrás do encosto
  m.tinta(T.carpete, 0.75);
  const fim = [S_FIM, ...[0.3, 0.5, 0.62].map((q) => S_FIM - q), ...[-1.56, -1.42, -1.26].map(sDeZ)].map((s) => fundo(corpo, s, 0.948, 0.03));
  const borda = [...fim, ...fim.slice(1).map((q): P3 => [-q[0], q[1], q[2]])].sort((a, b) => a[0] - b[0]);
  m.grade([borda, borda.map((q): P3 => [q[0], 0.956, Math.max(q[2], -1.262)]), borda.map((q): P3 => [q[0], 0.948, Math.max(q[2], -1.258)]), borda.map((q): P3 => [q[0], 0.93, Math.max(q[2], -1.262)])], { fora: [0, 1, 0.3], limiar: 40 });
  m.tinta(T.vazio, 0.1);
  m.caixa([0, 0.6, -1.275], [1.4, 0.7, 0.02], 0.005);
}

// ------------------------------------------------------------ tralhas

/** Carro de firma: capacete no tampão e a prancheta da obra no banco do carona. */
function tralhas(p: Pecas) {
  const m = p.paleta;
  const c: P3 = [-0.4, 0.957, -1.41];
  m.tinta(T.brancoFosco, 0.85);
  m.loft([[0.116, 0], [0.118, 0.012], [0.112, 0.05], [0.092, 0.092], [0.055, 0.122], [0.015, 0.133]].map(([r, h]) => circulo(1, 0, 16).map(([a, b]): P3 => [c[0] + a * r! * 0.86, c[1] + h!, c[2] + b * r!])), 70);
  m.caixa([c[0], c[1] + 0.012, c[2] + 0.128], [0.15, 0.007, 0.06], 0.003, [0.18, 0, 0]);
  m.caixa([c[0], c[1] + 0.128, c[2]], [0.03, 0.014, 0.17], 0.006);
  const giro: [number, number, number] = [-0.13, 0.35, 0];
  m.tinta(T.tecidoLado, 0.9);
  m.caixa([-0.33, 0.562, -0.13], [0.2, 0.005, 0.29], 0.002, giro);
  m.tinta(T.brancoFosco, 0.9);
  m.caixa([-0.331, 0.5655, -0.136], [0.176, 0.003, 0.25], 0.001, giro);
  m.tinta(T.aco, 0.9);
  m.caixa([-0.288, 0.582, -0.014], [0.09, 0.008, 0.022], 0.003, giro);
}

// ------------------------------------------------------------ volante

/** Volante no referencial dele: +Z entra na coluna, o motorista está em -Z. Três raios grossos e almofada em triângulo. */
export function construirVolante(m: Malha) {
  const R = 0.1865;
  const leve = m.leve;
  m.tinta(T.plastico, 0.85);
  m.tubo(circulo(R, 0, leve ? 16 : 34), 0.0148, leve ? 4 : 8, { fecha: true });
  // o cubo afunda dois centímetros e meio em relação ao aro
  const zb = (r: number) => 0.024 * suave((0.17 - r) / 0.09);
  const fatia = (a: P2, b: P2, e: number): P3[] => {
    // seção arredondada entre os pontos a e b do contorno, com a face para o motorista
    const c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d: P2 = [(b[0] - a[0]) / c, (b[1] - a[1]) / c];
    return retArredondado(c, e, e * 0.42, leve ? 1 : 3).map(([u, w]): P3 => {
      const [x, y] = [(a[0] + b[0]) / 2 + d[0] * u, (a[1] + b[1]) / 2 + d[1] * u];
      return [x, y, zb(Math.hypot(x, y)) + w];
    });
  };
  const topo = new Curva([[0, 0.05], [0.05, 0.048], [0.09, 0.037], [0.135, 0.022], [0.19, 0.012]]);
  const baixo = new Curva([[0, -0.1], [0.045, -0.092], [0.08, -0.062], [0.12, -0.043], [0.19, -0.036]]);
  const xs = leve ? [-0.182, -0.08, 0, 0.08, 0.182] : [-0.182, -0.15, -0.12, -0.095, -0.075, -0.055, -0.03, 0, 0.03, 0.055, 0.075, 0.095, 0.12, 0.15, 0.182];
  m.tinta(T.plastico, 0.75);
  m.loft(xs.map((x) => fatia([x, baixo.em(Math.abs(x))], [x, topo.em(Math.abs(x))], misturar(0.024, 0.019, Math.abs(x) / 0.18))), 60);
  const meia = new Curva([[0.05, 0.064], [0.085, 0.052], [0.115, 0.04], [0.145, 0.039], [0.17, 0.05], [0.186, 0.066]]);
  m.loft((leve ? [0.06, 0.12, 0.182] : [0.05, 0.075, 0.1, 0.125, 0.145, 0.16, 0.172, 0.182]).map((y) => fatia([-meia.em(y), -y], [meia.em(y), -y], 0.0225)), 60);
  if (leve) return;
  // almofada da buzina: triângulo mole de ponta para baixo, com o emblema no meio
  const contorno = arredondar([[-0.071, 0.026, 0.02], [0, 0.034], [0.071, 0.026, 0.02], [0.05, -0.036, 0.05], [0, -0.09, 0.034], [-0.05, -0.036, 0.05]], 0, 4);
  const camada = (k: number, z: number): P3[] => contorno.map(([x, y]) => [x * k, -0.022 + (y + 0.022) * k, 0.024 + z]);
  m.tinta(T.vazio, 0.3);
  m.grade([camada(1.03, -0.0095), camada(1.0, -0.0105)], { fechaJ: true, fora: [0, 0, -1] });
  m.tinta(T.painel, 0.95);
  m.grade([camada(1, -0.0085), camada(0.985, -0.0135), camada(0.94, -0.0165), camada(0.8, -0.0185)], { fechaJ: true, fora: [0, 0, -1], limiar: 70 });
  preencher(m, camada(0.8, -0.0185), [0, 0, -1]);
  const hex = (r: number, z: number): P3[] => circulo(r, 0, 6).map(([x, y]): P3 => [y, x - 0.022, 0.024 + z]);
  m.tinta(T.cromado, 0.9);
  m.loft([hex(0.0165, -0.0175), hex(0.0165, -0.0215), hex(0.0145, -0.0225)], 20);
  m.tinta(T.plastico, 0.9);
  m.tampa(hex(0.0115, -0.0227), [0, 0, -1]);
  m.tinta(T.cromado, 0.9);
  m.caixa([0, -0.022, 0.0009], [0.0035, 0.024, 0.0014], 0.0004, [0, 0, 0.52]);
  m.tinta(T.plastico, 0.6);
  m.loft([circulo(0.04, 0.03, 14), circulo(0.042, 0.07, 14)], 50);
}
