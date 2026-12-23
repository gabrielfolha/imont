/** Faróis, grade, lanternas, maçanetas, espelhos, escapamentos, limpadores e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { braco, caixaDeRoda, macio, presoEm, risco } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { contorno, Fr, Lr, pontaAerofolio, Rr, S_LINHAS, tf } from './carroceria';
import { corpo, deFrente, deTras, EIXO_D, EIXO_T, lado, noLado, normalCorpo, parabrisa, S_FIM, S_TAMPA, teto, Y_ARCO, yEmendaCapo } from './forma';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Ponto afundado `prof` na chapa, achado pela vista de frente ou de trás. */
const atrasDe = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deFrente(x, y), prof);
const porTras = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deTras(x, y), prof);
/** Arestas no plano do meio: a outra metade continua dali. */
const meioD = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;
const meioT = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;

export function construirDetalhes(p: Pecas) {
  const m = p.paleta;
  ambos(p, (l) => {
    farol(p, l);
    grade(m);
    boca(m);
    tomada(p);
    lanterna(p, l);
    traseiraBaixa(p);
    frisoPortas(m);
    macaneta(p, 0.02, 0.9);
    macaneta(p, -0.92, 0.937);
    const chapa = (z: number, y: number) => noLado(z, Math.max(y, 0.21))[0];
    caixaDeRoda(m, { eixo: EIXO_D, y0: Y_ARCO, raio: 0.4, xFora: 0.91, xDentro: 0.49, chapa });
    caixaDeRoda(m, { eixo: EIXO_T, y0: Y_ARCO, raio: 0.394, xFora: 0.91, xDentro: 0.6, chapa });
  });
  emblema(m, soma(corpo.p(0, tf(0.728)), normalCorpo(0, tf(0.728)), 0.006), normalizar([0, 0.1, 1]), 0.054);
  emblema(m, corpo.p(S_FIM, 0.93), normalCorpo(S_FIM, 0.93), 0.034);
  placas(p);
  limpadores(m);
  luzAlta(p);
  tampaCombustivel(p);
  barbatana(m);
  fundoDoCarro(m);
}

// ------------------------------------------------------------ farol

