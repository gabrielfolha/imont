import { type Acabamento, acabamento } from '../../cenario/camadas';
import { CONCRETO, FIBROCIMENTO } from '../../cenario/construcao/paleta';
import { type Ponto, arrumar, volume } from '../../cenario/construcao/paredes';
import { cobertura, platibanda } from '../../cenario/construcao/telhados';
import type { P3 } from '../../cenario/malha';
import { capim, moita } from '../../cenario/plantas/jardim';
import { sorteio } from '../../cenario/ruido';
import { INTERIORES } from '../interiores';
import { ALUMINIO, escrever } from '../pecas';
import { aparar, canteiro, forrar } from './chaos';
import { type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, lampiao, lixeira } from './mobilia';
import { PISO } from './niveis';
import { COPUDA, IPE, SIBIPIRUNA, arvore, palmeira, tapeteDeFolhas } from './verde';

/*
 * Lado norte da Praça Presidente Vargas: gramados com caminhos cruzados, quadra de grama sintética (a cobertura foi
 * tirada em setembro de 2025), parquinho de piso de borracha e o quiosque do café. Contornos do OpenStreetMap; o piso
 * do parquinho e a retirada da cobertura saíram de publicações da prefeitura. Brinquedos e lugar das árvores são palpite.
 */
const NORTE: readonly Ponto[] = [[76.8, -10], [78.2, 1.2], [79.9, 7.6], [85, 19.6], [90.3, 30], [152.9, 36], [155.2, 17.4], [157.6, -6.9], [152.1, -15.3], [148, -24], [136, -26.4], [118.9, -27.2], [104.8, -25.9], [94.6, -23.3], [84, -16.5]];
const GRAMADOS: readonly (readonly Ponto[])[] = [
  [[129.32, -10.69], [148.29, 9.07], [152.08, -15.3], [151.84, -19.2], [150.81, -22.11], [148.02, -23.97], [142.81, -25.04], [136.17, -25.91]],
  [[113.68, -26.93], [118.92, -27.2], [127.58, -26.92], [133.42, -26.29], [127.18, -12.83]],
  [[108.84, -21.66], [121, -7.58], [123.36, -4.98], [125.77, -9.91], [110.25, -26.49], [104.79, -25.93], [99.85, -25.04], [94.59, -23.3], [87.43, -18.55], [81.73, -13.97], [78.45, -9.22], [77.63, -3.66], [78, 1.26], [79.14, 6.3], [81.69, 12.82], [85.1, 19.45], [109.57, 23.96], [98.49, 11.85], [86.34, -2.22]],
  [[86.82, 23.33], [108.67, 27.09], [99.2, 47.6]],
  [[128.08, -7.58], [149.73, 14.67], [149.39, 16.79], [129.15, 13.89], [127.82, 21.81], [124.58, 21.36], [123.83, 26.34], [113.4, 24.55]],
];
const QUADRA: readonly Ponto[] = [[86.34, -2.22], [108.84, -21.66], [121, -7.58], [98.49, 11.85]];
const PARQUINHO: readonly Ponto[] = [[98.6, 11.8], [109.7, 23.8], [123.5, -5], [121.1, -7.5]];
const CAFE: readonly Ponto[] = [[124.5, 28.37], [125.37, 22.51], [128.88, 23.02], [130.08, 14.92], [147.44, 17.49], [145.37, 31.45]];

/** Onde ficam as árvores nos gramados: x, z, feitio e tamanho. O gramado grande do chafariz entra aqui. */
const ARVORES = [
  [81.5, -4, 'copuda', 1], [84.6, 8.6, 'sibipiruna', 0.72], [92.6, -17.6, 'copuda', 0.92], [103.2, -22.6, 'ipe', 1], [120, -20.6, 'sibipiruna', 0.7], [133.6, -21.2, 'copuda', 0.95], [146.4, -15.4, 'sibipiruna', 0.78], [139.6, -6.4, 'copuda', 0.85],
  [96.6, 30.8, 'copuda', 0.8], [119.6, 14.2, 'sibipiruna', 0.66], [138.4, 8.4, 'ipe', 0.9],
  [107.6, 47.4, 'copuda', 1.05], [113.4, 35.8, 'sibipiruna', 0.86], [123.4, 41.4, 'copuda', 1.1], [131.8, 36.6, 'sibipiruna', 0.76], [104.8, 57.4, 'copuda', 0.95], [138.2, 45.2, 'copuda', 0.82],
] as const;
const FEITIOS = { copuda: COPUDA, sibipiruna: SIBIPIRUNA, ipe: IPE } as const;

