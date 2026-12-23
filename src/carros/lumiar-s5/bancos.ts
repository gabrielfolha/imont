/** Bancos do carro dirigido: couro caramelo com o miolo em gomos de pulseira de relógio, ombro costurado e apoio de cabeça grande. */
import { almofada } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { faixa, limitar, misturar, normalizar, Perfil, retArredondado, soma, suave } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T } from '../comum/materiais';
import type { Pecas } from '../comum/pecas';
import { JANELAS } from './mostradores';
import { costura, dentroDe } from './teclas';

const COURO = { lado: T.caramelo, miolo: T.caramelo, listra: T.caramelo };

/** Face da almofada em metros: `u` do meio para o lado, `s` ao longo dela, `d` para fora do couro. */
interface Face {
  comprimento: number;
  p: (u: number, s: number, d?: number) => P3;
  frente: P3;
}
/** Refaz as seções em passos curtos, com as quinas arredondadas, para o couro não mostrar as emendas da forma. */
function amaciar(secoes: readonly SecaoAlmofada[], passo: number): SecaoAlmofada[] {
  let s = 0;
  const ss = secoes.map((q, i) => (s += i ? Math.hypot(q.c[1] - secoes[i - 1]!.c[1], q.c[2] - secoes[i - 1]!.c[2]) : 0));
  const raio = (i: number) => 0.49 * Math.min(i ? ss[i]! - ss[i - 1]! : 0, i < ss.length - 1 ? ss[i + 1]! - ss[i]! : 0);
  const macio = (f: (q: SecaoAlmofada) => number) => new Perfil(secoes.map((q, i) => [ss[i]!, f(q), raio(i)] as const));
  const [y, z, l, e, aba] = [macio((q) => q.c[1]), macio((q) => q.c[2]), macio((q) => q.l), macio((q) => q.e), macio((q) => q.aba)];
  const [ini, fim] = [ss[1]!, ss[ss.length - 2]!];
  const cortes = [0, ini * 0.45, ...faixa(ini, fim, Math.max(2, Math.round((fim - ini) / passo))), misturar(fim, s, 0.55), s];
  return cortes.map((t) => ({ c: [secoes[0]!.c[0], y.em(t), z.em(t)], frente: secoes[0]!.frente, l: l.em(t), e: e.em(t), aba: aba.em(t) }));
}
function faceDe(secoes: readonly SecaoAlmofada[], miolo: number, x0 = secoes[0]!.c[0]): Face {
  let s = 0;
  const ss = secoes.map((q, i) => (s += i ? Math.hypot(q.c[1] - secoes[i - 1]!.c[1], q.c[2] - secoes[i - 1]!.c[2]) : 0));
  const frente = secoes[1]!.frente;
  return {
    comprimento: s,
    frente,
    p(u, t, d = 0) {
      let i = 0;
      while (i < ss.length - 2 && t > ss[i + 1]!) i++;
      const [a, b] = [secoes[i]!, secoes[i + 1]!];
      const w = limitar((t - ss[i]!) / (ss[i + 1]! - ss[i]!));
      const em = (f: (q: SecaoAlmofada) => number) => misturar(f(a), f(b), w);
      // mesma forma da seção da almofada: o couro sobe nas abas do lado
      const k = limitar((2 * Math.abs(u)) / em((q) => q.l), 0, 0.995);
      const sen = Math.sqrt(1 - k ** (2 / 0.45));
      const alto = (em((q) => q.e) / 2) * sen ** 0.55 + em((q) => q.aba) * suave((k - miolo * 0.95) / (0.9 - miolo * 0.95)) * suave(sen * 2);
      return soma([x0 + u, em((q) => q.c[1]), em((q) => q.c[2])], frente, alto + d);
    },
  };
}

