import { MOVEIS } from '../casa/moveis';
import { type Acabamento, acabamento } from '../cenario/camadas';
import type { Malha } from '../cenario/malha';

/*
 * O que há dentro das casas, lojas e prédios da cidade e a casa do personagem não tem. Mesma base do catálogo dela: x para a
 * direita, z = -f/2 na parede e +f/2 para quem olha.
 */

const liso = (cor: string, aspereza = 0.7, metal = false): Acabamento => acabamento('liso', cor, { aspereza, metal });
const madeira = (cor: string): Acabamento => acabamento('madeira', cor, { aspereza: 0.7 });
const [BRANCO, PRETO, CINZA, INOX, BARRO, PAPELAO, CASTANHO, PINUS] = [liso('#ecebe6', 0.5), liso('#1a1b1d', 0.5), liso('#8c9092', 0.6), liso('#b3b6b8', 0.35, true), liso('#b5653a', 1), liso('#b08a5c', 1.2), madeira('#6b4329'), madeira('#c79a62')];
const TINTAS = ['#c8432f', '#e2b63c', '#3f7a4d', '#3d6ba3', '#e8e2d2', '#8a4f86', '#d9772e', '#4b4f54'] as const;
const corDe = (i: number): Acabamento => liso(TINTAS[((i % TINTAS.length) + TINTAS.length) % TINTAS.length]!, 0.8);

function pes(m: Malha, l: number, f: number, y: number, a: Acabamento, e = 0.022): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.caixa(x * (l / 2 - e) - e, x * (l / 2 - e) + e, 0, y, z * (f / 2 - e) - e, z * (f / 2 - e) + e, a, 'fted');
}

/** Um móvel de prateleiras com mercadoria: caixas e potes de cores variadas, sempre os mesmos. */
function mercadoria(m: Malha, l: number, f: number, ys: readonly number[], z: number, semente = 0, alto = 0.24): void {
  ys.forEach((y, k) => {
    for (let x = -l / 2 + 0.05, i = 0; x < l / 2 - 0.12; i++) {
      const w = 0.09 + ((i * 7 + k * 5 + semente) % 4) * 0.035;
      const h = alto * (0.55 + ((i * 3 + k * 7 + semente) % 5) * 0.1);
      m.caixa(x, Math.min(l / 2 - 0.03, x + w), y, y + h, z - f / 2, z + f / 2, corDe(i * 3 + k * 5 + semente + (i >> 2)), 'fedc');
      x += w + 0.012;
    }
  });
}