const PASSEIO = acabamento('petitPave', '#d9d4c8', { sujeira: 0.25 });
const BRANCO = acabamento('reboco', '#e9e5da', { sujeira: 0.4 });
const VERDE = acabamento('liso', '#2f6b45', { aspereza: 0.6, sujeira: 0.3 });
const GIZ = acabamento('liso', '#e8ebe4', { aspereza: 1 });

export const parquinho: Marco = {
  id: 'parquinho',
  nome: 'Praça Presidente Vargas, lado norte',
  centro: [116, 14],
  raio: 62,
  ocupa: [NORTE],
  pisos: [NORTE],
  paredes: [CAFE],
  erguer(o) {
    o.m.com({ semente: 0.33, solo: -99 }, () => {
      caminhos(o);
      quadra(o);
      brinquedos(o);
      cafe(o);
      moveis(o);
    });
  },
};

const dentro = (p: readonly Ponto[], x: number, z: number) => {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = [p[i]!, p[j]!];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) d = !d;
  }
  return d;
};

function caminhos(o: Obrado): void {
  const { m } = o;
  m.marcar('caminhos');
  forrar(o, NORTE, PASSEIO, PISO);
  for (const g of GRAMADOS) canteiro(o, g);
  m.marcar('árvores');
  const r = sorteio(808);
  for (const [i, [x, z, f, e]] of ARVORES.entries()) {
    arvore(o, x, z, FEITIOS[f], 500 + i, e);
    const flor = FEITIOS[f].chao === 'flor';
    tapeteDeFolhas(o, x, z, 4.6 * e + 1, 11, flor, (a, b) => o.chao(a, b) + 0.1, 540 + i, (a, b) => GRAMADOS.some((g) => dentro(g, a, b)) || z > 34);
  }
  palmeira(o, 151.2, -8.6, 5.2, 71);
  palmeira(o, 88.6, 14.6, 4.4, 72);
  if (m.simples) return;
  for (const g of GRAMADOS) for (let i = 0; i < 9; i++) {
    const j = Math.floor(r() * g.length);
    const [a, b, c] = [g[j]!, g[(j + 1) % g.length]!, g[(j + 2) % g.length]!];
    const t = 0.1 + r() * 0.8;
    const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const l = Math.hypot(c[0] - x, c[1] - z) || 1;
    capim(m, x + ((c[0] - x) / l) * 0.25, o.chao(x, z) + 0.09, z + ((c[1] - z) / l) * 0.25, 0.15 + r() * 0.13, r);
  }
  // canteiros floridos nas pontas dos gramados
  for (const [x, z] of [[127.4, -16], [146.6, 9.4], [101, 24.8], [100.4, 44.2], [82.6, 15.8], [116.4, 23]] as const) for (let i = 0; i < 4; i++) moita(m, x + (r() - 0.5) * 1.5, o.chao(x, z) + 0.08, z + (r() - 0.5) * 1.5, 0.42, 0.5, 'canteiro', r, 6);
}

