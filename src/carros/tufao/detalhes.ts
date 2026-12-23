/** Frente, laterais, teto e fundo do carro: tudo que não é chapa pintada. */
import { Euler, Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva } from '../comum/curva';
import { braco, macio, presoEm, risco } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { ABERTURAS, abertura, FAROL, frente, inverter, ralo, S_FRENTE, S_LINHAS, sVao, tf, TIRA, tiraBaixoEm } from './carroceria';
import type { Par } from './carroceria';
import { ARCO_D, ARCO_T, beiraTeto, corpo, deFrente, EIXO_D, EIXO_T, lado, noArco, noLado, normalCorpo, parabrisa, passosArco, teto, Y_RODA } from './forma';
import type { ArcoRoda } from './forma';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Lente lisa: um ponto só do relevo de prismas, bem no topo de um deles. */
export const uvLisa = (): P2 => [0.125, 0.125];
const atrasDe = (x: number, y: number, prof: number, mapa: Mapa = corpo): P3 => fundo(mapa, ...deFrente(x, y), prof);
const cx = (m: Malha, c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r, rot);

export function construirDetalhes(p: Pecas) {
  const m = p.paleta;
  ambos(p, (l) => {
    escudo(m);
    tiraDeLuz(p);
    farol(p, l);
    neblina(p);
    insercao(m);
    alargador(m, ARCO_D);
    alargador(m, ARCO_T);
    caixaDaRoda(m, ARCO_D, 0.415);
    caixaDaRoda(m, ARCO_T, 0.57);
    macaneta(m, 0.075, 1.125);
    macaneta(m, -0.82, 1.15);
    estribo(m);
    bagageiro(m);
    parabarro(m);
  });
  grade(m);
  insigniaTufao(m, soma(atrasDe(0, 0.932, 0, frente), [0, -0.004, 0.018]), normalizar([0, 0.03, 1]), 0.074);
  placaDaFrente(p);
  limpadores(m);
  antena(m);
  fundoDoCarro(m);
}

// ------------------------------------------------------------ frente

/** Preto brilhante em C: do farol fino, pelo lado da grade, até o farol de neblina. */
function escudo(m: Malha) {
  const e = 0.007;
  const xVao = 0.587 + e;
  const c: P2[] = [
    deFrente(0.455, 0.69), deFrente(0.6, 0.69), deFrente(0.7, 0.691), lado(2.155, 0.695), lado(2.17, 0.79), deFrente(0.7, 0.789), deFrente(xVao, 0.789),
    deFrente(xVao, 0.862), deFrente(0.587, 0.869), deFrente(0.587, 0.985), deFrente(0.594, 1.002), deFrente(0.61, 1.008), [sVao + 0.01, tiraBaixoEm.em(sVao + 0.01)],
    ...inverter(TIRA.baixo.filter(([s]) => s < sVao)), deFrente(0.42, 1.088), deFrente(0.405, 1.086), deFrente(0.455, 1.03),
  ];
  m.tinta(T.pretoBrilho);
  m.painel(corpo, m.leve ? ralo(c) : c, { us: S_LINHAS, vs: [0.74, 0.8, 0.87, 0.94, 1.0, 1.03].map(tf), prof: 0.009, furos: [deslocar(NEBLINA_LENTE(), -0.004)] });
}