/** Projetor: aro torneado, moldura escura e a lente em cúpula. */
function projetor(p: Pecas, x: number, y: number, r: number, prof: number) {
  const m = p.paleta;
  const [s, t] = deFrente(x, y);
  const b = base(fundo(corpo, s, t, prof), normalizar(soma(normalCorpo(s, t), [0, 0, 1], 1.6)));
  const n = 18;
  m.com(b, () => {
    m.tinta(T.cromado, 0.95);
    m.grade([circulo(r * 1.42, -0.024, n), circulo(r * 1.3, -0.004, n), circulo(r * 1.22, 0.0, n), circulo(r * 1.14, -0.006, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.pretoBrilho, 0.7);
    m.grade([circulo(r * 1.14, -0.006, n), circulo(r * 1.02, -0.016, n), circulo(r * 0.98, -0.004, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
  });
  p.farol.com(b, () => p.farol.grade([circulo(r * 0.98, -0.005, n), circulo(r * 0.8, 0.005, n), circulo(r * 0.5, 0.0115, n), circulo(r * 0.02, 0.0135, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 90, uv: () => [0.5, 0.5] }));
}

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const { farol: c } = contorno();
  m.tinta(T.plastico, 0.8);
  m.beirada(corpo, c, [[0.001, 0.003], [0.004, 0.004], [0.005, 0.014]], { paraDentro: true, escurecer: false });
  m.tinta(T.ligaPreta, 0.85);
  m.beirada(corpo, c, [[0.005, 0.012], [0.01, 0.03], [0.012, 0.062]], { paraDentro: true, escurecer: false });
  // fundo de metal escuro: é ele que dá o ar fechado, sem espelho por trás de tudo
  m.tinta(T.acoPreto, 0.75);
  m.painel(corpo, deslocar(c, -0.011), { us: S_LINHAS, vs: [tf(0.76), tf(0.82)], prof: 0.061 });
  // guia de luz em L: corre pela base e sobe por fora, em gomos separados por réguas
  const guia = macio([Fr(0.575, 0.7735), Fr(0.63, 0.7565), Fr(0.7, 0.7525), Fr(0.775, 0.7505), Fr(0.84, 0.7495), Lr(1.836, 0.7485, 0.024), Lr(1.745, 0.7975), Lr(1.655, 0.8515)], 4);
  risco(p.farol, corpo, guia, 0.0145, -0.012);
  m.tinta(T.liga, 0.9);
  const canto = (k: number, prof: number) => guia.map((q, i) => {
    const [a, b] = [guia[Math.max(0, i - 1)]!, guia[Math.min(guia.length - 1, i + 1)]!];
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return fundo(corpo, q[0] - ((b[1] - a[1]) / n) * k, q[1] + ((b[0] - a[0]) / n) * k, prof);
  });
  m.grade([canto(0.0072, 0.012), canto(0.0085, 0.013), canto(0.013, 0.03)], { fora: [0, 1, 0.6], limiar: 30 });
  // pisca: tira que acompanha o friso por baixo
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  risco(seta, corpo, faixa(1.625, 1.9, 5).map((z) => { const q = lado(z, yEmendaCapo.em(z)); return [q[0], q[1] - 0.021] as P2; }), 0.015, -0.018);
  if (!m.leve) {
    m.tinta(T.calotaEscura, 0.5);
    const [d0, d1] = [canto(0.0072, 0.0112), canto(-0.0072, 0.0112)];
    for (let i = 1; i < guia.length - 1; i++) if (i < 5 || i > 8) m.grade([-0.0009, 0.0009].map((k) => [d0[i]!, d1[i]!].map((q): P3 => [q[0] + k, q[1], q[2] - k])), { fora: [0.3, 0, 1], limiar: 90 });
    projetor(p, 0.707, 0.812, 0.04, 0.032);
    projetor(p, 0.6, 0.798, 0.024, 0.03);
    // ponte cromada entre a ponta do nariz e o projetor pequeno
    m.tinta(T.cromado, 0.8);
    m.grade([[0.545, 0.789], [0.554, 0.8], [0.566, 0.813]].map(([x, y]) => [[-0.006, 0.04], [-0.003, 0.018], [0.003, 0.018], [0.007, 0.04]].map(([a, d]) => atrasDe(x! + a!, y!, d!))), { fora: [0, 0, 1], limiar: 30 });
  }
  // lente única, rente à chapa
  p.vidro.corVertice(0.015, 0.017, 0.019, 0.07);
  p.vidro.painel(corpo, deslocar(c, -0.0035), { us: S_LINHAS, vs: [0.76, 0.8, 0.84].map(tf), prof: 0.0004, borda: m.leve ? null : [[0, 0], [0.0012, 0.0006], [0.002, 0.004]] });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.4);
}

// ------------------------------------------------------------ grade e para-choque da frente

/** Barra que acompanha a frente numa altura, com perfil [profundidade, altura]. */
function barra(m: Malha, xs: number[], y: (x: number) => number, perfil: readonly P2[], limiar = 40, ao?: number[], fim?: (i: number) => number) {
  m.grade(
    xs.map((x, i) => {
      const k = fim?.(i) ?? 1;
      return perfil.map(([d, h]) => atrasDe(x, y(x) + h * k, d < 0 ? d * k : d));
    }),
    { fora: [0, 0.2, 1], limiar, ao: ao && ((_i, j) => ao[j]!) },
  );
}
const lamina = (salto: number, h: number): P2[] => [[0.034, h * 0.5], [salto + 0.004, h * 0.5], [salto, h * 0.2], [salto, -h * 0.3], [salto + 0.005, -h * 0.5], [0.034, -h * 0.5]];
const SOMBRA_LAMINA = [0.15, 0.7, 1, 0.9, 0.6, 0.15];

/** Vão preto do para-choque: parede e fundo. */
function vao(m: Malha, c: P2[], prof: number) {
  m.tinta(T.plastico, 0.6);
  m.beirada(corpo, c, [[-0.002, 0.004], [0.002, 0.007], [0.005, prof]], { paraDentro: true, parado: meioD });
  m.tinta(T.vazio, 0.12);
  m.painel(corpo, deslocar(c, 0.002, meioD), { us: S_LINHAS, vs: [], prof });
}

function grade(m: Malha) {
  vao(m, contorno().grade, 0.045);
  // lâminas deitadas com pinos em losango: desenho próprio, no lugar da colmeia
  m.tinta(T.plastico, 0.9);
  const fim = (y: number) => (y > 0.6 ? misturar(0.525, 0.4, (y - 0.6) / 0.13) : y > 0.5 ? 0.543 : 0.515) - 0.012;
  if (!m.leve) {
    for (const y of [0.478, 0.505, 0.532, 0.559, 0.586, 0.613, 0.6385, 0.6925]) barra(m, linhas([0], faixa(y < 0.63 && y > 0.5 ? 0.18 : 0.12, fim(y), 4)), () => y, lamina(0.014, 0.0075), 40, SOMBRA_LAMINA);
    for (let i = 0; i < 8; i++)
      for (const y of [0.4915, 0.5455, 0.5995]) {
        const x = 0.03 + i * 0.066 + (y === 0.5455 ? 0.033 : 0);
        if (x > fim(y) || (x < 0.2 && y > 0.5)) continue;
        m.grade([[0.006, 0.018], [-0.003, 0.0145], [-0.012, 0.018]].map(([dx, d]) => [-0.012, 0.012].map((dy) => atrasDe(x + dx!, y + dy, d!))), { fora: [0, 0, 1], limiar: 15 });
      }
  }
  // duas barras cromadas saem da insígnia e afinam na ponta
  m.tinta(T.cromado);
  const perfil: P2[] = [[0.012, 0.0105], [-0.004, 0.0095], [-0.01, 0.0035], [-0.0095, -0.004], [-0.003, -0.0095], [0.012, -0.0105]];
  for (const [y0, x1, sobe] of [[0.7215, 0.405, 0.002], [0.6655, 0.476, 0.003]] as const) {
    const xs = [0.02, 0.09, 0.18, 0.26, 0.33, x1 - 0.035, x1 - 0.012, x1 - 0.004];
    barra(m, xs, (x) => y0 + sobe * (x / 0.4) ** 2, perfil, 28, undefined, (i) => [1, 1, 1, 0.97, 0.92, 0.8, 0.6, 0.2][i]!);
  }
}

function boca(m: Malha) {
  vao(m, contorno().boca, 0.04);
  if (m.leve) return;
  m.tinta(T.plastico, 0.9);
  for (const [y, x1] of [[0.322, 0.425], [0.344, 0.452], [0.366, 0.465], [0.388, 0.475]] as const) barra(m, faixa(0, x1, 5), () => y, lamina(0.012, 0.008), 40, SOMBRA_LAMINA);
}

/** Insígnia inventada: hexágono vazado com uma faixa em diagonal, a mesma da família Lumiar. */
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

/** Nicho em C do canto: luz diurna em cima, fenda preta por fora e neblina embaixo. */
function tomada(p: Pecas) {
  const m = p.paleta;
  const c = contorno().tomada;
  m.tinta(T.pretoBrilho, 0.8);
  m.beirada(corpo, c, [[-0.001, 0.003], [0.003, 0.006], [0.006, 0.026]], { paraDentro: true, escurecer: false });
  m.painel(corpo, deslocar(c, 0.001), { us: S_LINHAS, vs: [], prof: 0.024 });
  // luz diurna: régua clara dividida em gomos
  const luz = arredondar([deFrente(0.64, 0.6305), deFrente(0.64, 0.6505), deFrente(0.74, 0.653), deFrente(0.832, 0.65), deFrente(0.846, 0.63), deFrente(0.74, 0.6295)].map((q, i) => [...q, i === 2 || i === 5 ? 0 : 0.004]), 0, 2);
  p.farol.painel(corpo, luz, { us: S_LINHAS, vs: [], prof: 0.005, uv: uvLente, borda: m.leve ? null : [[0, 0], [0.0015, 0.0008], [0.003, 0.02]] });
  // lâmina cromada embaixo, na quina
  m.tinta(T.cromado);
  m.painel(corpo, arredondar([lado(2.022, 0.281), lado(2.0, 0.318), lado(1.83, 0.323), lado(1.8, 0.306), lado(1.85, 0.279)].map((q) => [...q, 0.006]), 0, 2), { us: S_LINHAS, vs: [], prof: -0.005, borda: [[0, 0], [0.003, 0.0014], [0.005, 0.008]] });
  if (m.leve) return;
  m.tinta(T.calotaEscura, 0.6);
  for (const x of faixa(0.665, 0.815, 6)) risco(m, corpo, [deFrente(x - 0.003, 0.6315), deFrente(x + 0.003, 0.65)], 0.0018, -0.0042);
  // farol de neblina
  const [s, t] = deFrente(0.668, 0.369);
  const b = base(fundo(corpo, s, t, 0.012), normalizar(soma(normalCorpo(s, t), [0, 0, 1], 1.5)));
  m.com(b, () => {
    m.tinta(T.cromado, 0.8);
    m.grade([circulo(0.034, -0.016, 16), circulo(0.033, 0.002, 16), circulo(0.03, 0.004, 16), circulo(0.027, 0.0, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.liga, 0.7);
    m.grade([circulo(0.027, 0.0, 16), circulo(0.018, -0.012, 16), circulo(0.004, -0.017, 16)], { fechaJ: true, fora: 'dentro', limiar: 60 });
  });
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.14);
  p.vidro.com(b, () => p.vidro.grade([circulo(0.0275, 0.0, 16), circulo(0.018, 0.0045, 16), circulo(0.001, 0.006, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 90 }));
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.4);
}

// ------------------------------------------------------------ traseira

/** Lente vermelha em bumerangue, partida pela emenda da tampa, com uma tira clara que atravessa as duas partes. */
function lanterna(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const { lanterna: c } = contorno();
  const vs = [0.82, 0.86, 0.9, 0.945, 0.99, 1.02];
  const fora: P2[] = [...c.cima, ...c.baixo];
  const dentro: P2[] = [[S_TAMPA, 0.884], [S_TAMPA, 1.032], ...c.tampa];
  const seta = arredondar([[S_TAMPA - 0.014, 0.93], [S_TAMPA - 0.014, 0.957], lado(-1.785, 0.967), lado(-1.762, 0.948)].map((q) => [...q, 0.004] as const), 0, 2);
  const re = arredondar([[S_TAMPA + 0.013, 0.93], [S_TAMPA + 0.013, 0.957], deTras(0.482, 0.955), deTras(0.49, 0.932)].map((q) => [...q, 0.004] as const), 0, 2);
  const setas = l === 1 ? p.setaEsquerda : p.setaDireita;
  const o = { us: S_LINHAS, vs, uv: uvLente };
  if (m.leve) {
    p.freio.painel(corpo, deslocar(fora, -0.003), { ...o, prof: -0.001, furos: [seta] });
    p.freio.painel(corpo, deslocar(dentro, -0.003), { ...o, prof: -0.001, furos: [re] });
    p.re.painel(corpo, re, { ...o, prof: -0.001 });
    setas.painel(corpo, seta, { ...o, prof: -0.001 });
    return;
  }
  const miolo = {
    fora: macio([[S_TAMPA - 0.028, 1.01], Lr(-1.79, 1.009), Lr(-1.717, 0.997, 0.012), Lr(-1.695, 0.976, 0.01), Lr(-1.845, 0.852), Rr(0.782, 0.8, 0.012), Rr(0.748, 0.799, 0.012), Rr(0.732, 0.858, 0.02), [S_TAMPA - 0.028, 0.903]], 2),
    dentro: macio([[S_TAMPA + 0.028, 0.905], [S_TAMPA + 0.028, 1.007], Rr(0.55, 0.99), Rr(0.45, 0.968, 0.01), Rr(0.455, 0.934, 0.012), Rr(0.482, 0.917, 0.012), Rr(0.55, 0.912)], 2),
  };
  for (const [caixa, meio, claro, malha] of [[fora, miolo.fora, seta, setas], [dentro, miolo.dentro, re, p.re]] as const) {
    // carcaça escura, refletor vermelho no fundo com um degrau, tira clara saltada e a lente por cima
    m.tinta(T.pretoBrilho, 0.8);
    m.beirada(corpo, deslocar(caixa, -0.0025), [[0, 0.0025], [0.004, 0.005], [0.006, 0.022]], { paraDentro: true, escurecer: false });
    p.freio.painel(corpo, deslocar(caixa, -0.007), { ...o, prof: 0.011, furos: [meio] });
    p.freio.beirada(corpo, meio, [[0, 0.011], [0.003, 0.021]], { paraDentro: true, escurecer: false });
    p.freio.painel(corpo, deslocar(meio, -0.003), { ...o, prof: 0.021 });
    malha.painel(corpo, claro, { ...o, prof: 0.006, borda: [[0, 0], [0.002, 0.002], [0.002, 0.018]] });
    p.vidro.corVertice(0.03, 0, 0.001, 0.42);
    p.vidro.painel(corpo, deslocar(caixa, -0.003), { us: S_LINHAS, vs, prof: -0.001, borda: [[0, 0], [0.0014, 0.0008], [0.0024, 0.0035]] });
  }
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.4);
}

function traseiraBaixa(p: Pecas) {
  const m = p.paleta;
  // nicho da placa, na cor do carro
  const nicho = macio([[S_FIM, 0.622], Rr(0.288, 0.622, 0.016), Rr(0.352, 0.466), [S_FIM, 0.466]], 3);
  p.pintura.tinta(0, 0.75);
  p.pintura.beirada(corpo, nicho, [[-0.002, 0.002], [0.006, 0.006], [0.018, 0.02]], { paraDentro: true, parado: meioT, escurecer: false });
  p.pintura.painel(corpo, deslocar(nicho, -0.017, meioT), { us: S_LINHAS, vs: [0.54], prof: 0.019 });
  p.pintura.tinta(0, 1);
  // difusor preto
  const baixo = macio(
    [[S_FIM, 0.462], Rr(0.5, 0.4605), Rr(0.655, 0.4565, 0.04), Rr(0.74, 0.402), Rr(0.786, 0.343, 0.03), Lr(-1.93, 0.269), Lr(-1.8, 0.233), Lr(-1.79, 0.205), Lr(-1.95, 0.207), Rr(0.62, 0.213), Rr(0.45, 0.226), Rr(0.3, 0.222), [S_FIM, 0.222]], 3,
  );
  const saida: P2[] = [[0.332, 0.336], [0.37, 0.381], [0.552, 0.378], [0.612, 0.345], [0.58, 0.293], [0.385, 0.29]];
  const furo = arredondar(saida.map(([x, y]) => [...deTras(x, y), 0.012]), 0, 3);
  m.tinta(T.plastico, 0.95);
  m.painel(corpo, deslocar(baixo, -0.0015, meioT), { us: S_LINHAS, vs: [0.25, 0.31, 0.36, 0.41], prof: 0.003, parado: meioT, borda: [[0, 0], [0.0015, 0.001], [0.002, 0.012]], furos: [furo] });
  // ponteira hexagonal cromada, integrada
  const [sc, tc] = [furo.reduce((a, q) => a + q[0], 0) / furo.length, furo.reduce((a, q) => a + q[1], 0) / furo.length];
  const anel = (k: number, d: number) => furo.map(([s, t]) => fundo(corpo, sc + (s - sc) * k, tc + (t - tc) * k, d));
  m.tinta(T.cromado);
  m.grade([anel(1.01, 0.012), anel(1.01, -0.008), anel(0.97, -0.013), anel(0.9, -0.011), anel(0.85, -0.002), anel(0.82, 0.05)], { fechaJ: true, fora: [0, 0, -1], limiar: 40, ao: (i) => [0.6, 1, 1, 1, 0.8, 0.15][i]! });
  m.tinta(T.vazio, 0.05);
  m.tampa(anel(0.83, 0.048), [0, 0, -1]);
  // luz de neblina e refletor no meio
  m.tinta(T.pecaVermelha);
  m.painel(corpo, macio([[S_FIM, 0.374], Rr(0.13, 0.374, 0.006), Rr(0.112, 0.343, 0.006), [S_FIM, 0.343]], 2), { us: S_LINHAS, vs: [], prof: -0.001, parado: meioT, borda: [[0, 0], [0.002, 0.001], [0.003, 0.008]] });
  if (m.leve) return;
  // quilhas do difusor
  m.tinta(T.plastico, 0.7);
  for (const x of [0.2, 0.268]) m.grade([-0.004, 0.004].flatMap((d) => [[0.44, -0.001], [0.3, -0.012], [0.225, -0.004]].map(([y, h]) => [x + d, y!, h!] as P3)).reduce<P3[][]>((g, q, i) => ((g[Math.floor(i / 3)] ??= []).push(porTras(q[0], q[1], q[2])), g), []), { fora: [0, 0, -1], limiar: 40 });
}

function luzAlta(p: Pecas) {
  p.freio.grade(
    [-0.16, -0.08, 0, 0.08, 0.16].map((x) => {
      const q = pontaAerofolio(Math.abs(x) / 0.548);
      return [[-0.0085, -0.0002], [-0.0115, -0.0012], [-0.0175, 0.004]].map(([dy, dz]): P3 => [x, q[1] + dy!, q[2] + dz!]);
    }),
    { fora: [0, 0, -1], limiar: 80, uv: (i, j) => [i * 1.5, j * 0.3] },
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
  poe([0, 0.562, 2.357], [0, 0.02, 1]);
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.562, 2.33], [0.34, 0.11, 0.045], 0.006);
  poe(fundo(corpo, S_FIM, 0.541, 0.009), normalCorpo(S_FIM, 0.541));
}

/** Bocal do combustível: só no lado direito. */
function tampaCombustivel(p: Pecas) {
  const [s, t] = lado(-1.45, 0.995);
  const n = p.paleta.leve ? 14 : 26;
  const disco = (r: number): P2[] => faixa(0, 1, n).slice(0, n).map((k) => [s + r * Math.cos(k * 2 * Math.PI), t + r * Math.sin(k * 2 * Math.PI)]);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, disco(0.0645), [[0, -0.0004], [0.0034, -0.0004]], {});
  });
}

