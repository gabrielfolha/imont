import { acabamento } from '../../cenario/camadas';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { capim, cercaViva, moita } from '../../cenario/plantas/jardim';
import { sorteio } from '../../cenario/ruido';
import { type Anel, GRAMA, aparar, canteiro, forrarAneis, palavra } from './chaos';
import { type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, corrimao, floreira, lampiao, lixeira, portal } from './mobilia';
import { ADRO, C, DEGRAU, DEGRAUS, PALMA, PISO, RAMPA, nivelAdro, peDaEscada, rampa } from './niveis';
import { NOVA, SIBIPIRUNA, arvore, cipreste, palmeira, tapeteDeFolhas } from './verde';

/*
 * Praça Presidente Vargas, o largo em frente à matriz: calçada de bloquete em anéis que trocam de desenho de um lado
 * para o outro, faixa tátil vermelha, escadaria em meia-lua entre dois canteiros, chafariz com a fila de portais
 * brancos, sibipirunas velhas, três ciprestes e o letreiro da cidade. Traçado do OpenStreetMap; anéis, postes, bancos,
 * lixeiras, árvores e portais medidos em duas fotos de licença livre. O lado norte está em parquinho.ts, o jardim do
 * mausoléu em mausoleu.ts e o jardim ao lado da igreja em jardim.ts.
 */
const FONTE: Ponto = [126.9, 60.1];

/** Beira da praça daqui até o corte com o lado norte. */
const LARGO: readonly Ponto[] = [
  [90.3, 30], [132.9, 113.3], [144.6, 136.2], [153.6, 156.2], [158.06, 156.6], [160.81, 127.2], [161, 126.5], [164, 124.6], [167.8, 121], [169, 119.4], [172, 113.4], [174.4, 107], [174.7, 101.8], [173.9, 96.6], [172.2, 91.7], [169.5, 87.2],
  [166, 83.3], [164.3, 81.8], [165.8, 62.7], [202.7, 67.1], [211.2, 68.1], [211.4, 65.9], [199.4, 64.5], [175.4, 61.2], [163.5, 56], [155, 48.5], [152.2, 41.6], [152.9, 36],
];
const ADRO_PISO: readonly Ponto[] = [[169, 119.4], [172, 113.4], [174.4, 107], [174.7, 101.8], [173.9, 96.6], [172.2, 91.7], [178.1, 92.8], [183, 93.4], [180, 121], [175.35, 120.7]];

const GRAMADO: readonly Ponto[] = [[136.2, 52.54], [141.14, 53.52], [144.61, 33.31], [112.28, 27.73], [101.18, 51.45], [109.84, 67.67], [115.12, 64.58], [114.63, 62.77], [114.41, 60.83], [114.5, 58.88], [114.87, 57.05], [115.5, 55.26], [116.46, 53.6], [117.61, 52.16], [119.03, 50.79], [120.52, 49.82], [122.34, 48.9], [124.2, 48.34], [126.06, 48.11], [128, 48.17], [129.85, 48.49], [131.63, 49.13], [133.41, 50.09], [134.81, 51.22]];
/** Covas quadradas do mapa. Nas quatro primeiras a foto mostra árvore velha; nas outras três, nenhuma grande. */
const VELHAS: readonly Ponto[] = [[126, 83], [129.7, 76.6], [121.9, 75.9], [114.7, 74.5]];
const NOVAS: readonly Ponto[] = [[130.9, 91.7], [133.7, 83.7], [123.1, 90.1]];

const CLARO = acabamento('bloquete', '#f1f2f3', { sujeira: 0.15 });
const ESCURO = acabamento('bloquete', '#b6bbc3', { sujeira: 0.15 });
const TATIL = acabamento('lajota', '#e0686a', { sujeira: 0.2 });
const PORTAIS = acabamento('reboco', '#efe6cf', { sujeira: 0.55 });
const DEGRAU_PEDRA = acabamento('concreto', '#d9d4c8', { sujeira: 0.45 });
const CALCARIO = acabamento('pedra', '#efebe2', { sujeira: 0.4 });
const INOX = acabamento('liso', '#c6cacb', { aspereza: 0.3, metal: true });

export const praca: Marco = {
  id: 'praca',
  nome: 'Praça Presidente Vargas',
  centro: [142, 92],
  raio: 92,
  ocupa: [LARGO],
  pisos: [LARGO, ADRO_PISO],
  paredes: [],
  erguer(o) {
    o.m.com({ semente: 0.61, solo: -99 }, () => {
      calcada(o);
      escadaria(o);
      canteirosDaEscada(o);
      fonte(o);
      verde(o);
      letreiro(o);
      moveis(o);
    });
  },
};