/** Farol fino de três traços logo abaixo do capô. */
function tiraDeLuz(p: Pecas) {
  const m = p.paleta;
  const cima = new Curva(TIRA.cima);
  const [s0, s1] = [TIRA.baixo[0]![0], TIRA.baixo[TIRA.baixo.length - 1]![0]];
  const em = (k: number, h: number): P2 => {
    const s = misturar(s0, s1, k);
    return [s, misturar(tiraBaixoEm.em(s), cima.em(s), h)];
  };
  const cheia = [...faixa(0, 1, 9).map((k) => em(k, 0)), lado(1.955, 1.112), ...faixa(1, 0, 9).map((k) => em(k, 0.93))];
  const caixa = m.leve ? ralo(cheia) : cheia;
  m.tinta(T.pretoBrilho, 0.8);
  m.painel(corpo, caixa, { us: S_LINHAS, vs: [1.06, 1.08, 1.1, 1.12].map(tf), prof: 0.012 });
  // cada traço é um L deitado: linha comprida em cima e um degrau embaixo
  const traco = (a: number, b: number): P2[] => {
    const v = 0.026;
    return [em(a + v, 0.8), em((a + b) / 2, 0.8), em(b, 0.8), em(b - v, 0.2), em(a + (b - a) * 0.5, 0.2), em(a + (b - a) * 0.44, 0.45), em(a + 0.01, 0.45)];
  };
  for (const [a, b] of [[0.05, 0.36], [0.375, 0.68], [0.695, 0.93]] as const)
    p.farol.painel(corpo, traco(a, b), { us: S_LINHAS, vs: [], prof: 0.0085, uv: uvLente, borda: m.leve ? null : [[0, 0], [0.001, 0.004]] });
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.1);
  p.vidro.painel(corpo, caixa, { us: S_LINHAS, vs: [], prof: 0.004 });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.45);
}

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  m.tinta(T.pretoBrilho, 0.8);
  m.beirada(corpo, m.leve ? ralo(FAROL) : adensar(FAROL, 0.06), [[-0.006, 0.0065], [0.002, 0.0045], [0.007, 0.05]], { paraDentro: true, escurecer: false });
  m.tinta(T.plastico, 0.5);
  m.painel(corpo, ralo(deslocar(FAROL, -0.006)), { us: S_FRENTE, vs: [tf(0.92), tf(0.97)], prof: 0.05 });
  if (!m.leve) {
    // dois módulos de cima, cada um com lente e moldura
    for (const [x, y] of [[0.762, 0.984], [0.692, 0.968]] as const) {
      const b = base(atrasDe(x, y, 0.03), normalizar(soma(normalCorpo(...deFrente(x, y)), [0, 0, 1], 1.2)));
      const r = (k: number, z: number): P3[] => retArredondado(0.056 * k, 0.03 * k, 0.006 * k, 2).map(([a, c]) => [a, c, z]);
      m.tinta(T.cromado, 0.8);
      m.com(b, () => m.grade([r(1.12, -0.02), r(1.12, 0.004), r(1, 0.006), r(0.9, -0.004)], { fechaJ: true, fora: [0, 0, 1], limiar: 35 }));
      p.farol.com(b, () => p.farol.grade([r(0.9, -0.004), r(0.6, 0.002), r(0.05, 0.004)], { fechaJ: true, fora: [0, 0, 1], limiar: 70, uv: (i, j) => [j / 3, i / 2] }));
    }
  }
  // régua clara em Z, que desce de fora para dentro
  const regua: Par[] = [[0.8, 1.0], [0.745, 0.932], [0.625, 0.93], [0.612, 0.985]];
  m.tinta(T.liga);
  const pts = regua.map(([x, y]) => deFrente(Math.min(x, 0.79), y));
  if (!m.leve) risco(m, corpo, macio(pts.map((q, i) => [...q, i ? 0.02 : 0]), 3).slice(0, -1), 0.012, -0.02);
  // conjunto de baixo: refletor largo junto do escudo
  const baixo = arredondar([deFrente(0.602, 0.884), deFrente(0.735, 0.884), deFrente(0.72, 0.921), deFrente(0.602, 0.919)].map((q) => [...q, 0.006]), 0, 2);
  p.farol.painel(corpo, baixo, { us: S_FRENTE, vs: [], prof: 0.026, uv: (s, t) => [s * 14, t * 14], borda: m.leve ? null : [[0, 0], [0.002, 0.02]] });
  // seta na ponta de fora
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const ponta = arredondar([deFrente(0.75, 0.884), lado(2.2, 0.884), lado(2.194, 0.95), deFrente(0.762, 0.924)].map((q) => [...q, 0.006]), 0, 2);
  seta.painel(corpo, ponta, { us: S_LINHAS, vs: [], prof: 0.022, uv: uvLente, borda: m.leve ? null : [[0, 0], [0.002, 0.02]] });
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.13);
  p.vidro.painel(corpo, m.leve ? ralo(deslocar(FAROL, -0.002)) : deslocar(FAROL, -0.002), { us: S_FRENTE, vs: [0.93, 0.97, 1.01].map(tf), prof: 0.003 });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.45);
}

const NEBLINA_LENTE = (): P2[] => arredondar([deFrente(0.712, 0.714), lado(2.183, 0.716), lado(2.186, 0.768), deFrente(0.712, 0.767)].map((q) => [...q, 0.006]), 0, 2);
/** Ponta do C: moldura rebaixada e farol de neblina retangular. */
function neblina(p: Pecas) {
  const m = p.paleta;
  const c = m.leve ? ralo(NEBLINA_LENTE()) : adensar(NEBLINA_LENTE(), 0.045);
  m.tinta(T.consolePrata, 0.8);
  m.beirada(corpo, c, [[0, 0.0085], [0.004, 0.0065], [0.007, 0.0085], [0.009, 0.03]], { paraDentro: true, escurecer: false });
  p.farol.painel(corpo, deslocar(c, -0.0085), { us: S_LINHAS, vs: [], prof: 0.026, uv: (s, t) => [s * 14, t * 14] });
  p.vidro.corVertice(0.012, 0.013, 0.015, 0.36);
  p.vidro.painel(corpo, deslocar(c, -0.006), { us: S_LINHAS, vs: [], prof: 0.009 });
  p.vidro.corVertice(0.01, 0.014, 0.014, 0.45);
}