interface Gomos {
  /** Meia largura do miolo e do elo do meio. */
  meia: number;
  elo: number;
  de: number;
  ate: number;
  fileiras: number;
  /** Raio do arco de cima; 0 deixa reto. */
  arco: number;
}
/** Miolo em elos: dois blocos largos e um estreito no meio, desencontrado meia fileira, cada um com a costura no pé. */
function pulseira(p: Pecas, f: Face, { meia, elo, de, ate, fileiras, arco }: Gomos) {
  const m = p.paleta;
  const passo = (ate - de) / fileiras;
  const beira = (s: number) => {
    if (!arco) return meia;
    const t = limitar((s - (ate - arco)) / arco);
    return meia - arco * 1.05 + arco * 1.05 * Math.sqrt(1 - t * t * 0.94);
  };
  // fundo escuro das frestas
  m.tinta(T.carameloFundo, 0.4);
  m.grade(faixa(de - 0.004, ate + 0.004, 7).map((s) => [-1, 0, 1].map((k) => f.p(k * (beira(limitar(s, de, ate)) + 0.004), s, 0.0007))), { fora: f.frente, limiar: 80 });
  const bloco = (u0: (s: number) => number, u1: (s: number) => number, s0: number, s1: number) => {
    const g = 0.0014;
    const ks = [0, 0.07, 0.5, 0.93, 1];
    const alt = (k: number) => (k === 0 || k === 1 ? 0 : k === 0.5 ? 1 : 0.72);
    m.tinta(T.caramelo, 0.95);
    m.grade(
      ks.map((a) => {
        const s = misturar(s0 + g, s1 - g, a);
        return ks.map((b) => f.p(misturar(u0(s) + g, u1(s) - g, b), s, 0.0016 + 0.0105 * Math.min(alt(a), alt(b)) * (0.88 + 0.12 * alt(a) * alt(b))));
      }),
      { fora: f.frente, limiar: 80, ao: (i, j) => (i % 4 && j % 4 ? 1 : 0.45) },
    );
    if (s1 - s0 < passo * 0.6) return;
    const s = s0 + g + 0.0075;
    costura(p, [0.05, 0.5, 0.95].map((b) => f.p(misturar(u0(s) + g, u1(s) - g, b), s, 0.0104)), () => f.frente, true, 0.0045);
  };
  for (let i = 0; i < fileiras; i++) {
    const [a, b] = [de + i * passo, de + (i + 1) * passo];
    bloco(() => elo, beira, a, b);
    bloco((s) => -beira(s), () => -elo, a, b);
  }
  for (let i = 0; i <= fileiras; i++) bloco(() => -elo, () => elo, Math.max(de, de + (i - 0.5) * passo), Math.min(ate, de + (i + 0.5) * passo));
}

/** Costura que acompanha o couro: os pontos dados são repartidos em passos curtos. */
const emenda = (p: Pecas, f: Face, pts: readonly P2[]) => {
  const linha = pts.slice(1).flatMap(([u, s], i) => {
    const [a, b] = pts[i]!;
    const n = Math.max(1, Math.round(Math.hypot(u - a, s - b) / 0.032));
    return faixa(0, 1, n).slice(i ? 1 : 0).map((k) => f.p(misturar(a, u, k), misturar(b, s, k), 0.0022));
  });
  costura(p, linha, () => f.frente, true);
};