type Ficha = (typeof MOVEIS)[string];
const MAIS: Record<string, Ficha> = {
  fogao: {
    l: 0.56, f: 0.6, a: 0.9, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const c = tinta ?? BRANCO;
      m.caixa(-l / 2, l / 2, 0.06, a - 0.03, -f / 2, f / 2, c);
      m.caixa(-l / 2 + 0.05, l / 2 - 0.05, 0.22, 0.6, f / 2, f / 2 + 0.012, PRETO, 'fedcb');
      m.caixa(-l / 2 + 0.05, l / 2 - 0.05, 0.64, 0.66, f / 2 + 0.012, f / 2 + 0.035, INOX);
      m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, INOX);
      for (const x of [-0.13, 0.13]) for (const z of [-0.13, 0.14]) m.caixa(x - 0.085, x + 0.085, a, a + 0.018, z - 0.085, z + 0.085, PRETO, 'fedtc');
      for (let i = 0; i < 5; i++) m.caixa(-0.2 + i * 0.1 - 0.016, -0.2 + i * 0.1 + 0.016, 0.72, 0.752, f / 2, f / 2 + 0.025, PRETO, 'fedcb');
      // a panela que ficou no fogo e a chaleira
      m.tubo([-0.13, a + 0.018, 0.14], [-0.13, a + 0.13, 0.14], 0.1, INOX, 12, 0.1, true);
      m.tubo([0.13, a + 0.018, -0.13], [0.13, a + 0.12, -0.13], 0.08, liso('#a83428', 0.4), 10, 0.05, true);
    },
  },
  filtro: {
    l: 0.27, f: 0.27, a: 0.5, y: 0.92, corpo: 'nada',
    desenhar({ m }) {
      m.tubo([0, 0, 0], [0, 0.24, 0], 0.115, BARRO, 12, 0.12);
      m.tubo([0, 0.24, 0], [0, 0.26, 0], 0.13, BARRO, 12, 0.13);
      m.tubo([0, 0.26, 0], [0, 0.44, 0], 0.12, BARRO, 12, 0.115);
      m.tubo([0, 0.44, 0], [0, 0.48, 0], 0.125, BARRO, 12, 0.07, true);
      m.tubo([0, 0.06, 0.11], [0, 0.06, 0.165], 0.013, BRANCO, 6, 0.013, true);
      m.caixa(-0.03, 0.03, 0.055, 0.065, 0.14, 0.165, BRANCO);
      // o copo emborcado do lado
      m.tubo([0.19, 0, 0.05], [0.19, 0.1, 0.05], 0.034, liso('#cfe0e2', 0.2), 8, 0.028, true);
    },
  },
  mesinhaDoFiltro: { l: 0.45, f: 0.4, a: 0.9, corpo: 'baixo', desenhar: ({ m }, l, f, a, tinta) => { const t = tinta ?? CASTANHO; pes(m, l, f, a - 0.03, t); m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, t); m.caixa(-l / 2 + 0.03, l / 2 - 0.03, 0.3, 0.32, -f / 2 + 0.03, f / 2 - 0.03, t); } },
  botijao: {
    l: 0.36, f: 0.36, a: 0.52, corpo: 'baixo',
    desenhar({ m }) {
      const c = liso('#3e6fa0', 0.6);
      m.tubo([0, 0.03, 0], [0, 0.1, 0], 0.13, c, 12, 0.175);
      m.tubo([0, 0.1, 0], [0, 0.32, 0], 0.175, c, 12);
      m.tubo([0, 0.32, 0], [0, 0.4, 0], 0.175, c, 12, 0.08, true);
      m.tubo([0, 0.4, 0], [0, 0.48, 0], 0.09, c, 10, 0.09);
    },
  },
  armario: {
    l: 1.2, f: 0.4, a: 1.9, corpo: 'alto',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? BRANCO;
      m.caixa(-l / 2, l / 2, 0.08, a, -f / 2, f / 2, t);
      const n = Math.max(2, Math.round(l / 0.42));
      m.com({ classe: 'miudo' }, () => {
        for (let i = 0; i < n; i++) for (const [y0, y1] of [[0.1, 0.86], [1.12, a - 0.02]] as const) {
          const [x0, x1] = [-l / 2 + (l * i) / n + 0.008, -l / 2 + (l * (i + 1)) / n - 0.008];
          m.caixa(x0, x1, y0, y1, f / 2, f / 2 + 0.014, t, 'fedcb');
          m.caixa(i % 2 ? x0 + 0.02 : x1 - 0.035, i % 2 ? x0 + 0.035 : x1 - 0.02, (y0 + y1) / 2 - 0.05, (y0 + y1) / 2 + 0.05, f / 2 + 0.014, f / 2 + 0.03, INOX);
        }
        m.caixa(-l / 2 + 0.02, l / 2 - 0.02, 0.88, 1.1, f / 2, f / 2 + 0.002, liso('#4a4238', 1.2), 'f');
      });
    },
  },
  rack: {
    l: 1.5, f: 0.4, a: 0.52, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? CASTANHO;
      m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, t);
      m.caixa(-l / 2, l / 2, 0.06, 0.09, -f / 2, f / 2, t);
      for (const x of [-l / 2, -0.015, l / 2 - 0.03]) m.caixa(x, x + 0.03, 0, a - 0.03, -f / 2, f / 2, t, 'fted');
      m.placa(-l / 2, l / 2, 0.09, a - 0.03, -f / 2 + 0.01, liso('#3a2c22', 1.2));
      const w = Math.min(l - 0.2, 1.12);
      m.caixa(-w / 2, w / 2, a + 0.07, a + 0.07 + w * 0.58, -0.06, -0.02, PRETO);
      m.placa(-w / 2 + 0.02, w / 2 - 0.02, a + 0.09, a + 0.05 + w * 0.58, -0.019, liso('#20262c', 0.12));
      m.caixa(-0.16, 0.16, a, a + 0.012, -0.14, 0.06, PRETO);
      m.caixa(-0.02, 0.02, a, a + 0.1, -0.06, -0.03, PRETO);
      m.caixa(-l / 2 + 0.12, -l / 2 + 0.38, 0.09, 0.14, -0.08, 0.12, PRETO);
    },
  },
  tvDeTubo: {
    l: 0.9, f: 0.5, a: 0.6, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? CASTANHO;
      pes(m, l, f, a - 0.03, t);
      m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, t);
      m.caixa(-0.3, 0.3, a, a + 0.48, -0.05, 0.2, liso('#3b3d40', 0.7));
      m.caixa(-0.2, 0.2, a + 0.06, a + 0.4, -f / 2 + 0.03, -0.05, liso('#303235', 0.8));
      m.placa(-0.25, 0.16, a + 0.07, a + 0.42, 0.202, liso('#1e2a2c', 0.12));
      for (const [x, d] of [[0.02, 0.22], [-0.02, -0.2]] as const) m.tubo([x, a + 0.48, 0.05], [x + d, a + 0.9, 0.02], 0.004, INOX, 4);
    },
  },
  cadeira: {
    l: 0.42, f: 0.44, a: 0.88, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? CASTANHO;
      pes(m, l, f, 0.43, t, 0.018);
      m.caixa(-l / 2, l / 2, 0.43, 0.46, -f / 2, f / 2, t);
      for (const x of [-1, 1]) m.caixa(x * (l / 2 - 0.018) - 0.018, x * (l / 2 - 0.018) + 0.018, 0.46, a, -f / 2, -f / 2 + 0.03, t, 'ftedc');
      for (const y of [0.58, 0.76]) m.caixa(-l / 2 + 0.03, l / 2 - 0.03, y, y + 0.08, -f / 2 + 0.005, -f / 2 + 0.025, t);
    },
  },
  mesa: { l: 1.2, f: 0.75, a: 0.76, corpo: 'baixo', desenhar: ({ m }, l, f, a, tinta) => { const t = tinta ?? CASTANHO; pes(m, l, f, a - 0.03, t, 0.03); m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, t); m.tubo([0, a, 0], [0, a + 0.05, 0], 0.13, liso('#d8cfae', 0.6), 12, 0.17); for (const [x, z] of [[0.05, 0.03], [-0.06, 0.02], [0, -0.06]] as const) m.tubo([x, a + 0.03, z], [x, a + 0.1, z], 0.045, liso(x > 0 ? '#c5532d' : '#d9b23a', 0.6), 7, 0.03, true); } },
  poltrona: {
    l: 0.85, f: 0.8, a: 0.85, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? liso('#6d5a48', 1.4);
      m.caixa(-l / 2, l / 2, 0.06, 0.42, -f / 2, f / 2, t);
      m.caixa(-l / 2, l / 2, 0.42, a, -f / 2, -f / 2 + 0.2, t);
      for (const x of [-1, 1]) m.caixa(x * (l / 2 - 0.08) - 0.08, x * (l / 2 - 0.08) + 0.08, 0.42, 0.62, -f / 2 + 0.2, f / 2, t);
    },
  },
  redeEsticada: {
    l: 2.6, f: 0.8, a: 1.6, corpo: 'nada',
    desenhar({ m }, l, _f, a, tinta) {
      const pano = tinta ?? liso('#c9694a', 1.4);
      const [n, barra] = [12, liso('#efe6d2', 1.4)];
      const y = (t: number) => 0.62 + (a - 0.3 - 0.62) * (2 * t - 1) ** 2;
      const meia = (t: number) => 0.36 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.6 + 0.03;
      for (let i = 0; i < n; i++) {
        const [t0, t1] = [i / n, (i + 1) / n];
        const [x0, x1] = [-l / 2 + 0.35 + (l - 0.7) * t0, -l / 2 + 0.35 + (l - 0.7) * t1];
        const c = i % 3 === 1 ? barra : pano;
        for (const s of [-1, 1]) {
          const q = [[x0, y(t0), 0], [x1, y(t1), 0], [x1, y(t1) + 0.16, s * meia(t1)], [x0, y(t0) + 0.16, s * meia(t0)]] as [number, number, number][];
          m.face(q, c);
          m.face([...q].reverse(), c);
        }
      }
      for (const s of [-1, 1]) {
        for (const z of [-0.05, 0, 0.05]) m.tubo([s * (l / 2 - 0.35), y(0), z], [s * (l / 2), a, 0], 0.006, barra, 4);
        m.tubo([s * (l / 2), a, 0], [s * (l / 2 + 0.06), a, 0], 0.012, INOX, 5);
      }
    },
  },
  ventilador: {
    l: 1.1, f: 1.1, a: 0.35, y: 2.3, corpo: 'nada',
    desenhar({ m }, l, _f, a) {
      m.tubo([0, 0.1, 0], [0, a, 0], 0.014, BRANCO, 6);
      m.tubo([0, 0.02, 0], [0, 0.12, 0], 0.09, BRANCO, 10, 0.09, true);
      m.tubo([0, 0.0, 0], [0, -0.09, 0], 0.07, liso('#fff6df', 0.5), 10, 0.05, true);
      for (let i = 0; i < 3; i++) m.em({ x: 0, z: 0, dx: Math.cos(i * 2.0944 + 0.4), dz: Math.sin(i * 2.0944 + 0.4) }, () => m.caixa(0.1, l / 2, 0.055, 0.067, -0.06, 0.06, CASTANHO));
    },
  },
  lampadaNua: { l: 0.1, f: 0.1, a: 0.5, y: 2, corpo: 'nada', desenhar({ m }, _l, _f, a) { m.tubo([0, 0.08, 0], [0, a, 0], 0.004, PRETO, 4); m.tubo([0, 0.06, 0], [0, 0.1, 0], 0.018, PRETO, 6); m.tubo([0, 0, 0], [0, 0.06, 0], 0.03, liso('#fff2cf', 0.4), 8, 0.018, true); } },
  varalDeChao: {
    l: 1.3, f: 0.55, a: 1, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      for (const x of [-l / 2, l / 2]) for (const s of [-1, 1]) m.tubo([x, 0, s * f * 0.45], [x, a, -s * f * 0.45], 0.01, BRANCO, 5);
      for (let i = 0; i < 5; i++) m.tubo([-l / 2, a, -f * 0.45 + (f * 0.9 * i) / 4], [l / 2, a, -f * 0.45 + (f * 0.9 * i) / 4], 0.005, BRANCO, 4);
      ['#d8d3c6', '#3f5f86', '#a83e35', '#e3d9a8'].forEach((c, i) => {
        const [x, z, h] = [-l / 2 + 0.12 + i * 0.29, -f * 0.45 + (f * 0.9 * ((i * 2) % 5)) / 4, 0.4 + (i % 2) * 0.18];
        m.caixa(x, x + 0.24, a - h, a + 0.006, z - 0.008, z + 0.008, liso(c, 1.5));
      });
    },
  },
  chuveiro: { l: 0.2, f: 0.35, a: 0.2, y: 2, corpo: 'nada', desenhar({ m }, _l, f) { m.tubo([0, 0.1, -f / 2], [0, 0.1, 0.04], 0.012, BRANCO, 6); m.tubo([0, 0.08, 0.05], [0, -0.05, 0.05], 0.05, BRANCO, 10, 0.075, true); m.tubo([0, 0.1, 0.04], [0, 0.2, -f / 2 + 0.02], 0.004, PRETO, 4); } },
  oratorio: {
    l: 0.3, f: 0.16, a: 0.4, y: 1.5, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0, 0.02, -f / 2, f / 2, CASTANHO);
      m.caixa(-l / 2, l / 2, 0.02, a - 0.06, -f / 2, -f / 2 + 0.015, CASTANHO);
      m.tubo([0, 0.02, -0.02], [0, 0.17, -0.02], 0.05, liso('#5c84b4', 0.8), 8, 0.03);
      m.tubo([0, 0.17, -0.02], [0, 0.23, -0.02], 0.03, liso('#e3c7a8', 0.9), 8, 0.02, true);
      m.tubo([0.1, 0.02, 0.02], [0.1, 0.1, 0.02], 0.016, BRANCO, 6, 0.016, true);
    },
  },
  gondola: {
    l: 1.2, f: 0.45, a: 1.65, corpo: 'alto',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? BRANCO;
      m.caixa(-l / 2, l / 2, 0.04, a, -f / 2, -f / 2 + 0.03, t);
      const ys = [0.12, 0.5, 0.86, 1.2].filter((y) => y < a - 0.2);
      m.caixa(-l / 2, l / 2, 0, 0.12, -f / 2, f / 2, t, 'fedc');
      for (const y of ys.slice(1)) m.caixa(-l / 2, l / 2, y - 0.025, y, -f / 2, f / 2, t);
      for (const x of [-l / 2, l / 2 - 0.025]) m.caixa(x, x + 0.025, 0.12, a, -f / 2, f / 2, t, 'fted');
      m.com({ classe: 'miudo' }, () => mercadoria(m, l - 0.06, f - 0.12, ys, 0.02, Math.round(l * 10)));
    },
  },
  ilha: {
    l: 1.6, f: 0.8, a: 1.3, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? BRANCO;
      m.caixa(-l / 2, l / 2, 0, 0.12, -f / 2, f / 2, t, 'ftedc');
      m.caixa(-l / 2, l / 2, 0.12, a, -0.015, 0.015, t);
      for (const s of [1, -1]) {
        for (const y of [0.52, 0.9]) m.caixa(-l / 2, l / 2, y - 0.025, y, s > 0 ? 0.015 : -f / 2, s > 0 ? f / 2 : -0.015, t);
        m.com({ classe: 'miudo' }, () => mercadoria(m, l, f / 2 - 0.08, [0.12, 0.52, 0.9], s * (f / 4 + 0.01), s > 0 ? 3 : 11, 0.28));
      }
    },
  },
  balcaoDeLoja: {
    l: 1.9, f: 0.6, a: 1.02, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? CASTANHO;
      m.caixa(-l / 2, l / 2, 0.06, a - 0.04, -f / 2, f / 2, t);
      m.caixa(-l / 2 - 0.02, l / 2 + 0.02, a - 0.04, a, -f / 2 - 0.02, f / 2 + 0.03, PINUS);
      // a caixa registradora olha para quem atende, e a maquininha para quem paga
      m.caixa(-l / 2 + 0.15, -l / 2 + 0.55, a, a + 0.1, -0.2, 0.14, liso('#3a3d40', 0.7));
      m.caixa(-l / 2 + 0.2, -l / 2 + 0.5, a + 0.12, a + 0.38, -0.02, 0.01, PRETO);
      m.caixa(-l / 2 + 0.33, -l / 2 + 0.37, a + 0.1, a + 0.14, -0.02, 0.01, PRETO);
      m.caixa(-l / 2 + 0.7, -l / 2 + 0.78, a, a + 0.05, 0.05, 0.2, liso('#d8b13a', 0.6));
      for (let i = 0; i < 3; i++) m.tubo([l / 2 - 0.2 - i * 0.17, a, 0.08], [l / 2 - 0.2 - i * 0.17, a + 0.2, 0.08], 0.06, corDe(i * 2 + 1), 10, 0.06, true);
    },
  },
  arara: {
    l: 1.4, f: 0.55, a: 1.55, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      for (const x of [-l / 2, l / 2]) {
        m.tubo([x, 0.03, 0], [x, a, 0], 0.016, INOX, 6);
        m.tubo([x, 0.03, -f / 2], [x, 0.03, f / 2], 0.016, INOX, 6);
      }
      m.tubo([-l / 2, a, 0], [l / 2, a, 0], 0.016, INOX, 6);
      m.com({ classe: 'miudo' }, () => { for (let x = -l / 2 + 0.08, i = 0; x < l / 2 - 0.08; x += 0.062, i++) m.caixa(x, x + 0.035, a - 0.1 - 0.62 - (i % 3) * 0.12, a - 0.08, -0.21, 0.21, corDe(i * 5 + (i >> 2)), 'fted'); });
    },
  },
  geladeiraDeBebida: {
    l: 0.7, f: 0.62, a: 1.95, corpo: 'alto',
    desenhar({ m }, l, f, a, tinta) {
      m.caixa(-l / 2, l / 2, 0.02, a, -f / 2, f / 2 - 0.03, tinta ?? liso('#b32a22', 0.5), 'tedcb');
      m.placa(-l / 2, l / 2, a - 0.28, a, f / 2 - 0.03, liso('#f4efe2', 0.5));
      m.placa(-l / 2, l / 2, 0.02, 0.2, f / 2 - 0.03, PRETO);
      m.placa(-l / 2 + 0.04, l / 2 - 0.04, 0.2, a - 0.28, -f / 2 + 0.08, liso('#dfe8ea', 0.5));
      for (const x of [-l / 2 + 0.03, l / 2 - 0.03]) m.caixa(x - 0.02, x + 0.02, 0.2, a - 0.28, -f / 2 + 0.08, f / 2 - 0.03, PRETO, x > 0 ? 'fe' : 'fd');
      for (const y of [0.24, 0.6, 0.96, 1.3]) {
        m.caixa(-l / 2 + 0.04, l / 2 - 0.04, y - 0.015, y, -f / 2 + 0.08, f / 2 - 0.08, INOX, 'fcb');
        m.com({ classe: 'miudo' }, () => { for (let i = 0; i < 7; i++) m.tubo([-l / 2 + 0.09 + i * 0.086, y, f / 2 - 0.16], [-l / 2 + 0.09 + i * 0.086, y + 0.23, f / 2 - 0.16], 0.032, corDe(Math.floor(y * 10) + (i >> 1)), 7, 0.014, true); });
      }
    },
  },
  caixas: {
    l: 1.1, f: 0.7, a: 1.15, corpo: 'alto',
    desenhar({ m }, l, f, a) {
      const w = l / 2;
      m.caixa(-l / 2, -l / 2 + w - 0.02, 0, a * 0.42, -f / 2, f / 2 - 0.06, PAPELAO);
      m.caixa(-l / 2 + w + 0.01, l / 2, 0, a * 0.5, -f / 2 + 0.04, f / 2, PAPELAO);
      m.caixa(-l / 2 + 0.05, -l / 2 + w + 0.02, a * 0.42, a * 0.86, -f / 2 + 0.03, f / 2 - 0.12, liso('#a27c50', 1.2));
      m.caixa(-l / 2 + w + 0.06, l / 2 - 0.05, a * 0.5, a, -f / 2 + 0.05, f / 2 - 0.1, PAPELAO);
      m.com({ classe: 'miudo' }, () => { for (const [x, y, z] of [[-l / 4, a * 0.42, f / 2 - 0.06], [l / 4, a * 0.5, f / 2]] as const) m.placa(x - 0.03, x + 0.03, 0.02, y, z + 0.002, liso('#d6c49c', 0.9)); });
    },
  },
  bancadaDeOficina: {
    l: 2, f: 0.62, a: 0.9, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      const t = liso('#4d5a4f', 0.9);
      pes(m, l, f, a - 0.05, t, 0.035);
      m.caixa(-l / 2, l / 2, a - 0.05, a, -f / 2, f / 2, PINUS);
      m.caixa(-l / 2, l / 2, 0.25, 0.28, -f / 2 + 0.03, f / 2 - 0.03, t);
      m.caixa(-l / 2, l / 2, a + 0.25, a + 1.05, -f / 2, -f / 2 + 0.02, liso('#c9a24a', 1));
      m.com({ classe: 'miudo' }, () => { for (let i = 0; i < 9; i++) m.caixa(-l / 2 + 0.14 + i * 0.2, -l / 2 + 0.17 + i * 0.2 + (i % 3) * 0.012, a + 0.42 + (i % 2) * 0.08, a + 0.92, -f / 2 + 0.02, -f / 2 + 0.035, i % 3 ? INOX : corDe(i)); });
      m.caixa(l / 2 - 0.5, l / 2 - 0.2, a, a + 0.16, -0.12, 0.14, liso('#b5352a', 0.6));
      m.caixa(-0.1, 0.1, a, a + 0.14, 0.12, 0.3, liso('#3f5e7d', 0.7));
    },
  },
  pneus: { l: 0.64, f: 0.64, a: 0.84, corpo: 'baixo', desenhar({ m }, _l, _f, a) { for (let i = 0; i < 4; i++) { const y = (a / 4) * i; m.tubo([0, y + 0.01, 0], [0, y + a / 8, 0], 0.27, PRETO, 14, 0.315); m.tubo([0, y + a / 8, 0], [0, y + a / 4 - 0.01, 0], 0.315, PRETO, 14, 0.27, true); } m.tubo([0, a, 0], [0, a + 0.003, 0], 0.16, liso('#3c3e40', 1), 12, 0.16, true); } },
  cadeiraDeSalao: { l: 0.62, f: 0.8, a: 1.1, corpo: 'baixo', desenhar({ m }, l, f, a, tinta) { const t = tinta ?? liso('#2e2c30', 0.6); m.tubo([0, 0, 0], [0, 0.04, 0], 0.27, INOX, 14, 0.24, true); m.tubo([0, 0.04, 0], [0, 0.4, 0], 0.045, INOX, 8); m.caixa(-l / 2 + 0.05, l / 2 - 0.05, 0.4, 0.52, -f / 2 + 0.15, f / 2 - 0.12, t); m.caixa(-l / 2 + 0.07, l / 2 - 0.07, 0.52, a, -f / 2 + 0.05, -f / 2 + 0.17, t); for (const s of [-1, 1]) m.caixa(s * (l / 2 - 0.03) - 0.03, s * (l / 2 - 0.03) + 0.03, 0.62, 0.68, -f / 2 + 0.15, f / 2 - 0.2, INOX); } },
  bancoDeIgreja: { l: 2.6, f: 0.55, a: 0.9, corpo: 'baixo', desenhar({ m }, l, f, a, tinta) { const t = tinta ?? CASTANHO; m.caixa(-l / 2, l / 2, 0.42, 0.46, -f / 2 + 0.08, f / 2 - 0.05, t); m.caixa(-l / 2, l / 2, 0.5, a, -f / 2, -f / 2 + 0.04, t); for (const x of [-l / 2, l / 2 - 0.05]) m.caixa(x, x + 0.05, 0, a, -f / 2, f / 2, t); } },
  altar: { l: 2, f: 0.75, a: 1, corpo: 'baixo', desenhar({ m }, l, f, a) { m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, liso('#e9e3d3', 0.4)); m.caixa(-l / 2 - 0.05, l / 2 + 0.05, a, a + 0.012, -f / 2 - 0.02, f / 2 + 0.02, BRANCO); m.caixa(-0.3, 0.3, a - 0.45, a + 0.014, f / 2 + 0.02, f / 2 + 0.024, liso('#8d2f35', 1.2)); for (const x of [-0.75, 0.75]) m.tubo([x, a, 0], [x, a + 0.32, 0], 0.03, BRANCO, 8, 0.03, true); m.tubo([0, a, -0.1], [0, a + 0.18, -0.1], 0.06, liso('#c9a648', 0.3, true), 10, 0.04, true); } },
  cruz: { l: 0.9, f: 0.08, a: 1.5, y: 1.7, corpo: 'nada', desenhar({ m }, l, f, a) { m.caixa(-0.05, 0.05, 0, a, -f / 2, f / 2, CASTANHO); m.caixa(-l / 2, l / 2, a * 0.64, a * 0.64 + 0.1, -f / 2, f / 2, CASTANHO); } },
  cimento: { l: 1, f: 0.65, a: 0.6, corpo: 'baixo', desenhar({ m }, l, f, a) { for (let i = 0; i < 5; i++) { const y = (a / 5) * i; for (const s of [-1, 1]) m.caixa(s < 0 ? -l / 2 + (i % 2) * 0.03 : 0.01, s < 0 ? -0.01 : l / 2 - (i % 2) * 0.04, y + 0.005, y + a / 5, -f / 2 + (i % 2) * 0.02, f / 2 - ((i + 1) % 2) * 0.03, liso(i % 2 ? '#b9b4a6' : '#c3bdae', 1.3)); } } },
  tijolos: { l: 1.1, f: 0.6, a: 0.75, corpo: 'baixo', desenhar({ m }, l, f, a) { m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, acabamento('tijolo', '#ffffff')); m.caixa(-l / 2 + 0.1, l / 2 - 0.45, a, a + 0.19, -f / 2 + 0.05, f / 2 - 0.1, acabamento('tijolo', '#ffffff')); } },
  cavalete: { l: 1.8, f: 0.6, a: 0.8, corpo: 'baixo', desenhar({ m }, l, f, a) { m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, PINUS); for (const x of [-l / 2 + 0.25, l / 2 - 0.25]) for (const s of [-1, 1]) m.tubo([x, 0, s * f * 0.45], [x, a - 0.03, s * 0.05], 0.025, PINUS, 4); m.tubo([0.3, a, 0], [0.3, a + 0.28, 0], 0.12, liso('#d8d4c8', 0.7), 10, 0.14); } },
  portaDoElevador: {
    l: 1.3, f: 0.06, a: 2.35, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      for (const [x0, x1] of [[-l / 2, -l / 2 + 0.16], [l / 2 - 0.16, l / 2]] as const) m.caixa(x0, x1, 0, a, -f / 2, f / 2, INOX);
      m.caixa(-l / 2 + 0.16, l / 2 - 0.16, a - 0.25, a, -f / 2, f / 2, INOX);
      m.caixa(-l / 2 + 0.16, -0.003, 0, a - 0.25, -f / 2, 0, liso('#9ba0a2', 0.3, true), 'f');
      m.caixa(0.003, l / 2 - 0.16, 0, a - 0.25, -f / 2, 0, liso('#9ba0a2', 0.3, true), 'f');
      m.placa(-0.1, 0.1, a - 0.17, a - 0.08, f / 2 + 0.002, liso('#c33a1e', 0.4));
      m.caixa(l / 2 + 0.08, l / 2 + 0.16, 1, 1.18, -f / 2, 0, INOX);
    },
  },
  portaFechada: { l: 0.9, f: 0.06, a: 2.12, corpo: 'nada', desenhar({ m }, l, f, a, tinta) { const t = tinta ?? CASTANHO; for (const x of [-l / 2, l / 2 - 0.06]) m.caixa(x, x + 0.06, 0, a, -f / 2, f / 2, t); m.caixa(-l / 2 + 0.06, l / 2 - 0.06, a - 0.06, a, -f / 2, f / 2, t); m.placa(-l / 2 + 0.06, l / 2 - 0.06, 0, a - 0.06, 0, t, { girar: true }); m.tubo([l / 2 - 0.14, 1.02, 0], [l / 2 - 0.14, 1.02, 0.05], 0.012, INOX, 6, 0.025, true); m.caixa(-0.06, 0.06, 1.55, 1.64, 0, 0.008, liso('#c9a648', 0.35, true)); m.piso(-l / 2 + 0.1, l / 2 - 0.1, 0.012, f / 2 + 0.05, 0.5, liso('#5a4636', 1.5)); } },
  correioDoPredio: { l: 0.95, f: 0.14, a: 0.7, y: 1.05, corpo: 'nada', desenhar({ m }, l, f, a) { m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2 - 0.01, liso('#8f8b80', 0.6)); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const [x, y] = [-l / 2 + 0.03 + i * (l / 4), 0.03 + k * (a / 4)]; m.caixa(x, x + l / 4 - 0.04, y, y + a / 4 - 0.04, f / 2 - 0.01, f / 2, liso('#b9b5a8', 0.5), 'fedcb'); } } },
  mesaDeEscritorio: { l: 1.4, f: 0.68, a: 0.75, corpo: 'baixo', desenhar({ m }, l, f, a, tinta) { const t = tinta ?? PINUS; m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, t); for (const x of [-l / 2, l / 2 - 0.03]) m.caixa(x, x + 0.03, 0, a - 0.03, -f / 2, f / 2, t); m.caixa(-l / 2 + 0.03, l / 2 - 0.03, 0.3, a - 0.03, -f / 2 + 0.05, -f / 2 + 0.07, t); m.caixa(-0.27, 0.27, a + 0.12, a + 0.45, -0.16, -0.13, PRETO); m.placa(-0.25, 0.25, a + 0.14, a + 0.43, -0.129, liso('#24425a', 0.2)); m.caixa(-0.03, 0.03, a, a + 0.14, -0.18, -0.15, PRETO); m.caixa(-0.22, 0.2, a, a + 0.02, 0.05, 0.2, liso('#3a3c3f', 0.8)); m.caixa(l / 2 - 0.36, l / 2 - 0.14, a, a + 0.04, -0.1, 0.2, BRANCO); } },
  arquivo: { l: 0.47, f: 0.6, a: 1.32, corpo: 'alto', desenhar({ m }, l, f, a) { m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, CINZA); for (let k = 0; k < 4; k++) { m.caixa(-l / 2 + 0.02, l / 2 - 0.02, 0.03 + k * (a / 4), (k + 1) * (a / 4) - 0.01, f / 2, f / 2 + 0.01, CINZA, 'fedcb'); m.caixa(-0.07, 0.07, 0.2 + k * (a / 4), 0.22 + k * (a / 4), f / 2 + 0.01, f / 2 + 0.03, INOX); } } },
  espera: { l: 1.7, f: 0.55, a: 0.85, corpo: 'baixo', desenhar({ m }, l, f, _a, tinta) { const n = 3; const t = tinta ?? liso('#37546e', 0.8); m.caixa(-l / 2 + 0.1, l / 2 - 0.1, 0.34, 0.38, -0.03, 0.03, INOX); for (const x of [-l / 2 + 0.3, l / 2 - 0.3]) m.caixa(x - 0.02, x + 0.02, 0, 0.36, -f / 2 + 0.05, f / 2 - 0.05, INOX); for (let i = 0; i < n; i++) { const x = -l / 2 + (l * (i + 0.5)) / n; m.caixa(x - 0.24, x + 0.24, 0.4, 0.44, -f / 2 + 0.06, f / 2, t); m.caixa(x - 0.24, x + 0.24, 0.5, 0.84, -f / 2, -f / 2 + 0.05, t); } } },
  cama: { l: 1.38, f: 1.95, a: 0.5, corpo: 'baixo', desenhar: MOVEIS.camaCasal!.desenhar },
  vassoura: { l: 0.3, f: 0.1, a: 1.4, corpo: 'nada', desenhar({ m }, l, _f, a) { m.tubo([0, 0.12, 0.02], [0.04, a, -0.03], 0.012, CASTANHO, 5); m.caixa(-l / 2, l / 2, 0, 0.12, -0.02, 0.05, liso('#b58b3e', 1.4)); } },
};

for (const [nome, ficha] of Object.entries(MAIS)) {
  if (MOVEIS[nome]) throw new Error(`móvel com nome repetido: ${nome}`);
  MOVEIS[nome] = ficha;
}
export { MOVEIS };