/** Corta os lados compridos: moldura fina em chapa curva precisa acompanhar a curva. */
export const adensar = (c: readonly P2[], passo: number): P2[] =>
  c.flatMap((a, i) => {
    const b = c[(i + 1) % c.length]!;
    const n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / passo));
    return faixa(0, 1, n).slice(0, n).map((k): P2 => [misturar(a[0], b[0], k), misturar(a[1], b[1], k)]);
  });
const ambosLados = (l: readonly P2[]) => [...l, ...inverter(l).filter(([s]) => s > 1e-6).map(([s, t]): P2 => [-s, t])];
/** As três aberturas com a tela de colmeia atrás. */
function grade(m: Malha) {
  const us = linhas(faixa(0, deFrente(0.42, 0.9)[0], 3), faixa(0, deFrente(0.42, 0.9)[0], 3).map((x) => -x));
  ABERTURAS.forEach((a, n) => {
    const c = m.leve ? ralo(ambosLados(abertura(a))) : ambosLados(abertura(a));
    m.tinta(T.plastico, 0.7);
    m.beirada(corpo, c, m.leve ? [[-0.003, -0.0105], [0.0115, 0.036]] : [[-0.003, -0.0105], [0.0035, -0.009], [0.009, -0.001], [0.0115, 0.036]], { paraDentro: true, escurecer: false });
    m.tinta(T.vazio, 0.12);
    m.painel(corpo, deslocar(c, -0.008), { us, vs: [], prof: 0.036 });
    // tela
    const [y0, y1] = a;
    const meio = (y0 + y1) / 2;
    const passo = 0.083;
    const h = (y1 - y0) / 4;
    m.tinta(T.pretoBrilho, 0.9);
    if (m.leve) {
      for (const d of [-h, 0, h]) risco(m, corpo, faixa(-0.4, 0.4, 2).map((x) => pontoF(x, meio + d)), 0.01, -0.012);
    } else {
      const zig = (y: number, amp: number, fase: number) => {
        const pts: P2[] = [];
        for (let i = -5; i <= 5; i++) {
          const x = i * passo + fase;
          for (const [dx, s] of [[-0.031, 1], [-0.0105, 1], [0.0105, -1], [0.031, -1]] as const) {
            const q = x + dx;
            if (Math.abs(q) < 0.418) pts.push(pontoF(q, y + s * amp));
          }
        }
        return pts;
      };
      // três fios: em cima, no meio e embaixo, com fases trocadas
      for (const [d, fase, amp] of [[h * 0.98, 0, 0.0105], [0, passo / 2, 0.0105], [-h * 0.98, 0, 0.0105]] as const) fio(m, zig(meio + d, amp, fase), 0.0105);
    }
    if (n === 2) {
      m.tinta(T.plastico);
      const z = atrasDe(0, meio, 0.006);
      cx(m, [0, meio, z[2] - 0.012], [0.142, y1 - y0 + 0.006, 0.03], 0.006);
    }
  });
}
const pontoF = (x: number, y: number): P2 => {
  const [s, t] = deFrente(Math.abs(x), y);
  return [x < 0 ? -s : s, t];
};
/** Fio da tela: fita com as duas beiradas viradas para dentro. */
function fio(m: Malha, linha: readonly P2[], larg: number) {
  const n = linha.length;
  m.grade(
    linha.map((q, i) => {
      const a = linha[Math.max(0, i - 1)]!;
      const b = linha[Math.min(n - 1, i + 1)]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const d: P2 = [(-(b[1] - a[1]) / l) * larg * 0.5, ((b[0] - a[0]) / l) * larg * 0.5];
      return ([[1, 0.02], [0, 0.0095], [-1, 0.02]] as const).map(([k, e]) => fundo(corpo, q[0] + d[0] * k, q[1] + d[1] * k, e));
    }),
    { fora: [0, 0, 1], limiar: 20 },
  );
}