// ------------------------------------------------------------ lateral

/** Friso cromado ao pé das portas, que sobe e afina para trás. */
function frisoPortas(m: Malha) {
  m.tinta(T.cromado);
  const meio = (z: number) => 0.3215 + 0.03 * suave((0.9 - z) / 1.75) + 0.026 * suave((-0.3 - z) / 0.6);
  const meia = (z: number) => misturar(0.031, 0.022, suave((0.2 - z) / 1.0));
  const faz = (z0: number, z1: number, dobra: [number, number]) => {
    const zs = [z0, z0 - 0.004, ...faixa(z0 - 0.02, z1 + 0.02, 6), z1 + 0.004, z1];
    m.grade(
      zs.map((z, i) => {
        const k = [0.15, 0.85][Math.min(i, zs.length - 1 - i)] ?? 1;
        const giro = misturar(dobra[0], dobra[1], i / (zs.length - 1));
        const h = meia(z);
        return ([[-1, -0.002], [-0.92, 0.0045], [-0.1, 0.0095], [0.5, 0.0085], [0.93, 0.0045], [1, -0.002]] as P2[]).map(([v, d]) => fundo(corpo, ...lado(z + v * h * giro, meio(z) + v * h), -d * k));
      }),
      { fora: [1, 0, 0], limiar: 25 },
    );
  };
  faz(0.882, -0.144, [0.1, 0]);
  faz(-0.156, -0.85, [0, -0.6]);
}

