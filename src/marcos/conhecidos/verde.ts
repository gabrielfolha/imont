import { type Acabamento, type Cor, acabamento, cor } from '../../cenario/camadas';
import type { P3 } from '../../cenario/malha';
import { caidas } from '../../cenario/plantas/jardim';
import { type Folha, carta } from '../../cenario/plantas/folhagem';
import { sorteio } from '../../cenario/ruido';
import { type Obrado, solido } from './marco';

type Sorte = () => number;
const entre = (r: Sorte, a: number, b: number) => a + (b - a) * r();
const unir = (a: P3): P3 => { const t = Math.hypot(...a) || 1; return [a[0] / t, a[1] / t, a[2] / t]; };
const cruzar = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Árvore feita na mão, em metros de verdade: as da praça são velhas e não têm a cal das de calçada. */
export interface Feitio {
  alto: number;
  /** Raio da copa e quanto ela tem de altura. */
  copa: number;
  gomo: number;
  /** Raio do tronco na altura do peito e altura da primeira forquilha. */
  pe: number;
  forquilha: number;
  pernadas: number;
  /** Cartas de folha e o tamanho de cada uma. */
  cartas: number;
  ramo: number;
  folhas: readonly (readonly [Folha, number])[];
  tons: readonly Cor[];
  casca: Acabamento;
  /** Raízes de fora, que levantam o piso. */
  raizes?: number;
  /** Quanto cai em volta e o quê. */
  chao?: 'folha' | 'flor';
  /** Quanto os ramos pendem para o chão. */
  pende?: number;
}

const PARDA = acabamento('casca', '#a08d7a');
const CINZA = acabamento('casca', '#b9ad9f');

/** Sibipiruna velha: tronco grosso, galhos abertos para cima e a copa em guarda-chuva, de folha miúda. */
export const SIBIPIRUNA: Feitio = {
  alto: 14.2, copa: 6.9, gomo: 5.8, pe: 0.44, forquilha: 3, pernadas: 7, cartas: 340, ramo: 1.55, raizes: 7, chao: 'flor',
  folhas: [['samambaia', 0.8], ['miuda', 0.2]], tons: ['#dfe6cf', '#cfdab8', '#e6e6bc', '#bccba6'].map(cor), casca: PARDA,
};
/** A mesma árvore ainda nova, das covas em que a foto não mostra árvore grande. */
export const NOVA: Feitio = { ...SIBIPIRUNA, alto: 6.4, copa: 2.3, gomo: 3.2, pe: 0.1, forquilha: 2.1, pernadas: 5, cartas: 80, ramo: 0.95, raizes: 0 };
export const COPUDA: Feitio = {
  alto: 10.5, copa: 4.4, gomo: 6.6, pe: 0.27, forquilha: 2.5, pernadas: 5, cartas: 140, ramo: 1.5, raizes: 4, chao: 'folha',
  folhas: [['larga', 1]], tons: ['#e4ecd2', '#cddabd', '#f4f5de', '#b9caa6'].map(cor), casca: CINZA,
};
export const OLIVEIRA: Feitio = {
  alto: 3.9, copa: 1.55, gomo: 2.5, pe: 0.13, forquilha: 1.15, pernadas: 5, cartas: 54, ramo: 0.85, raizes: 3,
  folhas: [['miuda', 1]], tons: ['#b6c4c0', '#a3b3ae', '#c9d3cb'].map(cor), casca: acabamento('casca', '#b3aaa0'),
};
export const IPE: Feitio = { ...COPUDA, alto: 8.5, copa: 3.3, gomo: 4.2, pe: 0.19, forquilha: 2.7, cartas: 80, ramo: 1.35, raizes: 0, chao: 'flor', folhas: [['ipe', 1]], tons: ['#ffffff', '#fff0c8'].map(cor) };

/** Aroeira-salsa: tronco curto e torto, copa desmanchada de ramos finos que pendem. */
export const AROEIRA: Feitio = {
  alto: 7.6, copa: 3.7, gomo: 5.6, pe: 0.26, forquilha: 1.9, pernadas: 6, cartas: 150, ramo: 1.5, raizes: 3, chao: 'folha', pende: 1.5,
  folhas: [['samambaia', 1]], tons: ['#c9d3a2', '#b8c58f', '#d6dcb4', '#a9b883'].map(cor), casca: PARDA,
};