/** Raios em que o anel muda de cor, do meio para fora, começando pelo claro. */
const OESTE = [0, 2.6, 6.4, 7.5, 9.1, 14.5, 19.8, 21.4, 27.2, 28, 34, 35.4, 42, 43.2, 52, 62, 74, 94];
const LESTE = [0, 2.6, 8.9, 9.8, 13.8, 18, 20.8, 21.7, 25.3, 29.9, 38, 39, 48, 60, 88];
/** Onde a faixa tátil corta o anel, em raio. */
const TATIL_OESTE = [9.9, 10.4] as const;
const TATIL_LESTE = [12.6, 13.1] as const;

function aneisDe(raios: readonly number[], [t0, t1]: readonly [number, number]): Anel[] {
  const cortes = [...raios, t0, t1].sort((a, b) => a - b);
  return cortes.slice(1).map((r1, i) => {
    const r0 = cortes[i]!;
    const meio = (r0 + r1) / 2;
    const k = raios.findIndex((r) => r > meio) - 1;
    // do 52 em diante é tudo escuro
    return { r0, r1, a: meio > t0 && meio < t1 ? TATIL : k % 2 || meio > 44 ? ESCURO : CLARO };
  });
}

/**
 * Na beira da rua o terreno mergulha por baixo do passeio da cidade. O ladrilho que acaba ali fica na altura do chão um
 * passo para dentro: descendo com ele, a terra aparecia por cima do piso.
 */
const semMergulho = (chao: Obrado['chao']): Obrado['chao'] => (x, z) => {
  const y = chao(x, z);
  const emVolta = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => chao(x + Math.cos((k * Math.PI) / 4) * 0.9, z + Math.sin((k * Math.PI) / 4) * 0.9)));
  return emVolta - y > 0.1 ? emVolta : y;
};

function calcada(solta: Obrado): void {
  const o = { ...solta, chao: semMergulho(solta.chao) };
  const { m } = o;
  m.marcar('calcada');
  const fatia = (a0: number, a1: number): Ponto[] => { const am = (a0 + a1) / 2; return [C, ...[a0, am, a1].map((a, i): Ponto => [C[0] + Math.cos(a) * (i === 1 ? 190 : 130), C[1] + Math.sin(a) * (i === 1 ? 190 : 130)])]; };
  // três lados: oeste e sul com um desenho, da linha do chafariz até a escada com outro
  if (m.simples) forrarAneis(o, LARGO, C, [{ r0: 0, r1: 7.5, a: CLARO }, { r0: 7.5, r1: 9.1, a: ESCURO }, { r0: 9.1, r1: 14.5, a: CLARO }, { r0: 14.5, r1: 26, a: ESCURO }, { r0: 26, r1: 30, a: CLARO }, { r0: 30, r1: 58, a: ESCURO }, { r0: 58, r1: 94, a: ESCURO }], PISO);
  else {
    const [oeste, leste] = [aneisDe(OESTE, TATIL_OESTE), aneisDe(LESTE, TATIL_LESTE)];
    forrarAneis(o, aparar(LARGO, fatia(-1.94, 0.1)), C, leste, PISO);
    forrarAneis(o, aparar(LARGO, fatia(0.1, 1.25)), C, leste, PISO);
    forrarAneis(o, aparar(LARGO, fatia(1.25, 2.8)), C, oeste, PISO);
    forrarAneis(o, aparar(LARGO, fatia(2.8, 4.3432)), C, oeste, PISO);
  }
  if (m.simples) return;
  m.com({ classe: 'tinta' }, () => {
    const reta = (a: number, r0: number, r1: number, w0: number, w1: number, cor: typeof TATIL, alto: number) => {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const n = Math.ceil((r1 - r0) / 2);
      for (let i = 0; i < n; i++) {
        const [q0, q1] = [r0 + ((r1 - r0) * i) / n, r0 + ((r1 - r0) * (i + 1)) / n];
        const p = (q: number, w: number): P3 => { const [u, v] = [C[0] + c * q - s * w, C[1] + s * q + c * w]; return [u, o.chao(u, v) + PISO + alto, v]; };
        m.face([p(q0, w1), p(q1, w1), p(q1, w0), p(q0, w0)], cor);
      }
    };
    // a faixa escura que separa os dois desenhos, e as retas táteis: chafariz, escada e travessia da Guarani
    reta(-1.91, 9.1, 33, -1.55, -0.25, ESCURO, 0.008);
    reta(1.3, 9.1, 38, 0.25, 1.4, ESCURO, 0.008);
    reta(-1.91, 9.9, 34, -0.25, 0.25, TATIL, 0.014);
    reta(-1.31, 12.6, 36, -0.25, 0.25, TATIL, 0.014);
    reta(0.05, 12.6, 24.4, -0.25, 0.25, TATIL, 0.014);
    reta(1.3, 9.9, 34, -0.25, 0.25, TATIL, 0.014);
    // alerta ao pé da escada
    for (let i = 0; i < 12; i++) {
      const no = (r: number, t: number): P3 => { const [u, v] = [C[0] + Math.cos(t) * r, C[1] + Math.sin(t) * r]; return [u, o.chao(u, v) + PISO + 0.014, v]; };
      const [t0, t1] = [A0 + ((A1 - A0) * i) / 12, A0 + ((A1 - A0) * (i + 1)) / 12];
      m.face([no(24.75, t1), no(24.75, t0), no(24.35, t0), no(24.35, t1)], TATIL);
    }
    const grelha = acabamento('liso', '#2c2d2d', { aspereza: 0.7, sujeira: 0.4 });
    for (const [x, z, a] of [[139, 94.7, -0.9], [156.4, 96.2, 0.9], [150.2, 118.6, 2.2], [133.6, 109.8, 0.4]] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const no = (u: number, v: number, h: number): P3 => { const [p, q] = [x + u * c - v * s, z + u * s + v * c]; return [p, o.chao(p, q) + PISO + h, q]; };
      for (const [u, v, h, cor] of [[0.72, 0.46, 0.014, CLARO], [0.6, 0.34, 0.02, grelha]] as const) m.face([no(-u, v, h), no(u, v, h), no(u, -v, h), no(-u, -v, h)], cor);
    }
  });
}

