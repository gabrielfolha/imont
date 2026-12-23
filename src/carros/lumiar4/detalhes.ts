/** Faróis, grade, lanternas, maçanetas, espelhos, limpadores, antena e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { braco, caixaDeRoda, macio, presoEm } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { choqueD, choqueT, contorno, pontaAerofolio, S_LINHAS, tf } from './carroceria';
import { baseVidro, corpo, deFrente, deTras, EIXO_D, EIXO_T, lado, noLado, normalCorpo, parabrisa, S_FIM, S_TAMPA, teto, Y_ARCO } from './forma';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Ponto afundado `prof` na chapa, achado pela vista de frente. */
const atrasDe = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deFrente(x, y), prof);

export function construirDetalhes(p: Pecas) {
  ambos(p, (l) => {
    farol(p, l);
    grade(p.paleta);
    boca(p);
    lanterna(p, l);
    traseiraBaixa(p.paleta);
    friso(p.paleta);
    macaneta(p, 0.0);
    macaneta(p, -0.935);
    const chapa = (z: number, y: number) => noLado(z, Math.max(y, 0.215))[0];
    caixaDeRoda(p.paleta, { eixo: EIXO_D, y0: Y_ARCO, raio: 0.386, xFora: 0.862, xDentro: 0.46, chapa });
    caixaDeRoda(p.paleta, { eixo: EIXO_T, y0: Y_ARCO, raio: 0.378, xFora: 0.862, xDentro: 0.56, chapa });
  });
  emblema(p.paleta, soma(corpo.p(0, tf(0.7)), normalCorpo(0, tf(0.7)), 0.009), normalizar([0, 0.12, 1]), 0.056);
  emblema(p.paleta, corpo.p(S_FIM, 0.925), normalCorpo(S_FIM, 0.925), 0.033);
  placas(p);
  tampaCombustivel(p);
  limpadores(p.paleta);
  luzAlta(p);
  antena(p.paleta);
  fundoDoCarro(p.paleta);
}

// ------------------------------------------------------------ farol

/** Refletor redondo dentro do farol: aro, concha e lâmpada. */
function refletor(p: Pecas, x: number, y: number, r: number, prof: number) {
  const m = p.paleta;
  const [s, t] = deFrente(x, y);
  const n = normalizar(soma(normalCorpo(s, t), [0.05, 0, 1], 1.3));
  p.farol.com(base(fundo(corpo, s, t, prof), n), () => {
    const aneis = [[1, 0], [0.93, -0.012], [0.78, -0.03], [0.55, -0.044], [0.25, -0.052]].map(([k, z]) => circulo(r * k!, z!, 20));
    p.farol.grade(aneis, { fechaJ: true, fora: 'dentro', limiar: 60, uv: (i, j) => [j / 4, i * 0.5] });
  });
  m.com(base(fundo(corpo, s, t, prof), n), () => {
    m.tinta(T.cromado, 0.95);
    m.grade([circulo(r * 1.14, -0.012, 22), circulo(r * 1.12, 0.001, 22), circulo(r * 1.04, 0.003, 22), circulo(r * 0.985, -0.002, 22)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.aco, 0.8);
    m.loft([circulo(r * 0.24, -0.052, 10), circulo(r * 0.26, -0.022, 10), circulo(r * 0.14, -0.014, 10)], 40);
  });
}

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const { farol: c } = contorno();
  // carcaça: parede preta curta, fundo espelhado e uma régua que separa os dois refletores
  m.tinta(T.plastico, 0.8);
  m.beirada(corpo, c, [[0.001, 0.003], [0.004, 0.004], [0.005, 0.016]], { paraDentro: true, escurecer: false });
  m.tinta(T.liga, 0.9);
  m.beirada(corpo, c, [[0.005, 0.014], [0.012, 0.034], [0.016, 0.06]], { paraDentro: true, escurecer: false });
  p.farol.painel(corpo, deslocar(c, -0.014), { us: S_LINHAS, vs: [tf(0.7), tf(0.75), tf(0.8)], prof: 0.06, uv: (s, t) => [s * 9, t * 9] });
  refletor(p, 0.625, 0.741, 0.046, 0.03);
  refletor(p, 0.506, 0.712, 0.037, 0.028);
  // seta: ponta de fora, atrás da mesma lente
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const ponta = arredondar([deFrente(0.722, 0.7), lado(1.828, 0.703), lado(1.735, 0.778), lado(1.672, 0.826), deFrente(0.706, 0.817)].map((q) => [...q, 0.008]), 0, 3);
  seta.painel(corpo, ponta, { us: S_LINHAS, vs: [], prof: 0.02, uv: uvLente, borda: [[0, 0], [0.002, 0.004], [0.003, 0.03]] });
  m.tinta(T.cromado, 0.8);
  const regua = [[0.565, 0.668], [0.562, 0.712], [0.563, 0.79]] as const;
  m.grade(regua.map(([x, y]) => [[x + 0.008, 0.05], [x + 0.005, 0.016], [x - 0.005, 0.016], [x - 0.008, 0.05]].map(([a, d]) => atrasDe(a!, y, d!))), { fora: [0, 0, 1], limiar: 30 });
  // lente única, rente à chapa
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.1);
  p.vidro.painel(corpo, deslocar(c, -0.0035), { us: S_LINHAS, vs: [0.68, 0.72, 0.76, 0.8].map(tf), prof: 0.0004, borda: [[0, 0], [0.0012, 0.0006], [0.002, 0.004]] });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
}