/** Quadra de futebol de grama sintética, com alambrado e refletores, a céu aberto. */
function quadra(o: Obrado): void {
  const { m } = o;
  m.marcar('quadra');
  const tapete = [acabamento('grama', '#7fc06a', { sujeira: 0 }), acabamento('grama', '#6bab58', { sujeira: 0 })] as const;
  const [a, b] = [QUADRA[0]!, QUADRA[1]!];
  const f = Math.hypot(QUADRA[2]![0] - b[0], QUADRA[2]![1] - b[1]);
  const y = Math.max(...QUADRA.map(([x, z]) => o.chao(x, z))) + 0.12;
  // faixas de dois tons atravessadas, como o tapete é colado
  const n = m.simples ? 1 : 7;
  for (let i = 0; i < n; i++) {
    const em = (p: Ponto, q: Ponto, t: number): Ponto => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    forrar(o, [em(a, b, i / n), em(a, b, (i + 1) / n), em(QUADRA[3]!, QUADRA[2]!, (i + 1) / n), em(QUADRA[3]!, QUADRA[2]!, i / n)], tapete[i % 2]!, 0.12);
  }
  // x ao longo do comprimento, z para fora
  m.entre(b, a, (l) => {
    if (!m.simples) m.com({ classe: 'tinta' }, () => {
      const ponto = (p: number, q: number): P3 => { const [mx, mz] = m.noMapa(p, q); return [p, o.chao(mx, mz) + 0.14, q]; };
      const faixa = (x0: number, x1: number, z0: number, z1: number) => { const k = Math.max(1, Math.round((x1 - x0) / 5)); for (let i = 0; i < k; i++) { const [u, v] = [x0 + ((x1 - x0) * i) / k, x0 + ((x1 - x0) * (i + 1)) / k]; m.face([ponto(u, z1), ponto(v, z1), ponto(v, z0), ponto(u, z0)], GIZ); } };
      const g = 0.1;
      faixa(0.5, l - 0.5, -0.5 - g, -0.5); faixa(0.5, l - 0.5, -f + 0.5, -f + 0.5 + g); faixa(0.5, 0.5 + g, -f + 0.5, -0.5); faixa(l - 0.5 - g, l - 0.5, -f + 0.5, -0.5); faixa(l / 2 - g / 2, l / 2 + g / 2, -f + 0.5, -0.5);
      for (const [x0, x1] of [[0.5, 5], [l - 5, l - 0.5]] as const) { faixa(x0, x1, -f / 2 - 4, -f / 2 - 4 + g); faixa(x0, x1, -f / 2 + 4 - g, -f / 2 + 4); const x = x0 < 1 ? x1 : x0; faixa(x - g / 2, x + g / 2, -f / 2 - 4, -f / 2 + 4); }
      for (let i = 0; i < 9; i++) { const no = (r: number, t: number) => ponto(l / 2 + Math.cos(t) * r, -f / 2 + Math.sin(t) * r); const [t0, t1] = [(i / 16) * 6.2832, ((i + 1) / 16) * 6.2832]; m.face([no(2.6, t1), no(2.6, t0), no(2.5, t0), no(2.5, t1)], GIZ); }
    });
    // alambrado: mais alto atrás dos gols
    const poste = (x: number, z: number, h: number) => { m.tubo([x, y - 0.6, z], [x, y + h, z], 0.045, VERDE, m.simples ? 3 : 6); solido(o, x - 0.05, x + 0.05, y - 0.6, y + h, z - 0.05, z + 0.05); };
    const pano = (x0: number, z0: number, x1: number, z1: number, h: number) => {
      const c = Math.hypot(x1 - x0, z1 - z0);
      m.em({ x: x0, z: z0, dx: (x1 - x0) / c, dz: (z1 - z0) / c }, () => {
        for (let i = 0, k = Math.round(c / 3.2); i <= k; i++) poste((c * i) / k, 0, h);
        solido(o, 0, c, y - 0.3, y + h, -0.04, 0.04);
        if (m.simples) return m.caixa(0, c, y + h - 0.05, y + h, -0.02, 0.02, VERDE, 'ftc');
        m.com({ classe: 'miudo' }, () => {
          for (const q of [0.1, h - 0.03]) m.caixa(0, c, y + q, y + q + 0.03, -0.015, 0.015, VERDE, 'ftc');
          for (let q = 0.55; q < h - 0.1; q += 0.45) m.caixa(0, c, y + q, y + q + 0.008, -0.004, 0.004, VERDE, 'ft');
          for (let i = 1, k = Math.round(c / 0.8); i < k; i++) { const x = (c * i) / k; m.caixa(x - 0.004, x + 0.004, y + 0.1, y + h, -0.004, 0.004, VERDE, 'ft'); }
        });
      });
    };
    pano(0, 0, l * 0.44, 0, 3); pano(l * 0.5, 0, l, 0, 3);
    pano(l, 0, l, -f, 4.5); pano(l, -f, 0, -f, 3); pano(0, -f, 0, 0, 4.5);
    for (const [x, z, s] of [[2, 0.5, -1], [l - 2, 0.5, -1], [2, -f - 0.5, 1], [l - 2, -f - 0.5, 1]] as const) {
      m.tubo([x, y - 0.6, z], [x, y + 8.6, z], 0.11, acabamento('liso', '#b7bcbd', { aspereza: 0.5, metal: true }), m.simples ? 4 : 8, 0.07);
      solido(o, x - 0.11, x + 0.11, y - 0.6, y + 8, z - 0.11, z + 0.11);
      m.com({ classe: 'miudo' }, () => { for (const d of [-0.45, 0.45]) { m.caixa(x + d - 0.3, x + d + 0.3, y + 8.35, y + 8.8, z + s * 0.12 - 0.08, z + s * 0.12 + 0.08, acabamento('liso', '#3a3d3e'), 'ftedcb'); m.caixa(x + d - 0.25, x + d + 0.25, y + 8.4, y + 8.72, z + s * 0.21 - 0.01, z + s * 0.21 + 0.01, GIZ, s > 0 ? 'f' : 't'); } });
    }
    // traves
    if (!m.simples) for (const [x, s] of [[0.55, -1], [l - 0.55, 1]] as const) {
      const [p, q] = [-f / 2 - 1.5, -f / 2 + 1.5];
      m.com({ classe: 'miudo' }, () => {
        for (const z of [p, q]) { m.tubo([x, y, z], [x, y + 2, z], 0.05, GIZ, 6); m.tubo([x, y + 2, z], [x + s * 0.35, y, z], 0.02, GIZ, 4); }
        m.tubo([x, y + 2, p], [x, y + 2, q], 0.05, GIZ, 6);
      });
    }
    for (const [x, z, g] of [[l * 0.3, -f * 0.4, 1.4], [l * 0.62, -f * 0.6, -1.7], [l * 0.52, -f * 0.3, 2.6], [l * 0.8, -f * 0.45, -1.2]] as const) lugarDeGente(o, 'brincar', x, y, z, g);
  });
}