/** Ângulos da escada, medidos do meio dos anéis: do canteiro do norte ao da palmeira. */
const A0 = -0.427;
const A1 = PALMA[0];
const no = (r: number, t: number): Ponto => [C[0] + Math.cos(t) * r, C[1] + Math.sin(t) * r];

/** Catorze degraus em meia-lua, com o adro liso em cima. */
function escadaria(o: Obrado): void {
  const { m } = o;
  m.marcar('escadaria');
  const [pe, alto] = [peDaEscada(o.chao), nivelAdro(o.chao)];
  const n = m.simples ? 5 : 12;
  const quina = acabamento('liso', '#8f8a80', { aspereza: 0.9 });
  const [h, p] = [(alto - pe) / DEGRAUS, (ADRO - DEGRAU) / DEGRAUS];
  const passo = m.simples ? DEGRAUS : 1;
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [A0 + ((A1 - A0) * i) / n, A0 + ((A1 - A0) * (i + 1)) / n];
    for (let k = 0; k < DEGRAUS; k += passo) {
      const [y0, y1] = [pe + h * k - (k ? 0 : 0.45), pe + h * (k + passo)];
      const [r0, r1] = [DEGRAU + p * k, DEGRAU + p * (k + passo)];
      const [e0, e1, f0, f1] = [no(r0, t0), no(r0, t1), no(r1, t0), no(r1, t1)];
      m.face([[e0[0], y0, e0[1]], [e1[0], y0, e1[1]], [e1[0], y1, e1[1]], [e0[0], y1, e0[1]]], DEGRAU_PEDRA, { topo: y1 + 0.3 });
      m.face([[e0[0], y1, e0[1]], [e1[0], y1, e1[1]], [f1[0], y1, f1[1]], [f0[0], y1, f0[1]]], DEGRAU_PEDRA);
      if (!m.simples) m.com({ classe: 'miudo' }, () => {
        const [q0, q1] = [no(r0 + 0.05, t0), no(r0 + 0.05, t1)];
        m.face([[e0[0], y1 + 0.004, e0[1]], [e1[0], y1 + 0.004, e1[1]], [q1[0], y1 + 0.004, q1[1]], [q0[0], y1 + 0.004, q0[1]]], quina);
      });
    }
    // rampa escondida debaixo dos degraus: é nela que o pé e a roda sobem
    const [a, b, c, d, e, f] = [no(DEGRAU - 0.15, t0), no(DEGRAU - 0.15, t1), no(ADRO, t1), no(ADRO, t0), no(ADRO + 0.12, t1), no(ADRO + 0.12, t0)];
    if (!m.simples) m.com({ classe: 'chao' }, () => {
      m.face([[a[0], pe - 0.06, a[1]], [b[0], pe - 0.06, b[1]], [c[0], alto - 0.02, c[1]], [d[0], alto - 0.02, d[1]]], DEGRAU_PEDRA);
      // entra um palmo por baixo do adro: as duas beiras são arcos partidos em pontos diferentes e deixavam fresta
      m.face([[d[0], alto - 0.02, d[1]], [c[0], alto - 0.02, c[1]], [e[0], alto - 0.02, e[1]], [f[0], alto - 0.02, f[1]]], DEGRAU_PEDRA);
    });
  }
  // piso do adro: da crista dos degraus e dos canteiros até a fachada
  const [q0, q1] = [no(ADRO, -0.45), no(ADRO + 0.3, 0.567)];
  const nn = m.simples ? 5 : 14;
  const [f0, f1]: [Ponto, Ponto] = [[183, 93.4], [180, 121]];
  m.com({ classe: 'chao' }, () => {
    for (let i = 0; i < nn; i++) {
      const [k0, k1] = [i / nn, (i + 1) / nn];
      const crista = (k: number): Ponto => (k === 0 ? q0 : k === 1 ? q1 : no(ADRO, -0.45 + 1.017 * k));
      const fundo = (k: number): Ponto => [f0[0] + (f1[0] - f0[0]) * k, f0[1] + (f1[1] - f0[1]) * k];
      const [b0, b1, c0, c1] = [crista(k0), crista(k1), fundo(k0), fundo(k1)];
      m.face([[b0[0], alto, b0[1]], [b1[0], alto, b1[1]], [c1[0], alto, c1[1]], [c0[0], alto, c0[1]]], ESCURO);
    }
  });
  // rampa ao lado da palmeira, com a beira de pedra do lado de fora
  const sobe = rampa(o.chao);
  const [f, g] = [m.simples ? 2 : 6, m.simples ? 1 : 3];
  const nr = (r: number, t: number): P3 => { const [x, z] = no(r, t); return [x, sobe(x, z), z]; };
  const passoR = (i: number) => 22.2 + (7.2 * i) / f;
  m.com({ classe: 'chao' }, () => {
    for (let i = 0; i < f; i++) for (let j = 0; j < g; j++) {
      const [t0, t1] = [RAMPA[0] + ((RAMPA[1] - RAMPA[0]) * j) / g, RAMPA[0] + ((RAMPA[1] - RAMPA[0]) * (j + 1)) / g];
      m.face([nr(passoR(i), t0), nr(passoR(i), t1), nr(passoR(i + 1), t1), nr(passoR(i + 1), t0)], ESCURO);
    }
  });
  // a beira em pé fecha a rampa dos dois lados; do lado da palmeira, só até o canteiro começar
  for (const [t, fora, ate] of [[RAMPA[1], 1, 29.4], [RAMPA[0], -1, DEGRAU]] as const) for (let i = 0; i < f && passoR(i) < ate; i++) {
    const [dentro, longe] = [nr(passoR(i), t), nr(passoR(i + 1), t)];
    // +z de `entre` fica à direita de quem anda: o sentido escolhe o lado de fora
    const [a, b] = fora > 0 ? [dentro, longe] : [longe, dentro];
    const fundo = Math.min(o.chao(a[0], a[2]), o.chao(b[0], b[2])) - 0.3;
    m.entre([a[0], a[2]], [b[0], b[2]], (l) => {
      m.face([[0, fundo, 0.16], [l, fundo, 0.16], [l, b[1] + 0.14, 0.16], [0, a[1] + 0.14, 0.16]], CALCARIO);
      m.face([[0, a[1] + 0.14, 0.16], [l, b[1] + 0.14, 0.16], [l, b[1] + 0.14, -0.04], [0, a[1] + 0.14, -0.04]], CALCARIO);
      m.face([[l, b[1], -0.04], [0, a[1], -0.04], [0, a[1] + 0.14, -0.04], [l, b[1] + 0.14, -0.04]], CALCARIO);
      solido(o, 0, l, fundo, Math.max(a[1], b[1]) + 0.14, -0.04, 0.16);
    });
  }
  // corrimão de cano dos dois lados e no meio
  if (m.simples) return;
  for (const t of [A0 + 0.015, 0.03, A1 - 0.012]) {
    const pts = Array.from({ length: 6 }, (_, i): P3 => { const k = i / 5; const [x, z] = no(DEGRAU + 0.1 + (ADRO - DEGRAU) * k, t); return [x, pe + h * Math.min(DEGRAUS, Math.floor(k * DEGRAUS) + 1), z]; });
    corrimao(o, pts, INOX);
  }
  for (const t of [RAMPA[0] + 0.012, RAMPA[1] - 0.008]) corrimao(o, Array.from({ length: 5 }, (_, i) => nr(23.2 + i * 1.5, t)), INOX);
  // gente senta nos degraus
  for (const [t, k] of [[-0.33, 5], [-0.3, 5], [-0.12, 8], [-0.08, 8], [0.13, 4], [0.17, 4], [0.2, 7], [0.24, 10]] as const) {
    const [x, z] = no(DEGRAU + p * k + 0.2, t);
    m.em({ x, z, dx: -Math.sin(t), dz: Math.cos(t) }, () => lugarDeGente(o, 'sentar', 0, pe + h * (k + 1), 0));
  }
}