// ------------------------------------------------------------ grade

/** Barra que acompanha a frente numa altura, com perfil [profundidade, altura]. */
function barra(m: Malha, xs: number[], y: (x: number) => number, perfil: readonly P2[], limiar = 40, ao?: number[]) {
  m.grade(xs.map((x) => perfil.map(([d, h]) => atrasDe(x, y(x) + h, d))), { fora: [0, 0.2, 1], limiar, ao: ao && ((_i, j) => ao[j]!) });
}
const lamina = (salto: number, h: number): P2[] => [[0.034, h * 0.5], [salto + 0.004, h * 0.5], [salto, h * 0.2], [salto, -h * 0.3], [salto + 0.005, -h * 0.5], [0.034, -h * 0.5]];
const SOMBRA_LAMINA = [0.15, 0.7, 1, 0.9, 0.6, 0.15];

function grade(m: Malha) {
  const xs = [0, 0.1, 0.2, 0.3, 0.36, 0.4];
  // caixa escura entre o capô e o para-choque, e a fresta de baixo
  const caixa = (y0: number, y1: number, l: number[], fundoP: number) => {
    m.tinta(T.vazio, 0.12);
    m.grade(l.map((x) => ([[y1 + 0.004, 0.012], [y1 + 0.002, fundoP], [y0 - 0.002, fundoP], [y0 - 0.004, 0.012]] as P2[]).map(([y, d]) => atrasDe(x, y, d))), { fora: [0, 0, 1], limiar: 40 });
  };
  caixa(0.648, 0.752, xs, 0.04);
  caixa(0.557, 0.612, [0, 0.12, 0.24, 0.336], 0.034);
  m.tinta(T.plastico, 0.8);
  for (const y of [0.686, 0.703, 0.72]) barra(m, xs, () => y, lamina(0.012, 0.007), 40, SOMBRA_LAMINA);
  for (const y of [0.575, 0.594]) barra(m, [0, 0.12, 0.24, 0.33], () => y, lamina(0.008, 0.008), 40, SOMBRA_LAMINA);
  // as duas barras cromadas correm da insígnia até os faróis e afinam na ponta
  m.tinta(T.cromado);
  const bx = [0.03, 0.08, 0.16, 0.24, 0.31, 0.365, 0.392, 0.396];
  for (const [y0, sobe] of [[0.7385, 0.006], [0.6625, -0.004]] as const)
    m.grade(
      bx.map((x, i) => {
        const k = [1, 1, 1, 1, 0.95, 0.85, 0.7, 0.25][i]!;
        const y = y0 + sobe * (x / 0.39) ** 2 * 0.5;
        return ([[0.008, 0.0095], [-0.004, 0.0085], [-0.0095, 0.0035], [-0.0095, -0.0035], [-0.004, -0.0085], [0.008, -0.0095]] as P2[]).map(([d, h]) => atrasDe(x, y + h * k, d < 0 ? d * k : d));
      }),
      { fora: [0, 0, 1], limiar: 28 },
    );
  // vão da emenda lateral
  m.tinta(T.plastico, 0.4);
  m.grade([0.0, 0.04].map((d) => [0.65, 0.7, 0.75].map((y) => atrasDe(0.402, y, d + 0.003))), { fora: [-1, 0, 0.3] });
}

