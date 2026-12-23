import { type Acabamento, acabamento } from '../../cenario/camadas';
import { CONCRETO, FIBROCIMENTO, GRANITO } from '../../cenario/construcao/paleta';
import { type Ponto, arrumar, volume } from '../../cenario/construcao/paredes';
import { cobertura, platibanda, quatroAguas } from '../../cenario/construcao/telhados';
import type { P3 } from '../../cenario/malha';
import { sorteio } from '../../cenario/ruido';
import { INTERIORES } from '../interiores';
import { ALUMINIO, escrever } from '../pecas';
import { arvoreLarga, cercaViva, cipreste, moita } from '../plantas';
import { arcada } from './arcos';
import { type Anel, canteiro, forrar, forrarAneis, palavra } from './chaos';
import { type Chao, type Marco, type Obrado, solido } from './marco';
import { banco, floreira, lampiao, lixeira } from './mobilia';

/*
 * Praça Presidente Vargas: calçada em anéis claros e escuros em volta de um centro, escadaria em meia-lua que sobe
 * para o adro da matriz, chafariz com quatro pórticos brancos de telhado marrom, sibipirunas em canteiros quadrados,
 * três ciprestes, postes azulados de lampião branco e o letreiro da cidade. Posições do OpenStreetMap; o jeito das
 * coisas foi olhado em fotos de licença livre.
 */
const C: Ponto = [145.6, 104.5];
const DEGRAU = 25.04;
const ADRO = 29;
const FONTE: Ponto = [126.9, 60.1];

/** O adro da igreja fica quase um metro acima da praça. */
export const nivelAdro = (chao: Chao): number => chao(C[0] + DEGRAU, C[1]) + 0.95;

const PRACA: readonly Ponto[] = [
  [76.8, -10], [78.2, 1.2], [79.9, 7.6], [85, 19.6], [132.9, 113.3], [144.6, 136.2], [153.6, 156.2], [158.06, 156.6], [160.81, 127.2], [163.8, 125.27], [167.65, 121.7], [175.35, 120.7],
  [177.95, 93.29], [187.89, 94.24], [208.28, 96.18], [210.65, 73.86], [211.4, 65.9], [199.4, 64.5], [175.4, 61.2], [163.5, 56], [155, 48.5], [152.2, 41.6], [155.2, 17.4], [157.6, -6.9], [152.1, -15.3], [148, -24], [136, -26.4], [118.9, -27.2], [104.8, -25.9], [94.6, -23.3], [84, -16.5],
];
const JARDIM: readonly Ponto[] = [[158.06, 156.6], [160.81, 127.2], [209.27, 131.73], [241.97, 134.79], [240.79, 149.74], [239.81, 164.1], [191.61, 159.74]];