/** Insígnia inventada: um funil de três lâminas, da mais larga para a mais estreita. */
export function insigniaTufao(m: Malha, c: P3, n: P3, r: number) {
  m.com(base(c, n), () => {
    const escudo = (k: number, z: number): P3[] => ([[-1.12, 1.02], [1.12, 1.02], [1.12, 0.72], [0.34, -0.92], [-0.34, -0.92], [-1.12, 0.72]] as const).map(([u, v]) => [u * r * k, v * r * k, z]);
    m.tinta(T.pretoBrilho);
    m.loft(m.leve ? [escudo(1, -0.03), escudo(1, 0)] : [escudo(1, -0.03), escudo(1, -0.004), escudo(0.95, 0)], 20);
    m.tinta(T.cromado);
    // cada lâmina é um pouco mais estreita e mais torta que a de cima
    ([[0.62, 1, 0.8, 0.36, 0.05], [0.12, 0.72, 0.52, 0.36, -0.05], [-0.42, 0.42, 0.16, 0.44, 0.1]] as const).forEach(([y, a, b, h, dx]) => {
      const q: P2[] = [[-a * 0.94, h * 0.62], [a, h * 0.38], [b, -h / 2], [-b, -h / 2]];
      const anel = (k: number, z: number): P3[] => q.map(([u, v]) => [(u * k + dx) * r, (y + v * k) * r, z]);
      if (m.leve) m.tampa(anel(1, 0.006), [0, 0, 1]);
      else m.loft([anel(1, -0.012), anel(1, 0.004), anel(0.86, 0.009)], 20);
    });
  });
}

// ------------------------------------------------------------ para-choque preto do meio

const zInserto = new Curva([[-0.2, 2.4935], [0, 2.495], [0.2, 2.4935], [0.4, 2.483], [0.52, 2.463], [0.6, 2.432], [0.67, 2.385], [0.74, 2.325], [0.8, 2.262]]);
const recuoInserto = new Curva([[0.36, 0.2], [0.39, 0.115], [0.42, 0.052], [0.45, 0.018], [0.5, 0.002], [0.56, 0], [0.62, 0.001], [0.65, 0.008], [0.668, 0.022], [0.68, 0.046]]);
const xInserto = new Curva([[0.36, 0.76], [0.425, 0.755], [0.475, 0.735], [0.545, 0.7], [0.605, 0.668], [0.655, 0.628], [0.676, 0.572]]);
const superInserto: Mapa = { sinal: 1, p: (x, y) => [x, y, zInserto.em(Math.abs(x)) - recuoInserto.em(y)] };
function insercao(m: Malha) {
  const ys = m.leve ? [0.68, 0.655, 0.585, 0.475, 0.42, 0.365] : [0.68, 0.668, 0.655, 0.635, 0.585, 0.53, 0.475, 0.445, 0.42, 0.395, 0.365];
  m.tinta(T.pretoBrilho);
  m.grade(
    ys.map((y) => {
      const xb = xInserto.em(y);
      const meio = (m.leve ? [0, 0.3, 0.52] : [0, 0.18, 0.36, 0.48, 0.56]).map((x) => superInserto.p(x * ((xb - 0.035) / 0.6), y));
      const quina = superInserto.p(xb - 0.022, y);
      const pe = y > 0.42 ? atrasDe(xb + 0.006, y, 0.006) : soma(quina, [0.03, 0, -0.09]);
      return [...meio, soma(quina, [-0.006, 0, 0.0]), soma(quina, [0, 0, -0.008]), pe];
    }),
    { fora: [0, 0.2, 1], limiar: 32, ao: (i) => (ys[i]! < 0.4 ? 0.5 : 1) },
  );
  // quadro cor de titânio com o rasgo comprido
  const K = (l: readonly (readonly [number, number, number?])[]) => macio(l, 3);
  const fora = K([[0, 0.566], [0.3, 0.566], [0.572, 0.566, 0.008], [0.634, 0.512, 0.008], [0.622, 0.45, 0.012], [0.4, 0.438], [0, 0.438]]);
  const rasgo = arredondar([[0.235, 0.478, 0.006], [0.4, 0.478], [0.566, 0.482, 0.006], [0.584, 0.506, 0.006], [0.553, 0.535, 0.006], [0.4, 0.535], [0.212, 0.535, 0.006]], 0, 3);
  const centro = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;
  m.tinta(T.consolePrata);
  m.painel(superInserto, m.leve ? ralo(fora) : fora, { us: [0.15, 0.3, 0.4, 0.48, 0.55], vs: [0.45, 0.475, 0.5, 0.54], prof: -0.009, furos: [m.leve ? ralo(rasgo) : rasgo], borda: m.leve ? null : [[0, 0], [0.003, 0.002], [0.004, 0.012]], parado: centro });
  // bandeja de baixo, virada para trás
  m.tinta(T.plastico, 0.6);
  m.grade([0, 0.3, 0.55, 0.72].map((x) => [[0.4, -0.12], [0.352, -0.2], [0.35, -0.4], [0.36, -0.6]].map(([y, d]): P3 => [x, y! + (x > 0.6 ? 0.03 : 0), Math.min(2.4, zInserto.em(x)) + d! + 0.02])), { fora: [0, -1, 0.6], limiar: 40 });
}