/** Insígnia inventada: hexágono vazado com uma faixa em diagonal. */
function emblema(m: Malha, c: P3, n: P3, r: number) {
  const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * Math.sin(q * 2 * Math.PI), k * Math.cos(q * 2 * Math.PI), z]);
  m.com(base(c, n), () => {
    m.tinta(T.pretoBrilho);
    m.loft([hex(r * 0.98, -0.014), hex(r * 0.98, 0.0005), hex(r * 0.9, 0.0015)], 20);
    m.tinta(T.cromado);
    m.grade([hex(r * 1.0, -0.01), hex(r * 1.0, 0.004), hex(r * 0.94, 0.0075), hex(r * 0.8, 0.0075), hex(r * 0.74, 0.0015)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    m.caixa([0, 0, 0.0035], [r * 0.2, r * 1.46, 0.007], 0.0016, [0, 0, -0.52]);
  });
}

// ------------------------------------------------------------ boca do para-choque

function boca(p: Pecas) {
  const m = p.paleta;
  const F = (x: number, y: number, r?: number) => [...deFrente(x, y), r];
  const borda = macio([
    [0, tf(0.488)], F(0.2, 0.488), F(0.41, 0.487, 0.03), F(0.5, 0.45, 0.03), F(0.62, 0.448), F(0.752, 0.446, 0.02), F(0.735, 0.345, 0.03), F(0.6, 0.327), F(0.46, 0.326, 0.02), F(0.37, 0.335, 0.03), F(0.2, 0.335), [0, tf(0.335)],
  ]);
  const centro = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;
  m.tinta(T.plastico, 0.6);
  m.beirada(corpo, borda, [[-0.002, 0.004], [0.002, 0.008], [0.006, 0.05]], { paraDentro: true, parado: centro });
  m.tinta(T.vazio, 0.12);
  m.painel(corpo, deslocar(borda, 0.002, centro), { us: S_LINHAS, vs: [], prof: 0.05 });
  m.tinta(T.plastico, 0.95);
  const fim = (y: number) => (y > 0.45 ? 0.43 : misturar(0.735, 0.748, (y - 0.345) / 0.1));
  for (const y of [0.352, 0.376, 0.4, 0.424, 0.446, 0.469]) {
    const x1 = fim(y) - 0.004;
    barra(m, linhas(faixa(0, 0.36, 3), faixa(0.36, x1, x1 > 0.5 ? 6 : 1)), () => y, lamina(0.012, 0.0095), 40, SOMBRA_LAMINA);
  }
  // farol de neblina
  const [s, t] = deFrente(0.602, 0.386);
  const n = normalizar(soma(normalCorpo(s, t), [0, 0, 1], 1.5));
  const c = fundo(corpo, s, t, 0.014);
  m.com(base(c, n), () => {
    m.tinta(T.plastico);
    m.grade([circulo(0.056, -0.03, 20), circulo(0.055, 0.004, 20), circulo(0.05, 0.007, 20), circulo(0.043, 0.004, 20), circulo(0.041, -0.004, 20)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.cromado, 0.7);
    m.grade([circulo(0.041, -0.004, 18), circulo(0.03, -0.022, 18), circulo(0.01, -0.03, 18)], { fechaJ: true, fora: 'dentro', limiar: 60 });
    m.caixa([0, 0, -0.014], [0.014, 0.014, 0.02], 0.004);
  });
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.14);
  p.vidro.com(base(c, n), () => p.vidro.grade([circulo(0.0415, -0.001, 18), circulo(0.034, 0.003, 18), circulo(0.018, 0.0055, 18), circulo(0.002, 0.006, 18)], { fechaJ: true, fora: [0, 0, 1], limiar: 90 }));
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
}

// ------------------------------------------------------------ traseira

const BORDA_LENTE: P2[] = [[0, 0], [0.0014, 0.0008], [0.0026, 0.0035], [0.0026, 0.014]];

function lanterna(p: Pecas, l: 1 | -1) {
  const { lanterna: c } = contorno();
  const vs = [0.84, 0.866, 0.882, 0.9, 0.94, 0.98, 1.03, 1.09, 1.15, 1.21, 1.27];
  // duas tiras claras atravessam o bloco: ré em cima, seta embaixo
  const tira = (y0: number, y1: number): P2[] => arredondar([deTras(0.612, y0), deTras(0.612, y1), lado(-1.652, y1), lado(-1.668, y0)], 0.004, 2);
  const re = tira(0.8875, 0.9035);
  const seta = tira(0.857, 0.878);
  const todo = [...c.fora, ...c.baixo, ...c.dentro.slice(0, -1), [S_TAMPA, 1.303] as P2];
  const opcoes = { us: S_LINHAS, vs, prof: -0.0015, borda: BORDA_LENTE, uv: uvLente };
  p.freio.painel(corpo, deslocar(todo, -0.0035), { ...opcoes, furos: [re, seta] });
  p.re.painel(corpo, deslocar(re, -0.0008), { ...opcoes, prof: -0.0025 });
  (l === 1 ? p.setaEsquerda : p.setaDireita).painel(corpo, deslocar(seta, -0.0008), { ...opcoes, prof: -0.0025 });
}

function traseiraBaixa(m: Malha) {
  // nicho da placa no para-choque
  const nicho = macio([[S_FIM, 0.598], [...deTras(0.286, 0.598), 0.014], [...deTras(0.274, 0.42), 0.014], [S_FIM, 0.42]]);
  const centro = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;
  m.tinta(T.plastico, 0.7);
  m.beirada(choqueT, nicho, [[-0.002, 0.004], [0.004, 0.02], [0.012, 0.03]], { paraDentro: true, parado: centro, escurecer: false });
  m.painel(corpo, deslocar(nicho, -0.01, centro), { us: [], vs: [0.5, 0.56], prof: 0.022 });
  m.tinta(T.plastico);
  m.caixa([0.1, 0.588, -1.99], [0.075, 0.014, 0.03], 0.004);
  // refletores embaixo, com moldura preta
  const R = (k: number): P2[] => deslocar(arredondar([deTras(0.5, 0.281), deTras(0.5, 0.318), deTras(0.632, 0.318), deTras(0.645, 0.281)], 0.008, 3), k);
  m.tinta(T.plastico);
  m.painel(corpo, R(0.005), { us: S_LINHAS, vs: [], prof: -0.0015, borda: [[0, 0], [0.002, 0.001], [0.003, 0.006]] });
  m.tinta(T.pecaVermelha);
  m.painel(corpo, R(-0.002), { us: S_LINHAS, vs: [], prof: -0.003 });
}

function luzAlta(p: Pecas) {
  const z = pontaAerofolio(0);
  p.freio.grade(
    [-0.11, -0.055, 0, 0.055, 0.11].map((x) => {
      const q = pontaAerofolio(Math.abs(x) / 0.505);
      return [[-0.0085, -0.0012], [-0.012, -0.0022], [-0.0185, 0.002]].map(([dy, dz]): P3 => [x, q[1] + dy!, q[2] + dz!]);
    }),
    { fora: [0, 0, -1], limiar: 80, uv: (i, j) => [i * 1.5, j * 0.3 + z[0]] },
  );
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.004], [0.408, 0.138, 0.007], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  poe([0, 0.264, 2.2235], [0, 0.02, 1]);
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.262, 2.185], [0.36, 0.12, 0.06], 0.008);
  poe(fundo(corpo, S_FIM, 0.507, 0.012), normalCorpo(S_FIM, 0.507));
}

