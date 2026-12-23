/** Faróis, grade, lanternas, maçanetas, espelhos, limpadores, antena e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import { deslocar, faixa, fundo, misturar, misturar3, normalDe, normalizar, retArredondado, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva } from '../comum/curva';
import { braco, macio, presoEm } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { BARRA, choqueD, choqueT, contornoBoca, contornoBolso, FAROL_BAIXO, FAROL_FORA, FUNDO_PLACA, pontaAerofolio, ralo, S_LINHAS, suavizar, tampaT, yFrenteCapo } from './carroceria';
import { alturaTeto, ARCO_D, ARCO_T, capo, corpo, deFrente, deTras, lado, noLado, normalCorpo, parabrisa, S_FIM, tf, tt } from './forma';
import { JANELAS } from './mostradores';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Ponto [x, y, z] medido na chapa. Na quina vale o z, no resto vale o x. */
const naFrente = ([x, y, z]: P3): P2 => (z < 1.93 ? lado(z, y) : deFrente(x, y));
const naTras = ([x, y, z]: P3): P2 => (z > -2.06 ? lado(z, y) : deTras(x, y));
const atrasDe = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deFrente(x, y), prof);

export function construirDetalhes(p: Pecas) {
  ambos(p, (l) => {
    grade(p);
    farol(p, l);
    boca(p);
    bolso(p, l);
    frisosDaFrente(p.paleta);
    lanterna(p, l);
    traseiraBaixa(p);
    soleira(p.paleta);
    macaneta(p, -0.012, 1.057);
    macaneta(p, -1.072, 1.1);
    caixaDeRoda(p.paleta, ARCO_D, 0.45);
    caixaDeRoda(p.paleta, ARCO_T, 0.64);
    if (!p.paleta.leve) sensores(p.paleta);
  });
  const nc = normalDe(capo, 0, 2.2);
  emblema(p.paleta, soma(capo.p(0, 2.205), nc, 0.004), normalizar([0, nc[1] * 0.4, 1]), 0.03);
  placas(p);
  tampaCombustivel(p);
  limpadores(p.paleta);
  luzAlta(p);
  antena(p.paleta);
  fundoDoCarro(p.paleta);
}

/** Friso de seção variável que segue uma linha da chapa. `perfil`: [posição na largura de -1 a 1, altura]. */
function tira(m: Malha, mapa: Mapa, linha: readonly P2[], largura: readonly number[] | number, perfil: readonly P2[], limiar = 50) {
  if (m.leve) {
    // parado: metade dos pontos e só a face de cima
    const fica = linha.map((_, i) => i).filter((i) => i % 2 === 0 || i === linha.length - 1);
    if (typeof largura !== 'number') largura = fica.map((i) => (largura as readonly number[])[i]!);
    linha = fica.map((i) => linha[i]!);
    const alto = Math.max(...perfil.map(([, h]) => h));
    if (perfil.length > 3) perfil = [[1, Math.min(0, perfil[0]![1])], [0.7, alto], [-0.7, alto], [-1, Math.min(0, perfil[perfil.length - 1]![1])]];
  }
  const n = linha.length;
  m.grade(
    linha.map((q, i) => {
      const a = linha[Math.max(0, i - 1)]!;
      const b = linha[Math.min(n - 1, i + 1)]!;
      const c = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const w = (typeof largura === 'number' ? largura : largura[i]!) / 2;
      const d: P2 = [(-(b[1] - a[1]) / c) * w, ((b[0] - a[0]) / c) * w];
      return perfil.map(([k, h]) => fundo(mapa, q[0] + d[0] * k, q[1] + d[1] * k, -h));
    }),
    { fora: normalDe(mapa, ...linha[n >> 1]!), limiar },
  );
}
const caixote = (l: number, a: number): P2[] => [[-l / 2, -a / 2], [l / 2, -a / 2], [l / 2, a / 2], [-l / 2, a / 2]];
const PERFIL_FRISO: P2[] = [[1, -0.012], [1, 0.003], [0.7, 0.0068], [-0.7, 0.0068], [-1, 0.003], [-1, -0.012]];

// ------------------------------------------------------------ grade

/** Fileiras de colmeias baixas e desencontradas, cada uma com uma sobrancelha clara. */
const FILEIRAS: [number, number][] = [[0.945, 0], [0.8995, 0.5], [0.854, 0]];
const PASSO = 0.1075;
function grade(p: Pecas) {
  const m = p.paleta;
  const xs = [0, 0.12, 0.24, 0.34, 0.42, 0.47];
  // fundo escuro atrás de tudo, do capô até a fenda de baixo
  m.tinta(T.vazio, 0.1);
  m.grade([...xs, 0.53].map((x) => ([[0.995, 0.012], [0.99, 0.05], [0.76, 0.05], [0.757, 0.012]] as P2[]).map(([y, d]) => atrasDe(x, y, d))), { fora: [0, 0, 1], limiar: 40 });
  // tela de colmeia
  const [u0, v0, u1, v1] = JANELAS.colmeia;
  const largura = deFrente(0.5, 0.88)[0];
  p.placas.painel(corpo, [deFrente(0, 0.8), ...[0.15, 0.3, 0.45, 0.485].map((x) => deFrente(x, 0.8)), deFrente(0.5, 0.84), deFrente(0.5, 0.975), ...[0.3, 0.15, 0].map((x) => deFrente(x, 0.975))], {
    us: S_LINHAS, vs: [tf(0.88)], prof: 0.03, uv: (s, t) => [misturar(u0, u1, Math.min(1, s / largura)), misturar(v0, v1, (t - tf(0.8)) / (tf(0.975) - tf(0.8)))],
  });
  // molduras: preto brilhante entre as colmeias e a sobrancelha acetinada
  for (const [i, [y, desl]] of FILEIRAS.entries()) {
    for (let k = 0; k < 5; k++) {
      const c = (k + desl) * PASSO;
      const [a, b] = [Math.max(0, c - 0.0465), Math.min(c + 0.0465, y > 0.87 ? 0.462 : 0.452)];
      if (b - a < 0.03) continue;
      const inteiroE = a > 0;
      const linha: P2[] = [...(inteiroE ? [[a, y - 0.0125], [a + 0.003, y - 0.002], [a + 0.012, y + 0.0035]] : [[0, y + 0.0035]]), [(a + b) / 2, y + 0.0035], [b - 0.012, y + 0.0035], [b - 0.003, y - 0.002], [b, y - 0.0125]].map(([x, h]) => deFrente(x!, h!));
      m.tinta(T.ligaDiamante, [0.95, 0.85, 0.8][i]);
      tira(m, corpo, linha, linha.map((_, j) => (j === 0 && inteiroE) || j === linha.length - 1 ? 0.002 : 0.0058), [[1, -0.026], [1, -0.008], [-1, -0.007], [-1, -0.026]], 60);
    }
  }
  if (m.leve) return;
  m.tinta(T.pretoBrilho, 0.8);
  for (const y of [0.9185, 0.873]) tira(m, corpo, [0, 0.15, 0.3, 0.455].map((x) => deFrente(x, y)), 0.007, [[1, -0.03], [0.8, -0.0125], [-0.8, -0.0125], [-1, -0.03]], 50);
}