/** Um banco da frente, no lado positivo. */
export function bancoDianteiro(p: Pecas, x: number) {
  const m = p.paleta;
  const cima: P3 = [0, Math.cos(0.15), -Math.sin(0.15)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  const assento = amaciar([a(-0.3, 0.44, 0.42, 0.05, 0), a(-0.27, 0.445, 0.48, 0.12, 0.016), a(-0.1, 0.456, 0.52, 0.14, 0.04), a(0.1, 0.474, 0.52, 0.146, 0.036), a(0.2, 0.486, 0.5, 0.135, 0.014), a(0.245, 0.478, 0.46, 0.08, 0)], 0.075);
  almofada(m, assento, 0.6, 0, 0.75, COURO, 18);
  const fa = faceDe(assento, 0.6);
  pulseira(p, fa, { meia: 0.142, elo: 0.03, de: 0.05, ate: 0.44, fileiras: 5, arco: 0 });
  for (const l of [1, -1]) emenda(p, fa, faixa(0.05, 0.52, 5).map((s): P2 => [l * (0.166 + 0.03 * suave((s - 0.35) / 0.2)), s]));

  const inc = 0.36;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.45, -0.28];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  const encosto = amaciar([e(0, 0.42, 0.06, 0), e(0.04, 0.47, 0.13, 0.014), e(0.2, 0.52, 0.136, 0.054), e(0.38, 0.505, 0.124, 0.042), e(0.5, 0.46, 0.112, 0.012), e(0.575, 0.38, 0.09, 0), e(0.612, 0.27, 0.05, 0)], 0.075);
  almofada(m, encosto, 0.56, 0, 0.8, COURO, 18);
  const fe = faceDe(encosto, 0.56);
  pulseira(p, fe, { meia: 0.136, elo: 0.028, de: 0.06, ate: 0.435, fileiras: 5, arco: 0.085 });
  // emendas: a do ombro desce em arco e encontra a aba; a de fora acompanha a borda
  for (const l of [1, -1]) {
    emenda(p, fe, ([[0.088, 0.592], [0.142, 0.565], [0.172, 0.52], [0.183, 0.465], [0.17, 0.41], [0.153, 0.36]] as P2[]).map(([u, s]): P2 => [l * u, s]));
    emenda(p, fe, ([[0.207, 0.43], [0.222, 0.36], [0.229, 0.27], [0.227, 0.18], [0.215, 0.08]] as P2[]).map(([u, s]): P2 => [l * u, s]));
  }
  // casca de trás, com o bolso
  const costas = (u: number, h: number, d: number): P3 => soma(soma([x + u, pe[1], pe[2]], sobe, h), f, -d);
  m.tinta(T.plasticoFosco, 0.7);
  m.grade(([[0.03, 0.05, 0.16], [0.05, 0.075, 0.2], [0.3, 0.076, 0.215], [0.46, 0.068, 0.2], [0.545, 0.058, 0.165], [0.565, 0.042, 0.15]] as const).map(([h, d, l]) => [[-1, -0.03], [-0.93, 0], [0, 0.004], [0.93, 0], [1, -0.03]].map(([k, q]) => costas(k! * l, h, d + q!))), { fora: soma([0, 0, 0], f, -1), limiar: 60 });
  m.tinta(T.painelGrafite, 0.85);
  m.grade(([[0.07, 0.078, 0.18], [0.1, 0.1, 0.19], [0.3, 0.094, 0.19], [0.335, 0.09, 0.186], [0.338, 0.078, 0.184]] as const).map(([h, d, l]) => [[-1, -0.016], [-0.94, 0], [0, 0.006], [0.94, 0], [1, -0.016]].map(([k, q]) => costas(k! * l, h, d + q!))), { fora: soma([0, 0, 0], f, -1), limiar: 60 });

  // apoio de cabeça alto, com a emenda dos dois lados, sobre a chapa de metal
  const c0 = soma(soma(pe, sobe, 0.725), f, 0.02);
  const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(c0, sobe, h), frente: f, l, e: g, aba: 0 });
  const cabeca = amaciar([ap(-0.083, 0.2, 0.05), ap(-0.07, 0.262, 0.098), ap(-0.02, 0.284, 0.116), ap(0.03, 0.282, 0.114), ap(0.07, 0.255, 0.092), ap(0.087, 0.2, 0.052)], 0.045);
  almofada(m, cabeca, 0.5, 0, 0.85, COURO, 16);
  const fc = faceDe(cabeca, 0.5);
  for (const l of [1, -1]) emenda(p, fc, faixa(0.022, 0.152, 5).map((s): P2 => [l * (0.103 - 0.16 * Math.abs(s - 0.09)), s]));
  m.tinta(T.metalEscovado, 0.9);
  m.loft([-0.092, -0.08, 0, 0.08, 0.092].map((u, i) => retArredondado(0.03, i % 4 ? 0.062 : 0.04, 0.011, 2).map(([h, d]) => soma(soma([x + u, pe[1], pe[2]], sobe, 0.619 + h - 0.6 * u * u), f, 0.012 + d))), 45);
  m.tinta(T.plasticoFosco, 0.3);
  for (const l of [-0.05, 0.05]) m.tubo([soma(costas(l, 0.62, -0.012), [0, 0, 0]), costas(l, 0.66, -0.014)], 0.007, 6);

  // trilhos e saia do assento, com o ajuste do lado da porta
  m.tinta(T.plasticoFosco, 0.45);
  for (const l of [-0.25, 0.25]) m.caixa([x + l, 0.4, -0.08], [0.03, 0.09, 0.4], 0.012);
  m.tinta(T.metalFosco, 0.7);
  m.caixa([x + 0.267, 0.415, 0.0], [0.008, 0.02, 0.1], 0.004);
  m.caixa([x + 0.267, 0.43, -0.11], [0.008, 0.055, 0.02], 0.004);
  m.tinta(T.acoPreto, 0.25);
  for (const l of [-0.19, 0.19]) m.caixa([x + l, 0.32, -0.02], [0.03, 0.13, 0.46], 0);
}