/** Bocal do combustível: só no lado direito. */
function tampaCombustivel(p: Pecas) {
  const [s, t] = lado(-1.385, 0.872);
  const disco = (r: number): P2[] => faixa(0, 1, 28).slice(0, 28).map((k) => [s + r * Math.cos(k * 2 * Math.PI), t + r * Math.sin(k * 2 * Math.PI)]);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, disco(0.0705), [[0, -0.0003], [0.0035, -0.0003]], {});
  });
  p.pintura.tinta(0);
  p.pintura.com(espelho, () => p.pintura.painel(corpo, disco(0.0675), { us: [s - 0.04, s, s + 0.04], vs: [t - 0.04, t, t + 0.04], prof: -0.0011, borda: [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ lateral

/** Faixa de borracha na base das portas. */
function friso(m: Malha) {
  m.tinta(T.plastico);
  const perfil: P2[] = [[-0.002, 0.302], [0.006, 0.305], [0.0085, 0.313], [0.0085, 0.376], [0.006, 0.384], [-0.002, 0.388]];
  const faz = (z0: number, z1: number, inclina: [number, number]) => {
    const zs = [z0, z0 - 0.003, ...faixa(z0 - 0.02, z1 + 0.02, 6), z1 + 0.003, z1];
    m.grade(
      zs.map((z, i) => {
        const k = [0.1, 0.85][Math.min(i, zs.length - 1 - i)] ?? 1;
        const giro = misturar(inclina[0], inclina[1], i / (zs.length - 1));
        return perfil.map(([d, y]) => fundo(corpo, ...lado(z + (y - 0.345) * giro, misturar(0.345, y, misturar(0.95, 1, k))), -d * k));
      }),
      { fora: [1, 0, 0], limiar: 40 },
    );
  };
  faz(0.848, -0.128, [0.06, -0.04]);
  faz(-0.138, -0.83, [-0.04, -0.12]);
}

/** Maçaneta de alça na cor do carro, com a concha dos dedos atrás. */
function macaneta(p: Pecas, z: number) {
  const m = p.pintura;
  const [s, t] = lado(z, 0.838);
  const b = presoEm(corpo, s, t);
  m.com(b, () => {
    // concha: afunda só na sombra, a chapa da porta continua inteira por trás
    m.tinta(0, 0.42);
    const anel = (k: number, d: number): P3[] => faixa(0, 1, 22).slice(0, 22).map((q) => [0.066 * k * Math.cos(q * 2 * Math.PI) + 0.004, 0.034 * k * Math.sin(q * 2 * Math.PI) - 0.002, d]);
    m.grade([anel(1.04, 0.0002), anel(1, 0.0012), anel(0.9, 0.0008), anel(0.02, 0.0006)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.9, 0.4, 0.25][i]! });
    // alça
    m.tinta(0, 1);
    const secao = (x: number, h: number, e: number, d: number): P3[] =>
      retArredondado(1, 1, 0.42, 3).map(([a, c]) => [x, c * h + 0.001, d + a * e]);
    m.loft(
      [secao(-0.112, 0.012, 0.006, 0.003), secao(-0.108, 0.023, 0.014, 0.007), secao(-0.085, 0.027, 0.018, 0.012), secao(-0.03, 0.027, 0.013, 0.021), secao(0.03, 0.027, 0.013, 0.0215), secao(0.075, 0.027, 0.017, 0.014), secao(0.1, 0.025, 0.016, 0.008), secao(0.106, 0.014, 0.008, 0.003)],
      50,
    );
  });
}

// ------------------------------------------------------------ espelhos externos

/** Concha na cor do carro, pé preso na porta. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const c = pose.centro;
  const pinta = p.pintura;
  const m = p.paleta;
  const L = pose.largura + 0.024;
  const A = pose.altura + 0.024;
  // moldura preta em volta do vidro e concha em gota para a frente
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.16 * k, 4).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    m.grade([anel(0.9, -0.012), anel(0.915, 0.0045), anel(0.96, 0.007), anel(1.0, 0.003), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(0.95, -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  pinta.tinta(0);
  pinta.com(espelho, () => {
    const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number): P3[] => {
      const inc = pose.normal[0] * l;
      // a concha acompanha o plano do vidro, que olha um pouco para dentro e para cima
      const nz = Math.abs(pose.normal[2]);
      return retArredondado(L * kl, A * ka, r, 5).map(([a, b]) => [x - a + dx, c[1] + b + dy, c[2] + dz + (b * pose.normal[1] - a * inc) / nz]);
    };
    pinta.loft(
      [secao(0.003, 1.005, 1.005, 0, 0, 0.0605), secao(0.012, 1.03, 1.03, 0, 0, 0.063), secao(0.045, 1.0, 1.0, -0.002, 0.001, 0.0645), secao(0.082, 0.88, 0.87, -0.006, 0.0, 0.058), secao(0.112, 0.68, 0.66, -0.012, -0.003, 0.0445), secao(0.132, 0.42, 0.4, -0.018, -0.006, 0.027), secao(0.1395, 0.16, 0.15, -0.021, -0.0075, 0.01), secao(0.1415, 0.02, 0.02, -0.022, -0.008, 0.001)],
      60,
    );
  });
  // pé: nasce na porta, abaixo da cintura, e sobe para dentro da concha
  m.tinta(T.pretoBrilho);
  m.com(espelho, () => {
    const pe = noLado(0.615, 0.93);
    const topo: P3 = [x - 0.055, c[1] - A * 0.36, c[2] + 0.055];
    m.loft(
      ([[-0.012, 0.125, 0.07], [0.25, 0.11, 0.06], [0.6, 0.08, 0.05], [1, 0.07, 0.05]] as const).map(([k, d, e]) => {
        const q = misturar3(pe, topo, k);
        // de seção em pé, na porta, para seção deitada, na concha
        const g = misturar(0.25, 1.1, Math.max(0, k));
        return retArredondado(d, e, 0.02, 3).map(([a, b]): P3 => [q[0] - b * Math.sin(g), q[1] + b * Math.cos(g) - 0.012 * (1 - k), q[2] + a]);
      }),
      50,
      false,
    );
  });
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.028 * k, 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.86);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.03, v[2] - 0.016], [0, v[1] - 0.005, v[2] - 0.012]], 0.009, 8);
}

// ------------------------------------------------------------ limpadores e antena

function limpadores(m: Malha) {
  const sobre = (mapa: Mapa, a: number, v: number): P3 => soma(mapa.p(a, v), normalDe(mapa, a, v), 0.003);
  for (const [a0, larg] of [[0.9, 0.86], [-0.02, 0.72]] as const) {
    const linha = faixa(0, 1, 6).map((k) => sobre(parabrisa, a0 - larg * k * 0.92, 0.001));
    const ae = a0 - larg;
    const e = parabrisa.p(ae, -0.012);
    braco(m, [e[0], e[1] - 0.004, e[2] + 0.01], linha, normalDe(parabrisa, ae, 0.02));
  }
  const y = (k: number) => misturar(1.052, 1.075, k);
  const linha = faixa(0, 1, 5).map((k): P3 => soma(corpo.p(2 * S_FIM - deTras(misturar(0.02, 0.4, k), y(k))[0], y(k)), normalCorpo(S_FIM, y(k)), 0.003));
  braco(m, corpo.p(S_FIM, 1.02), linha, normalCorpo(S_FIM, 1.02));
}

function antena(m: Malha) {
  const b = teto.p(0, 0.86);
  m.tinta(T.plastico);
  m.com(base(b, [0, 1, -0.12]), () => m.loft([[0.03, -0.004, 0.0], [0.026, 0.004, 0.0], [0.016, 0.016, -0.006], [0.007, 0.026, -0.014]].map(([r, z, d]) => circulo(r!, z!, 12).map(([x, y, q]): P3 => [x * 0.6, y + d!, q])), 60));
  m.tubo([soma(b, [0, 0.018, -0.01]), soma(b, [0, 0.12, -0.15]), soma(b, [0, 0.2, -0.265])], (i) => [0.0042, 0.0034, 0.003][i]!, 6, { tampa: true });
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha) {
  const cx = (c: P3, t: P3, r = 0.01, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.2, -0.02], [1.5, 0.03, 1.8]);
  cx([0, 0.262, -1.4], [1.02, 0.03, 0.72]);
  cx([0, 0.22, 1.46], [0.86, 0.03, 1.2]);
  for (const x of [-0.5, 0.5]) cx([x, 0.182, 0], [0.08, 0.04, 1.6]);
  for (const x of [-0.79, 0.79]) cx([x, 0.205, 0], [0.1, 0.03, 1.72], 0.008);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.2, 1.3], [0.7, 0.06, 0.14]);
  cx([0, 0.215, 1.12], [0.4, 0.1, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.5, 0.225, 1.29], [0.4, 0.028, 0.08], 0.01, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.3, 1.29], [x * 0.64, 0.316, 1.3]], 0.014, 7);
    cx([x * 0.6, 0.26, -1.13], [0.05, 0.06, 0.4], 0.012);
    m.tubo([[x * 0.54, 0.28, -1.32], [x * 0.54, 0.5, -1.32]], 0.028, 8);
  }
  cx([0, 0.265, -1.16], [1.1, 0.07, 0.09], 0.02);
  cx([0.02, 0.215, -0.9], [0.86, 0.1, 0.3], 0.03);
  // escapamento: cano, silencioso atravessado e ponteira curta virada para baixo
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.19, 1.05], [-0.14, 0.166, 0.6], [-0.14, 0.166, -0.7], [-0.3, 0.2, -0.96], [-0.34, 0.31, -1.2], [-0.36, 0.26, -1.5]], 0.021, 8);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, Math.PI / 2)).setPosition(-0.2, 0.27, -1.74), () => {
    m.loft([[0.05, -0.22], [0.08, -0.21], [0.085, -0.19], [0.085, 0.19], [0.08, 0.21], [0.05, 0.22]].map(([r, y]) => faixa(0, 1, 14).slice(0, 14).map((k): P3 => [r! * 0.8 * Math.cos(k * 6.2832), y!, r! * Math.sin(k * 6.2832)])), 40);
  });
  m.tubo([[-0.42, 0.262, -1.76], [-0.47, 0.252, -1.86], [-0.478, 0.225, -1.93]], 0.02, 10);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.42, 2.06], [0.84, 0.42, 0.04]);
  for (const x of [-1, 1]) cx([x * 0.58, 0.42, 1.93], [0.42, 0.42, 0.04], 0.01, [0, x * 0.62, 0]);
  cx([0, 0.46, -1.86], [0.96, 0.34, 0.04]);
}

/** Pestana interna usada pela cabine. */
export const alturaCintura = (z: number) => baseVidro.em(z);
export { choqueD, choqueT };