/** Frisos acetinados: em volta da grade, por baixo e por cima do farol, na barra e no queixo. */
function frisosDaFrente(m: Malha) {
  m.tinta(T.ligaDiamante);
  const n = m.leve ? 7 : 14;
  const L3 = (l: readonly (readonly number[])[], larg: number[]) => {
    const l2 = l.map(([x, y, z]) => naFrente([x!, y!, z ?? 9]));
    const pts = suavizar(l2, n);
    const k = new Curva(larg.map((w, i): P2 => [i, w]));
    return [pts, pts.map((_, i) => Math.max(0.002, k.em((i / (pts.length - 1)) * (larg.length - 1))))] as const;
  };
  // de baixo: reto no centro, sobe no canto da grade e corre sob o farol
  const baixo: P2[] = [0, 0.15, 0.3, 0.4, 0.44].map((x) => deFrente(x, 0.7965));
  tira(m, corpo, [...baixo, ...[[0.462, 0.8015], [0.4745, 0.8165], [0.488, 0.831], [0.506, 0.841], [0.54, 0.8455]].map(([x, y]) => deFrente(x!, y!))], 0.0135, PERFIL_FRISO);
  const [b2, w2] = L3([[0.54, 0.8455], [0.58, 0.8495], [0.645, 0.8555], [0.7, 0.8615], [0.746, 0.8665], [0.775, 0.871, 1.95], [0.7905, 0.8765, 1.905]], [0.0135, 0.0145, 0.0145, 0.014, 0.0135, 0.012, 0.004]);
  tira(m, corpo, b2, w2, PERFIL_FRISO);
  const [c2, wc] = L3([[0, 0.9735], [0.2, 0.974], [0.38, 0.974], [0.47, 0.9725], [0.53, 0.9715], [0.58, 0.9795], [0.64, 0.988], [0.69, 0.9945], [0.73, 0.998, 1.86], [0.765, 0.996, 1.815], [0.796, 0.983, 1.762]], [0.01, 0.01, 0.01, 0.01, 0.011, 0.014, 0.018, 0.021, 0.024, 0.027, 0.012]);
  tira(m, corpo, c2, wc, PERFIL_FRISO);
  // filete em cima da barra
  tira(m, choqueD, [0, 0.13, 0.26, 0.36, 0.45, 0.5, 0.532].map((x) => deFrente(x, BARRA.y1 - 0.001)), 0.0075, [[1, -0.004], [0.8, 0.0014], [-0.8, 0.0014], [-1, -0.004]]);
  // friso do queixo, pontudo no fim
  const xs = [0, 0.15, 0.3, 0.42, 0.5, 0.58, 0.65, 0.685, 0.7];
  tira(m, choqueD, xs.map((x) => deFrente(x, misturar(0.3555, 0.3585, x / 0.7))), xs.map((_, i) => [0.034, 0.034, 0.034, 0.033, 0.03, 0.026, 0.022, 0.013, 0.003][i]!), [[1, -0.004], [0.9, 0.0035], [0, 0.006], [-0.9, 0.0035], [-1, -0.004]], 40);
}

// ------------------------------------------------------------ farol