/** Os dois canteiros altos, de pedra escura, que fecham a escadaria; o do sul tem a palmeira. */
function canteirosDaEscada(o: Obrado): void {
  const { m } = o;
  m.marcar('canteiros da escada');
  const [pe, alto] = [peDaEscada(o.chao), nivelAdro(o.chao)];
  const ardosia = acabamento('pedra', '#b9c0c6', { sujeira: 0.35 });
  const capa = acabamento('concreto', '#a9a8a4', { sujeira: 0.4 });
  const r = sorteio(311);
  for (const [k, [a0, a1]] of ([PALMA, [-0.79, A0]] as const).entries()) {
    const n = m.simples ? 3 : 7;
    const [r0, r1] = [DEGRAU, k ? 29.35 : ADRO];
    const [y0, y1] = [pe + 0.62, alto + 0.12];
    const altura = (q: number) => y0 + ((y1 - y0) * (q - r0)) / (r1 - r0);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n];
      const [e0, e1, i0, i1, f0, f1] = [no(r0, t0), no(r0, t1), no(r0 + 0.3, t0), no(r0 + 0.3, t1), no(r1, t0), no(r1, t1)];
      m.face([[e0[0], pe - 0.4, e0[1]], [e1[0], pe - 0.4, e1[1]], [e1[0], y0 + 0.1, e1[1]], [e0[0], y0 + 0.1, e0[1]]], ardosia, { topo: y0 + 0.1 });
      m.face([[e0[0], y0 + 0.1, e0[1]], [e1[0], y0 + 0.1, e1[1]], [i1[0], y0 + 0.1, i1[1]], [i0[0], y0 + 0.1, i0[1]]], capa);
      m.face([[i0[0], y0, i0[1]], [i1[0], y0, i1[1]], [f1[0], y1, f1[1]], [f0[0], y1, f0[1]]], GRAMA);
      const meio = no(r0 + 0.3, (t0 + t1) / 2);
      // da largura do pedaço: mais que isso e se bate no ar, na escada e na rampa ao lado
      const w = ((t1 - t0) / 2) * r1;
      m.em({ x: meio[0], z: meio[1], dx: -Math.sin((t0 + t1) / 2), dz: Math.cos((t0 + t1) / 2) }, () => solido(o, -w, w, pe - 0.4, alto, -3.7, 0.3));
    }
    // laterais que encostam na escada
    for (const t of [a0, a1]) {
      const [e, f] = [no(r0, t), no(r1, t)];
      const lado = (a: Ponto, b: Ponto, h0: number, h1: number) => m.face([[a[0], pe - 0.4, a[1]], [b[0], pe - 0.4, b[1]], [b[0], h1, b[1]], [a[0], h0, a[1]]], ardosia, { topo: y1 });
      lado(e, f, y0 + 0.12, y1 + 0.02);
      lado(f, e, y1 + 0.02, y0 + 0.12);
    }
    const [px, pz] = no(27.1, (a0 + a1) / 2);
    palmeira(o, px, pz, k ? 2.6 : 1.5, 41 + k, altura(27.1) - 0.05);
    if (m.simples) continue;
    for (let i = 0; i < 16; i++) {
      const [q, t] = [r0 + 0.75 + r() * (r1 - r0 - 1.1), a0 + 0.02 + r() * (a1 - a0 - 0.04)];
      const [x, z] = no(q, t);
      if (Math.hypot(x - px, z - pz) < 0.6) continue;
      moita(m, x, altura(q) - 0.05, z, 0.34 + r() * 0.2, 0.4 + r() * 0.25, i % 3 ? 'canteiro' : 'samambaia', r, 6);
    }
  }
}

