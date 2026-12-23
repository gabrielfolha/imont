/** Faróis, grade, neblina, lanternas, maçaneta, espelhos, limpadores, placas, antena e fundo do carro. */
import { Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, misturar, misturar3, normalDe, normalizar, retArredondado, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { caixaDeRoda, macio, presoEm } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { chapaTampa, choqueD, choqueT, contorno, contornoBoca, contornoGrade, contornoNeblina, MOLDURA, ralo, S_LINHAS, tf, tt } from './carroceria';
import { ARCO, corpo, deFrente, deTras, EIXO_D, EIXO_T, lado, noLado, normalCorpo, parabrisa, S_FIM, sobreTeto } from './forma';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Ponto afundado `prof` na chapa, achado pela vista de frente. */
const atrasDe = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deFrente(x, y), prof);
const noCentroD = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;

/** Varre um perfil [para cima, para fora] ao longo de uma linha desenhada na chapa. */
function fita(m: Malha, mapa: Mapa, linha: readonly P2[], perfil: readonly P2[], o: { limiar?: number; uv?: boolean; largura?: (i: number) => number } = {}) {
  const n = linha.length;
  const meio = normalDe(mapa, ...linha[n >> 1]!);
  m.grade(
    linha.map((q, i) => {
      const a = linha[Math.max(0, i - 1)]!;
      const b = linha[Math.min(n - 1, i + 1)]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const k = o.largura?.(i) ?? 1;
      return perfil.map(([w, h]) => fundo(mapa, q[0] - ((b[1] - a[1]) / l) * w * k, q[1] + ((b[0] - a[0]) / l) * w * k, -h));
    }),
    { fora: meio, limiar: o.limiar ?? 40, ...(o.uv && { uv: (i: number, j: number): P2 => [i * 0.7, j * 0.3] }) },
  );
}

export function construirDetalhes(p: Pecas) {
  const leve = p.paleta.leve;
  ambos(p, (l) => {
    farol(p, l);
    grade(p.paleta);
    boca(p.paleta);
    neblina(p);
    lanterna(p, l);
    saiaTraseira(p.paleta);
    macaneta(p);
    const chapa = (z: number, y: number) => noLado(z, Math.max(y, 0.28))[0];
    caixaDeRoda(p.paleta, { eixo: EIXO_D, y0: ARCO.d.y0, raio: 0.366, xFora: 0.85, xDentro: 0.445, chapa });
    caixaDeRoda(p.paleta, { eixo: EIXO_T, y0: ARCO.t.y0, raio: 0.376, xFora: 0.85, xDentro: 0.56, chapa });
    if (!leve) selo(p.paleta);
  });
  emblema(p.paleta, atrasDe(0, 0.7, -0.004), normalizar([0, 0.1, 1]), 0.069);
  emblema(p.paleta, chapaTampa.p(S_FIM, tt(0.978)), normalDe(chapaTampa, S_FIM, tt(0.978)), 0.05);
  placas(p);
  fundoDoCarro(p.paleta);
  if (leve) return;
  tampaCombustivel(p);
  limpadores(p.paleta);
  antena(p.paleta);
}

// ------------------------------------------------------------ farol