const NORTE: readonly (readonly Ponto[])[] = [
  [[129.32, -10.69], [148.29, 9.07], [152.08, -15.3], [151.84, -19.2], [150.81, -22.11], [148.02, -23.97], [142.81, -25.04], [136.17, -25.91]],
  [[113.68, -26.93], [118.92, -27.2], [127.58, -26.92], [133.42, -26.29], [127.18, -12.83]],
  [[108.84, -21.66], [121, -7.58], [123.36, -4.98], [125.77, -9.91], [110.25, -26.49], [104.79, -25.93], [99.85, -25.04], [94.59, -23.3], [87.43, -18.55], [81.73, -13.97], [78.45, -9.22], [77.63, -3.66], [78, 1.26], [79.14, 6.3], [81.69, 12.82], [85.1, 19.45], [109.57, 23.96], [98.49, 11.85], [86.34, -2.22]],
  [[86.82, 23.33], [108.67, 27.09], [99.2, 47.6]],
  [[128.08, -7.58], [149.73, 14.67], [149.39, 16.79], [129.15, 13.89], [127.82, 21.81], [124.58, 21.36], [123.83, 26.34], [113.4, 24.55]],
  [[136.2, 52.54], [141.14, 53.52], [144.61, 33.31], [112.28, 27.73], [101.18, 51.45], [109.84, 67.67], [115.12, 64.58], [114.63, 62.77], [114.41, 60.83], [114.5, 58.88], [114.87, 57.05], [115.5, 55.26], [116.46, 53.6], [117.61, 52.16], [119.03, 50.79], [120.52, 49.82], [122.34, 48.9], [124.2, 48.34], [126.06, 48.11], [128, 48.17], [129.85, 48.49], [131.63, 49.13], [133.41, 50.09], [134.81, 51.22]],
];
const COVAS: readonly Ponto[] = [[114.7, 74.5], [121.9, 75.9], [126, 83], [130.9, 91.7], [129.7, 76.6], [133.7, 83.7], [123.1, 90.1]];
const MAUSOLEU: readonly Ponto[] = [[186.57, 82.52], [190.77, 77.41], [186.76, 74.11], [182.56, 79.23]];
const JARDIM_MAUSOLEU: readonly (readonly Ponto[])[] = [
  [[177.34, 80.86], [174.9, 80.63], [173.93, 92.96], [187.89, 94.24], [188.03, 91.96], [185.99, 91.58], [184.04, 90.85], [182.26, 89.78], [180.68, 88.42], [179.37, 86.8], [178.36, 84.99], [177.67, 83.02]],
  [[201.04, 81.22], [202.46, 67.45], [176.18, 64.3], [175.36, 74.86], [178.45, 75.18], [178.72, 74.53], [179.92, 72.71], [181.44, 71.13], [183.22, 69.86], [185.19, 68.94], [187.31, 68.4], [189.49, 68.25], [191.65, 68.5], [193.74, 69.14], [195.67, 70.16], [197.39, 71.51], [198.83, 73.16], [199.94, 75.03], [200.69, 77.08], [201.05, 79.14]],
];
const FAIXA_SUL: readonly Ponto[] = [[241.97, 134.79], [209.27, 131.73], [160.81, 127.2], [163.8, 125.27], [167.65, 121.7], [168.82, 120.09], [175.35, 120.7], [198.92, 122.95], [198.81, 124.24], [214.45, 125.77], [214.07, 129.95], [242.16, 132.74]];
const GRAMADOS_L: readonly (readonly Ponto[])[] = [
  [[201.37, 144.7], [206.64, 145.14], [207.59, 135.69], [223.82, 137.13], [222.93, 146.96], [238.2, 148.4], [239.39, 135.6], [207.31, 132.44], [202.5, 132]],
  [[237.03, 162.93], [238.04, 150.45], [222.78, 148.92], [221.85, 157.92], [205.9, 156.42], [206.67, 147.32], [201.15, 146.79], [200.07, 159.58]],
];
const QUADRA: readonly Ponto[] = [[86.34, -2.22], [108.84, -21.66], [121, -7.58], [98.49, 11.85]];
const CAFE: readonly Ponto[] = [[124.5, 28.37], [125.37, 22.51], [128.88, 23.02], [130.08, 14.92], [147.44, 17.49], [145.37, 31.45]];

const CLARO = acabamento('bloquete', '#e4e0d6', { sujeira: 0.15 });
const ESCURO = acabamento('bloquete', '#8f8d8a', { sujeira: 0.15 });
const TATIL = acabamento('lajota', '#c0563f', { sujeira: 0.2 });
const PASSEIO = acabamento('petitPave', '#d9d4c8', { sujeira: 0.25 });
const BRANCO = acabamento('reboco', '#e9e5da', { sujeira: 0.4 });
const TELHADINHO = acabamento('telha', '#a8745a', { baixo: 'mofo', falha: 0.2 });

/** Altura do piso acima do terreno: cobre as diferenças da malha do chão. */
const PISO = 0.05;

export const praca: Marco = {
  id: 'praca',
  nome: 'Praça Presidente Vargas',
  centro: [152, 72],
  raio: 128,
  ocupa: [PRACA, JARDIM, QUADRA],
  pisos: [PRACA, JARDIM],
  paredes: [CAFE, MAUSOLEU],
  erguer(o) {
    const { m } = o;
    m.com({ semente: 0.61, solo: -99 }, () => {
      calcada(o);
      escadaria(o);
      fonte(o);
      verde(o);
      jardimSul(o);
      quadra(o);
      cafe(o);
      mausoleu(o);
      letreiro(o);
      moveis(o);
    });
  },
};