/** Maçaneta de alça na cor do carro, com filete cromado e a concha dos dedos atrás. */
function macaneta(p: Pecas, z: number, y: number) {
  const m = p.pintura;
  const b = presoEm(corpo, ...lado(z, y));
  const giro = new Matrix4().makeRotationZ(0.035);
  b.multiply(giro);
  m.com(b, () => {
    // concha: afunda só na sombra, a chapa da porta continua inteira por trás
    if (!m.leve) {
      m.tinta(0, 0.42);
      const anel = (k: number, d: number): P3[] => faixa(0, 1, 18).slice(0, 18).map((q) => [0.068 * k * Math.cos(q * 2 * Math.PI) + 0.004, 0.034 * k * Math.sin(q * 2 * Math.PI) - 0.002, d]);
      m.grade([anel(1.04, 0.0002), anel(1, 0.0012), anel(0.9, 0.0008), anel(0.02, 0.0006)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.9, 0.4, 0.25][i]! });
    }
    m.tinta(0, 1);
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, 0.42, m.leve ? 1 : 2).map(([a, c]) => [x, c * h + 0.001, d + a * e]);
    m.loft(
      m.leve
        ? [secao(-0.11, 0.018, 0.012, 0.006), secao(-0.03, 0.026, 0.014, 0.019), secao(0.09, 0.022, 0.014, 0.01)]
        : [secao(-0.112, 0.01, 0.006, 0.003), secao(-0.107, 0.021, 0.014, 0.007), secao(-0.085, 0.026, 0.018, 0.012), secao(-0.03, 0.026, 0.013, 0.021), secao(0.03, 0.025, 0.013, 0.0215), secao(0.075, 0.022, 0.017, 0.014), secao(0.1, 0.018, 0.016, 0.008), secao(0.108, 0.009, 0.008, 0.003)],
      50,
    );
  });
  p.paleta.tinta(T.cromado);
  if (!m.leve) p.paleta.com(b, () => p.paleta.grade([[-0.1, 0.0135], [-0.07, 0.0235], [-0.02, 0.0285], [0.03, 0.029], [0.07, 0.0245], [0.095, 0.0155]].map(([x, d]) => [[0.0045, -0.003], [0.003, 0.0004], [-0.0015, 0.0004], [-0.003, -0.003]].map(([v, e]): P3 => [x!, v! + 0.002, d! + e!])), { fora: [0, 0, 1], limiar: 40 }));
}