function placaDaFrente(p: Pecas) {
  const b = base([0, 0.6, 2.512], [0, 0.02, 1]);
  p.paleta.tinta(T.plastico);
  p.paleta.com(b, () => p.paleta.caixa([0, 0, -0.008], [0.408, 0.138, 0.016], 0.003));
  p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0012], 0.4, 0.13, [0, 0, 0], JANELA.placa));
}

// ------------------------------------------------------------ rodas

/** Alargador preto em volta da caixa de roda: duas dobras e a aba que vira para dentro. */
function alargador(m: Malha, a: ArcoRoda) {
  const n = m.leve ? 11 : 21;
  const perfil: readonly Par[] = m.leve ? [[-0.012, -0.004], [0.012, 0.0145], [0.7, 0.0325], [1, 0.022]] : [[-0.012, -0.004], [0.0, 0.011], [0.05, 0.0165], [0.45, 0.029], [0.7, 0.0325], [0.735, 0.0245], [1, 0.0235]];
  const np = perfil.length;
  const ks = linhas(m.leve ? [0, 1] : [0, 0.012, 0.988, 1], passosArco(a, n).filter((k) => k > 0.02 && k < 0.98));
  const linha = ks.map((k) => {
    const some = suave(Math.min(k, 1 - k) / 0.03);
    const l = perfil.map(([f, h]): P3 => {
      const [z, y] = noArco(a, k, f);
      return fundo(corpo, ...lado(z, y), -h * misturar(0.45, 1, some));
    });
    const u = l[l.length - 1]!;
    return [...l, ...(m.leve ? [] : [soma(u, [-0.012, 0.002, 0])]), soma(u, [-0.075, 0.006, 0])];
  });
  m.tinta(T.pretoBrilho);
  m.grade(linha, { fora: [1, 0.2, 0], limiar: 28, ao: (_i, j) => (j < np ? 1 : j === np && !m.leve ? 0.7 : 0.25) });
  m.grade([linha[0]!.slice(0, np), linha[0]!.slice(0, np).map((q) => soma(q, [-0.05, 0, 0]))], { fora: [0, -1, 0], limiar: 60 });
  m.grade([linha[linha.length - 1]!.slice(0, np), linha[linha.length - 1]!.slice(0, np).map((q) => soma(q, [-0.05, 0, 0]))], { fora: [0, -1, 0], limiar: 60 });
}

/** Caixa de roda: segue o recorte do alargador, que é mais quadrado que um círculo. */
function caixaDaRoda(m: Malha, a: ArcoRoda, xDentro: number) {
  const eixo = a === ARCO_D ? EIXO_D : EIXO_T;
  const ks = passosArco(a, m.leve ? 7 : 12);
  const anel = (x: (z: number, y: number) => number, k: number): P3[] =>
    [a.abre.p(0), ...ks.slice(1, -1).map((q) => a.abre.p(q * a.abre.fim)), a.abre.p(a.abre.fim)].map(([z, y], i, l) => {
      const [dz, dy] = [z - eixo, y - Y_RODA];
      const r = Math.hypot(dz, dy);
      const yy = i === 0 || i === l.length - 1 ? 0.36 : Y_RODA + dy * ((r + k) / r);
      return [x(z, y), yy, eixo + dz * ((r + k) / r)];
    });
  m.tinta(T.vazio, 0.16);
  const fora = (z: number, y: number) => noLado(z, y)[0] - 0.05;
  const dentro = anel(() => xDentro, -0.02);
  m.grade([anel(fora, 0.034), ...(m.leve ? [] : [anel(() => misturar(0.87, xDentro, 0.4), 0.02)]), anel(() => xDentro + 0.03, 0.01), dentro, dentro.map((q): P3 => [q[0] - 0.001, Math.min(q[1], 0.5), eixo + (q[2] - eixo) * 0.05])], { fora: [0.4, -1, 0], limiar: 40 });
}

function parabarro(m: Malha) {
  m.tinta(T.borracha);
  cx(m, [0.775, 0.42, -2.075], [0.27, 0.23, 0.008], 0, [0.1, 0, 0]);
  cx(m, [0.8, 0.41, 1.075], [0.24, 0.17, 0.008], 0, [0.1, 0, 0]);
}