function calcada(o: Obrado): void {
  o.m.marcar('calcada');
  const zona: readonly Ponto[] = [[109.5, 67.6], [132.9, 113.3], [144.6, 136.2], [153.6, 156.2], [158.06, 156.6], [160.81, 127.2], [163.8, 125.27], [172, 118], [176, 104], [172.5, 88], [164.1, 82.3], [165.6, 63.1], [163.5, 56], [155, 48.5], [152.2, 41.6], [141.2, 53.5], [136.2, 52.6], [139.3, 60.1], [136, 69], [126.9, 72.6], [118, 69]];
  // anéis alternados; um deles e quatro raios são de piso tátil vermelho
  const aneis: Anel[] = [];
  const largura = o.m.simples ? 5 : 2.35;
  for (let r = 0, i = 0; r < 60; r += largura, i++) aneis.push({ r0: r, r1: r + largura, a: i % 2 ? ESCURO : CLARO });
  forrarAneis(o, zona, C, aneis, PISO);
  const [x, z] = C;
  o.m.com({ classe: 'tinta' }, () => {
    if (o.m.simples) return;
    const n = 44;
    const anel = (r: number, w: number) => {
      for (let i = 0; i < n; i++) {
        const [t0, t1] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832];
        const p = (q: number, t: number): P3 => { const [a, b] = [x + Math.cos(t) * q, z + Math.sin(t) * q]; return [a, o.chao(a, b) + PISO + 0.012, b]; };
        o.m.face([p(r + w, t1), p(r + w, t0), p(r, t0), p(r, t1)], TATIL);
      }
    };
    anel(14.1, 0.45);
    for (const a of [-0.02, 1.9, 2.75, -1.75]) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      for (let r = 14.5; r < 24; r += 3) {
        const p = (q: number, w: number): P3 => { const [u, v] = [x + c * q - s * w, z + s * q + c * w]; return [u, o.chao(u, v) + PISO + 0.012, v]; };
        o.m.face([p(r, 0.2), p(Math.min(24.4, r + 3), 0.2), p(Math.min(24.4, r + 3), -0.2), p(r, -0.2)], TATIL);
      }
    }
  });
  // o resto da praça é de pedra portuguesa clara: caminhos do norte e volta do chafariz
  forrar(o, [[76.8, -10], [78.2, 1.2], [79.9, 7.6], [85, 19.6], [109.5, 67.6], [118, 69], [126.9, 72.6], [136, 69], [139.3, 60.1], [136.2, 52.6], [141.2, 53.5], [152.2, 41.6], [155.2, 17.4], [157.6, -6.9], [152.1, -15.3], [148, -24], [136, -26.4], [118.9, -27.2], [104.8, -25.9], [94.6, -23.3], [84, -16.5]], PASSEIO, PISO, 12);
  forrar(o, [[165.6, 63.1], [164.1, 82.3], [169.3, 87.7], [173.9, 93], [187.89, 94.24], [208.28, 96.18], [210.65, 73.86], [211.4, 65.9], [199.4, 64.5], [175.4, 61.2]], PASSEIO, PISO, 10);
}