/** Traço luminoso: sai da grade, desce em diagonal, corre por baixo e sobe na quina. */
const tracoFarol = (): P2[] =>
  macio([deFrente(0.424, 0.7375), [...deFrente(0.508, 0.7335), 0.02], [...deFrente(0.592, 0.6905), 0.03], deFrente(0.66, 0.6835), [...lado(1.862, 0.69), 0.02], lado(1.812, 0.7045), [...lado(1.782, 0.727), 0.02], lado(1.738, 0.772), lado(1.722, 0.79)], 3).slice();

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const c = ralo(m, corpo, contorno().farol);
  m.tinta(T.plastico, 0.8);
  if (!m.leve) m.beirada(corpo, c, [[0.001, 0.003], [0.004, 0.004], [0.006, 0.02]], { paraDentro: true, escurecer: false });
  m.tinta(T.ligaSombra, 0.8);
  m.painel(corpo, deslocar(c, -0.004), { us: S_LINHAS, vs: [tf(0.72), tf(0.77)], prof: m.leve ? 0.028 : 0.045 });
  if (!m.leve) {
    m.tinta(T.liga, 0.75);
    m.beirada(corpo, c, [[0.005, 0.016], [0.012, 0.03], [0.018, 0.045]], { paraDentro: true, escurecer: false });
    refletor(p, 0.672, 0.756, 0.0415, 0.026, 0.06);
    refletor(p, 0.497, 0.772, 0.0225, 0.026, 0.02);
    // divisória preta entre os dois refletores
    m.tinta(T.plastico, 0.9);
    m.grade([[0.55, 0.703], [0.557, 0.76], [0.574, 0.82]].map(([x, y]) => [[x! - 0.022, 0.044], [x! - 0.014, 0.018], [x! + 0.02, 0.018], [x! + 0.03, 0.044]].map(([a, d]) => atrasDe(a!, y!, d!))), { fora: [0, 0, 1], limiar: 30 });
  } else p.farol.painel(corpo, arredondar([deFrente(0.6, 0.72), lado(1.84, 0.725), lado(1.75, 0.795), deFrente(0.62, 0.815)], 0.012, 1), { us: S_LINHAS, vs: [], prof: 0.02, uv: uvLente });
  const larg = (i: number) => (i === 0 ? 1.15 : 1);
  fita(p.farol, corpo, m.leve ? tracoFarol().filter((_, i, l) => i % 3 === 0 || i === l.length - 1) : tracoFarol(), m.leve ? [[-0.0095, -0.01], [0.0095, -0.01]] : [[-0.0105, -0.035], [-0.0095, -0.011], [-0.005, -0.0085], [0.005, -0.0085], [0.0095, -0.011], [0.0105, -0.035]], { uv: true, limiar: 50, largura: larg });
  // seta: canto de dentro, embaixo do traço
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  seta.painel(corpo, arredondar([deFrente(0.428, 0.7075), deFrente(0.545, 0.6885), deFrente(0.505, 0.716), deFrente(0.428, 0.7205)], 0.004, m.leve ? 1 : 2), { us: S_LINHAS, vs: [], prof: 0.016, uv: uvLente, borda: m.leve ? undefined : [[0, 0], [0.002, 0.004], [0.003, 0.03]] });
  // lente única, rente à chapa
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.1);
  p.vidro.painel(corpo, deslocar(c, -0.0035), { us: S_LINHAS, vs: [0.7, 0.74, 0.78, 0.81].map(tf), prof: 0.0004, borda: m.leve ? undefined : [[0, 0], [0.0012, 0.0006], [0.002, 0.004]] });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
}