const LENTE: P3[] = [[0.53, 0.8615, 2.155], [0.529, 0.93, 2.147], [0.54, 0.953, 2.136], [0.565, 0.962, 2.118], [0.654, 0.9695, 2.04], [0.72, 0.9765, 1.93], [0.762, 0.98, 1.842], [0.789, 0.965, 1.817], [0.8, 0.962, 1.785], [0.806, 0.922, 1.832], [0.7975, 0.888, 1.88], [0.77, 0.8815, 1.94], [0.671, 0.8705, 2.072]];
const RAIO_LENTE = [0.004, 0.02, 0.02, 0, 0, 0, 0.02, 0.006, 0.006, 0, 0.012, 0, 0];

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const c = ralo(m, corpo, macio(LENTE.map((q, i) => [...naFrente(q), RAIO_LENTE[i]])), undefined, 0.004).c;
  const vs = [0.92].map(tf);
  // máscara preta que liga a grade ao farol e fecha até o para-lama
  const xs = [0.735, 0.7, 0.65, 0.6, 0.53, 0.462];
  const mascara: P2[] = [deFrente(0.462, 0.8), ...FAROL_BAIXO.slice(1).map(naFrente), ...FAROL_FORA.map(naFrente), lado(1.79, 1.006), ...xs.map((x) => deFrente(x, yFrenteCapo.em(x) - 0.005))];
  m.tinta(T.pretoBrilho, 0.85);
  m.painel(corpo, ralo(m, corpo, mascara).c, { us: S_LINHAS, vs, prof: 0.0065, furos: [c], borda: m.leve ? undefined : [[0, 0], [0.001, 0.001], [0.0015, 0.02]] });
  // carcaça
  m.tinta(T.pretoBrilho, 0.6);
  m.beirada(corpo, c, m.leve ? [[0, 0.005], [0.006, 0.05]] : [[0, 0.005], [0.003, 0.012], [0.008, 0.05]], { paraDentro: true, escurecer: false });
  m.tinta(T.ligaPreta, 0.5);
  m.painel(corpo, deslocar(c, -0.002), { us: S_LINHAS, vs, prof: 0.05 });
  // refletores: três lâminas inclinadas do lado de fora
  const lamina = (x0: number, z0: number, w: number, dx: number, prof: number): P2[] => {
    const q = (k: number, y: number): P2 => { const [s] = naFrente([x0 + k, 0.92, z0]); return [s, tf(y)]; };
    const [s0] = q(0, 0.92);
    return macio([[s0 - dx, tf(0.886), 0.004], [s0 + dx, tf(0.95), 0.004], [s0 + dx + w, tf(0.95), 0.004], [s0 - dx + w, tf(0.886), 0.004]], 2).map((e) => [e[0], e[1] + prof * 0]);
  };
  if (!m.leve) {
    for (const [x, z, w] of [[0.708, 2.02, 0.034], [0.742, 1.95, 0.04], [0.777, 1.88, 0.044]] as const) {
      const b = lamina(x, z, w, 0.017, 0);
      p.farol.painel(corpo, b, { us: S_LINHAS, vs: [], prof: 0.026, uv: (s, t) => [s * 12, t * 12], borda: [[0, 0], [0.001, 0.003], [0.001, 0.024]] });
      m.tinta(T.ligaDiamante, 0.8);
      m.beirada(corpo, b, [[0.0015, 0.026], [0.0032, 0.0225], [0.0052, 0.026]], { escurecer: false });
    }
    // projetor e a curva clara ao lado dele
    const [s, t] = deFrente(0.592, 0.913);
    const n = normalizar(soma(normalCorpo(s, t), [0, 0, 1], 1.4));
    m.com(base(fundo(corpo, s, t, 0.03), n), () => {
      m.tinta(T.ligaSombra, 0.7);
      m.grade([circulo(0.031, -0.02, 16), circulo(0.03, 0.003, 16), circulo(0.026, -0.002, 16)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
      m.tinta(T.pretoBrilho);
      m.grade([circulo(0.026, -0.002, 14), circulo(0.016, 0.0075, 14), circulo(0.0005, 0.0105, 14)], { fechaJ: true, fora: [0, 0, 1], limiar: 90 });
    });
    m.tinta(T.ligaDiamante, 0.9);
    tira(m, corpo, [[0.632, 0.881], [0.648, 0.905], [0.656, 0.93], [0.659, 0.95]].map(([x, y]) => deFrente(x!, y!)), 0.0035, [[1, -0.034], [0, -0.03], [-1, -0.034]]);
  } else {
    p.farol.painel(corpo, lamina(0.708, 2.02, 0.17, 0.017, 0), { us: S_LINHAS, vs: [], prof: 0.026, uv: (s, t) => [s * 12, t * 12] });
  }
  p.vidro.corVertice(0.014, 0.016, 0.018, 0.12);
  p.vidro.painel(corpo, deslocar(c, -0.001), { us: S_LINHAS, vs, prof: 0.0035, borda: m.leve ? undefined : [[0, 0], [0.0012, 0.0006], [0.002, 0.004]] });
  p.vidro.corVertice(0.008, 0.011, 0.012, 0.5);
  void l;
}

// ------------------------------------------------------------ para-choque dianteiro

function boca(p: Pecas) {
  const m = p.paleta;
  const c = ralo(p.paleta, choqueD, contornoBoca()).c;
  const centro = (a: P2, b: P2) => a[0] < 1e-6 && b[0] < 1e-6;
  m.tinta(T.plastico, 0.55);
  m.beirada(choqueD, c, [[-0.002, 0.003], [0.004, 0.012], [0.01, 0.045]], { paraDentro: true, parado: centro, escurecer: false });
  const [u0, v0, u1, v1] = JANELAS.tijolo;
  const largura = deFrente(0.47, 0.47)[0];
  const [t0, t1] = [tf(0.39), tf(0.56)];
  p.placas.painel(corpo, deslocar(c, 0.001, centro), { us: S_LINHAS, vs: [], prof: 0.032, uv: (s, t) => [misturar(u0, u1, Math.min(1, s / largura)), misturar(v0, v1, (t - t0) / (t1 - t0))] });
  if (m.leve) return;
  // tampa lisa do radar no meio
  m.tinta(T.plastico, 0.7);
  const r: P2[] = [deFrente(0, 0.553), deFrente(0.056, 0.553), deFrente(0.05, 0.476), deFrente(0, 0.476)];
  m.painel(corpo, r, { us: [], vs: [], prof: 0.012, borda: [[0, 0], [0.002, 0.002], [0.002, 0.02]], parado: centro });
}

/** Canto do para-choque: nicho preto, régua de LED atravessada e o farol de neblina embaixo dela. */
function bolso(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const c = ralo(m, choqueD, contornoBolso(), undefined, 0.008).c;
  m.tinta(T.pretoBrilho, 0.7);
  m.beirada(choqueD, c, m.leve ? [[-0.0015, 0.002], [0.012, 0.055]] : [[-0.0015, 0.002], [0.003, 0.01], [0.012, 0.055]], { paraDentro: true, escurecer: false });
  m.tinta(T.plastico, 0.35);
  m.painel(corpo, c, { us: [], vs: [], prof: 0.072 });
  const linha = (y: number, x0 = 0.548) => [...[x0, 0.6, 0.65, 0.7, 0.735].map((x) => deFrente(x, y)), lado(1.972, y + 0.001)];
  // berço da régua, contínuo com a barra do para-choque
  m.tinta(T.ligaDiamante, 0.95);
  const LED = linha(0.579);
  tira(m, corpo, LED, [0.047, 0.046, 0.044, 0.042, 0.04, 0.036], [[1, -0.05], [1, 0.006], [0.86, 0.0085], [-0.86, 0.0085], [-1, 0.006], [-1, -0.05]], 40);
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const a = LED[0]!;
  const b = LED[LED.length - 1]!;
  const reg = macio([[a[0] + 0.012, a[1] - 0.0145, 0.004], ...LED.slice(1, -1).map(([s, t]) => [s, t - 0.0145]), [b[0] - 0.012, b[1] - 0.0125, 0.004], [b[0] - 0.006, b[1] + 0.0125, 0.004], ...LED.slice(1, -1).reverse().map(([s, t]) => [s, t + 0.0145]), [a[0] + 0.005, a[1] + 0.0145, 0.004]], 2);
  seta.painel(corpo, ralo(m, corpo, reg, undefined, 0.004).c, { us: m.leve ? [] : S_LINHAS, vs: [], prof: -0.0095, uv: uvLente, borda: m.leve ? undefined : [[0, 0], [0.0012, 0.0006], [0.0016, 0.002]] });
  // tampa da ponta da barra, do lado de dentro
  m.tinta(T.pretoBrilho, 0.8);
  tira(m, choqueD, [[0.546, BARRA.y0 + 0.001], [0.542, BARRA.y1 - 0.001]].map(([x, y]) => deFrente(x!, y!)), 0.007, [[1, 0.0005], [-1, 0.0005]]);
  // emenda do beiço: desce da barra e corre até a roda
  if (!m.leve) {
    m.tinta(T.vazio, 0.08);
    const beico = suavizar([[0.541, 0.552], [0.553, 0.526], [0.577, 0.484], [0.606, 0.452], [0.64, 0.437], [0.7, 0.4345], [0.76, 0.434]].map(([x, y]) => deFrente(x!, y!)).concat([lado(1.9, 0.434), lado(1.862, 0.434)]), 14);
    tira(m, choqueD, beico, 0.0035, [[1, 0.0007], [-1, 0.0007]]);
  }
  // neblina
  const [s, t] = deFrente(0.7, 0.527);
  const n = normalizar(soma(normalCorpo(s, t), [0, 0, 1], 1.2));
  const b0 = base(fundo(corpo, s, t, 0.03), n);
  const ret = (w: number, h: number, z: number): P3[] => retArredondado(w, h, h * 0.42, m.leve ? 1 : 3).map(([x, y]) => [x, y, z]);
  m.com(b0, () => {
    m.tinta(T.plastico, 0.6);
    m.grade(m.leve ? [ret(0.1, 0.076, -0.045), ret(0.066, 0.056, 0.002)] : [ret(0.1, 0.076, -0.045), ret(0.074, 0.062, -0.004), ret(0.066, 0.056, 0.002), ret(0.058, 0.05, -0.002)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
  });
  if (m.leve) {
    p.farol.com(b0, () => p.farol.tampa(ret(0.066, 0.056, 0.002), [0, 0, 1]));
    return;
  }
  p.farol.com(b0, () => p.farol.grade([ret(0.058, 0.05, -0.002), ret(0.04, 0.034, -0.008), ret(0.004, 0.004, -0.011)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, uv: (i, j) => [i * 0.4, j * 0.2] }));
  // aletas na parte de cima do nicho
  m.tinta(T.plastico, 0.55);
  for (const y of [0.622, 0.64, 0.658]) tira(m, corpo, [0.625, 0.67, 0.71, 0.74].map((x) => deFrente(x, y)), 0.007, [[1, -0.07], [1, -0.03], [-1, -0.026], [-1, -0.07]], 40);
}

function sensores(m: Malha) {
  const poe = (mapa: Mapa, q: P2, r = 0.0105) => {
    m.com(base(fundo(mapa, ...q, 0), normalDe(mapa, ...q)), () => {
      m.tinta(T.vazio, 0.3);
      m.grade([circulo(r * 1.12, 0.0003, 10), circulo(r * 0.95, 0.0004, 10)], { fechaJ: true, fora: [0, 0, 1] });
      m.tinta(T.carbonoClaro);
      m.grade([circulo(r * 0.95, 0.0005, 10), circulo(0.0004, 0.0018, 10)], { fechaJ: true, fora: [0, 0, 1], limiar: 60 });
    });
  };
  poe(choqueD, deFrente(0.592, 0.52));
  poe(choqueD, lado(1.873, 0.55));
  poe(choqueT, deTras(0.28, 0.555));
  poe(choqueT, deTras(0.6, 0.55));
  poe(choqueT, lado(-1.915, 0.52));
}

/** Insígnia inventada: hexágono vazado com uma faixa em diagonal. */
function emblema(m: Malha, c: P3, n: P3, r: number) {
  const hex = (k: number, z: number): P3[] => faixa(0, 1, 6).slice(0, 6).map((q) => [k * 1.35 * Math.cos(q * 2 * Math.PI), k * Math.sin(q * 2 * Math.PI), z]);
  m.com(base(c, n), () => {
    if (m.leve) {
      m.tinta(T.pretoBrilho);
      m.tampa(hex(r * 0.8, 0.003), [0, 0, 1]);
      m.tinta(T.cromado);
      m.grade([hex(r, 0.003), hex(r * 0.74, 0.005)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
      return;
    }
    m.tinta(T.pretoBrilho);
    m.loft([hex(r * 0.98, -0.02), hex(r * 0.98, 0.0005), hex(r * 0.9, 0.0015)], 20);
    m.tinta(T.cromado);
    m.grade([hex(r * 1.0, -0.018), hex(r * 1.0, 0.003), hex(r * 0.94, 0.005), hex(r * 0.78, 0.005), hex(r * 0.72, 0.001)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    m.caixa([0, 0, 0.0025], [r * 0.22, r * 1.4, 0.005], 0.0014, [0, 0, -0.62]);
  });
}

// ------------------------------------------------------------ traseira

const BORDA_LENTE: P2[] = [[0, 0], [0.0016, 0.0012], [0.002, 0.008]];
const FIM_LANT: P3[] = [[0.76, 1.222, -1.893], [0.775, 1.19, -1.922], [0.797, 1.149, -1.963]];

function lanterna(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const vs = m.leve ? [] : [1.105, 1.12, 1.14, 1.155];
  const fino = (l: P2[]) => ralo(m, corpo, l, undefined, 0.003).c;
  const meioCarro = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;
  const R = (x: number, y: number, r?: number) => [...deTras(x, y), r];
  // base preta de ponta a ponta, do centro até a ponta da lanterna, e o beiral embaixo do vidro
  m.tinta(T.pretoBrilho);
  const xs = [0, 0.15, 0.3, 0.45, 0.56, 0.64, 0.7];
  const baseL: P2[] = [...xs.map((x) => deTras(x, 1.146)), ...[-2.1, -2.03].map((z) => lado(z, 1.146)), ...[...FIM_LANT].reverse().map(naTras), ...[-1.95, -2.03, -2.1].map((z) => lado(z, 1.2275)), ...[...xs].reverse().map((x) => deTras(x, 1.2285))];
  const preta = ralo(m, corpo, baseL, meioCarro);
  m.painel(corpo, preta.c, { us: S_LINHAS, vs, prof: 0.001, borda: m.leve ? undefined : [[0, 0], [0.001, 0.001], [0.0015, 0.01]], parado: preta.fixo });
  // peças acesas, todas um fio para fora da base
  const op = { us: S_LINHAS, vs: [], prof: m.leve ? -0.0045 : -0.0012, borda: m.leve ? undefined : BORDA_LENTE, uv: uvLente };
  const quadro = (x0: number, x1: number, y0: number, y1: number, r = 0.006) => fino(macio([R(x0, y0, r), R(misturar(x0, x1, 0.5), y0), R(x1, y0, r), R(x1, y1, r), R(misturar(x0, x1, 0.5), y1), R(x0, y1, r)], 2));
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  p.freio.painel(corpo, fino(macio([R(0.434, 1.2, 0.002), R(0.53, 1.2), R(0.6, 1.2), R(0.671, 1.2, 0.002), R(0.671, 1.2225, 0.002), R(0.6, 1.2225), R(0.53, 1.2235), R(0.421, 1.2235, 0.002)], 2)), op);
  const fora = (z0: number, z1: number, y0: number, y1: number, inc = 0): P2[] => fino(macio([[...lado(z0, y0), 0.004], [...lado(misturar(z0, z1, 0.5), y0)], [...lado(z1 - inc, y0), 0.004], [...lado(z1, y1), 0.004], [...lado(misturar(z0, z1, 0.5), y1)], [...lado(z0, y1), 0.004]], 2));
  p.freio.painel(corpo, fora(-2.17, -1.915, 1.2, 1.2215, 0.012), op);
  p.freio.painel(corpo, quadro(0.492, 0.546, 1.165, 1.1905), op);
  p.freio.painel(corpo, quadro(0.556, 0.61, 1.165, 1.1905), op);
  p.re.painel(corpo, quadro(0.62, 0.668, 1.165, 1.1905), op);
  seta.painel(corpo, fora(-2.165, -2.045, 1.1605, 1.1905), op);
  p.re.painel(corpo, fora(-2.03, -1.948, 1.1605, 1.1905, 0.012), op);
  // friso de baixo: do centro até a ponta de fora
  m.tinta(T.ligaDiamante);
  const lf = [...[0, 0.12, 0.25, 0.38, 0.5, 0.58, 0.64, 0.7].map((x) => deTras(x, 1.1375)), ...[-2.12, -2.06, -2.01, -1.975].map((z) => lado(z, 1.1375))];
  tira(m, corpo, lf, 0.019, [[1, -0.004], [0.9, 0.006], [-0.9, 0.0075], [-1, -0.02]], 40);
  // chapa acetinada do meio, com a ponta inclinada junto da lanterna
  m.tinta(T.aco);
  const chapa = ralo(m, corpo, macio([R(0, 1.146), R(0.2, 1.146), R(0.455, 1.146, 0.004), R(0.44, 1.163, 0.01), R(0.398, 1.2005, 0.014), R(0.2, 1.2045), R(0, 1.2045)], 4), meioCarro);
  m.painel(corpo, chapa.c, { us: S_LINHAS, vs, prof: -0.005, borda: m.leve ? undefined : [[0, 0], [0.0012, 0.0005], [0.002, 0.0025], [0.002, 0.007]], parado: chapa.fixo });
  // fecho da calha da placa: a sombra embaixo do friso
  m.tinta(T.vazio, 0.2);
  m.grade([0, 0.15, 0.3, 0.42, 0.485].map((x) => [soma(fundo(corpo, ...deTras(x, 1.129), 0), [0, 0, 0.0]), fundo(corpo, ...deTras(x, 1.131), FUNDO_PLACA + 0.012)]), { fora: [0, -1, 0], limiar: 80 });
}

function traseiraBaixa(p: Pecas) {
  const m = p.paleta;
  // faixa prateada do para-choque: sobe um degrau antes do refletor
  m.tinta(T.ligaDiamante);
  const xs = [0, 0.15, 0.3, 0.4, 0.435, 0.462, 0.485];
  const cima = [0.681, 0.6765, 0.669, 0.6605, 0.659, 0.6655, 0.667];
  const faixaP: P2[] = [...xs.map((x, i) => deTras(x, cima[i]!)), deTras(0.5, 0.6665), deTras(0.515, 0.637), deTras(0.6, 0.6285), deTras(0.681, 0.6235), deTras(0.6815, 0.6065), deTras(0.6, 0.611), deTras(0.5, 0.614), deTras(0.465, 0.615), deTras(0.44, 0.6245), deTras(0.4, 0.628), deTras(0.3, 0.635), deTras(0.15, 0.641), deTras(0, 0.643)];
  const centro = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;
  const prata = ralo(m, choqueT, faixaP, centro);
  m.painel(choqueT, prata.c, { us: S_LINHAS, vs: m.leve ? [] : [tt(0.62), tt(0.645), tt(0.665)], prof: m.leve ? -0.012 : -0.002, borda: m.leve ? undefined : [[0, 0], [0.0012, 0.0006], [0.0016, 0.006]], parado: prata.fixo });
  // refletor
  const r = macio([[...deTras(0.503, 0.6665), 0.004], [...deTras(0.56, 0.667)], [...deTras(0.655, 0.661), 0.006], [...deTras(0.678, 0.645), 0.004], [...deTras(0.68, 0.6275), 0.004], [...deTras(0.6, 0.6325)], [...deTras(0.52, 0.64), 0.004]], 3);
  m.tinta(T.pecaVermelha);
  m.painel(choqueT, ralo(m, choqueT, r).c, { us: S_LINHAS, vs: [], prof: m.leve ? -0.015 : -0.0045, borda: m.leve ? undefined : [[0, 0], [0.0012, 0.0006], [0.0016, 0.006]] });
  // protetor de baixo
  m.tinta(T.aco, 0.9);
  const q: P2[] = [[0, 0.5075], [0.15, 0.505], [0.3, 0.499], [0.37, 0.4945], [0.403, 0.488], [0.42, 0.476], [0.47, 0.415]].map(([x, y]) => deTras(x!, y!));
  const baixo: P2[] = [[0.4, 0.4095], [0.3, 0.4075], [0.15, 0.4075], [0, 0.4075]].map(([x, y]) => deTras(x!, y!));
  const protetor = ralo(m, choqueT, [...q, ...baixo], centro);
  m.painel(choqueT, protetor.c, { us: S_LINHAS, vs: [tt(0.44), tt(0.47)], prof: m.leve ? -0.014 : -0.007, borda: m.leve ? [[0, 0], [0.003, 0.016]] : [[0, 0], [0.0016, 0.0008], [0.003, 0.004], [0.003, 0.012]], parado: protetor.fixo });
  // fecho por baixo do para-choque
  m.tinta(T.plastico, 0.35);
  const borda = [0, 0.15, 0.3, 0.45, 0.6, 0.7].map((x) => corpo.p(...deTras(x, misturar(0.404, 0.386, x / 0.7)))).concat([-2.03, -1.96, -1.89].map((z) => noLado(z, 0.354)));
  m.grade(borda.map((b): P3[] => [[b[0], b[1] + 0.003, b[2] + 0.004], [b[0] * 0.97, b[1] - 0.008, b[2] + 0.05], [Math.min(b[0], 0.62), 0.33, Math.max(b[2] + 0.3, -2.05)]]), { fora: [0, -1, -0.2], limiar: 60 });
}

function luzAlta(p: Pecas) {
  p.freio.grade(
    faixa(-0.15, 0.15, 6).map((x) => {
      const q = pontaAerofolio(Math.abs(x) / 0.612);
      return [[-0.0075, -0.0012], [-0.012, -0.0008], [-0.0185, 0.0028]].map(([dy, dz]): P3 => [x, q[1] + dy!, q[2] + dz!]);
    }),
    { fora: [0, 0, -1], limiar: 80, uv: (i, j) => [i * 1.5, j * 0.3] },
  );
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    if (!m.leve) m.com(b, () => m.caixa([0, 0, -0.004], [0.408, 0.138, 0.008], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELAS.placa));
  };
  poe(soma(fundo(corpo, 0, tf(0.665), 0), [0, 0, 0.012]), [0, 0.02, 1]);
  m.tinta(T.plastico, 0.5);
  m.caixa([0, 0.665, 2.312], [0.36, 0.12, 0.034], 0.006);
  const t = deTras(0, 1.035);
  poe(soma(tampaT.p(...t), [0, 0, -0.022]), [0, -0.02, -1]);
  m.tinta(T.plastico, 0.4);
  m.caixa([0, 1.035, tampaT.p(...t)[2] - 0.006], [0.34, 0.11, 0.028], 0.004);
  // câmera e luz da placa, sob o friso
  m.tinta(T.plastico, 0.7);
  m.caixa([0, 1.121, -2.335], [0.09, 0.016, 0.04], 0.006);
}

/** Bocal do combustível: só no lado direito, em trapézio. */
function tampaCombustivel(p: Pecas) {
  const q = (z: number, y: number, r: number) => [...lado(z, y), r];
  const forma = (d: number) => deslocar(macio([q(-1.548, 1.103, 0.035), q(-1.348, 1.1, 0.035), q(-1.305, 0.967, 0.03), q(-1.505, 0.972, 0.035)], 4), d);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, forma(0), [[-0.0002, -0.0003], [0.003, -0.0003]], { paraDentro: true });
  });
  p.pintura.tinta(0);
  p.pintura.com(espelho, () => p.pintura.painel(corpo, forma(-0.003), { us: S_LINHAS, vs: [0.99, 1.04], prof: -0.0011, borda: [[0, 0], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ lateral

/** Filete claro que corre pela soleira. */
function soleira(m: Malha) {
  m.tinta(T.ligaDiamante, 0.9);
  const zs = [0.66, 0.63, 0.35, 0.05, -0.3, -0.6, -0.72, -0.75];
  tira(m, corpo, zs.map((z) => lado(z, misturar(0.347, 0.362, (0.66 - z) / 1.41))), zs.map((_, i) => (i === 0 || i === 7 ? 0.003 : 0.012)), [[1, -0.002], [0.7, 0.003], [-0.7, 0.003], [-1, -0.002]], 40);
}

/** Maçaneta de alça na cor do carro com filete claro, e a concha dos dedos atrás. */
function macaneta(p: Pecas, z: number, y: number) {
  const m = p.pintura;
  const [s, t] = lado(z, y - 0.006);
  const inclina = new Matrix4().makeRotationZ(0.03);
  const b = presoEm(corpo, s, t).multiply(inclina);
  if (m.leve) {
    m.com(b, () => m.grade([[-0.137, 0.012, 0.004], [-0.09, 0.03, 0.027], [0.09, 0.028, 0.027], [0.13, 0.012, 0.004]].map(([x, h, d]): P3[] => [[x!, h! / 2, 0], [x!, h! / 2, d!], [x!, -h! / 2, d!], [x!, -h! / 2, 0]]), { fora: [0, 0, 1], limiar: 60 }));
    return;
  }
  m.com(b, () => {
    m.tinta(0, 0.42);
    const anel = (k: number, d: number): P3[] => faixa(0, 1, 16).slice(0, 16).map((q) => [0.072 * k * Math.cos(q * 2 * Math.PI) + 0.006, 0.038 * k * Math.sin(q * 2 * Math.PI) - 0.002, d + 0.0012]);
    m.grade([anel(1.03, 0.0006), anel(0.9, 0.0008), anel(0.02, 0.0006)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [0.95, 0.4, 0.25][i]! });
    m.tinta(0, 1);
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, 0.42, 2).map(([a, c]) => [x, c * h + 0.001, d + a * e]);
    m.loft(
      [secao(-0.137, 0.013, 0.006, 0.005), secao(-0.132, 0.026, 0.016, 0.01), secao(-0.1, 0.032, 0.02, 0.017), secao(-0.03, 0.031, 0.014, 0.0262), secao(0.04, 0.03, 0.014, 0.026), secao(0.1, 0.027, 0.018, 0.016), secao(0.13, 0.012, 0.008, 0.005)],
      50,
    );
  });
  const c = p.paleta;
  c.com(b, () => {
    c.tinta(T.ligaDiamante);
    const xs: [number, number][] = [[-0.12, 0.021], [-0.1, 0.0268], [-0.035, 0.0337], [0.035, 0.0342], [0.088, 0.0275], [0.112, 0.0205]];
    c.grade(xs.map(([x, d]): P3[] => [[x, -0.0065, d - 0.003], [x, -0.0045, d], [x, 0.0005, d + 0.0004], [x, 0.0025, d - 0.003]]), { fora: [0, 0, 1], limiar: 50 });
  });
}

/** Caixa de roda atrás do para-lama, seguindo o trapézio do arco. */
function caixaDeRoda(m: Malha, a: typeof ARCO_D, xDentro: number) {
  const cz = a === ARCO_D ? 1.33 : -1.36;
  const n = m.leve ? 9 : 12;
  const pts = faixa(0, 1, n).map((k) => {
    const [z, y] = a.dentro.p(misturar(0.02, 0.98, k) * a.dentro.fim);
    const l = Math.hypot(z - cz, y - 0.36);
    return [z + ((z - cz) / l) * 0.012, y + ((y - 0.36) / l) * 0.012] as const;
  });
  const secao = (x: number, k: number) => pts.map(([z, y]): P3 => [x > 0.8 ? Math.min(x, noLado(z, y)[0] - 0.012) : x, 0.36 + (y - 0.36) * k, cz + (z - cz) * k]);
  m.tinta(T.vazio, 0.16);
  m.grade(m.leve ? [secao(0.885, 1), secao(xDentro, 1), secao(xDentro - 0.001, 0.05)] : [secao(0.885, 1), secao(0.75, 1), secao(xDentro + 0.02, 1), secao(xDentro, 0.96), secao(xDentro - 0.001, 0.05)], { fora: [0.2, -1, 0], limiar: 40 });
}

// ------------------------------------------------------------ espelhos

/** Espelho externo: concha preta brilhante, filete claro embaixo e braço preso na porta. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const c = pose.centro;
  const m = p.paleta;
  const L = pose.largura + 0.022;
  const A = pose.altura + 0.022;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.16 * k, m.leve ? 2 : 3).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    if (!m.leve) m.grade([anel(0.9, -0.012), anel(0.925, 0.006), anel(0.99, 0.004), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(m.leve ? 1 : 0.95, m.leve ? -0.003 : -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  const inc = pose.normal[0] * l;
  const nz = Math.abs(pose.normal[2]);
  const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number): P3[] =>
    retArredondado(L * kl, A * ka, r, m.leve ? 2 : 4).map(([a, b]) => [x - a + dx, c[1] + b + dy - 0.012 * (a / L) * ka, c[2] + dz + (b * pose.normal[1] - a * inc) / nz]);
  m.com(espelho, () => {
    m.tinta(T.pretoBrilho);
    if (m.leve) m.loft([secao(0.003, 1.02, 1.02, 0, 0, 0.056), secao(0.06, 1.0, 0.98, -0.004, 0.002, 0.06), secao(0.125, 0.76, 0.7, -0.021, -0.004, 0.046), secao(0.16, 0.36, 0.3, -0.035, -0.009, 0.02)], 75);
    else m.loft(
      [secao(0.003, 1.005, 1.005, 0, 0, 0.056), secao(0.012, 1.03, 1.03, 0, 0, 0.058), secao(0.05, 1.01, 0.99, -0.003, 0.002, 0.06), secao(0.092, 0.92, 0.87, -0.011, 0.0, 0.056), secao(0.128, 0.75, 0.68, -0.021, -0.004, 0.046), secao(0.153, 0.52, 0.45, -0.031, -0.008, 0.03), secao(0.163, 0.26, 0.22, -0.037, -0.01, 0.014), secao(0.1655, 0.03, 0.03, -0.038, -0.01, 0.002)],
      60,
    );
    // lâmina clara na metade de baixo, que segue pelo braço até a porta
    m.tinta(T.ligaDiamante, 0.9);
    const yb = c[1] - A * 0.5;
    const pe = noLado(0.755, 1.168);
    const arco: P3[] = [[x + L * 0.42, yb + 0.004, c[2] + 0.04], [x + L * 0.3, yb - 0.004, c[2] + 0.055], [x + L * 0.1, yb - 0.0065, c[2] + 0.09], [x - L * 0.25, yb - 0.0045, c[2] + 0.115], [misturar(x - L * 0.4, pe[0], 0.45), yb - 0.004, c[2] + 0.13], [pe[0] - 0.006, yb - 0.006, 0.775]];
    const w = [0.012, 0.035, 0.055, 0.075, 0.085, 0.075];
    const h = [0.003, 0.013, 0.018, 0.02, 0.02, 0.02];
    m.loft((m.leve ? [arco[1]!, arco[3]!, arco[5]!] : arco).map((q, i) => (m.leve ? caixote(w[2 * i + 1]!, h[2 * i + 1]!) : retArredondado(w[i]!, h[i]!, h[i]! * 0.4, 2)).map(([a, b]): P3 => [q[0], q[1] + b, q[2] + a])), 50);
    m.tinta(T.pretoBrilho);
    if (!m.leve) m.loft([0, 0.5, 1].map((k) => { const q = misturar3([x - L * 0.12, yb + 0.012, c[2] + 0.07], [pe[0] - 0.01, yb + 0.012, 0.735], k); return retArredondado(misturar(0.1, 0.085, k), 0.03, 0.012, 2).map(([a, b]): P3 => [q[0], q[1] + b, q[2] + a]); }), 50, false);
  });
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  if (m.leve) {
    m.com(base(pose.centro, pose.normal), () => m.caixa([0, 0, -0.013], [L, A, 0.022], 0));
    return;
  }
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.028 * k, 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.87);
  const q = parabrisa.p(0, 0.69);
  m.tubo([[c[0], c[1] + 0.008, c[2] + 0.022], [0, q[1] - 0.012, q[2] - 0.022], [0, q[1] - 0.004, q[2] - 0.004]], (i) => [0.011, 0.013, 0.02][i]!, 8);
  // caixa da câmera colada no vidro, atrás do espelho
  m.caixa([0, v[1] - 0.022, v[2] - 0.004], [0.12, 0.032, 0.27], 0.01, [0.33, 0, 0]);
}

// ------------------------------------------------------------ limpadores, antena

function limpadores(m: Malha) {
  const sobre = (mapa: Mapa, a: number, v: number): P3 => soma(mapa.p(a, v), normalDe(mapa, a, v), 0.003);
  if (m.leve) {
    m.tinta(T.borracha);
    for (const a0 of [0.88, -0.04]) m.tubo([0, 0.35, 0.7].map((k) => soma(sobre(parabrisa, a0 - k, 0.006), [0, 0.004, 0.006])), 0.008, 6);
    return;
  }
  for (const [a0, larg] of [[0.88, 0.84], [-0.04, 0.72]] as const) {
    const linha = faixa(0, 1, 6).map((k) => sobre(parabrisa, a0 - larg * k * 0.92, 0.006));
    const ae = a0 - larg;
    const e = parabrisa.p(ae, -0.01);
    braco(m, [e[0], e[1] - 0.004, e[2] + 0.008], linha, normalDe(parabrisa, ae, 0.02));
  }
  // limpador de trás, com capa de plástico larga
  const pos = (x: number, y: number, h: number): P3 => { const q = deTras(Math.abs(x), y); const s = x >= 0 ? q[0] : 2 * S_FIM - q[0]; return fundo(corpo, s, q[1], -h); };
  const eixo = [0.16, 1.3] as const;
  m.tinta(T.acoPreto);
  const linha = faixa(0, 1, 6).map((k) => pos(misturar(eixo[0], -0.2, k), misturar(eixo[1], 1.287, k), 0.013));
  const larg = [0.026, 0.034, 0.032, 0.026, 0.018, 0.013, 0.008];
  m.loft(linha.map((q, i) => { const n = normalCorpo(S_FIM, 1.24); const w = larg[i]!; return faixa(0, 1, 8).slice(0, 8).map((k): P3 => { const g = k * Math.PI * 2; return [q[0], q[1] + Math.sin(g) * w * 0.5, q[2] + n[2] * Math.cos(g) * (0.004 + w * 0.22)]; }); }), 60);
  m.tinta(T.borracha);
  m.tubo(faixa(0, 1, 5).map((k) => pos(misturar(0.13, -0.23, k), 1.273, 0.004)), 0.0036, 4);
}

/** Antena em barbatana. */
function antena(m: Malha) {
  const z0 = -1.62;
  const y = (z: number) => alturaTeto(0, z);
  m.tinta(T.pretoBrilho);
  const secoes: [number, number, number][] = m.leve ? [[0, 0.004, 0.012], [0.08, 0.036, 0.03], [0.165, 0.062, 0.03], [0.2, 0.003, 0.014]] : [[0, 0.004, 0.012], [0.03, 0.014, 0.024], [0.08, 0.036, 0.03], [0.13, 0.055, 0.032], [0.165, 0.062, 0.03], [0.185, 0.058, 0.026], [0.195, 0.03, 0.02], [0.2, 0.003, 0.014]];
  m.grade(
    secoes.map(([d, h, w]) => { const z = z0 - d; const b = y(z) - 0.002; return ((m.leve ? [[-1, 0], [-0.42, 0.72], [0, 1], [0.42, 0.72], [1, 0]] : [[-1, 0], [-0.8, 0.3], [-0.42, 0.72], [-0.14, 0.97], [0.14, 0.97], [0.42, 0.72], [0.8, 0.3], [1, 0]]) as P2[]).map(([k, q]): P3 => [k * w, b + h * q, z]); }),
    { fora: [0, 1, 0], limiar: 60 },
  );
}

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha) {
  const cx = (c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, m.leve ? 0.3 : 0.275, -0.02], [1.6, 0.04, 1.72]);
  cx([0, 0.36, -1.5], [1.06, 0.04, 1.2]);
  cx([0, 0.29, 1.5], [0.86, 0.04, 1.2]);
  if (m.leve) return;
  for (const x of [-0.52, 0.52]) cx([x, 0.243, 0], [0.09, 0.05, 1.66]);
  for (const x of [-0.8, 0.8]) cx([x, 0.29, -0.03], [0.16, 0.05, 1.72]);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.27, 1.38], [0.7, 0.07, 0.16]);
  cx([0, 0.285, 1.2], [0.42, 0.1, 0.46]);
  for (const x of [-1, 1]) {
    cx([x * 0.52, 0.29, 1.39], [0.4, 0.03, 0.09], 0.01, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.35, 1.39], [x * 0.66, 0.36, 1.4]], 0.016, 7);
    cx([x * 0.55, 0.32, -1.36], [0.36, 0.04, 0.1]);
    m.tubo([[x * 0.56, 0.33, -1.42], [x * 0.56, 0.62, -1.42]], 0.03, 8);
  }
  cx([0, 0.31, -1.4], [0.8, 0.09, 0.42]);
  cx([0, 0.262, -0.82], [0.9, 0.09, 0.4]);
  m.tubo([[0, 0.26, 1.1], [0, 0.255, -1.2]], 0.032, 8);
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.16, 0.25, 1.05], [-0.2, 0.236, 0.6], [-0.2, 0.236, -0.9], [-0.42, 0.3, -1.2], [-0.45, 0.35, -1.7]], 0.024, 8);
  m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, Math.PI / 2)).setPosition(-0.32, 0.37, -1.98), () => {
    m.loft([[0.05, -0.2], [0.08, -0.19], [0.085, -0.17], [0.085, 0.17], [0.08, 0.19], [0.05, 0.2]].map(([r, y]) => faixa(0, 1, 14).slice(0, 14).map((k): P3 => [r! * 0.8 * Math.cos(k * 6.2832), y!, r! * Math.sin(k * 6.2832)])), 40);
  });
  m.tubo([[-0.5, 0.35, -2.02], [-0.55, 0.335, -2.14], [-0.555, 0.31, -2.2]], 0.024, 10);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.5, 2.18], [0.8, 0.42, 0.03]);
  for (const x of [-1, 1]) cx([x * 0.56, 0.5, 2.0], [0.42, 0.42, 0.03], 0.01, [0, x * 0.55, 0]);
  cx([0, 0.55, -2.25], [1.0, 0.3, 0.04]);
}