/** Degraus em meia-lua da praça ao adro, com o piso do adro atrás. */
function escadaria(o: Obrado): void {
  const { m } = o;
  m.marcar('escadaria');
  const alto = nivelAdro(o.chao);
  const [x, z] = C;
  const [a0, a1] = [-0.86, 0.66];
  const n = m.simples ? 8 : 14;
  const degraus = 6;
  const no = (r: number, t: number): Ponto => [x + Math.cos(t) * r, z + Math.sin(t) * r];
  const pedra = acabamento('concreto', '#cfcabf', { sujeira: 0.45 });
  const quina = acabamento('liso', '#8f8a80', { aspereza: 0.9 });
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n];
    const baixo = Math.min(o.chao(...no(DEGRAU, t0)), o.chao(...no(DEGRAU, t1)));
    const h = (alto - baixo - PISO) / degraus;
    const p = (alto - baixo > 0 ? ADRO - DEGRAU : 0) / degraus;
    for (let k = 0; k < (m.simples ? 1 : degraus); k++) {
      const passo = m.simples ? degraus : 1;
      const [y0, y1] = [baixo + PISO + h * k - (k ? 0 : 0.3), baixo + PISO + h * (k + passo)];
      const [r0, r1] = [DEGRAU + p * k, DEGRAU + p * (k + passo)];
      const [e0, e1, f0, f1] = [no(r0, t0), no(r0, t1), no(r1, t0), no(r1, t1)];
      // o espelho olha para o centro da praça
      m.face([[e0[0], y0, e0[1]], [e1[0], y0, e1[1]], [e1[0], y1, e1[1]], [e0[0], y1, e0[1]]], pedra);
      m.face([[e0[0], y1, e0[1]], [e1[0], y1, e1[1]], [f1[0], y1, f1[1]], [f0[0], y1, f0[1]]], pedra);
      if (!m.simples) m.com({ classe: 'miudo' }, () => {
        const [q0, q1] = [no(r0 + 0.05, t0), no(r0 + 0.05, t1)];
        m.face([[e0[0], y1 + 0.004, e0[1]], [e1[0], y1 + 0.004, e1[1]], [q1[0], y1 + 0.004, q1[1]], [q0[0], y1 + 0.004, q0[1]]], quina);
      });
    }
    if (i % 2 === 0) {
      const t = (t0 + a0 + ((a1 - a0) * (i + 2)) / n) / 2;
      const w = (DEGRAU * (a1 - a0)) / n;
      const [bx, bz] = no(DEGRAU, t);
      m.em({ x: bx, z: bz, dx: -Math.sin(t), dz: Math.cos(t) }, () => {
        // +z daqui aponta para o centro: dois lances sólidos bastam para a roda subir de tranco
        solido(o, -w, w, baixo - 0.5, baixo + (alto - baixo) * 0.5, -(ADRO - DEGRAU), 0);
        solido(o, -w, w, baixo - 0.5, alto, -(ADRO - DEGRAU) - 5, -(ADRO - DEGRAU) * 0.6);
      });
    }
  }
  // piso do adro: da crista dos degraus até a fachada
  const borda = Array.from({ length: n + 1 }, (_, i) => no(ADRO, a0 + ((a1 - a0) * i) / n));
  const fundo: Ponto[] = [[175.9, 121.3], [178.4, 93]];
  const adro = [...borda, ...fundo];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const q = (k: number): Ponto => [fundo[1]![0] + (fundo[0]![0] - fundo[1]![0]) * k, fundo[1]![1] + (fundo[0]![1] - fundo[1]![1]) * k];
    const [b0, b1, c0, c1] = [borda[i]!, borda[i + 1]!, q(t), q(t + 1 / n)];
    m.face([[b0[0], alto, b0[1]], [b1[0], alto, b1[1]], [c1[0], alto, c1[1]], [c0[0], alto, c0[1]]], GRANITO);
  }
  for (const [p, q] of [[adro[n]!, fundo[0]!], [fundo[1]!, adro[0]!]] as const) {
    m.entre(p, q, (l) => {
      m.placa(0, l, alto - 2, alto, 0, pedra, { topo: alto });
      balaustrada(o, 0, l, alto, -0.12);
    });
    m.entre(q, p, (l) => m.placa(0, l, alto - 2, alto, 0, pedra));
  }
}

/** Guarda-corpo de balaústres, dos dois lados da escadaria. */
function balaustrada(o: Obrado, x0: number, x1: number, y: number, z: number): void {
  const { m } = o;
  m.caixa(x0, x1, y + 0.78, y + 0.9, z - 0.13, z + 0.13, BRANCO, 'ftedcb');
  m.caixa(x0, x1, y, y + 0.12, z - 0.13, z + 0.13, BRANCO, 'ftedc');
  if (m.simples) return;
  const n = Math.round((x1 - x0) / 0.24);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    if (i % 9 === 0) m.caixa(x - 0.13, x + 0.13, y, y + 0.98, z - 0.15, z + 0.15, BRANCO, 'ftedc');
    else m.com({ classe: 'miudo' }, () => { m.tubo([x, y + 0.12, z], [x, y + 0.38, z], 0.045, BRANCO, 4, 0.075); m.tubo([x, y + 0.38, z], [x, y + 0.78, z], 0.075, BRANCO, 4, 0.04); });
  }
  solido(o, x0, x1, y, y + 0.9, z - 0.13, z + 0.13);
}