/** Refletor dentro do farol: concha facetada quase retangular, com a lâmpada no meio. */
function refletor(p: Pecas, x: number, y: number, r: number, prof: number, vira: number) {
  const m = p.paleta;
  const [s, t] = deFrente(x, y);
  const n = normalizar(soma(normalCorpo(s, t), [vira, 0, 1], 1.3));
  const b = base(fundo(corpo, s, t, prof), n);
  const anel = (k: number, z: number): P3[] => retArredondado(r * 2.5 * k, r * 1.75 * k, r * 0.6 * k, 4).map(([a, c]) => [a + c * 0.35, c, z]);
  p.farol.com(b, () => p.farol.grade([[1, 0], [0.86, -0.014], [0.6, -0.026], [0.24, -0.03]].map(([k, z]) => anel(k!, z! * (r / 0.04))), { fechaJ: true, fora: 'dentro', limiar: 60, uv: (i, j) => [j / 3, i * 0.6] }));
  m.com(b, () => {
    m.tinta(T.cromado, 0.95);
    m.grade([anel(1.09, -0.01), anel(1.07, 0.002), anel(0.99, -0.001)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.aco, 0.8);
    m.loft([circulo(r * 0.22, -0.026, 8), circulo(r * 0.22, -0.008, 8), circulo(r * 0.12, -0.003, 8)], 40);
  });
}

// ------------------------------------------------------------ grade e boca

/** Régua horizontal com abas trapezoidais viradas para baixo. `prof` conta da chapa para dentro. */
function regua(m: Malha, x0: number, x1: number, y: number, prof: number, abas: readonly (readonly [number, number])[], desce: number) {
  const quebras: P2[] = [[x0, 0]];
  for (const [a, b] of abas) if (b + 0.012 < x1) quebras.push([a - 0.012, 0], [a, 1], [b, 1], [b + 0.012, 0]);
  quebras.push([x1, 0]);
  const cheias = m.leve ? ([[x0, 0.5], [misturar(x0, x1, 0.6), 0.5], [x1, 0.5]] as P2[]) : quebras;
  m.grade(
    cheias.map(([x, k]) => {
      const baixo = -0.0065 - desce * k;
      const pts: P2[] = m.leve ? [[prof, 0.006], [prof, baixo]] : [[prof + 0.04, 0.006], [prof + 0.004, 0.006], [prof, 0.003], [prof + 0.001, baixo + 0.002], [prof + 0.005, baixo], [prof + 0.04, baixo]];
      return pts.map(([d, h]) => atrasDe(x, y + h, d));
    }),
    { fora: [0, 0.1, 1], limiar: 32, ao: (_i, j) => (m.leve ? 0.9 : ([0.2, 0.85, 1, 0.9, 0.6, 0.15][j] ?? 1)) },
  );
}

function grade(m: Malha) {
  const c = ralo(m, corpo, contornoGrade());
  m.tinta(T.vazio, 0.12);
  m.painel(corpo, deslocar(c, 0.006, noCentroD), { us: S_LINHAS, vs: [], prof: 0.05 });
  // moldura fina em volta, por dentro da fresta
  m.tinta(T.plastico, 0.75);
  if (!m.leve) m.beirada(corpo, c, [[-0.003, 0.003], [0.004, 0.005], [0.006, 0.05]], { paraDentro: true, parado: noCentroD, escurecer: false });
  m.tinta(T.plastico);
  const abas = [[0.1, 0.19], [0.235, 0.325]] as const;
  regua(m, 0, 0.408, 0.783, 0.012, abas, 0.006);
  regua(m, 0, 0.412, 0.7095, 0.014, abas, 0.012);
  regua(m, 0, 0.462, 0.664, 0.013, [[0.085, 0.175], [0.22, 0.31], [0.355, 0.42]], 0.012);
  regua(m, 0, 0.36, 0.6245, 0.012, [], 0);
  if (!m.leve) for (const x of [0.2125, 0.34]) m.grade([0.62, 0.7, 0.79].map((y) => [[x - 0.004, 0.05], [x - 0.003, 0.024], [x + 0.003, 0.024], [x + 0.004, 0.05]].map(([a, d]) => atrasDe(a!, y, d!))), { fora: [0, 0, 1], limiar: 30, ao: () => 0.6 });
  // filete claro da insígnia ao farol
  m.tinta(T.cromado);
  fita(m, corpo, [0.05, 0.12, 0.2, 0.3, 0.37, 0.412].map((x) => deFrente(x, 0.7365 + 0.001 * (x / 0.4))), m.leve ? [[-0.0065, 0.001], [0.0065, 0.001]] : [[-0.0075, -0.012], [-0.0068, -0.001], [-0.004, 0.0025], [0.004, 0.0025], [0.0068, -0.001], [0.0075, -0.012]], { limiar: 30 });
}

function boca(m: Malha) {
  const c = ralo(m, choqueD, contornoBoca());
  m.tinta(T.plastico, 0.8);
  m.beirada(choqueD, c, m.leve ? [[-0.002, 0.003], [0.013, 0.07]] : [[-0.002, 0.003], [0.004, 0.006], [0.012, 0.03], [0.014, 0.075]], { paraDentro: true, parado: noCentroD, escurecer: false });
  m.tinta(T.vazio, 0.12);
  m.painel(corpo, deslocar(c, 0.004, noCentroD), { us: S_LINHAS, vs: [], prof: 0.07 });
  m.tinta(T.plastico);
  const abas = [[0.235, 0.32], [0.355, 0.43]] as const;
  regua(m, 0, 0.455, 0.487, 0.022, abas, 0.013);
  regua(m, 0, 0.515, 0.443, 0.02, [[0.235, 0.32], [0.355, 0.44], [0.475, 0.51]], 0.013);
  regua(m, 0, 0.528, 0.399, 0.018, [[0.235, 0.32], [0.355, 0.44]], 0.011);
  // lábio prateado com degrau, por baixo da boca
  m.tinta(T.calota);
  const labio = ralo(m, choqueD, macio([[0, tf(0.335)], [...deFrente(0.235, 0.336), 0.012], [...deFrente(0.268, 0.349), 0.012], deFrente(0.42, 0.353), [...deFrente(0.522, 0.367), 0.03], deFrente(0.55, 0.392)], 3), 0.004);
  fita(m, choqueD, labio, m.leve ? [[-0.013, 0.002], [0.007, 0.002]] : [[-0.0165, -0.004], [-0.015, 0.004], [-0.011, 0.007], [0.004, 0.007], [0.008, 0.003], [0.009, -0.012]], { limiar: 34, largura: (i) => (i === labio.length - 1 ? 0.35 : 1) });
}

// ------------------------------------------------------------ farol de neblina

function neblina(p: Pecas) {
  const m = p.paleta;
  const c = contornoNeblina();
  const dentro = macio([[...deFrente(0.668, 0.572), 0.02], [...lado(1.907, 0.558), 0.02], [...lado(1.893, 0.452), 0.05], [...lado(1.907, 0.372), 0.014], [...deFrente(0.676, 0.366), 0.014], [...deFrente(0.655, 0.405), 0.02], [...deFrente(0.652, 0.5), 0.03]], 3);
  m.tinta(MOLDURA);
  if (m.leve) {
    m.painel(corpo, ralo(m, corpo, c, 0.005), { us: S_LINHAS, vs: [], prof: -0.007, borda: [[0, 0], [0.001, 0.02]] });
    m.tinta(T.vazio, 0.3);
    m.painel(corpo, ralo(m, corpo, dentro, 0.008), { us: S_LINHAS, vs: [], prof: -0.0105 });
    m.tinta(T.cromado, 0.75);
    m.com(presoEm(corpo, ...lado(1.952, 0.508), -0.014), () => m.tampa(circulo(0.034, 0, 8), [0, 0, 1]));
    return;
  }
  m.painel(corpo, deslocar(c, -0.003), { us: S_LINHAS, vs: [tf(0.4), tf(0.5)], prof: -0.001, furos: [dentro], borda: [[0, 0], [0.003, 0.002], [0.004, 0.012]] });
  m.tinta(T.plastico, 0.7);
  m.beirada(corpo, dentro, [[0, 0.002], [0.004, 0.02], [0.008, 0.045]], { paraDentro: true, escurecer: false });
  m.painel(corpo, deslocar(dentro, -0.002), { us: S_LINHAS, vs: [], prof: 0.045 });
  const [s, t] = lado(1.952, 0.508);
  const n = normalizar(soma(normalCorpo(s, t), [0, 0, 1], 1.6));
  const centro = fundo(corpo, s, t, 0.016);
  m.com(base(centro, n), () => {
    m.tinta(T.plastico);
    m.grade([circulo(0.047, -0.03, 16), circulo(0.0465, 0.003, 16), circulo(0.038, 0.004, 16), circulo(0.0355, -0.006, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.cromado, 0.75);
    m.grade([circulo(0.0355, -0.005, 14), circulo(0.024, -0.022, 14), circulo(0.004, -0.027, 14)], { fechaJ: true, fora: 'dentro', limiar: 60 });
    m.caixa([0, 0, -0.013], [0.012, 0.012, 0.018], 0.004);
  });
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.14);
  p.vidro.com(base(centro, n), () => p.vidro.grade([circulo(0.036, -0.002, 14), circulo(0.024, 0.004, 14), circulo(0.002, 0.0055, 14)], { fechaJ: true, fora: [0, 0, 1], limiar: 90 }));
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.38);
  m.tinta(T.plasticoGasto, 0.9);
  for (const y of [0.396, 0.432])
    fita(m, corpo, [deFrente(0.656, y), deFrente(0.7, y), lado(1.893, y)], [[-0.006, -0.04], [-0.005, -0.012], [0.005, -0.012], [0.006, -0.04]], { limiar: 30 });
}

// ------------------------------------------------------------ insígnia

/** Insígnia inventada: hexágono deitado com três réguas empilhadas, a de cima mais curta. */
function emblema(m: Malha, c: P3, n: P3, r: number) {
  const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * 1.08 * Math.cos(q * 2 * Math.PI), k * Math.sin(q * 2 * Math.PI), z]);
  m.com(base(c, n), () => {
    m.tinta(T.pretoBrilho);
    m.loft([hex(r * 0.98, -0.014), hex(r * 0.98, 0.0005), hex(r * 0.9, 0.0015)], 20);
    m.tinta(T.cromado);
    if (m.leve) m.grade([hex(r, 0.004), hex(r * 0.78, 0.004)], { fechaJ: true, fora: [0, 0, 1] });
    else m.grade([hex(r * 1.0, -0.01), hex(r * 1.0, 0.004), hex(r * 0.95, 0.0075), hex(r * 0.84, 0.0075), hex(r * 0.79, 0.0015)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    if (m.leve) return;
    for (const [y, l, x] of [[-0.34, 0.98, 0], [0, 1.2, 0], [0.34, 0.6, 0.19]] as const) m.caixa([r * x, r * y, 0.0035], [r * l, r * 0.17, 0.006], 0.0014);
  });
}

/** Selo redondo na coluna larga atrás do vidro. */
function selo(m: Malha) {
  const b = presoEm(corpo, ...lado(-0.872, 1.283), -0.0006);
  m.com(b.multiply(new Matrix4().makeScale(1.3, 1.3, 1)), () => {
    m.tinta(T.pretoBrilho);
    m.grade([circulo(0.03, 0, 20), circulo(0.0295, 0.0016, 20), circulo(0.0005, 0.0018, 20)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tinta(T.calota);
    m.grade([circulo(0.0255, 0.0022, 20), circulo(0.0238, 0.0022, 20)], { fechaJ: true, fora: [0, 0, 1] });
    for (const [y, l, x] of [[-0.007, 0.02, 0], [0, 0.026, 0], [0.007, 0.013, 0.004]] as const) m.retangulo([x, y, 0.0024], l, 0.0036, [0, 0, 0]);
  });
}

// ------------------------------------------------------------ traseira

const BORDA_LENTE: P2[] = [[0, 0], [0.002, 0.003]];

/** Lanterna: carcaça preta, quadro vermelho dentro de quadro vermelho e a base clara. */
function lanterna(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const c = ralo(m, corpo, contorno().lanterna);
  m.tinta(T.pretoBrilho);
  m.painel(corpo, deslocar(c, -0.0035), { us: S_LINHAS, vs: [0.92].map(tt), prof: -0.0015, borda: m.leve ? undefined : [[0, 0], [0.002, 0.0014], [0.0026, 0.012]] });
  const quadro = (x: number, z: number, y0: number, y1: number, raio: number): P2[] => arredondar([deTras(x, y0), deTras(x, y1), lado(z, y1), lado(z, y0)], raio, m.leve ? 1 : 2);
  const o = { us: S_LINHAS, vs: [0.95].map(tt), borda: m.leve ? undefined : BORDA_LENTE, uv: uvLente };
  const fora = quadro(0.609, -2.083, 0.877, 1.042, 0.014);
  const vao = quadro(0.638, -2.11, 0.9, 1.026, 0.009);
  p.freio.painel(corpo, fora, { ...o, prof: -0.0035, furos: [vao] });
  p.freio.painel(corpo, quadro(0.65, -2.119, 0.913, 1.013, 0.007), { ...o, prof: -0.003 });
  // base clara: ré para dentro, seta para fora
  const meio = 0.69;
  p.re.painel(corpo, arredondar([deTras(0.609, 0.811), deTras(0.609, 0.867), deTras(meio, 0.867), deTras(meio, 0.811)], 0.008, m.leve ? 1 : 2), { ...o, prof: -0.0035 });
  (l === 1 ? p.setaEsquerda : p.setaDireita).painel(corpo, arredondar([deTras(meio + 0.004, 0.811), deTras(meio + 0.004, 0.867), lado(-2.088, 0.867), lado(-2.1, 0.822)], 0.008, m.leve ? 1 : 2), { ...o, prof: -0.0035 });
}

function saiaTraseira(m: Malha) {
  // aplique prateado: duas rampas e o miolo rebaixado embaixo da placa
  m.tinta(T.calota);
  const linha = ralo(m, choqueT, macio([[S_FIM, tt(0.437)], [...deTras(0.212, 0.437), 0.02], [...deTras(0.275, 0.474), 0.02], [...deTras(0.49, 0.474), 0.025], deTras(0.578, 0.427)].reverse(), 3), 0.004);
  fita(m, choqueT, linha, m.leve ? [[-0.015, 0.003], [0.015, 0.003]] : [[-0.019, -0.006], [-0.017, 0.003], [-0.012, 0.006], [0.012, 0.006], [0.017, 0.003], [0.018, -0.006]], { limiar: 34, largura: (i) => (i === 0 ? 0.4 : 1) });
  if (m.leve) return;
  // sensores de ré
  m.tinta(T.plastico);
  for (const x of [0.36, 0.72]) m.com(presoEm(choqueT, ...deTras(x, 0.617)), () => m.grade([circulo(0.0105, -0.001, 12), circulo(0.0095, 0.0015, 12), circulo(0.0005, 0.0016, 12)], { fechaJ: true, fora: [0, 0, 1] }));
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.004], [0.408, 0.138, 0.007], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  const f = atrasDe(0, 0.462, -0.004);
  poe([0, 0.462, f[2]], [0, 0.03, 1]);
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.462, f[2] - 0.034], [0.36, 0.11, 0.05], 0.008);
  const q: P2 = [S_FIM, tt(0.522)];
  poe(fundo(choqueT, ...q, -0.008), normalDe(corpo, ...q));
  if (m.leve) return;
  m.caixa([0.09, 0.604, choqueT.p(S_FIM, tt(0.59))[2] + 0.002], [0.07, 0.012, 0.02], 0.003);
}