function fonte(o: Obrado): void {
  const { m } = o;
  m.marcar('chafariz');
  const [x, z] = FONTE;
  const y = o.chao(x, z) + PISO;
  const n = m.simples ? 10 : 24;
  const barro = acabamento('lajota', '#a98a78', { sujeira: 0.5 });
  const capa = acabamento('concreto', '#bdb6aa', { sujeira: 0.5 });
  const agua = acabamento('liso', '#4a5f45', { aspereza: 0.1 });
  const volta = (r: number, i: number): Ponto => [x + Math.cos((i / n) * 6.2832) * r, z + Math.sin((i / n) * 6.2832) * r];
  const h = y + 0.5;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [volta(4.55, i), volta(4.55, i + 1), volta(4.2, i), volta(4.2, i + 1)];
    m.face([[b[0], y - 0.4, b[1]], [a[0], y - 0.4, a[1]], [a[0], h, a[1]], [b[0], h, b[1]]], barro, { topo: h });
    m.face([[b[0], h, b[1]], [a[0], h, a[1]], [c[0], h, c[1]], [d[0], h, d[1]]], capa);
    m.face([[c[0], y, c[1]], [d[0], y, d[1]], [d[0], h, d[1]], [c[0], h, c[1]]], barro);
    m.face([[d[0], y + 0.32, d[1]], [c[0], y + 0.32, c[1]], [x, y + 0.32, z]], agua);
    if (!m.simples && i % 4 === 1) m.em({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dx: -Math.sin(((i + 0.5) / n) * 6.2832), dz: Math.cos(((i + 0.5) / n) * 6.2832) }, () => lugarDeGente(o, 'sentar', 0, h, 0.14, Math.PI));
  }
  for (let k = 0; k < 4; k++) m.em({ x, z, dx: Math.cos((k * Math.PI) / 4), dz: Math.sin((k * Math.PI) / 4) }, () => solido(o, -1.85, 1.85, y - 0.3, h, -4.45, 4.45));
  // só água: a escultura que ficava no meio saiu em 2008
  const espuma = acabamento('liso', '#dfeaee', { aspereza: 0.35 });
  m.tubo([x, y + 0.3, z], [x, y + 2.7, z], 0.045, espuma, 5, 0.012);
  if (!m.simples) m.com({ classe: 'miudo' }, () => {
    const jato = (px: number, pz: number, alt: number, cai: number, dir: number) => {
      const p: P3[] = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [px + Math.cos(dir) * cai * t, y + 0.34 + 4 * alt * t * (1 - t), pz + Math.sin(dir) * cai * t]; });
      p.slice(1).forEach((q, i) => m.tubo(p[i]!, q, 0.009 + i * 0.003, espuma, 4, 0.012 + i * 0.003));
    };
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; jato(x + Math.cos(a) * 3.75, z + Math.sin(a) * 3.75, 1.35, 2.9, a + Math.PI); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.2832 + 0.3; jato(x, z, 2.1, 0.9, a); }
    m.tubo([x, y + 0.3, z], [x, y + 0.4, z], 0.35, acabamento('liso', '#5b5f60', { metal: true, aspereza: 0.5 }), 10, 0.35, true);
  });
  // fila de portais brancos do lado noroeste
  for (const a of [2.86, 3.27, 3.68, 4.07, 4.46, 4.87]) portal(o, x + Math.cos(a) * 7.35, z + Math.sin(a) * 7.35, a, PORTAIS);
}