function fonte(o: Obrado): void {
  const { m } = o;
  m.marcar('chafariz');
  const [x, z] = FONTE;
  const y = o.chao(x, z);
  const n = m.simples ? 10 : 24;
  const pedra = acabamento('pastilha', '#a9c0cc', { sujeira: 0.3 });
  const agua = acabamento('liso', '#3f7f8f', { aspereza: 0.16 });
  const volta = (r: number, i: number): Ponto => [x + Math.cos((i / n) * 6.2832) * r, z + Math.sin((i / n) * 6.2832) * r];
  const h = y + 0.62;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [volta(4.55, i), volta(4.55, i + 1), volta(4.2, i), volta(4.2, i + 1)];
    m.face([[b[0], y - 0.3, b[1]], [a[0], y - 0.3, a[1]], [a[0], h, a[1]], [b[0], h, b[1]]], CONCRETO, { topo: h });
    m.face([[b[0], h, b[1]], [a[0], h, a[1]], [c[0], h, c[1]], [d[0], h, d[1]]], BRANCO);
    m.face([[c[0], y, c[1]], [d[0], y, d[1]], [d[0], h, d[1]], [c[0], h, c[1]]], pedra);
    m.face([[d[0], y + 0.42, d[1]], [c[0], y + 0.42, c[1]], [x, y + 0.42, z]], agua);
  }
  for (let k = 0; k < 4; k++) m.em({ x, z, dx: Math.cos((k * Math.PI) / 4), dz: Math.sin((k * Math.PI) / 4) }, () => solido(o, -1.85, 1.85, y - 0.3, h, -4.45, 4.45));
  // taça no meio e os jatos
  m.tubo([x, y + 0.3, z], [x, y + 1.1, z], 0.28, BRANCO, 10, 0.2);
  m.tubo([x, y + 1.1, z], [x, y + 1.35, z], 0.2, BRANCO, 12, 0.95, true);
  if (!m.simples) m.com({ classe: 'miudo' }, () => {
    const espuma = acabamento('liso', '#dfeaee', { aspereza: 0.35 });
    const jato = (px: number, pz: number, alt: number, cai: number, dir: number) => {
      const p: P3[] = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [px + Math.cos(dir) * cai * t, y + 0.45 + 4 * alt * t * (1 - t), pz + Math.sin(dir) * cai * t]; });
      p.slice(1).forEach((q, i) => m.tubo(p[i]!, q, 0.02 + i * 0.006, espuma, 4, 0.026 + i * 0.006));
    };
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; jato(x + Math.cos(a) * 3.7, z + Math.sin(a) * 3.7, 1.7, 2.6, a + Math.PI); }
    m.tubo([x, y + 1.35, z], [x, y + 2.9, z], 0.06, espuma, 6, 0.02);
  });
  // os quatro pórticos brancos em volta
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const [px, pz] = [x + Math.cos(a) * 9.6, z + Math.sin(a) * 9.6];
    portico(o, px, pz, a);
  }
}

function portico(o: Obrado, px: number, pz: number, a: number): void {
  const { m } = o;
  const y = o.chao(px, pz) + PISO;
  const L = 1.35;
  m.em({ x: px, z: pz, dx: -Math.sin(a), dz: Math.cos(a) }, () => {
    if (m.simples) m.caixa(-L, L, y, y + 3.1, -L, L, BRANCO, 'ftde');
    else for (const q of [{ x: 0, z: L, dx: 1, dz: 0 }, { x: L, z: 0, dx: 0, dz: -1 }, { x: 0, z: -L, dx: -1, dz: 0 }, { x: -L, z: 0, dx: 0, dz: 1 }]) {
      m.em(q, () => arcada(m, -L, L, y - 0.2, y + 3.1, 0, 0.32, [{ x: 0, l: 1.7, reta: 1.75 }], BRANCO, 7));
    }
    quatroAguas(m, [[-L, L], [L, L], [L, -L], [-L, -L]], y + 3.1, { telha: TELHADINHO, beirada: BRANCO, forro: BRANCO, caimento: 0.72, beiral: 0.32 });
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) solido(o, i * (L - 0.25) - 0.25, i * (L - 0.25) + 0.25, y, y + 3.1, j * (L - 0.25) - 0.25, j * (L - 0.25) + 0.25);
  });
}

function plantar(o: Obrado, x: number, z: number, porte: number, s: number, escura = false): void {
  const y = o.chao(x, z);
  arvoreLarga(o, x, y, z, porte, s, escura);
  solido(o, x - 0.2 * porte, x + 0.2 * porte, y, y + 2.6 * porte, z - 0.2 * porte, z + 0.2 * porte);
}

const dentroDe = (p: readonly Ponto[], x: number, z: number) => {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = [p[i]!, p[j]!];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) d = !d;
  }
  return d;
};