// ------------------------------------------------------------ espelhos externos

/** Concha em gota: borda de fora em pé, afinando para o lado da porta, com pisca na dobra. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const c = pose.centro;
  const pinta = p.pintura;
  const m = p.paleta;
  const L = pose.largura + 0.022;
  const A = pose.altura + 0.022;
  const seg = m.leve ? 2 : 4;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.16 * k, seg).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    m.grade([anel(0.9, -0.012), anel(0.915, 0.0045), anel(0.96, 0.007), anel(1.0, 0.003), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(0.95, -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  const inc = pose.normal[0] * l;
  // a concha acompanha o plano do vidro, que olha um pouco para dentro e para cima
  const nz = Math.abs(pose.normal[2]);
  const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number, desce = 0): P3[] =>
    retArredondado(L * kl, A * ka, r, seg).map(([a, b]) => {
      const dentro = suave((a + L * 0.1) / (L * 0.5));
      return [x - a + dx, c[1] + b * (1 - desce * dentro) + dy, c[2] + dz + (b * pose.normal[1] - a * inc) / nz];
    });
  const r = pose.raio * 1.16;
  pinta.tinta(0);
  pinta.com(espelho, () => {
    pinta.loft(
      [
        secao(0.003, 1.005, 1.005, 0, 0, r), secao(0.012, 1.03, 1.03, 0, 0, r * 1.03), secao(0.045, 1.01, 1.0, -0.001, 0.002, r * 1.03, 0.06), secao(0.085, 0.91, 0.85, -0.004, 0.004, r * 0.95, 0.14),
        secao(0.118, 0.72, 0.62, -0.009, 0.005, r * 0.72, 0.2), secao(0.14, 0.45, 0.36, -0.014, 0.005, r * 0.42, 0.2), secao(0.149, 0.16, 0.12, -0.018, 0.005, r * 0.14), secao(0.1505, 0.02, 0.02, -0.019, 0.005, 0.001),
      ],
      60,
    );
  });
  if (!m.leve) {
    // pisca: tira que acompanha a dobra de fora da concha
    const s = l === 1 ? p.setaEsquerda : p.setaDireita;
    s.com(espelho, () =>
      s.grade(
        [[-0.485, 0.07], [-0.455, 0.0895], [-0.4, 0.107], [-0.32, 0.1235], [-0.22, 0.137]].map(([a, dz], i) => [0.0055, -0.0055].map((b): P3 => [x - a! * L + 0.002, c[1] + b * (i % 4 ? 1 : 0.35) + 0.004, c[2] + dz! - (a! * L * inc) / nz + 0.003])),
        { fora: [0.4, 0, 1], limiar: 60, uv: (i, j) => [i, j * 0.4] },
      ),
    );
  }
  // pé: nasce na porta, abaixo da cintura, e sobe para dentro da concha
  m.tinta(T.pretoBrilho);
  m.com(espelho, () => {
    const pe = noLado(0.66, 0.985);
    const topo: P3 = [x - 0.058, c[1] - A * 0.36, c[2] + 0.06];
    m.loft(
      ([[-0.012, 0.135, 0.07], [0.25, 0.115, 0.055], [0.6, 0.085, 0.042], [1, 0.075, 0.045]] as const).map(([k, d, e]) => {
        const q = misturar3(pe, topo, k);
        const g = misturar(0.3, 1.1, Math.max(0, k));
        return retArredondado(d, e, 0.018, m.leve ? 1 : 3).map(([a, b]): P3 => [q[0] - b * Math.sin(g), q[1] + b * Math.cos(g) - 0.01 * (1 - k), q[2] + a]);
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
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.028 * k, m.leve ? 1 : 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  // no carro dirigido quem segura o espelho é a língua do console do teto
  if (!m.leve) return;
  const c = pose.centro;
  const v = parabrisa.p(0, 0.86);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.03, v[2] - 0.016], [0, v[1] - 0.005, v[2] - 0.012]], 0.009, 8);
}

// ------------------------------------------------------------ limpadores e barbatana

/** Em repouso, os da frente ficam deitados na churrasqueira, abaixo da vista do motorista. */
function limpadores(m: Malha) {
  if (m.leve) return;
  const sobre = (mapa: Mapa, a: number, v: number): P3 => soma(mapa.p(a, v), normalDe(mapa, a, v), 0.003);
  for (const [a0, larg] of [[0.9, 0.86], [-0.02, 0.76]] as const) {
    const linha = faixa(0, 1, 6).map((k) => sobre(parabrisa, a0 - larg * k * 0.92, -0.028));
    const ae = a0 - larg;
    const e = parabrisa.p(ae, -0.034);
    braco(m, [e[0], e[1] - 0.004, e[2] + 0.01], linha, normalDe(parabrisa, ae, 0.02));
  }
  const linha = faixa(0, 1, 5).map((k): P3 => soma(porTras(misturar(0.02, 0.36, k), misturar(1.128, 1.137, k), 0), normalCorpo(S_FIM, 1.13), 0.003)).map((q): P3 => [-q[0], q[1], q[2]]);
  braco(m, corpo.p(S_FIM, 1.11), linha, normalCorpo(S_FIM, 1.11));
}