function verde(o: Obrado): void {
  const { m } = o;
  m.marcar('canteiros');
  canteiro(o, GRAMADO);
  const piso = (x: number, z: number) => o.chao(x, z) + PISO;
  const terra = acabamento('terra', '#c9b8a8');
  const cova = (x: number, z: number, k: number) => {
    const [c, s] = [Math.cos(1.073), Math.sin(1.073)];
    canteiro(o, [[-k, -k], [k, -k], [k, k], [-k, k]].map(([a, b]): Ponto => [x + a! * c - b! * s, z + a! * s + b! * c]), 0.09, terra);
  };
  m.marcar('sibipirunas');
  VELHAS.forEach(([x, z], i) => {
    cova(x, z, 1.3);
    arvore(o, x, z, SIBIPIRUNA, 300 + i, [1.04, 1, 0.97, 0.88][i]!);
    tapeteDeFolhas(o, x, z, 7, 34, true, piso, 320 + i, (a, b) => Math.hypot(a - x, b - z) > 1.9);
    tapeteDeFolhas(o, x, z, 5, 10, false, piso, 340 + i, (a, b) => Math.hypot(a - x, b - z) > 1.9);
  });
  NOVAS.forEach(([x, z], i) => {
    cova(x, z, 1.16);
    arvore(o, x, z, NOVA, 310 + i, [1, 1.12, 0.92][i]!);
  });
  m.marcar('ciprestes');
  for (const [i, [x, z, h, r]] of ([[136.6, 65.4, 14, 1.35], [137.6, 58.9, 11.5, 1.15], [139.3, 55.9, 10, 1.45]] as const).entries()) cipreste(o, x, z, h, r, 700 + i);
  m.marcar('cercas');
  // cerca viva na beira do gramado, do chafariz até o caminho
  const r = sorteio(52);
  const beiras: readonly (readonly [Ponto, Ponto])[] = [[[141.5, 53.2], [144.9, 33.4]], [[136.4, 52.1], [141.3, 53.1]], [[109.4, 67], [101.6, 51.7]]];
  if (!m.simples) for (const [a, b] of beiras) {
    const partes = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7));
    for (let i = 0; i < partes; i++) {
      const em = (t: number): Ponto => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [p, q] = [em(i / partes), em((i + 1) / partes)];
      m.entre(p, q, (l) => { cercaViva(m, 0, l, Math.min(o.chao(...p), o.chao(...q)) + 0.05, 0.3, 0.62, 0.6, r); solido(o, 0, l, o.chao(...p) - 0.2, o.chao(...p) + 0.6, -0.3, 0.3); });
    }
  }
  // capim que o cortador não alcança: junto da guia
  if (!m.simples) for (let i = 0; i < 60; i++) {
    const j = Math.floor(r() * GRAMADO.length);
    const [a, b] = [GRAMADO[j]!, GRAMADO[(j + 1) % GRAMADO.length]!];
    const t = r();
    const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const [cx, cz] = [122, 42];
    const l = Math.hypot(cx - x, cz - z);
    capim(m, x + ((cx - x) / l) * 0.3, o.chao(x, z) + 0.09, z + ((cz - z) / l) * 0.3, 0.16 + r() * 0.12, r);
  }
}