function verde(o: Obrado): void {
  const { m } = o;
  m.marcar('canteiros');
  for (const g of [...NORTE, ...JARDIM_MAUSOLEU, FAIXA_SUL]) canteiro(o, g);
  COVAS.forEach(([x, z], i) => {
    const [c, s] = [Math.cos(1.073), Math.sin(1.073)];
    const k = 1.16;
    canteiro(o, [[-k, -k], [k, -k], [k, k], [-k, k]].map(([a, b]): Ponto => [x + a! * c - b! * s, z + a! * s + b! * c]), 0.16);
    plantar(o, x, z, 1.55 + (i % 3) * 0.12, 300 + i);
  });
  // sibipirunas e árvores escuras espalhadas pelos gramados do norte, sempre nos mesmos lugares
  const r = sorteio(4242);
  const pes: [number, number][] = COVAS.map(([x, z]) => [x, z]);
  let n = 0;
  for (let k = 0; k < 900 && n < 15; k++) {
    const [x, z] = [80 + r() * 72, -25 + r() * 90];
    const g = NORTE.find((q) => dentroDe(q, x, z));
    if (!g || !([[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]] as const).every(([a, b]) => dentroDe(g, x + a, z + b))) continue;
    if (pes.some(([a, b]) => Math.hypot(a - x, b - z) < 9.5) || Math.hypot(x - FONTE[0], z - FONTE[1]) < 16) continue;
    if (dentroDe([[82, -6], [108, -27], [126, -8], [98, 17]], x, z)) continue;
    pes.push([x, z]);
    plantar(o, x, z, 1.25 + r() * 0.5, 500 + n, n % 4 === 3);
    n++;
  }
  // os três ciprestes ao lado da escadaria
  for (const [i, [x, z, h]] of ([[166.5, 69.5, 10.5], [169.4, 73.2, 12], [167.4, 77.6, 9.6]] as const).entries()) {
    cipreste(o, x, o.chao(x, z), z, h, 700 + i);
    solido(o, x - 0.2, x + 0.2, o.chao(x, z), o.chao(x, z) + 6, z - 0.2, z + 0.2);
  }
  canteiro(o, [[164.6, 67.5], [171.6, 68.2], [170.7, 80], [164.4, 79.4]], 0.16);
  // cercas vivas baixas na beira dos canteiros grandes
  for (const [a, b] of [[[102.6, 52], [111.8, 30.5]], [[138, 51.6], [143.2, 35]], [[88.5, 24.6], [106, 27.6]]] as [Ponto, Ponto][]) cercaViva(o, a, b, o.chao, 0.65, 0.6, a[0] * 7);
  for (const [i, [x, z]] of ([[170.5, 122.6], [178, 123.4], [186, 124.2], [194, 125]] as const).entries()) moita(o, x, o.chao(x, z), z, 0.75, 800 + i);
}

function jardimSul(o: Obrado): void {
  const { m } = o;
  m.marcar('jardim');
  forrar(o, JARDIM, acabamento('bloquete', '#cfc3b6', { sujeira: 0.2 }), PISO, 10);
  // seis por quatro gramados de cinco metros, como no mapa
  const g0: Ponto = [161.72, 128.05];
  const [ux, uz, vx, vz] = [6.69, 0.65, -0.65, 7.42];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const [x, z] = [g0[0] + ux * i + vx * j, g0[1] + uz * i + vz * j];
    canteiro(o, [[x, z], [x + 4.81, z + 0.45], [x + 4.32, z + 5.72], [x - 0.49, z + 5.27]], 0.1);
  }
  for (const g of GRAMADOS_L) canteiro(o, g);
  for (const [i, [x, z]] of ([[204.5, 137], [231, 142], [230, 155.5], [203.5, 153]] as const).entries()) plantar(o, x, z, 1.35, 620 + i, i % 2 === 1);
}