// ------------------------------------------------------------ lateral

/** Maçaneta preta de alça, com a concha dos dedos atrás. */
function macaneta(m: Malha, z: number, y: number) {
  m.com(presoEm(corpo, ...lado(z, y)), () => {
    if (m.leve) {
      m.tinta(T.pretoBrilho);
      return m.caixa([0, 0.004, 0.012], [0.22, 0.03, 0.026], 0);
    }
    m.tinta(T.pretoBrilho, 0.8);
    const anel = (k: number, d: number): P3[] => retArredondado(0.15 * k, 0.062 * (k > 0.99 ? k : k * 0.96), 0.024 * k, 2).map(([a, b]) => [a - 0.012, b - 0.004, d]);
    m.grade([anel(1.05, -0.0005), anel(1.03, 0.0028), anel(0.96, 0.0028), anel(0.9, 0.0008), anel(0.04, 0.0006)], { fechaJ: true, fora: [0, 0, 1], limiar: 60, ao: (i) => [1, 1, 0.8, 0.3, 0.15][i]! });
    m.tinta(T.pretoBrilho);
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, 0.36, 2).map(([a, c]) => [x, c * h + 0.004, d + a * e]);
    m.loft([secao(-0.098, 0.016, 0.006, 0.004), secao(-0.092, 0.027, 0.014, 0.01), secao(-0.06, 0.03, 0.018, 0.02), secao(0, 0.03, 0.014, 0.0275), secao(0.055, 0.03, 0.016, 0.0225), secao(0.08, 0.028, 0.016, 0.011), secao(0.086, 0.018, 0.008, 0.004)], 45);
    m.caixa([0.108, 0.004, 0.006], [0.036, 0.029, 0.016], 0.004);
  });
}

/** Estribo em degrau, com ranhuras em cima e friso claro na beirada. */
function estribo(m: Malha) {
  const perfil: Par[] = [[0.74, 0.43], [0.8, 0.433], [0.93, 0.431], [0.953, 0.426], [0.965, 0.408], [0.96, 0.385], [0.93, 0.355], [0.86, 0.345], [0.74, 0.36]];
  const zs = m.leve ? [1.03, 0.94, -0.94, -1.04] : [1.03, 1.0, 0.94, -0.94, -1.01, -1.04];
  const secao = (z: number): P3[] => {
    const k = Math.max(0, (Math.abs(z) - 0.94) / 0.1);
    return perfil.map(([x, y]) => [misturar(x, 0.74, k * 0.85), y, z]);
  };
  m.tinta(T.plastico);
  m.loft(zs.map((z) => (m.leve ? secao(z).filter((_, i) => [0, 2, 4, 6, 8].includes(i)) : secao(z))), 30);
  // piso ranhurado
  m.tinta(T.plasticoGasto, 0.7);
  for (const x of m.leve ? [] : [0.835, 0.86, 0.885, 0.91]) cx(m, [x, 0.434, 0], [0.013, 0.006, 1.84]);
  m.tinta(T.vazio, 0.4);
  if (!m.leve) for (let i = 0; i < 9; i++) cx(m, [0.872, 0.4346, 0.8 - i * 0.2], [0.1, 0.0035, 0.012]);
  if (m.leve) return;
  m.tinta(T.consolePrata, 0.9);
  m.tubo([[0.955, 0.3915, 0.94], [0.955, 0.3915, -0.94]], 0.007, 5);
  m.tinta(T.acoPreto, 0.4);
  for (const z of [0.75, -0.75]) cx(m, [0.66, 0.39, z], [0.3, 0.03, 0.05]);
}

/** Barra de teto: nasce rente na frente, sobe e corre reta até o fim da cabine. */
function bagageiro(m: Malha) {
  const alto = new Curva([[-1.02, 0.004], [-0.95, 0.022], [-0.8, 0.034], [0, 0.034], [0.2, 0.03], [0.36, 0.008], [0.4, 0.001]]);
  const zs = m.leve ? [0.39, 0.2, -0.85, -1.01] : [0.395, 0.36, 0.3, 0.2, 0.05, -0.2, -0.5, -0.75, -0.88, -0.97, -1.01];
  m.tinta(T.pretoBrilho);
  m.loft(
    zs.map((z): P3[] => {
      const b = beiraTeto(z);
      const h = Math.max(0.002, alto.em(z));
      const c: P3 = [b[0] - 0.035, b[1] + 0.012, z];
      return ([[-0.021, -0.008], [-0.017, h + 0.006], [-0.006, h + 0.014], [0.008, h + 0.012], [0.016, h * 0.9], [0.021, -0.012]] as const).map(([x, y]) => [c[0] + x - h * 0.15, c[1] + y, z]);
    }),
    40,
  );
}