/** Miolo dos bancos de trás: os mesmos elos, desenhados no atlas. */
function estampada(p: Pecas, f: Face, u0: number, meia: number, de: number, ate: number) {
  const us = [-1, -0.5, 0, 0.5, 1];
  p.placas.grade(faixa(de, ate, 5).map((s) => us.map((u) => f.p(u0 + u * meia, s, 0.0035 + 0.004 * (1 - u * u)))), {
    fora: f.frente, limiar: 80, uv: (i, j) => dentroDe(JANELAS.couro, (us[j]! + 1) / 2, i / 5),
  });
}

export function bancoTraseiro(p: Pecas) {
  const m = p.paleta;
  const cima: P3 = normalizar([0, 1, -0.16]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [0, y, z], frente: cima, l, e, aba });
  const assento = amaciar([s(-1.1, 0.46, 1.1, 0.06), s(-0.99, 0.463, 1.14, 0.155), s(-0.91, 0.468, 1.3, 0.165), s(-0.8, 0.475, 1.34, 0.17, 0.008), s(-0.67, 0.482, 1.32, 0.15), s(-0.63, 0.47, 1.26, 0.08)], 0.12);
  almofada(m, assento, 0.88, 0, 0.6, COURO);
  const inc = 0.42;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [0, 0.48, -1.06];
  const e = (h: number, l: number, g: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba: 0 });
  const encosto = amaciar([e(0, 1.08, 0.06), e(0.04, 1.12, 0.13), e(0.25, 1.15, 0.14), e(0.42, 1.24, 0.12), e(0.5, 1.18, 0.09), e(0.52, 1.1, 0.04)], 0.12);
  almofada(m, encosto, 0.88, 0, 0.7, COURO);
  const [fa, fe] = [faceDe(assento, 0.88), faceDe(encosto, 0.88)];
  for (const x of [-0.36, 0.36]) {
    estampada(p, fa, x, 0.15, 0.13, 0.43);
    estampada(p, fe, x, 0.14, 0.06, 0.4);
    for (const l of [1, -1]) emenda(p, fe, faixa(0.05, 0.46, 5).map((q): P2 => [x + l * (0.172 - 0.04 * suave((q - 0.36) / 0.12)), q]));
  }
  // encosto do meio, que baixa e vira apoio de braço, e os fechos dos cintos
  const tampo = [0.03, 0.045, 0.24, 0.425, 0.44].map((q, i) => [[-0.115, 0.001], [-0.108, 0.013], [0, 0.016], [0.108, 0.013], [0.115, 0.001]].map(([u, d]) => fe.p(u!, q, i % 4 ? d! : 0.001)));
  m.tinta(T.caramelo, 0.9);
  m.grade(tampo, { fora: f, limiar: 60, ao: (i, j) => (i % 4 && j % 4 ? 1 : 0.4) });
  costura(p, [-0.1, 0, 0.1].map((u) => fe.p(u, 0.33, 0.0155)), () => f, true);
  for (const u of [-0.155, 0.155]) {
    const q = fa.p(u, 0.1, 0.012);
    m.tinta(T.plasticoFosco, 0.7);
    m.caixa(q, [0.026, 0.05, 0.016], 0.004, [-0.5, 0, 0]);
    m.tinta(T.pecaVermelha, 0.9);
    m.caixa(soma(q, [0, 0.022, 0.012]), [0.018, 0.01, 0.01], 0.002, [-0.5, 0, 0]);
  }
  for (const x of [-0.36, 0.36]) {
    const c0 = soma(soma(pe, sobe, 0.545), f, 0.01);
    const ap = (h: number, l: number, g: number): SecaoAlmofada => ({ c: [x, soma(c0, sobe, h)[1], soma(c0, sobe, h)[2]], frente: f, l, e: g, aba: 0 });
    almofada(m, [ap(-0.055, 0.2, 0.03), ap(-0.035, 0.24, 0.07), ap(0.02, 0.24, 0.075), ap(0.042, 0.19, 0.03)], 0.5, 0, 0.75, COURO, 14);
  }
}