/** O coração e o nome da cidade em letra de bloco, na beira da praça perto da Guarani. A posição e o lado para onde olha hoje são palpite. */
function letreiro(o: Obrado): void {
  const { m } = o;
  m.marcar('letreiro');
  const [x, z] = [156.6, 128.6];
  const y = o.chao(x, z) + PISO;
  const [azul, branco] = [acabamento('liso', '#1f4f94', { aspereza: 0.45 }), acabamento('liso', '#f0eee8', { aspereza: 0.5 })];
  const vermelho = acabamento('liso', '#cf2a2c', { aspereza: 0.4 });
  // olha para o oeste: dá para ler do meio do largo e da Guarani
  m.em({ x, z, dx: -0.44, dz: 0.898 }, () => {
    m.caixa(-3.7, 3.7, y - 0.4, y + 0.22, -0.55, 0.45, acabamento('concreto', '#f3f1ec', { sujeira: 0.35 }), 'ftedc');
    solido(o, -3.7, 3.7, y - 0.4, y + 2.3, -0.4, 0.3);
    const g = 0.3;
    palavra(m, 'PATO', -1.35, y + 1.27, 1.0, -0.2, -0.2 + g, azul, acabamento('liso', '#143765', { aspereza: 0.5 }));
    palavra(m, 'BRANCO', -1.35, y + 0.22, 1.0, -0.2, -0.2 + g, branco, acabamento('liso', '#bcc4cc', { aspereza: 0.5 }));
    // coração de tubo da altura das duas linhas, em cima de um pé quadrado
    m.caixa(-2.9, -2.1, y + 0.22, y + 0.34, -0.32, 0.22, vermelho, 'ftedc');
    const n = m.simples ? 8 : 24;
    const p = Array.from({ length: n + 1 }, (_, i): P3 => {
      const t = (i / n) * Math.PI * 2;
      return [-2.5 + 0.062 * 16 * Math.sin(t) ** 3, y + 1.4 + 0.066 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)), -0.05];
    });
    p.slice(1).forEach((q, i) => m.tubo(p[i]!, q, 0.085, vermelho, 7));
    for (const [a, b, s] of [[-2.5, 1.6, 0], [0.4, 1.9, 0], [2.4, 1.5, 0]] as const) lugarDeGente(o, 'ficar', a, y, b, s);
  });
}