const cor = (h: string): Acabamento => acabamento('liso', h, { aspereza: 0.45, sujeira: 0.2 });
const [VERMELHO, AMARELO, AZUL, VERDE_CLARO, LARANJA] = [cor('#d23a2e'), cor('#f0b92c'), cor('#2a6fc0'), cor('#57a83c'), cor('#e87a28')];

/** Piso de borracha colorido e brinquedos de cano e plástico, comuns, sem modelo de ninguém. */
function brinquedos(o: Obrado): void {
  const { m } = o;
  m.marcar('piso de borracha');

  forrar(o, PARQUINHO, acabamento('liso', '#3d74a8', { aspereza: 1.6, sujeira: 0.25 }), 0.07);
  const meio = (t: number, s: number): Ponto => { const [a, b, c, d] = PARQUINHO as [Ponto, Ponto, Ponto, Ponto]; const p = (q: Ponto, w: Ponto, k: number): Ponto => [q[0] + (w[0] - q[0]) * k, q[1] + (w[1] - q[1]) * k]; return p(p(a, b, s), p(d, c, s), t); };

  if (!m.simples) for (const [t, s, r, h] of [[0.2, 0.52, 4.1, '#e0a63a'], [0.44, 0.45, 2.9, '#4f9a4c'], [0.64, 0.5, 2.2, '#cf5a3a'], [0.82, 0.5, 1.2, '#e0a63a']] as const) {
    const [cx, cz] = meio(t, s);
    const volta = Array.from({ length: 20 }, (_, i): Ponto => [cx + Math.cos((i / 20) * 6.2832) * r, cz + Math.sin((i / 20) * 6.2832) * r]);
    // mancha recortada pela beira do piso
    forrar({ ...o, terra: undefined as never }, aparar(volta, PARQUINHO), acabamento('liso', h, { aspereza: 1.6, sujeira: 0.25 }), 0.082);
  }
  m.marcar('brinquedos');
  const aqui = (t: number, s: number, giro: number, por: (y: number) => void) => { const [x, z] = meio(t, s); m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => por(o.chao(x, z) + 0.08)); };
  const G = -0.71;
  // casinha com escorregador, rampa de cordas e teto de duas águas
  aqui(0.2, 0.55, G, (y) => {
    const [w, h] = [0.75, 1.35];
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { m.tubo([i * w, y, j * w], [i * w, y + 2.75, j * w], 0.05, AZUL, m.simples ? 3 : 6); solido(o, i * w - 0.06, i * w + 0.06, y, y + 2.7, j * w - 0.06, j * w + 0.06); }
    m.caixa(-w, w, y + h - 0.08, y + h, -w, w, AMARELO, 'ftedcb');
    for (const s of [-1, 1]) m.face(s > 0 ? [[-w - 0.15, y + 2.65, w + 0.2], [w + 0.15, y + 2.65, w + 0.2], [w + 0.15, y + 3.45, 0], [-w - 0.15, y + 3.45, 0]] : [[w + 0.15, y + 2.65, -w - 0.2], [-w - 0.15, y + 2.65, -w - 0.2], [-w - 0.15, y + 3.45, 0], [w + 0.15, y + 3.45, 0]], VERMELHO);
    m.com({ luz: 0.6 }, () => { for (const s of [-1, 1]) m.face(s < 0 ? [[-w - 0.15, y + 2.64, w + 0.2], [-w - 0.15, y + 3.44, 0], [w + 0.15, y + 3.44, 0], [w + 0.15, y + 2.64, w + 0.2]] : [[w + 0.15, y + 2.64, -w - 0.2], [w + 0.15, y + 3.44, 0], [-w - 0.15, y + 3.44, 0], [-w - 0.15, y + 2.64, -w - 0.2]], VERMELHO); });
    if (m.simples) return;
    m.caixa(-w, w, y + h, y + h + 0.65, -w - 0.03, -w + 0.03, VERDE_CLARO, 'ftedc');
    m.caixa(-w - 0.03, -w + 0.03, y + h, y + h + 0.65, -w, w, VERDE_CLARO, 'ftedc');
    // escorregador para a frente
    const calha = (t: number): readonly [number, number] => [w + 2.7 * t, y + h - 0.02 - (h - 0.22) * (t < 0.85 ? t / 0.85 : 1)];
    for (let i = 0; i < 6; i++) {
      const [[z0, y0], [z1, y1]] = [calha(i / 6), calha((i + 1) / 6)];
      m.face([[-0.28, y1, z1], [0.28, y1, z1], [0.28, y0, z0], [-0.28, y0, z0]], AMARELO);
      m.face([[0.28, y1 - 0.02, z1], [-0.28, y1 - 0.02, z1], [-0.28, y0 - 0.02, z0], [0.28, y0 - 0.02, z0]], AMARELO);
      for (const s of [-0.28, 0.28]) { const f: P3[] = [[s, y1 - 0.03, z1], [s, y0 - 0.03, z0], [s, y0 + 0.17, z0], [s, y1 + 0.17, z1]]; m.face(f, LARANJA); m.face([...f].reverse(), LARANJA); }
    }
    solido(o, -0.3, 0.3, y, y + 0.5, w, w + 2.6);
    // escada do outro lado
    m.com({ classe: 'miudo' }, () => { for (const s of [-0.25, 0.25]) m.tubo([w + 0.75, y, s], [w, y + h + 0.6, s], 0.03, VERMELHO, 5); for (let i = 1; i < 6; i++) { const t = i / 6; m.tubo([w + 0.75 * (1 - t * 0.72), y + h * t * 1.05, -0.25], [w + 0.75 * (1 - t * 0.72), y + h * t * 1.05, 0.25], 0.025, AMARELO, 5); } });
    lugarDeGente(o, 'brincar', 0, y + h, 0.1); lugarDeGente(o, 'brincar', 0.9, y, 3.7, 2.8);
  });
  // balanço de dois lugares
  aqui(0.44, 0.42, G + 1.57, (y) => {
    const [l, h] = [1.7, 2.35];
    for (const x of [-l, l]) for (const z of [-0.8, 0.8]) m.tubo([x, y, z], [x * 0.96, y + h, 0], 0.045, VERMELHO, m.simples ? 3 : 6);
    m.tubo([-l, y + h, 0], [l, y + h, 0], 0.05, AZUL, m.simples ? 3 : 6);
    for (const x of [-l, l]) solido(o, x - 0.1, x + 0.1, y, y + 1.6, -0.75, 0.75);
    if (m.simples) return;
    for (const [x, q] of [[-0.8, 0.35], [0.8, -0.12]] as const) {
      m.com({ classe: 'miudo' }, () => { for (const s of [-0.22, 0.22]) m.tubo([x + s, y + h, 0], [x + s, y + 0.5 + q * 0.2, q], 0.012, ALUMINIO, 4); });
      m.caixa(x - 0.24, x + 0.24, y + 0.46 + q * 0.2, y + 0.5 + q * 0.2, q - 0.09, q + 0.09, AMARELO);
      lugarDeGente(o, 'brincar', x, y + 0.5 + q * 0.2, q);
    }
  });
  if (m.simples) return;
  // gangorra, cavalinhos de mola e globo de escalar
  aqui(0.64, 0.5, G + 0.5, (y) => {
    m.tubo([0, y, -0.2], [0, y + 0.55, 0], 0.05, AZUL, 6); m.tubo([0, y, 0.2], [0, y + 0.55, 0], 0.05, AZUL, 6);
    const f = (x: number) => y + 0.58 + x * 0.17;
    m.tubo([-1.5, f(-1.5), 0], [1.5, f(1.5), 0], 0.05, VERMELHO, 6);
    for (const s of [-1, 1]) { m.caixa(s * 1.3 - 0.18, s * 1.3 + 0.18, f(s * 1.3) + 0.04, f(s * 1.3) + 0.08, -0.13, 0.13, AMARELO); m.tubo([s * 1.05, f(s * 1.05), 0], [s * 1.05, f(s * 1.05) + 0.3, 0], 0.02, AZUL, 5); }
    solido(o, -1.5, 1.5, y, y + 0.7, -0.15, 0.15);
    lugarDeGente(o, 'brincar', -1.3, f(-1.3) + 0.08, 0, 1.57); lugarDeGente(o, 'brincar', 1.3, f(1.3) + 0.08, 0, -1.57);
  });
  for (const [t, s, a] of [[0.3, 0.86, AZUL], [0.36, 0.14, LARANJA], [0.52, 0.78, VERDE_CLARO]] as const) aqui(t, s, G + t * 9, (y) => {
    m.tubo([0, y, 0], [0, y + 0.36, 0], 0.09, ALUMINIO, 7, 0.09);
    m.caixa(-0.36, 0.3, y + 0.36, y + 0.66, -0.05, 0.05, a, 'ftedcb');
    m.caixa(0.16, 0.42, y + 0.62, y + 0.96, -0.045, 0.045, a, 'ftedcb');
    m.tubo([0.18, y + 0.74, -0.2], [0.18, y + 0.74, 0.2], 0.02, AMARELO, 5, 0.02, true);
    solido(o, -0.3, 0.35, y, y + 0.7, -0.1, 0.1);
    lugarDeGente(o, 'brincar', -0.1, y + 0.66, 0, 1.57);
  });
  aqui(0.82, 0.5, G, (y) => {
    const R = 1.05;
    const em = (a: number, b: number): P3 => [Math.cos(a) * Math.cos(b) * R, y + Math.sin(b) * R, Math.sin(a) * Math.cos(b) * R];
    m.com({ classe: 'miudo' }, () => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; for (let k = 0; k < 3; k++) m.tubo(em(a, (k / 3) * 1.45), em(a, ((k + 1) / 3) * 1.45), 0.022, i % 2 ? AZUL : AMARELO, 4); for (const b of [0.5, 0.98]) m.tubo(em(a, b), em(a + 0.7854, b), 0.022, VERMELHO, 4); }
    });
    solido(o, -0.7, 0.7, y, y + 0.9, -0.7, 0.7);
  });
  // cerquinha baixa entre o parquinho e o caminho
  m.entre([110.6, 23.2], [123.6, -3.9], (l) => m.com({ classe: 'miudo' }, () => {
    const n = Math.round(l / 0.36);
    for (let i = 0; i <= n; i++) {
      if (i > n * 0.42 && i < n * 0.49) continue;
      const x = (l * i) / n;
      const [px, pz] = m.noMapa(x, 0);
      const y = o.chao(px, pz);
      m.caixa(x - 0.04, x + 0.04, y, y + 0.72, -0.015, 0.015, [VERMELHO, AMARELO, AZUL, VERDE_CLARO][i % 4]!, 'ftedc');
    }
    for (const [a, b] of [[0, 0.42], [0.49, 1]] as const) for (const h of [0.2, 0.55]) { const k = 4; for (let i = 0; i < k; i++) { const [x0, x1] = [l * (a + ((b - a) * i) / k), l * (a + ((b - a) * (i + 1)) / k)]; const [p, q] = [o.chao(...m.noMapa(x0, 0)), o.chao(...m.noMapa(x1, 0))]; m.tubo([x0, p + h, -0.03], [x1, q + h, -0.03], 0.018, ALUMINIO, 4); } }
  }));
}