/** Quadra de grama sintética, com a cobertura de chapa que o mapa aberto registra. */
function quadra(o: Obrado): void {
  const { m } = o;
  m.marcar('quadra');
  forrar(o, QUADRA, acabamento('grama', '#6fae5a', { sujeira: 0 }), 0.12, 8);
  const [a, b] = [QUADRA[0]!, QUADRA[1]!];
  const y = Math.max(...QUADRA.map(([x, z]) => o.chao(x, z))) + 0.12;
  const verde = acabamento('liso', '#2f6b45', { aspereza: 0.6, sujeira: 0.3 });
  // x ao longo do comprimento, z para fora
  m.entre(b, a, (l) => {
    const f = Math.hypot(QUADRA[2]![0] - b[0], QUADRA[2]![1] - b[1]);
    const giz = acabamento('liso', '#dfe3da', { aspereza: 1 });
    m.com({ classe: 'tinta' }, () => {
      const faixa = (x0: number, x1: number, z0: number, z1: number) => m.face(([[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as const).map(([p, q]): P3 => { const [mx, mz] = m.noMapa(p, q); return [p, o.chao(mx, mz) + 0.14, q]; }), giz);
      faixa(0.5, l - 0.5, -0.6, -0.5); faixa(0.5, l - 0.5, -f + 0.5, -f + 0.6); faixa(0.5, 0.6, -f + 0.5, -0.5); faixa(l - 0.6, l - 0.5, -f + 0.5, -0.5); faixa(l / 2 - 0.05, l / 2 + 0.05, -f + 0.5, -0.5);
    });
    const alto = y + 6;
    const n = 5;
    for (let i = 0; i <= n; i++) for (const z of [0.2, -f - 0.2]) {
      const x = (l * i) / n;
      m.caixa(x - 0.12, x + 0.12, y - 0.8, alto, z - 0.12, z + 0.12, verde, 'ftde');
      solido(o, x - 0.12, x + 0.12, y - 0.8, alto, z - 0.12, z + 0.12);
      if (z > 0) m.com({ classe: 'miudo' }, () => { m.tubo([x, alto, 0.2], [x, alto + 2.1, -f / 2], 0.07, verde, 4); m.tubo([x, alto + 2.1, -f / 2], [x, alto, -f - 0.2], 0.07, verde, 4); });
    }
    const chapa = acabamento('fibrocimento', '#c3cac8', { aspereza: 0.8, sujeira: 0.3 });
    for (const [q0, q1, h0, h1] of [[0.9, -f / 2, alto - 0.1, alto + 2.25], [-f / 2, -f - 0.9, alto + 2.25, alto - 0.1]] as const) {
      m.face([[-0.6, h0, q0], [l + 0.6, h0, q0], [l + 0.6, h1, q1], [-0.6, h1, q1]], chapa, { girar: true });
      m.com({ luz: 0.6 }, () => m.face([[l + 0.6, h0 - 0.05, q0], [-0.6, h0 - 0.05, q0], [-0.6, h1 - 0.05, q1], [l + 0.6, h1 - 0.05, q1]], chapa, { girar: true }));
    }
    // alambrado
    if (!m.simples) m.com({ classe: 'miudo' }, () => {
      for (const z of [0, -f]) for (let h = 0.4; h <= 3.2; h += 0.7) m.caixa(0, l, y + h, y + h + 0.025, z - 0.012, z + 0.012, verde, 'ftc');
      for (const x of [0, l]) for (let h = 0.4; h <= 3.2; h += 0.7) m.caixa(x - 0.012, x + 0.012, y + h, y + h + 0.025, -f, 0, verde, 'dec');
      // traves
      for (const x of [0.9, l - 0.9]) {
        m.tubo([x, y, -f / 2 - 1.5], [x, y + 2, -f / 2 - 1.5], 0.05, giz, 6);
        m.tubo([x, y, -f / 2 + 1.5], [x, y + 2, -f / 2 + 1.5], 0.05, giz, 6);
        m.tubo([x, y + 2, -f / 2 - 1.5], [x, y + 2, -f / 2 + 1.5], 0.05, giz, 6);
      }
    });
  });
}

/** Quiosque de café da praça: caixa baixa de vidro com laje larga. */
function cafe(o: Obrado): void {
  const { m } = o;
  m.marcar('cafe');
  const c = arrumar(CAFE);
  const y = Math.max(...c.map(([x, z]) => o.chao(x, z))) + 0.12;
  const topo = y + 3.6;
  const parede = acabamento('tijolinho', '#ffffff', { sujeira: 0.3 });
  volume(m, c, y - 1, topo, parede, () => [], topo);
  c.forEach((a, i) => m.entre(a, c[(i + 1) % c.length]!, (l) => {
    if (l < 7) return;
    const [x0, x1] = [0.8, l - 0.8];
    o.x.vitrine(m, x0, x1, y + 0.1, y + 2.6, 0.03, INTERIORES.indexOf('padaria'), y, [0.1, l - 0.1]);
    m.com({ classe: 'miudo' }, () => { const n = Math.round((x1 - x0) / 1.6); for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n; m.caixa(x - 0.03, x + 0.03, y, y + 2.65, 0, 0.08, ALUMINIO, 'fed'); } });
    m.caixa(x0 - 0.05, x1 + 0.05, y + 2.6, y + 2.7, 0, 0.09, ALUMINIO, 'fcb');
    m.caixa(-0.5, l + 0.5, topo - 0.35, topo, 0, 1.6, BRANCO, 'fedcb', { topo });
    escrever(o, 'CAFÉ COLONIAL', l / 2 - 2.6, l / 2 + 2.6, topo - 0.02, topo + 0.55, 1.45, '#5a3522', { icone: 'xicara', relevo: 0.05, brilho: 0.4 });
  }));
  platibanda(m, c, topo, 0.35, BRANCO, CONCRETO);
  cobertura(m, c, topo + 0.05, FIBROCIMENTO, 0.02);
}

/** Só o volume baixo no meio do círculo: não há foto livre que mostre o detalhe. */
function mausoleu(o: Obrado): void {
  const { m } = o;
  m.marcar('mausoleu');
  const c = arrumar(MAUSOLEU);
  const y = Math.max(...c.map(([x, z]) => o.chao(x, z))) + 0.25;
  const marmore: Acabamento = acabamento('liso', '#cfc9bd', { aspereza: 0.7, sujeira: 0.5 });
  volume(m, c, y - 0.8, y + 2.2, marmore, () => [], y + 2.2);
  platibanda(m, c, y + 2.2, 0.25, marmore, GRANITO);
  cobertura(m, c, y + 2.25, CONCRETO, 0);
}

/** O nome da cidade em letra grande, com o coração, na ponta sul da escadaria. */
function letreiro(o: Obrado): void {
  const { m } = o;
  m.marcar('letreiro');
  const [x, z] = [161.5, 124.2];
  const y = o.chao(x, z) + PISO;
  const [azul, branco] = [acabamento('liso', '#2360a8', { aspereza: 0.45 }), acabamento('liso', '#ebe9e2', { aspereza: 0.5 })];
  const vermelho = acabamento('liso', '#c5262b', { aspereza: 0.45 });
  // olha para o sudoeste, para quem chega pela Guarani
  m.em({ x, z, dx: 0.79, dz: 0.613 }, () => {
    const pedra = acabamento('pedra', '#e6e1d5', { sujeira: 0.3 });
    m.caixa(-3.7, 3.7, y - 0.4, y + 0.35, -0.55, 0.35, pedra, 'ftedc');
    m.caixa(-3.7, 3.7, y - 0.4, y + 1.1, -1.0, -0.7, pedra, 'ftedc', { topo: y + 1.1 });
    solido(o, -3.7, 3.7, y - 0.4, y + 1.1, -1, 0.35);
    const g = 0.28;
    palavra(m, 'BRANCO', -2.6, y + 0.35, 1.0, -0.22, -0.22 + g, branco, acabamento('liso', '#b9c4cf', { aspereza: 0.5 }));
    palavra(m, 'PATO', -2.6, y + 1.42, 1.0, -0.22, -0.22 + g, azul, acabamento('liso', '#17406f', { aspereza: 0.5 }));
    // coração de tubo ao lado de cima
    const n = m.simples ? 8 : 20;
    const p = Array.from({ length: n + 1 }, (_, i): P3 => {
      const t = (i / n) * Math.PI * 2;
      return [1.65 + 0.045 * 16 * Math.sin(t) ** 3, y + 1.98 + 0.045 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)), -0.08];
    });
    p.slice(1).forEach((q, i) => m.tubo(p[i]!, q, 0.075, vermelho, 6));
  });
}