/** Portinhola do combustível: quadrada de cantos redondos, só no lado direito. */
function tampaCombustivel(p: Pecas) {
  const [s, t] = lado(-1.5, 0.985);
  const quadro = (l: number): P2[] => retArredondado(l, l * 0.94, 0.03, 4).map(([a, b]) => [s + a, t + b]);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, quadro(0.152), [[0, -0.0003], [0.0032, -0.0003]], {});
  });
  p.pintura.tinta(0);
  p.pintura.com(espelho, () => p.pintura.painel(corpo, quadro(0.146), { us: [s - 0.04, s, s + 0.04], vs: [t - 0.04, t, t + 0.04], prof: -0.0011, borda: [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ lateral

/** Maçaneta de alça na cor do carro sobre uma concha preta. */
function macaneta(p: Pecas) {
  const m = p.paleta;
  const [s, t] = lado(-0.166, 0.871);
  const b = presoEm(corpo, s, t, -0.0045);
  const forma = (kx: number, ky: number, d: number): P3[] => faixa(0, 1, m.leve ? 8 : 16).slice(0, m.leve ? 8 : 16).map((q) => [0.062 * kx * Math.cos(q * 2 * Math.PI) + 0.012, 0.044 * ky * Math.sin(q * 2 * Math.PI) + 0.004, d]);
  m.com(b, () => {
    m.tinta(T.plastico, 0.55);
    m.grade([forma(1.04, 1.04, 0.0002), forma(1, 1, 0.0014), forma(0.9, 0.88, 0.0008), forma(0.02, 0.02, 0.0006)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.9, 0.5, 0.3][i]! });
  });
  p.pintura.com(b, () => {
    p.pintura.tinta(0, 1);
    const secao = (x: number, h: number, e: number, d: number): P3[] => (m.leve ? retArredondado(1, 1, 0.01, 1).filter((_, i) => i % 2 === 0) : retArredondado(1, 1, 0.42, 2)).map(([a, c]) => [x, c * h + 0.002, d + a * e]);
    const todas = [secao(-0.1, 0.013, 0.006, 0.003), secao(-0.095, 0.025, 0.016, 0.008), secao(-0.06, 0.029, 0.017, 0.016), secao(0, 0.03, 0.014, 0.0225), secao(0.05, 0.029, 0.015, 0.019), secao(0.088, 0.026, 0.017, 0.01), secao(0.095, 0.014, 0.008, 0.003)];
    p.pintura.loft(m.leve ? [todas[0]!, todas[2]!, todas[4]!, todas[6]!] : todas, 50);
  });
}

// ------------------------------------------------------------ espelhos externos

/** Concha preta brilhante com repetidor de seta, em pé preso no triângulo da janela. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const c = pose.centro;
  const m = p.paleta;
  const leve = m.leve;
  const L = pose.largura + 0.022;
  const A = pose.altura + 0.022;
  const seg = leve ? 2 : 4;
  if (!leve)
    m.com(base(c, pose.normal), () => {
      const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.16 * k, 4).map(([a, b]) => [a, b, z]);
      m.tinta(T.plastico);
      m.grade([anel(0.9, -0.012), anel(0.915, 0.0045), anel(0.96, 0.007), anel(1.0, 0.003), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
      m.tampa(anel(0.95, -0.013), [0, 0, 1]);
    });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  const inc = pose.normal[0] * l;
  const nz = Math.abs(pose.normal[2]);
  // a concha acompanha o plano do vidro e afina para a ponta de fora
  const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number): P3[] =>
    retArredondado(L * kl, A * ka, r, seg).map(([a, b]) => {
      const fino = 1 - 0.14 * Math.max(0, -a / L);
      return [x - a + dx, c[1] + b * fino + dy, c[2] + dz + (b * pose.normal[1] - a * inc) / nz];
    });
  m.com(espelho, () => {
    m.tinta(T.pretoBrilho);
    const todas = [secao(0.002, 1.005, 1.005, 0, 0, 0.052), secao(0.012, 1.03, 1.03, 0, 0, 0.054), secao(0.05, 0.99, 0.985, -0.003, 0.001, 0.055), secao(0.088, 0.83, 0.8, -0.01, 0, 0.047), secao(0.115, 0.52, 0.48, -0.02, -0.005, 0.028), secao(0.127, 0.1, 0.09, -0.026, -0.008, 0.005)];
    m.loft(leve ? [todas[0]!, todas[2]!, todas[4]!, todas[5]!] : todas, 60);
    // pé curto
    const pe = noLado(0.815, 0.995);
    const topo: P3 = [x - L * 0.42, c[1] - A * 0.24, c[2] + 0.05];
    m.tinta(T.plastico);
    m.loft(
      ([[-0.1, 0.12, 0.05], [0.4, 0.1, 0.042], [1, 0.08, 0.042]] as const).map(([k, d, e]) => {
        const q = misturar3(pe, topo, k);
        return retArredondado(d, e, 0.016, leve ? 1 : 3).map(([a, b]): P3 => [q[0] + b * 0.2, q[1] + b, q[2] + a]);
      }),
      50,
      false,
    );
  });
  // repetidor: tira fina na frente da concha
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  seta.com(espelho, () =>
    seta.grade(
      faixa(0, 1, leve ? 2 : 6).map((k) => {
        const a = misturar(-0.04, -L * 0.515, k);
        const curva = 0.092 * Math.sqrt(Math.max(0, 1 - (Math.abs(a) / (L * 0.53)) ** 3));
        return [0.0065, -0.0065].map((b): P3 => [x - a, c[1] - 0.012 + b, c[2] + 0.018 + curva - (a * inc) / nz]);
      }),
      { fora: [0.3, 0, 1], limiar: 80, uv: (i, j) => [i, j * 0.4] },
    ),
  );
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.026 * k, 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.88);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.03, v[2] - 0.016], [0, v[1] - 0.005, v[2] - 0.012]], 0.009, 8);
}

// ------------------------------------------------------------ limpadores e antena

function limpadores(m: Malha) {
  const sobre = (a: number, v: number): P3 => soma(parabrisa.p(a, v), normalDe(parabrisa, a, v), 0.003);
  for (const [a0, larg] of [[0.9, 0.84], [0.02, 0.72]] as const) {
    const linha = faixa(0, 1, 6).map((k) => sobre(a0 - larg * k * 0.94, 0.045));
    const ae = a0 - larg;
    const e = parabrisa.p(ae, -0.01);
    const eixo: P3 = [e[0], e[1] + 0.002, e[2] + 0.012];
    const n = normalDe(parabrisa, ae, 0.03);
    m.tinta(T.acoPreto);
    m.com(base(eixo, n), () => m.loft([circulo(0.014, -0.012, 8), circulo(0.013, 0.008, 8), circulo(0.007, 0.012, 8)], 40));
    // braço chato que cai sobre o meio da palheta
    const meio = linha[3]!;
    m.tubo([soma(eixo, n, 0.006), soma(misturar3(eixo, meio, 0.45), n, 0.017), soma(meio, n, 0.015)], (i) => [0.008, 0.0065, 0.005][i]!, 5);
    // palheta: borracha em pé e a capa mais larga em cima
    m.tinta(T.borracha);
    const perfil: P2[] = [[-0.002, 0], [-0.0075, 0.007], [-0.004, 0.013], [0.004, 0.013], [0.0075, 0.007], [0.002, 0]];
    m.grade(linha.map((q, i) => {
      const t = normalizar(soma(linha[Math.min(6, i + 1)]!, linha[Math.max(0, i - 1)]!, -1));
      const l: P3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
      const k = i === 0 || i === 6 ? 0.55 : 1;
      return perfil.map(([a, h]) => soma(soma(q, l, a * k), n, h));
    }), { fora: n, limiar: 45 });
  }
}

function antena(m: Malha) {
  const b = sobreTeto(0, -0.72);
  m.tinta(T.plastico);
  m.com(base(soma(b, [0, 0.001, 0]), [0, 1, -0.06]), () => m.loft([[0.028, -0.004, 0], [0.025, 0.005, 0], [0.013, 0.014, -0.004], [0.006, 0.022, -0.009]].map(([r, z, d]) => circulo(r!, z!, 12).map(([x, y, q]): P3 => [x * 0.7, y + d!, q])), 60));
  m.tubo([soma(b, [0, 0.015, -0.006]), soma(b, [0, 0.1, -0.075]), soma(b, [0, 0.18, -0.135])], (i) => [0.0042, 0.0036, 0.0034][i]!, 6, { tampa: true });
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha) {
  const cx = (c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.318, -0.02], [1.5, 0.03, 1.8]);
  cx([0, 0.545, -1.62], [1.02, 0.03, 1.2]);
  cx([0, 0.315, 1.4], [0.86, 0.03, 1.1]);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.51, 1.99], [0.8, 0.39, 0.04]);
  for (const x of [-1, 1]) cx([x * 0.56, 0.51, 1.87], [0.4, 0.42, 0.04], 0, [0, x * 0.62, 0]);
  cx([0, 0.55, -2.13], [1.1, 0.26, 0.04]);
  if (m.leve) return;
  m.tinta(T.vazio, 0.3);
  for (const x of [-0.5, 0.5]) cx([x, 0.29, 0], [0.08, 0.04, 1.7], 0);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.245, 1.3], [0.7, 0.06, 0.14]);
  cx([0, 0.262, 1.12], [0.4, 0.1, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.38, 0.258, 1.33], [0.28, 0.028, 0.08], 0.01, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.32, 1.33], [x * 0.62, 0.314, 1.376]], 0.014, 7);
    // braço da suspensão de trás e feixe até o eixo
    cx([x * 0.56, 0.33, -1.1], [0.05, 0.06, 0.6], 0.012, [-0.1, 0, 0]);
    m.tubo([[x * 0.52, 0.33, -1.4], [x * 0.52, 0.56, -1.4]], 0.03, 8);
  }
  cx([0, 0.32, -1.376], [1.16, 0.075, 0.075], 0.02);
  // estepe embaixo da caçamba
  m.tinta(T.pneu, 0.5);
  m.com(new Matrix4().makeTranslation(0.05, 0.475, -1.84), () => m.loft([[0.16, 0.05], [0.26, 0.07], [0.29, 0.04], [0.29, -0.04], [0.26, -0.07], [0.16, -0.05]].map(([r, y]) => faixa(0, 1, 14).slice(0, 14).map((k): P3 => [r! * Math.cos(k * 6.2832), y!, r! * Math.sin(k * 6.2832)])), 40));
  // escapamento: cano, silencioso e ponteira curta do lado direito
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.27, 1.05], [-0.16, 0.285, 0.6], [-0.16, 0.285, -0.6], [-0.3, 0.3, -0.96], [-0.36, 0.38, -1.25], [-0.42, 0.37, -1.6]], 0.021, 8);
  m.tubo([[-0.16, 0.285, 0.1], [-0.16, 0.285, 0.08], [-0.16, 0.285, -0.3], [-0.16, 0.285, -0.32]], (i) => (i === 1 || i === 2 ? 0.045 : 0.03), 10, { tampa: true });
  m.tubo([[-0.42, 0.37, -1.58], [-0.5, 0.41, -1.95], [-0.52, 0.415, -2.12]], 0.021, 8);
}