/** Quiosque de café da praça: caixa baixa de vidro com laje larga e mesa na calçada. */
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
  if (m.simples) return;
  for (const [i, [x, z]] of ([[131.5, 33.4], [135.4, 34], [139.4, 34.6], [150.4, 24.4]] as const).entries()) mesa(o, x, z, i);
}

/** Mesa redonda com guarda-sol e quatro cadeiras. */
function mesa(o: Obrado, x: number, z: number, i: number): void {
  const { m } = o;
  const y = o.chao(x, z) + PISO;
  const pano = [cor('#b8432f'), cor('#efe9dc'), cor('#3b6b52')][i % 3]!;
  m.em({ x, z, dx: Math.cos(i), dz: Math.sin(i) }, () => {
    m.com({ classe: 'miudo' }, () => {
      m.tubo([0, y, 0], [0, y + 2.45, 0], 0.025, ALUMINIO, 5);
      m.tubo([0, y + 0.71, 0], [0, y + 0.74, 0], 0.42, BRANCO, 12, 0.42, true);
      for (let k = 0; k < 4; k++) m.em({ x: Math.cos(k * 1.5708) * 0.78, z: Math.sin(k * 1.5708) * 0.78, dx: Math.sin(k * 1.5708), dz: -Math.cos(k * 1.5708) }, () => {
        // cadeira de costas para fora: +z olha a mesa
        m.caixa(-0.2, 0.2, y + 0.43, y + 0.46, -0.2, 0.2, pano, 'ftedcb');
        m.caixa(-0.2, 0.2, y + 0.62, y + 0.88, -0.23, -0.2, pano, 'ftedc');
        for (const [a, b] of [[-0.18, -0.2], [0.18, -0.2]] as const) m.tubo([a, y, b], [a, y + 0.88, b - 0.02], 0.014, ALUMINIO, 3);
        for (const [a, b] of [[-0.18, 0.18], [0.18, 0.18]] as const) m.tubo([a, y, b], [a, y + 0.44, b], 0.014, ALUMINIO, 3);
        lugarDeGente(o, 'sentar', 0, y + 0.46, 0);
      });
    });
    for (let k = 0; k < 8; k++) {
      const [t0, t1] = [(k / 8) * 6.2832, ((k + 1) / 8) * 6.2832];
      const f: P3[] = [[Math.cos(t1) * 1.25, y + 2.1, Math.sin(t1) * 1.25], [Math.cos(t0) * 1.25, y + 2.1, Math.sin(t0) * 1.25], [0, y + 2.5, 0]];
      m.face(f, k % 2 ? pano : BRANCO);
      m.com({ luz: 0.7 }, () => m.face([...f].reverse(), k % 2 ? pano : BRANCO));
    }
    solido(o, -0.42, 0.42, y, y + 0.74, -0.42, 0.42);
  });
}

function moveis(o: Obrado): void {
  o.m.marcar('moveis');
  for (const [x, z] of [[111.4, 25.9], [126.2, -7.2], [150.6, 17.6], [86, 21.6], [128.6, 12.2], [98.9, 49.9], [79.6, -12.4], [111.6, -27.4], [135.2, -25.2], [152.6, -1.4]] as const) lampiao(o, x, z);
  // pais olhando o parquinho, e bancos nos caminhos
  for (const [x, z, a] of [[120.4, 6.2, 2.02], [116.4, 14.6, 2.02], [133.4, -3.4, 0.8], [140.6, 5.2, 0.8], [90.4, 21.8, 3.32], [104.6, 26.9, 0.17], [120.2, 28.4, 0.17]] as const) banco(o, x, z, a);
  for (const [x, z, a] of [[118.6, 10.2, 2.02], [143.2, 33.9, 0.1], [88.4, 23.6, 0.2], [128.6, -10, 1.6]] as const) lixeira(o, x, z, a);
}