// ------------------------------------------------------------ espelhos

/** Retrovisor grande e quadrado, preto, com repetidor de seta na quina. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const m = p.paleta;
  const c = pose.centro;
  const A = pose.altura + 0.026;
  const Lg = pose.largura + 0.026;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(Lg * k, A * k, pose.raio * 1.2 * k, m.leve ? 1 : 3).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    m.grade(m.leve ? [anel(0.9, 0.005), anel(1, -0.012)] : [anel(0.88, -0.01), anel(0.9, 0.005), anel(0.955, 0.0075), anel(1, 0.003), anel(1, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  const nz = Math.abs(pose.normal[2]);
  const inc = pose.normal[0] * l;
  m.tinta(T.pretoBrilho);
  m.com(espelho, () => {
    const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number): P3[] =>
      retArredondado(Lg * kl, A * ka, r, m.leve ? 1 : 4).map(([a, b]) => [x - a + dx, c[1] + b + dy, c[2] + dz + (b * pose.normal[1] - a * inc) / nz]);
    if (m.leve) m.loft([secao(0.002, 1.005, 1.005, 0, 0, 0.036), secao(0.05, 1.01, 1.01, -0.002, 0, 0.04), secao(0.12, 0.78, 0.78, -0.016, -0.004, 0.036), secao(0.138, 0.4, 0.4, -0.024, -0.006, 0.02)], 60);
    else m.loft([secao(0.002, 1.005, 1.005, 0, 0, 0.036), secao(0.012, 1.03, 1.03, 0, 0, 0.038), secao(0.05, 1.01, 1.01, -0.002, 0, 0.04), secao(0.09, 0.93, 0.93, -0.008, -0.002, 0.04), secao(0.12, 0.78, 0.78, -0.016, -0.004, 0.036), secao(0.134, 0.55, 0.56, -0.022, -0.005, 0.026), secao(0.138, 0.05, 0.05, -0.026, -0.006, 0.001)], 60);
    // braço: sai da moldura preta da porta e entra por baixo da concha
    const pe = noLado(0.765, 1.268);
    const topo: P3 = [x - 0.055, c[1] - A * 0.33, c[2] + 0.095];
    m.loft(
      ([[-0.03, 0.12, 0.062], [0.3, 0.1, 0.052], [0.7, 0.08, 0.044], [1, 0.07, 0.044]] as const).map(([k, d, e]) => {
        const q = misturar3(pe, topo, k);
        const g = misturar(0.3, 1.2, Math.max(0, k));
        return retArredondado(d, e, 0.018, m.leve ? 1 : 2).map(([a, b]): P3 => [q[0] - b * Math.sin(g), q[1] + b * Math.cos(g), q[2] + a]);
      }),
      50,
      false,
    );
  });
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const xf = x + Lg * 0.505;
  seta.com(espelho, () => seta.grade([[0.012, 0], [0.05, -0.001], [0.085, -0.008], [0.105, -0.018]].map(([dz, dx]) => [0.007, -0.007].map((dy): P3 => [xf + dx! + 0.0035, c[1] + 0.02 + dy, c[2] + dz! + 0.01])), { fora: [1, 0, 0], uv: (i, j) => [i, j * 0.4] }));
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const Lg = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(Lg * misturar(1, k, 0.25), A * k, 0.028 * k, m.leve ? 1 : 4).map(([a, b]) => [a, b, z]);
    m.grade(m.leve ? [anel(0.9, -0.0008), anel(1, -0.01), anel(0.7, -0.024), anel(0.03, -0.028)] : [anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.93);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.03, v[2] - 0.016], [0, v[1] - 0.005, v[2] - 0.012]], 0.009, 8);
}

// ------------------------------------------------------------ limpadores e antena

function limpadores(m: Malha) {
  const sobre = (a: number, v: number): P3 => soma(parabrisa.p(a, v), normalDe(parabrisa, a, v), 0.003);
  for (const [a0, larg] of [[0.9, 0.9], [-0.04, 0.78]] as const) {
    const linha = faixa(0, 1, m.leve ? 2 : 6).map((k) => sobre(a0 - larg * k * 0.92, 0.022 + 0.012 * k));
    const ae = a0 - larg;
    const e = parabrisa.p(ae, -0.012);
    braco(m, [e[0], e[1] - 0.002, e[2] + 0.01], linha, normalDe(parabrisa, ae, 0.02));
  }
}

function antena(m: Malha) {
  const b = teto.p(0, 0.1);
  m.tinta(T.plastico);
  m.com(base(b, normalDe(teto, 0, 0.1)), () => m.loft([[0.03, -0.004, 0.0], [0.027, 0.004, 0.0], [0.016, 0.018, -0.004], [0.007, 0.03, -0.008]].map(([r, z, d]) => circulo(r!, z!, 10).map(([x, y, q]): P3 => [x * 0.62, y + d!, q])), 60));
  m.tubo([soma(b, [0, 0.022, -0.012]), soma(b, [0, 0.1, -0.05]), soma(b, [0, 0.185, -0.088])], (i) => [0.004, 0.003, 0.0026][i]!, 6, { tampa: true });
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha) {
  m.tinta(T.vazio, 0.25);
  cx(m, [0, 0.45, 0.0], [1.6, 0.05, 1.95]);
  cx(m, [0, 0.5, 1.5], [0.78, 0.05, 1.3]);
  // longarinas
  m.tinta(T.acoPreto, 0.35);
  for (const x of [-0.375, 0.375]) {
    cx(m, [x, 0.42, 1.2], [0.075, 0.12, 2.0]);
    cx(m, [x * 1.28, 0.47, -1.2], [0.075, 0.13, 3.0]);
  }
  if (m.leve) {
    cx(m, [0, Y_RODA, EIXO_T], [1.3, 0.1, 0.1], 0.03);
    cx(m, [0, 0.36, EIXO_D], [0.7, 0.12, 0.2], 0.03);
    return;
  }
  for (const z of [2.05, 0.3, -0.7, -2.45]) cx(m, [0, 0.45, z], [0.9, 0.08, 0.08]);
  // eixo rígido, diferencial e feixe de molas atrás
  m.tubo([[-0.66, Y_RODA, EIXO_T], [0.66, Y_RODA, EIXO_T]], 0.044, 8);
  m.com(new Matrix4().makeTranslation(0.0, 0.375, EIXO_T), () => m.loft([-0.13, -0.09, 0, 0.09, 0.13].map((z, i) => circulo([0.06, 0.125, 0.152, 0.13, 0.05][i]!, z, 14)), 60));
  for (const x of [-0.56, 0.56]) {
    m.tubo([[x, 0.5, -0.92], [x, 0.415, -1.3], [x, 0.36, EIXO_T], [x, 0.43, -1.9], [x, 0.54, -2.3]], 0.026, 5);
    m.tubo([[x * 0.8, 0.3, EIXO_T - 0.06], [x * 0.72, 0.72, EIXO_T - 0.2]], 0.026, 8);
  }
  m.tubo([[0, 0.4, EIXO_T + 0.12], [0.02, 0.44, 0.1], [0.06, 0.42, 1.1]], 0.033, 7);
  // suspensão da frente: braços, semieixos, protetor de cárter e diferencial
  cx(m, [0.05, 0.37, EIXO_D], [0.34, 0.2, 0.24], 0.05);
  for (const l of [-1, 1]) {
    m.tubo([[l * 0.2, 0.39, EIXO_D], [l * 0.64, Y_RODA, EIXO_D]], 0.02, 8);
    m.tubo([[l * 0.3, 0.33, EIXO_D + 0.2], [l * 0.63, 0.29, EIXO_D], [l * 0.3, 0.33, EIXO_D - 0.22]], 0.022, 6);
    m.tubo([[l * 0.36, 0.6, EIXO_D + 0.13], [l * 0.6, 0.62, EIXO_D], [l * 0.36, 0.6, EIXO_D - 0.13]], 0.016, 6);
  }
  m.tinta(T.acoPreto, 0.7);
  m.grade([-0.3, 0, 0.3].map((x) => [[0.38, 2.24], [0.285, 2.08], [0.26, 1.7], [0.28, 1.36]].map(([y, z]): P3 => [x, y!, z!])), { fora: [0, -1, 0], limiar: 60 });
  // escapamento
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.24, 0.4, 1.1], [-0.26, 0.36, 0.7], [-0.26, 0.36, -0.9], [-0.3, 0.52, -1.35], [-0.32, 0.53, -1.8], [-0.4, 0.45, -2.2], [-0.62, 0.42, -2.42], [-0.72, 0.4, -2.52]], 0.03, 7);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, 0)).setPosition(-0.26, 0.37, -0.35), () => m.loft([[0.04, -0.34], [0.085, -0.32], [0.09, -0.29], [0.09, 0.29], [0.085, 0.32], [0.04, 0.34]].map(([r, z]) => circulo(r!, z!, 12)), 40));
}