function moveis(o: Obrado): void {
  o.m.marcar('moveis');
  const [x, z] = C;
  // lampiões em volta do centro e ao longo da Guarani
  for (const [i, a] of [1.35, 1.95, 2.6, 3.2, 3.85, 4.5].entries()) {
    const r = i < 3 ? 19.5 : 21;
    lampiao(o, x + Math.cos(a) * r, z + Math.sin(a) * r, a, i % 2 === 0);
  }
  for (const [a, b] of [[147, 48], [156, 62], [161, 80], [140, 62], [113, 70], [106, 58], [98, 43], [90, 26.5], [110.5, 25.6], [126.5, -7], [146, 33], [153, 15]] as const) lampiao(o, a, b, 0.4, false);
  for (const [a, b] of [[160.3, 141.8], [180.2, 143.8], [200.2, 131.4], [200.6, 145.7], [221.8, 147.9]] as const) lampiao(o, a, b, 0, true);
  // bancos virados para o centro
  for (const a of [1.6, 2.1, 2.9, 3.5, 4.15]) banco(o, x + Math.cos(a) * 17, z + Math.sin(a) * 17, a + Math.PI / 2);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.2832; banco(o, FONTE[0] + Math.cos(a) * 11.2, FONTE[1] + Math.sin(a) * 11.2, a + Math.PI / 2); }
  for (const [a, b, g] of [[144, 88, 0.3], [150, 60, 1.2], [119, 82, 1.07], [165, 143.2, 1.65], [193.4, 145.2, 1.65]] as const) lixeira(o, a, b, g);
  for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; const [a, b] = [111.5 + (153 - 111.5) * t * 0.98, 70.6 + (152 - 70.6) * t]; floreira(o, a, b); moita(o, a, o.chao(a, b) + 0.45, b, 0.42, 900 + i, i % 3 === 1); }
}