/** Antena em barbatana, no fim do teto. */
function barbatana(m: Malha) {
  const b = teto.p(0, 0.8);
  m.tinta(T.pretoBrilho);
  const secao = (h: number, c: number, e: number, dz: number): P3[] => retArredondado(e, c, e * 0.48, m.leve ? 1 : 2).map(([x, z]) => [x, h, z + dz]);
  m.com(new Matrix4().makeRotationX(-0.17).setPosition(b[0], b[1], b[2]), () => m.loft([secao(-0.006, 0.15, 0.052, 0), secao(0.008, 0.135, 0.04, -0.004), secao(0.03, 0.088, 0.022, -0.02), secao(0.048, 0.045, 0.012, -0.034), secao(0.054, 0.014, 0.006, -0.043)], 60));
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha) {
  const cx = (c: P3, t: P3, r = 0.01, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.205, -0.02], [1.6, 0.03, 1.86]);
  cx([0, 0.262, -1.47], [1.1, 0.03, 0.86]);
  cx([0, 0.2, 1.62], [0.92, 0.03, 1.22]);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.45, 2.16], [0.9, 0.5, 0.04]);
  for (const x of [-1, 1]) cx([x * 0.63, 0.45, 2.02], [0.46, 0.5, 0.04], 0.01, [0, x * 0.66, 0]);
  cx([0, 0.45, -1.98], [1.1, 0.42, 0.04]);
  if (m.leve) return;
  m.tinta(T.vazio, 0.25);
  for (const x of [-0.52, 0.52]) cx([x, 0.185, 0], [0.08, 0.04, 1.6]);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.215, 1.36], [0.7, 0.06, 0.14]);
  cx([0, 0.22, 1.15], [0.4, 0.1, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.53, 0.235, 1.35], [0.42, 0.028, 0.08], 0.01, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.315, 1.35], [x * 0.68, 0.334, 1.36]], 0.014, 6);
    cx([x * 0.65, 0.27, -1.19], [0.05, 0.06, 0.4], 0.012);
    m.tubo([[x * 0.58, 0.29, -1.38], [x * 0.58, 0.52, -1.38]], 0.028, 7);
  }
  cx([0, 0.275, -1.22], [1.16, 0.07, 0.09], 0.02);
  // escapamento: cano central e um silencioso atravessado atrás do difusor
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.2, 1.1], [-0.14, 0.178, 0.6], [-0.14, 0.178, -0.74], [-0.24, 0.21, -1.02], [-0.26, 0.31, -1.26], [-0.26, 0.27, -1.6]], 0.021, 7);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, Math.PI / 2)).setPosition(0, 0.29, -1.8), () => {
    m.loft([[0.05, -0.36], [0.085, -0.34], [0.085, 0.34], [0.05, 0.36]].map(([r, y]) => faixa(0, 1, 12).slice(0, 12).map((k): P3 => [r! * 0.75 * Math.cos(k * 6.2832), y!, r! * Math.sin(k * 6.2832)])), 40);
  });
}