/** Uma árvore no chão do marco, com o tronco sólido. `alto` muda o tamanho todo. */
export function arvore(o: Obrado, x: number, z: number, f: Feitio, semente: number, escala = 1, y = o.chao(x, z)): void {
  const { m } = o;
  const r = sorteio(semente);
  const [e, pe] = [escala, f.pe * escala];
  const topo = f.alto * e;
  const garfo = f.forquilha * e;
  const [raio, meia] = [f.copa * e, (f.gomo * e) / 2];
  const centro: P3 = [entre(r, -0.3, 0.3) * e, topo - meia, entre(r, -0.3, 0.3) * e];
  solido(o, x - pe, x + pe, y - 0.2, y + garfo, z - pe, z + pe);
  /** Luz e normal como se a copa fosse um volume só. */
  const naCopa = (p: P3): { normal: P3; luz: number } => {
    const d: P3 = [(p[0] - centro[0]) / raio, (p[1] - centro[1]) / meia, (p[2] - centro[2]) / raio];
    const longe = Math.min(1.1, Math.hypot(...d));
    return { normal: unir([d[0], d[1] * 0.8 + 0.35, d[2]]), luz: Math.min(1, Math.max(0.2, 0.3 + 0.5 * longe ** 1.6 + 0.24 * d[1])) };
  };
  const folha = (p: P3, para: P3, l: number): void => {
    const sorte = r();
    let soma = 0;
    const qual = (f.folhas.find(([, q]) => (soma += q) >= sorte) ?? f.folhas[0]!)[0];
    const eixo = unir([para[0] + entre(r, -0.6, 0.6), para[1] + entre(r, -0.55, 0.35) - (f.pende ?? 0), para[2] + entre(r, -0.6, 0.6)]);
    const u = unir(cruzar(eixo, Math.abs(eixo[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const w = cruzar(eixo, u);
    const g = r() * Math.PI;
    const k = l * 0.52;
    const lado: P3 = [(u[0] * Math.cos(g) + w[0] * Math.sin(g)) * k, (u[1] * Math.cos(g) + w[1] * Math.sin(g)) * k, (u[2] * Math.cos(g) + w[2] * Math.sin(g)) * k];
    const base: P3 = [p[0] - eixo[0] * l * 0.45, p[1] - eixo[1] * l * 0.45, p[2] - eixo[2] * l * 0.45];
    const ponta: P3 = [p[0] + eixo[0] * l * 0.55, p[1] + eixo[1] * l * 0.55, p[2] + eixo[2] * l * 0.55];
    const [a, b] = [naCopa(base), naCopa(ponta)];
    carta(m, qual, { pe: base, eixo: [eixo[0] * l, eixo[1] * l, eixo[2] * l], lado, normal: a.normal, normalPonta: b.normal, tom: f.tons[Math.floor(r() * f.tons.length)]!, luz: (a.luz + b.luz) / 2, vento: 0.03 + 0.012 * l });
  };
  m.em({ x, z, y, dx: 1, dz: 0 }, () => m.com({ solo: 0, semente: r() }, () => {
    const lados = m.simples ? 5 : f.pe > 0.2 ? 11 : 7;
    const torto: P3 = [entre(r, -0.05, 0.05) * garfo, garfo, entre(r, -0.05, 0.05) * garfo];
    m.tubo([0, -0.3, 0], [0, 0.35 * e, 0], pe * 1.55, f.casca, lados, pe * 1.12);
    m.tubo([0, 0.35 * e, 0], torto, pe * 1.12, f.casca, lados, pe * 0.86);
    if (!m.simples) for (let i = 0; i < (f.raizes ?? 0); i++) {
      const a = ((i + entre(r, 0.1, 0.8)) / f.raizes!) * Math.PI * 2;
      const [c, s, l] = [Math.cos(a), Math.sin(a), entre(r, 2.4, 3.9) * pe];
      const torce = entre(r, -0.5, 0.5);
      const meio: P3 = [c * l * 0.55, 0.1 * e, s * l * 0.55];
      m.tubo([c * pe * 0.7, 0.55 * e, s * pe * 0.7], meio, pe * 0.4, f.casca, 5, pe * 0.27);
      m.tubo(meio, [Math.cos(a + torce) * l, -0.08, Math.sin(a + torce) * l], pe * 0.27, f.casca, 5, pe * 0.1);
    }
    const n = m.simples ? 0 : f.pernadas;
    for (let i = 0; i < n; i++) {
      const a = ((i + entre(r, 0.1, 0.7)) / n) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // cada pernada mira um ponto da casca da copa e sobe antes de abrir
      const h = i === 0 ? 0.55 : entre(r, 0.05, 0.4);
      const longe = i === 0 ? 0.2 : entre(r, 0.6, 0.82);
      const fim: P3 = [centro[0] + c * raio * longe, centro[1] + meia * h, centro[2] + s * raio * longe];
      const j1: P3 = [torto[0] + (fim[0] - torto[0]) * 0.32 + entre(r, -0.2, 0.2) * e, torto[1] + (fim[1] - torto[1]) * 0.45, torto[2] + (fim[2] - torto[2]) * 0.32 + entre(r, -0.2, 0.2) * e];
      const j2: P3 = [torto[0] + (fim[0] - torto[0]) * 0.68, torto[1] + (fim[1] - torto[1]) * 0.8 + entre(r, -0.1, 0.25) * e, torto[2] + (fim[2] - torto[2]) * 0.68];
      const gl = f.pe > 0.2 ? 6 : 4;
      m.tubo([torto[0], torto[1] - pe * 0.6, torto[2]], j1, pe * 0.62, f.casca, gl, pe * 0.42);
      m.tubo(j1, j2, pe * 0.42, f.casca, gl, pe * 0.25);
      m.tubo(j2, fim, pe * 0.25, f.casca, 4, pe * 0.1);
      m.com({ classe: 'miudo' }, () => {
        for (const [de, k] of [[j1, 0.9], [j2, 0.75], [j2, 0.6]] as const) {
          const b = a + entre(r, -1.1, 1.1);
          const g = entre(r, 0.5, 0.95);
          const q: P3 = [centro[0] + Math.cos(b) * raio * g * 0.85, centro[1] + meia * entre(r, -0.1, 0.7), centro[2] + Math.sin(b) * raio * g * 0.85];
          const d: P3 = [de[0] + (q[0] - de[0]) * k, de[1] + (q[1] - de[1]) * k, de[2] + (q[2] - de[2]) * k];
          m.tubo(de, d, pe * 0.2, f.casca, 4, pe * 0.05);
        }
      });
    }
    // árvore pequena não pede tanta folha: metade das cartas, um pouco maiores
    const miuda = e < 0.7 && f.cartas > 200;
    const total = m.simples ? Math.min(14, Math.ceil(f.cartas / 8)) : miuda ? f.cartas / 2 : f.cartas;
    const l0 = f.ramo * e * (m.simples ? 2.2 : miuda ? 1.35 : 1);
    for (let i = 0; i < total; i++) {
      // casca de guarda-chuva: quase tudo em cima e na beira, que desce um pouco; o miolo fica vazado
      const t = (i + r()) / total;
      const alto = i % 5 === 4 ? entre(r, -0.75, 0.1) : 1 - 1.15 * t;
      const a = i * 2.39996 + entre(r, -0.3, 0.3);
      const s = Math.sqrt(Math.max(0, 1 - alto * alto));
      const k = i % 5 === 4 ? entre(r, 0.55, 0.9) : entre(r, 0.72, 0.93);
      const d: P3 = [Math.cos(a) * s, alto, Math.sin(a) * s];
      folha([centro[0] + d[0] * raio * k, centro[1] + d[1] * meia * k, centro[2] + d[2] * raio * k], [d[0], d[1] * 0.5 + 0.1, d[2]], l0 * entre(r, 0.8, 1.2));
    }
  }));
}

/** O que caiu da copa. `alto` é a altura do piso; `serve` corta onde não pode cair. */
export function tapeteDeFolhas(o: Obrado, x: number, z: number, raio: number, n: number, flor: boolean, alto: (x: number, z: number) => number, semente: number, serve: (x: number, z: number, l: number) => boolean = () => true): void {
  if (!o.m.simples) caidas(o.m, alto, x, z, raio, n, flor, serve, sorteio(semente));
}

/** Cipreste: coluna fechada e escura, que afina para cima. `raio` é o da barriga. */
export function cipreste(o: Obrado, x: number, z: number, altura: number, raio: number, semente: number): void {
  const { m } = o;
  const r = sorteio(semente);
  const y = o.chao(x, z);
  solido(o, x - 0.25, x + 0.25, y - 0.2, y + altura * 0.8, z - 0.25, z + 0.25);
  m.em({ x, z, y, dx: 1, dz: 0 }, () => {
    m.tubo([0, -0.2, 0], [0, altura * 0.9, 0], 0.2, acabamento('casca', '#7d6d5e'), m.simples ? 4 : 7, 0.03);
    const n = m.simples ? 16 : 120;
    const tons = ['#8f9d8a', '#a6b39c', '#7c8a78'].map(cor);
    for (let i = 0; i < n; i++) {
      const t = (i + r()) / n;
      const largo = raio * Math.min(1, 0.55 + t * 3.2) * (1 - t) ** 0.62 + 0.05;
      const a = i * 2.39996;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const l = (m.simples ? 2.6 : 1.15) * (0.55 + 0.45 * (1 - t)) * (raio / 1.25);
      const fora: P3 = unir([c, 0.3, s]);
      const pe: P3 = [c * largo * 0.42, 0.45 + t * (altura - 0.9), s * largo * 0.42];
      const q = largo * 0.62;
      carta(m, 'araucaria', { pe, eixo: [c * q, l * 1.25, s * q], lado: [-s * l * 0.62, 0, c * l * 0.62], normal: fora, normalPonta: unir([c, 0.6, s]), tom: tons[i % 3]!, luz: 0.6 + 0.4 * t, vento: 0.012 });
    }
  });
}

/** Palmeira de jardim, de tronco grosso com as marcas das folhas e coroa cheia. */
export function palmeira(o: Obrado, x: number, z: number, altura: number, semente: number, y = o.chao(x, z)): void {
  const { m } = o;
  const r = sorteio(semente);
  solido(o, x - 0.3, x + 0.3, y - 0.2, y + altura, z - 0.3, z + 0.3);
  m.em({ x, z, y, dx: 1, dz: 0 }, () => {
    const casca = acabamento('casca', '#8a7259');
    m.tubo([0, -0.3, 0], [0, 0.5, 0], 0.42, casca, m.simples ? 5 : 10, 0.33);
    m.tubo([0, 0.5, 0], [0, altura, 0], 0.33, casca, m.simples ? 5 : 10, 0.37);
    const n = m.simples ? 9 : 26;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + entre(r, -0.15, 0.15);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      let inclina = 1.35 - (i / n) * 1.75;
      let p: P3 = [c * 0.12, altura - 0.05, s * 0.12];
      const [partes, l] = [m.simples ? 2 : 4, entre(r, 2.1, 2.7)];
      for (let k = 0; k < partes; k++) {
        const passo = l / partes;
        const eixo: P3 = [c * Math.cos(inclina) * passo, Math.sin(inclina) * passo, s * Math.cos(inclina) * passo];
        const normal: P3 = unir([-c * Math.sin(inclina) + c * 0.3, Math.cos(inclina) + 0.2, -s * Math.sin(inclina) + s * 0.3]);
        carta(m, 'jeriva', { pe: p, eixo, lado: [-s * 0.55, 0, c * 0.55], normal, tom: i > n - 4 ? [0.95, 0.85, 0.55] : [0.95, 1, 0.92], luz: 0.95 - (i / n) * 0.35, vento: 0.06, trecho: [k / partes, (k + 1) / partes] });
        p = [p[0] + eixo[0], p[1] + eixo[1], p[2] + eixo[2]];
        inclina -= 1.9 / partes / 1.5;
      }
    }
  });
}