function moveis(o: Obrado): void {
  const { m } = o;
  m.marcar('postes');
  // medidos na foto do largo e na da igreja
  for (const [x, z, a, dois] of [
    [131.6, 81.1, 0, 0], [137, 76.6, 0, 0], [132.8, 67.7, 0, 0], [139.5, 70.5, 0, 0], [137.2, 65.6, 0.5, 1], [117.6, 84, 0, 0], [113.8, 78.3, 0, 0], [106.5, 61.5, 0, 0], [120.4, 70.4, 0, 0], [116.6, 56, 0, 0], [125, 49.6, 0, 0],
    [158.5, 124, 0, 0], [164.5, 120.9, 0, 0],
  ] as const) lampiao(o, x, z, a, dois === 1);
  // os que as fotos não alcançam: Guarani para o sul e a volta do lado leste
  for (const [x, z, a, dois] of [[128.6, 101, 0, 0], [138.8, 121.5, 0, 0], [147.6, 141.5, 0, 0], [152.6, 82.8, 0.4, 1], [160.6, 72, 0, 0], [149.6, 58.2, 0, 0], [147.5, 46.5, 0, 0], [98.6, 43.4, 0, 0], [156.5, 148.6, 0, 0]] as const) lampiao(o, x, z, a, dois === 1);
  m.marcar('bancos');
  // de costas um para o outro, virados de lado para o meio da praça
  const doMeio = (x: number, z: number) => Math.atan2(z - C[1], x - C[0]) + Math.PI / 2;
  for (const [x, z, g, dois] of [
    [123.2, 95.2, 0.1, 1], [130.5, 95.8, -0.15, 1], [115.7, 85.1, 0.1, 0], [116.3, 79.6, 0.05, 0], [128.1, 86.6, 0, 1], [131.2, 85.5, 0.2, 0], [134.7, 71.2, 0.1, 1], [140.2, 66.8, -0.1, 0],
    [129.8, 106.5, 0, 1], [137.4, 118.4, 0, 1], [150.4, 78.6, 0, 1], [160.4, 85.2, 0, 0], [147, 127.8, 0.1, 0], [158.6, 68.6, 0.3, 0],
  ] as const) banco(o, x, z, doMeio(x, z) + g, dois === 1);
  // os da volta do chafariz olham a água
  for (const a of [0.2, 0.95, 1.7, 2.35]) banco(o, FONTE[0] + Math.cos(a) * 9.6, FONTE[1] + Math.sin(a) * 9.6, a + Math.PI / 2);
  m.marcar('lixeiras');
  for (const [x, z, g] of [[114.9, 80.9, 0.1], [118.8, 72.6, 0.1], [134, 49.4, 0.2], [158.6, 134.6, 1.1], [140.6, 63.4, 1.2], [155.4, 80.4, 0.6], [139.8, 126.4, 1.1]] as const) lixeira(o, x, z, g);
  m.marcar('floreiras');
  // floreiras com grade ao longo da Guarani, com o vão da travessia livre
  const [p, q]: [Ponto, Ponto] = [[111.9, 70], [154.4, 153.2]];
  const g = Math.atan2(q[1] - p[1], q[0] - p[0]);
  for (const [i, t] of [0.17, 0.23, 0.29, 0.35, 0.41, 0.47, 0.53, 0.59, 0.65, 0.86, 0.92].entries()) floreira(o, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, g + Math.PI, 2.6, 0.75, 0.48, i + 1);
  // rodas de conversa e gente passando devagar
  for (const [x, z, a] of [[136.4, 98.2, 0.7], [137.4, 98.9, -2.2], [148.6, 112.6, 2], [149.6, 111.5, -1], [133.2, 62.2, -1.6], [128.4, 69.2, 3.1], [153, 92.4, 1.2], [122.4, 87.2, 0.4], [161.8, 109, 1.5], [143.2, 131.4, -2.6]] as const) if (o.gente && !m.simples) o.gente.push({ tipo: 'ficar', x, y: o.chao(x, z) + PISO, z, rumo: a });
  for (const [x, z, a] of [[141.8, 97.4, 0.3], [150.6, 99.6, 2.4], [144.8, 116.2, -1.4]] as const) if (o.gente && !m.simples) o.gente.push({ tipo: 'brincar', x, y: o.chao(x, z) + PISO, z, rumo: a });
}
