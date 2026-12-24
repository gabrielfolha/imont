import { type Acabamento, acabamento } from '../cenario/camadas';
import type { Malha, P3 } from '../cenario/malha';

/** Com que se desenha um móvel: `v` guarda o que é de vidro, `tinta` acha um acabamento da planta. */
export interface Lapis {
  m: Malha;
  v: Malha;
  tinta(nome: string): Acabamento;
}

/** `l` é a largura, `f` a fundura e `a` a altura. Desenha-se de frente: x para a direita, z = -f/2 na parede e +f/2 para quem olha. */
type Desenho = (p: Lapis, l: number, f: number, a: number, tinta: Acabamento | null) => void;

interface FichaMovel {
  l: number;
  f: number;
  a: number;
  y?: number;
  /** `alto` tapa a câmera; por cima do `baixo` ela passa; `nada` não segura ninguém. */
  corpo: 'alto' | 'baixo' | 'nada';
  desenhar: Desenho;
}

const liso = (cor: string, aspereza = 0.7, metal = false): Acabamento => acabamento('liso', cor, { aspereza, metal });
const madeira = (cor: string): Acabamento => acabamento('madeira', cor, { aspereza: 0.7 });
const [BRANCO, PRETO, GRANITO, INOX, LOUCA] = [liso('#ecebe6', 0.6), liso('#17181a', 0.5), liso('#26272a', 0.25), liso('#b3b6b8', 0.35, true), liso('#f4f4f1', 0.25)];
const [NOGUEIRA, CARVALHO, RECUO] = [madeira('#724730'), madeira('#b98a58'), liso('#2b2623', 1)];
/** Quem é de metal e tão liso assim reflete o cômodo (`claridade.ts`). */
const ESPELHO = liso('#e3eaea', 0.06, true);
/** A pedra da bancada por dentro da cuba, um pouco mais clara para se ver o fundo. */
const CAVADO = liso('#323337', 0.25);
const TECIDO = liso('#8b8d90', 1.4);
const [LINHO, LINHO_SOMBRA] = [liso('#d3ccbf', 1.5), liso('#a79f92', 1.5)];

/** Almofada, assento, colchão: caixa de quinas redondas, que `tomba` para trás tantos metros por metro de altura. */
function macio(m: Malha, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, a: Acabamento, r = 0.045, tomba = 0): void {
  const [meio, meia] = [[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]] as const;
  // cada quina são três pontos, um em cada face que se encontra ali
  const ponto = (s: readonly number[], face: number): P3 => {
    const p = [0, 1, 2].map((e) => meio[e]! + s[e]! * (meia[e]! - (e === face ? 0 : r))) as [number, number, number];
    return [p[0], p[1], p[2] - (p[1] - y0) * tomba];
  };
  const normal = (s: readonly number[], face: number): P3 => [face === 0 ? s[0]! : 0, face === 1 ? s[1]! : 0, face === 2 ? s[2]! : 0];
  /** Os cantos são os três sinais e a face de cada ponto, em volta; `fora` diz para onde a peça olha. */
  const peca = (cantos: readonly (readonly [readonly number[], number])[], fora: readonly number[]) => {
    const p = cantos.map(([s, f]) => ponto(s, f));
    const [u, v] = [1, 2].map((k) => p[k]!.map((c, e) => c - p[0]![e]!)) as [number[], number[]];
    const giro = (u[1]! * v[2]! - u[2]! * v[1]!) * fora[0]! + (u[2]! * v[0]! - u[0]! * v[2]!) * fora[1]! + (u[0]! * v[1]! - u[1]! * v[0]!) * fora[2]!;
    const [q, c] = giro > 0 ? [p, [...cantos]] : [p.reverse(), [...cantos].reverse()];
    m.face(q, a, { normais: c.map(([s, f]) => normal(s, f)) });
  };
  const com = (e: number, i: number, f: number, j: number, k: number) => {
    const s = [k, k, k];
    [s[e], s[f]] = [i, j];
    return s;
  };
  const S = [-1, 1] as const;
  for (let e = 0; e < 3; e++) {
    const f = (e + 1) % 3;
    for (const i of S) {
      const so = com(e, i, f, 0, 0);
      peca(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([j, k]) => [com(e, i, f, j, k), e] as const), so);
      // as arestas entre esta face e a seguinte
      for (const j of S) peca([[com(e, i, f, j, -1), e], [com(e, i, f, j, 1), e], [com(e, i, f, j, 1), f], [com(e, i, f, j, -1), f]], com(e, i, f, j, 0));
    }
  }
  for (const i of S) for (const j of S) for (const k of S) peca([[[i, j, k], 0], [[i, j, k], 1], [[i, j, k], 2]], [i, j, k]);
}

/** Uma volta oval, deitada na altura `y`. */
const oval = (y: number, z: number, rx: number, rz: number, n = 30): P3[] =>
  Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [rx * Math.cos(t), y, z + rz * Math.sin(t)]; });

/** Uma volta retangular de cantos redondos, de `raio`, no mesmo sentido da oval. Com raio zero os pontos do canto se juntam nele. */
const quadra = (y: number, x0: number, x1: number, z0: number, z1: number, raio: number, n = 4): P3[] =>
  ([[x1 - raio, z1 - raio], [x0 + raio, z1 - raio], [x0 + raio, z0 + raio], [x1 - raio, z0 + raio]] as const).flatMap(([x, z], canto) =>
    Array.from({ length: n + 1 }, (_, i): P3 => { const t = (canto + i / n) * (Math.PI / 2); return [x + raio * Math.cos(t), y, z + raio * Math.sin(t)]; }));

/** Louça: a pele que passa por estas voltas, da primeira à última. Subindo por fora e descendo por dentro, a luz a vê redonda. */
function louca(m: Malha, voltas: readonly (readonly P3[])[], a: Acabamento, plana = false): void {
  const n = voltas[0]!.length;
  const menos = (p: P3, q: P3): P3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const normal = (k: number, i: number): P3 => {
    const v = voltas[k]!;
    const [u, w] = [menos(voltas[Math.min(k + 1, voltas.length - 1)]![i]!, voltas[Math.max(k - 1, 0)]![i]!), menos(v[(i + 1) % n]!, v[(i + n - 1) % n]!)];
    const c: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const t = Math.hypot(...c) || 1;
    return [c[0] / t, c[1] / t, c[2] / t];
  };
  const luz = plana ? null : voltas.map((v, k) => v.map((_, i) => normal(k, i)));
  for (let k = 0; k + 1 < voltas.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const quatro = [[k, i], [k + 1, i], [k + 1, j], [k, j]] as const;
    m.face(quatro.map(([a0, b0]) => voltas[a0]![b0]!), a, luz ? { normais: quatro.map(([a0, b0]) => luz[a0]![b0]!) } : {});
  }
}

/** Portas de armário: um painel por folha, com um dedo de sombra entre elas. */
function portas({ m }: Lapis, x0: number, x1: number, y0: number, y1: number, z: number, n: number, a: Acabamento, puxador = PRETO): void {
  const l = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [x0 + l * i + 0.004, x0 + l * (i + 1) - 0.004];
    m.caixa(a0, a1, y0 + 0.004, y1 - 0.03, z, z + 0.018, a, 'fedcb');
    m.placa(a0, a1, y1 - 0.03, y1 - 0.004, z + 0.004, puxador);
  }
}

const perna = (m: Malha, x: number, z: number, a: number, e: Acabamento, r = 0.02): void => m.caixa(x - r, x + r, 0, a, z - r, z + r, e, 'fted');

/** Quatro pés nos cantos. */
const pernas = (m: Malha, l: number, f: number, a: number, e: Acabamento, r = 0.02): void => {
  for (const x of [-l / 2 + r + 0.02, l / 2 - r - 0.02]) for (const z of [-f / 2 + r + 0.02, f / 2 - r - 0.02]) perna(m, x, z, a, e, r);
};

function cadeira(m: Malha, x: number, z: number, vira: 1 | -1, e: Acabamento, assento = TECIDO): void {
  m.em({ x, z, dx: vira, dz: 0 }, () => {
    pernas(m, 0.44, 0.44, 0.44, e, 0.016);
    m.caixa(-0.21, 0.21, 0.44, 0.49, -0.21, 0.21, assento);
    m.caixa(-0.2, 0.2, 0.62, 0.9, -0.22, -0.19, assento);
    for (const s of [-0.18, 0.18]) m.caixa(s - 0.014, s + 0.014, 0.49, 0.9, -0.235, -0.215, e, 'fted');
  });
}

function cama(p: Lapis, l: number, f: number, a: number, tinta: Acabamento | null): void {
  const { m } = p;
  const colcha = tinta ?? liso('#5c7186', 1.4);
  m.caixa(-l / 2, l / 2, 0.06, 0.3, -f / 2 + 0.06, f / 2, NOGUEIRA);
  macio(m, -l / 2 + 0.02, l / 2 - 0.02, 0.3, a - 0.03, -f / 2 + 0.07, f / 2 - 0.02, LOUCA, 0.05);
  macio(m, -l / 2 - 0.015, l / 2 + 0.015, 0.2, a, -f / 2 + 0.68, f / 2 + 0.015, colcha, 0.05);
  macio(m, -l / 2 - 0.02, l / 2 + 0.02, 0.27, a + 0.02, -f / 2 + 0.62, -f / 2 + 0.92, LOUCA, 0.04);
  m.caixa(-l / 2 - 0.03, l / 2 + 0.03, 0, 1.1, -f / 2, -f / 2 + 0.06, NOGUEIRA);
  const n = l > 1.2 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (l - 0.1);
    macio(m, x - 0.33, x + 0.33, a - 0.04, a + 0.1, -f / 2 + 0.09, -f / 2 + 0.52, liso('#f3f1ea', 1.4), 0.06);
  }
}

/** Torneira de bica alta. */
const torneira = (m: Malha, x: number, y: number, z: number): void => {
  m.tubo([x, y, z], [x, y + 0.012, z], 0.024, INOX, 12, 0.022, true);
  m.tubo([x, y, z], [x, y + 0.2, z], 0.012, INOX, 10, 0.012, true);
  m.tubo([x, y + 0.19, z], [x, y + 0.165, z + 0.14], 0.01, INOX, 10, 0.01, true);
};

/** Uma roda em pé, de frente: pneu, mangueira enrolada. */
function aro(m: Malha, x: number, y: number, z: number, r: number, fio: number, a: Acabamento, lados = 14): void {
  const em = (i: number): P3 => [x + Math.cos((i / lados) * Math.PI * 2) * r, y + Math.sin((i / lados) * Math.PI * 2) * r, z];
  for (let i = 0; i < lados; i++) m.tubo(em(i), em(i + 1), fio, a, 5);
}

/** Tudo que se pode pôr dentro de casa. Um móvel novo é uma linha aqui. */
export const MOVEIS: Record<string, FichaMovel> = {
  painelTv: {
    l: 2, f: 0.42, a: 1.8, corpo: 'alto',
    desenhar({ m }, l, f, a) {
      const t = -f / 2;
      m.caixa(-l / 2, l / 2, 0.42, a, t, t + 0.05, NOGUEIRA);
      m.caixa(-l / 2, l / 2, 0.06, 0.44, t, f / 2, NOGUEIRA);
      m.placa(-l / 2 + 0.03, l / 2 - 0.03, 0.3, 0.41, f / 2 + 0.002, RECUO);
      m.caixa(-l / 2, l / 2, 0.29, 0.31, f / 2 - 0.03, f / 2 + 0.01, INOX, 'fcb');
      // o ripado da porta de baixo
      for (let x = -l / 2 + 0.05; x < l * 0.2; x += 0.045) m.caixa(x, x + 0.025, 0.09, 0.28, f / 2, f / 2 + 0.012, NOGUEIRA, 'fed');
      m.caixa(-l / 2 + 0.1, l / 2 - 0.55, 0.78, 1.5, t + 0.05, t + 0.09, PRETO);
      m.placa(-l / 2 + 0.115, l / 2 - 0.565, 0.795, 1.485, t + 0.092, liso('#0c0f13', 0.2));
      m.caixa(l / 2 - 0.45, l / 2 - 0.3, 0.44, a - 0.05, t + 0.05, t + 0.055, INOX, 'f');
      for (const y of [0.8, 1.15, 1.5]) m.caixa(l / 2 - 0.48, l / 2 - 0.02, y, y + 0.025, t + 0.05, t + 0.28, INOX);
      m.caixa(l / 2 - 0.4, l / 2 - 0.36, 0.825, 1.03, t + 0.1, t + 0.24, liso('#a33a2c'), 'fedc');
      m.caixa(l / 2 - 0.35, l / 2 - 0.3, 0.825, 1.0, t + 0.1, t + 0.24, liso('#d8c48a'), 'fedc');
      m.caixa(l / 2 - 0.29, l / 2 - 0.25, 0.825, 1.05, t + 0.1, t + 0.24, liso('#2f5d62'), 'fedc');
    },
  },
  sofa: {
    l: 2.1, f: 0.92, a: 0.82, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? LINHO;
      const [t0, frente, braco] = [-f / 2, f / 2, 0.17];
      // a estrutura, mais escura, aparece só nas frestas
      m.caixa(-l / 2 + 0.05, l / 2 - 0.05, 0.09, 0.28, t0 + 0.05, frente - 0.06, LINHO_SOMBRA);
      m.caixa(-l / 2 + 0.05, l / 2 - 0.05, 0.28, 0.6, t0 + 0.05, t0 + 0.2, LINHO_SOMBRA, 'fc');
      macio(m, -l / 2 + 0.02, l / 2 - 0.02, 0.1, a - 0.12, t0, t0 + 0.16, t, 0.05);
      // de um lugar só é poltrona, sem almofada solta
      const so = l < 1.2;
      const c = (l - braco * 2) / (so ? 1 : 2);
      for (const s of [-1, 1]) {
        const x = (s * (l - braco)) / 2;
        macio(m, x - braco / 2, x + braco / 2, 0.09, 0.6, t0 + 0.02, frente - 0.01, t, 0.055);
        for (const z of [t0 + 0.1, frente - 0.12]) m.caixa(s * (l / 2 - 0.12) - 0.02, s * (l / 2 - 0.12) + 0.02, 0, 0.1, z - 0.02, z + 0.02, NOGUEIRA, 'fted');
        if (so && s > 0) continue;
        const y = so ? 0 : (s * c) / 2;
        macio(m, y - c / 2 + 0.007, y + c / 2 - 0.007, 0.27, 0.45, t0 + 0.18, frente, t, 0.05);
        macio(m, y - c / 2 + 0.012, y + c / 2 - 0.012, 0.455, a + 0.05, t0 + 0.2, t0 + 0.38, t, 0.07, 0.22);
      }
      if (so) return;
      macio(m, -l / 2 + 0.2, -l / 2 + 0.6, 0.46, 0.84, t0 + 0.4, t0 + 0.53, liso('#c08a45', 1.5), 0.055, 0.3);
      macio(m, l / 2 - 0.58, l / 2 - 0.2, 0.46, 0.82, t0 + 0.4, t0 + 0.52, liso('#5f7d80', 1.5), 0.055, 0.3);
    },
  },
  mesinha: {
    l: 0.9, f: 0.5, a: 0.38, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, a - 0.04, a, -f / 2, f / 2, CARVALHO);
      pernas(m, l, f, a - 0.04, PRETO, 0.012);
      m.caixa(-0.3, -0.08, a, a + 0.03, -0.12, 0.05, liso('#31485c'));
      m.caixa(0.12, 0.27, a, a + 0.015, 0, 0.05, PRETO);
    },
  },
  tapete: {
    l: 2, f: 1.4, a: 0.012, corpo: 'nada',
    desenhar({ m }, l, f, a, tinta) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, tinta ?? liso('#b7ab98', 1.6), 'ftedc');
    },
  },
  quadro: {
    l: 0.7, f: 0.03, a: 0.5, y: 1.35, corpo: 'nada',
    desenhar({ m }, l, f, a, tinta) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, PRETO, 'fedcb');
      m.placa(-l / 2 + 0.03, l / 2 - 0.03, 0.03, a - 0.03, f / 2 + 0.001, liso('#e9e2d2'));
      m.placa(-l * 0.28, l * 0.05, a * 0.18, a * 0.6, f / 2 + 0.002, tinta ?? liso('#c4703f'));
      m.placa(-l * 0.02, l * 0.3, a * 0.3, a * 0.8, f / 2 + 0.003, liso('#3f6b6f'));
    },
  },
  planta: {
    l: 0.4, f: 0.4, a: 1.1, corpo: 'baixo',
    desenhar({ m }, l, _f, a) {
      m.tubo([0, 0, 0], [0, 0.32, 0], l * 0.32, liso('#d9d4c8', 0.9), 8, l * 0.42, false);
      m.tubo([0, 0.3, 0], [0, 0.305, 0], l * 0.4, liso('#3b2a1f', 1.2), 8, l * 0.4, true);
      const folha = liso('#3f6b38', 0.8);
      for (let i = 0; i < 9; i++) {
        const [g, alto] = [i * 2.4, a * (0.62 + ((i * 37) % 10) / 26)];
        const [s, c] = [Math.sin(g), Math.cos(g)];
        const [r, w] = [0.2 + (i % 3) * 0.05, 0.055];
        // folha comprida dos dois lados, dobrada na ponta
        const pe = [s * 0.03, 0.3, c * 0.03] as const;
        const meio = [s * r * 0.7, alto, c * r * 0.7] as const;
        const fim = [s * r * 1.5, alto * 0.86, c * r * 1.5] as const;
        const [lx, lz] = [c * w, -s * w];
        for (const k of [1, -1]) {
          m.face([[pe[0], pe[1], pe[2]], [meio[0] + lx * k, meio[1], meio[2] + lz * k], [meio[0] - lx * k, meio[1], meio[2] - lz * k]], folha);
          m.face([[meio[0] - lx * k, meio[1], meio[2] - lz * k], [meio[0] + lx * k, meio[1], meio[2] + lz * k], [fim[0], fim[1], fim[2]]], folha);
        }
      }
    },
  },
  cortina: {
    l: 2, f: 0.1, a: 2.3, corpo: 'nada',
    desenhar({ m }, l, _f, a, tinta) {
      const t = tinta ?? liso('#d8d3c6', 1.5);
      m.tubo([-l / 2 - 0.08, a, 0], [l / 2 + 0.08, a, 0], 0.012, INOX, 5);
      // recolhida nos dois lados, em gomos
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const x = s * (l / 2 - 0.02 - i * 0.06);
          m.caixa(x - 0.028, x + 0.028, 0.04, a - 0.01, i % 2 ? -0.035 : -0.01, i % 2 ? 0.01 : 0.035, t, 'fted');
        }
      }
    },
  },
  painel: {
    l: 1, f: 0.012, a: 1, corpo: 'nada',
    desenhar({ m }, l, f, a, tinta) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, tinta ?? BRANCO, 'fedc');
    },
  },
  azulejoDecorado: {
    l: 1.6, f: 0.012, a: 0.6, y: 0.92, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      const [n, k] = [Math.round(l / 0.15), Math.round(a / 0.15)];
      const [dx, dy] = [l / n, a / k];
      m.placa(-l / 2, l / 2, 0, a, f / 2 - 0.004, liso('#b9bbbd', 0.6));
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < k; j++) {
          const [x, y, s] = [-l / 2 + (i + 0.5) * dx, (j + 0.5) * dy, (i * 7 + j * 13) % 5];
          m.placa(x - dx / 2 + 0.003, x + dx / 2 - 0.003, y - dy / 2 + 0.003, y + dy / 2 - 0.003, f / 2, LOUCA);
          if (s === 0) continue;
          const r = [0, 0.045, 0.032, 0.05, 0.038][s]!;
          const cinza = liso(['#c5c8ca', '#a9adb1', '#d3d5d6', '#8f959a', '#b7bbbe'][s]!, 0.5);
          if (s % 2) m.face([[x - r, y, f / 2 + 0.001], [x, y - r, f / 2 + 0.001], [x + r, y, f / 2 + 0.001], [x, y + r, f / 2 + 0.001]], cinza);
          else m.placa(x - r, x + r, y - r, y + r, f / 2 + 0.001, cinza);
        }
      }
    },
  },
  balcao: {
    l: 1.6, f: 0.6, a: 0.9, corpo: 'baixo',
    desenhar(p, l, f, a, tinta) {
      const { m } = p;
      const t = tinta ?? BRANCO;
      m.caixa(-l / 2, l / 2, 0.1, a - 0.04, -f / 2, f / 2 - 0.03, t, 'ed');
      m.placa(-l / 2, l / 2, 0, 0.1, f / 2 - 0.08, PRETO);
      m.placa(-l / 2, l / 2, 0.1, a - 0.04, f / 2 - 0.03, RECUO);
      portas(p, -l / 2, l / 2, 0.1, a - 0.05, f / 2 - 0.028, Math.max(1, Math.round(l / 0.42)), t);
      m.caixa(-l / 2, l / 2, a - 0.04, a, -f / 2, f / 2 + 0.01, GRANITO, 'fedcb');
      m.caixa(-l / 2, l / 2, a, a + 0.08, -f / 2, -f / 2 + 0.02, GRANITO, 'fedc');
    },
  },
  gaveteiro: {
    l: 0.45, f: 0.6, a: 0.9, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? BRANCO;
      m.caixa(-l / 2, l / 2, 0.1, a - 0.04, -f / 2, f / 2 - 0.03, t, 'fed');
      m.placa(-l / 2, l / 2, 0, 0.1, f / 2 - 0.08, PRETO);
      for (let i = 0; i < 4; i++) {
        m.caixa(-l / 2 + 0.004, l / 2 - 0.004, 0.11 + i * 0.185, 0.25 + i * 0.185, f / 2 - 0.03, f / 2 - 0.01, t, 'fedcb');
        m.placa(-l / 2 + 0.004, l / 2 - 0.004, 0.25 + i * 0.185, 0.29 + i * 0.185, f / 2 - 0.026, PRETO);
      }
      m.caixa(-l / 2, l / 2, a - 0.04, a, -f / 2, f / 2 + 0.01, GRANITO, 'fedcb');
      m.caixa(-l / 2, l / 2, a, a + 0.08, -f / 2, -f / 2 + 0.02, GRANITO, 'fedc');
    },
  },
  aereo: {
    l: 1.6, f: 0.34, a: 0.72, y: 1.55, corpo: 'alto',
    desenhar(p, l, f, a, tinta) {
      p.m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2 - 0.02, tinta ?? BRANCO, 'fedcb');
      portas(p, -l / 2, l / 2, 0.02, a, f / 2 - 0.02, Math.max(1, Math.round(l / 0.45)), tinta ?? BRANCO);
      p.m.placa(-l / 2, l / 2, 0, 0.022, f / 2 - 0.016, PRETO);
    },
  },
  aereoComNicho: {
    l: 0.8, f: 0.34, a: 1.03, y: 1.28, corpo: 'alto',
    desenhar(p, l, f, a, tinta) {
      const { m } = p;
      m.caixa(-l / 2, l / 2, 0.4, a, -f / 2, f / 2 - 0.02, tinta ?? BRANCO, 'fedcb');
      portas(p, -l / 2, l / 2, 0.42, a, f / 2 - 0.02, 1, tinta ?? BRANCO);
      m.placa(-l / 2, l / 2, 0.4, 0.422, f / 2 - 0.016, PRETO);
      // a prateleira aberta de baixo
      m.caixa(-l / 2, l / 2, 0, 0.02, -f / 2, f / 2, BRANCO, 'fedcb');
      for (const s of [-1, 1]) m.caixa(s < 0 ? -l / 2 : l / 2 - 0.018, s < 0 ? -l / 2 + 0.018 : l / 2, 0.02, 0.4, -f / 2, f / 2 - 0.02, BRANCO, 'fed');
      m.placa(-l / 2, l / 2, 0.02, 0.4, -f / 2 + 0.002, BRANCO);
      m.caixa(-0.26, 0.2, 0.02, 0.27, -f / 2 + 0.03, f / 2 - 0.07, liso('#2a2c2f', 0.4));
      m.placa(-0.23, 0.08, 0.05, 0.24, f / 2 - 0.068, liso('#0c0f13', 0.15));
    },
  },
  arCondicionado: {
    l: 0.8, f: 0.2, a: 0.28, y: 2.18, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0.03, a, -f / 2, f / 2, LOUCA);
      m.caixa(-l / 2 + 0.03, l / 2 - 0.03, 0, 0.03, -f / 2, f / 2 - 0.04, liso('#cfd2d3', 0.5), 'fedb');
      m.placa(-l / 2 + 0.04, l / 2 - 0.04, 0.045, 0.06, f / 2 + 0.002, RECUO);
      m.placa(l / 2 - 0.12, l / 2 - 0.09, 0.09, 0.1, f / 2 + 0.002, liso('#58c06a'));
    },
  },
  toalheiro: {
    l: 0.6, f: 0.08, a: 0.7, y: 0.75, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.tubo([-l / 2, a, 0], [l / 2, a, 0], 0.01, INOX, 6);
      for (const s of [-1, 1]) m.tubo([(s * l) / 2, a, -f / 2], [(s * l) / 2, a, 0.005], 0.012, INOX, 6);
      m.caixa(-0.22, 0.16, 0.12, a + 0.012, -0.016, 0.02, liso('#8fa9ad', 1.6));
    },
  },
  cooktop: {
    l: 0.7, f: 0.48, a: 0.03, y: 0.9, corpo: 'nada',
    desenhar({ m }, l, f) {
      m.caixa(-l / 2, l / 2, 0, 0.012, -f / 2, f / 2, liso('#0d0e10', 0.2), 'ftedc');
      for (const [x, z] of [[-0.2, -0.1], [0.2, -0.1], [-0.2, 0.12], [0.2, 0.12], [0, 0.01]] as const) {
        m.tubo([x, 0.012, z], [x, 0.028, z], 0.045, PRETO, 7, 0.045, true);
        m.caixa(x - 0.1, x + 0.1, 0.032, 0.04, z - 0.006, z + 0.006, PRETO, 'ftc');
        m.caixa(x - 0.006, x + 0.006, 0.032, 0.04, z - 0.1, z + 0.1, PRETO, 'edc');
      }
    },
  },
  coifa: {
    l: 0.7, f: 0.45, a: 0.12, y: 1.43, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, INOX);
      m.placa(-l / 2 + 0.06, l / 2 - 0.06, 0.02, 0.05, f / 2 + 0.001, PRETO);
    },
  },
  cuba: {
    l: 0.6, f: 0.4, a: 0.02, y: 0.9, corpo: 'nada',
    desenhar({ m }, l, f) {
      m.caixa(-l / 2, l / 2, 0, 0.004, -f / 2, f / 2, INOX, 'ftedc');
      m.piso(-l / 2 + 0.03, l / 2 - 0.03, 0.006, -f / 2 + 0.05, f / 2 - 0.03, liso('#6d7072', 0.4, true));
      torneira(m, 0, 0.004, -f / 2 + 0.02);
    },
  },
  geladeira: {
    l: 0.7, f: 0.7, a: 1.8, corpo: 'alto',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0.03, a, -f / 2, f / 2 - 0.05, INOX);
      m.caixa(-l / 2, l / 2, 0.03, 1.18, f / 2 - 0.045, f / 2, INOX);
      m.caixa(-l / 2, l / 2, 1.2, a, f / 2 - 0.045, f / 2, INOX);
      m.caixa(-l / 2 + 0.05, -l / 2 + 0.075, 0.6, 1.12, f / 2 + 0.02, f / 2 + 0.04, PRETO);
      m.caixa(-l / 2 + 0.05, -l / 2 + 0.075, 1.26, 1.6, f / 2 + 0.02, f / 2 + 0.04, PRETO);
      m.placa(0.1, 0.18, 1.0, 1.08, f / 2 + 0.002, liso('#c9402f'));
      m.placa(0.05, 0.13, 0.86, 0.93, f / 2 + 0.002, liso('#e4c14a'));
    },
  },
  mesaJantar: {
    l: 1.4, f: 0.8, a: 0.76, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      m.caixa(-l / 2, l / 2, a - 0.035, a, -f / 2, f / 2, tinta ?? CARVALHO);
      pernas(m, l - 0.1, f - 0.1, a - 0.035, PRETO, 0.025);
      for (const x of [-l / 4, l / 4]) {
        cadeira(m, x, f / 2 - 0.02, -1, PRETO);
        cadeira(m, x, -f / 2 + 0.02, 1, PRETO);
      }
      m.tubo([0, a, 0], [0, a + 0.05, 0], 0.09, LOUCA, 18, 0.15);
      for (const [x, z, c] of [[-0.05, 0, '#d9862b'], [0.05, 0.02, '#c23b2a'], [0, -0.05, '#d8b13a']] as const) m.caixa(x - 0.035, x + 0.035, a + 0.03, a + 0.09, z - 0.035, z + 0.035, liso(c));
    },
  },
  churrasqueira: {
    l: 0.9, f: 0.06, a: 1.9, corpo: 'nada',
    desenhar({ m }, l, f) {
      // embutida: o que se vê é a moldura de granito, a boca escura e a grade de ventilação
      const [x, z] = [l / 2 - 0.06, f / 2];
      m.caixa(-x, x, 1.0, 1.72, -z, z, GRANITO, 'fedcb');
      m.placa(-x + 0.07, x - 0.07, 1.08, 1.65, z + 0.002, liso('#0b0b0c', 1.2));
      m.caixa(-x + 0.07, x - 0.07, 1.3, 1.315, z, z + 0.02, INOX, 'fcb');
      m.caixa(-x, x, 0.28, 0.66, -z, z - 0.02, liso('#d5cfc0', 0.9), 'fedcb');
      for (let i = 0; i < 5; i++) m.placa(-x + 0.05, x - 0.05, 0.325 + i * 0.065, 0.35 + i * 0.065, z - 0.018, RECUO);
    },
  },
  tanque: {
    l: 0.52, f: 0.5, a: 0.86, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      m.tubo([0, 0, -0.05], [0, a - 0.3, -0.05], 0.1, LOUCA, 16, 0.12);
      m.caixa(-l / 2 + 0.05, l / 2 - 0.05, a - 0.34, a - 0.14, -f / 2, f / 2 - 0.06, LOUCA);
      m.caixa(-l / 2, l / 2, a - 0.14, a, -f / 2, f / 2, LOUCA);
      m.piso(-l / 2 + 0.05, l / 2 - 0.05, a + 0.002, -f / 2 + 0.08, f / 2 - 0.05, liso('#b9bbb8', 0.4));
      m.tubo([0, a + 0.22, -f / 2], [0, a + 0.2, -f / 2 + 0.14], 0.013, INOX, 5);
    },
  },
  lavadora: {
    l: 0.6, f: 0.6, a: 0.88, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0.03, a, -f / 2, f / 2, BRANCO, 'ftedc');
      m.placa(-l / 2 + 0.03, l / 2 - 0.03, a - 0.13, a - 0.03, f / 2 + 0.002, liso('#c9ccce', 0.5));
      m.tubo([0, 0.42, f / 2 - 0.01], [0, 0.42, f / 2 + 0.02], 0.2, INOX, 14, 0.19, true);
      m.tubo([0, 0.42, f / 2], [0, 0.42, f / 2 + 0.024], 0.15, liso('#1b2024', 0.15), 14, 0.15, true);
    },
  },
  vasoSanitario: {
    l: 0.38, f: 0.66, a: 0.78, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      // a caixa com a tampa dela, a bacia sobre o pé, e o assento com a tampa fechada
      const [z, q] = [-f / 2, 0.065];
      macio(m, -l / 2 + 0.02, l / 2 - 0.02, 0.36, a - 0.03, z, z + 0.18, LOUCA, 0.03);
      macio(m, -l / 2 + 0.01, l / 2 - 0.01, a - 0.035, a, z, z + 0.19, LOUCA, 0.012);
      macio(m, -0.11, 0.11, 0.12, 0.4, z + 0.04, z + 0.26, LOUCA, 0.03);
      louca(m, [oval(0, -0.01, 0.115, 0.2), oval(0.05, -0.01, 0.106, 0.19), oval(0.15, 0.01, 0.104, 0.182), oval(0.24, 0.04, 0.135, 0.21), oval(0.32, 0.06, 0.168, 0.243), oval(0.375, q, 0.178, 0.254), oval(0.39, q, 0.176, 0.252)], LOUCA);
      louca(m, [oval(0.392, q, 0.17, 0.246), oval(0.396, q, 0.184, 0.26), oval(0.416, q, 0.186, 0.262), oval(0.428, q, 0.176, 0.25), oval(0.434, q, 0.12, 0.17), oval(0.436, q, 0.001, 0.001)], LOUCA);
      m.tubo([0, a, z + 0.095], [0, a + 0.008, z + 0.095], 0.026, INOX, 16, 0.024, true);
    },
  },
  bancada: {
    l: 1.1, f: 0.48, a: 0.86, corpo: 'baixo',
    desenhar(p, l, f, a) {
      const { m } = p;
      m.caixa(-l / 2, l / 2, 0.14, a - 0.16, -f / 2, f / 2 - 0.03, CARVALHO, 'edb');
      m.placa(-l / 2, l / 2, 0.14, a - 0.16, f / 2 - 0.03, RECUO);
      portas(p, -l / 2, l / 2, 0.14, a - 0.15, f / 2 - 0.028, 2, CARVALHO, NOGUEIRA);
      m.caixa(-l / 2, l / 2, a - 0.16, a, -f / 2, f / 2, GRANITO, 'fedb');
      m.caixa(-l / 2, l / 2, a, a + 0.1, -f / 2, -f / 2 + 0.02, GRANITO, 'fedc');
      // a cuba é cavada na própria pedra, com as paredes caindo para o ralo
      const [x, z0, z1] = [Math.min(0.26, l / 2 - 0.05), -f / 2 + 0.12, f / 2 - 0.06];
      const boca = quadra(a, -x, x, z0, z1, 0.05);
      const fundo = quadra(a - 0.115, -x + 0.05, x - 0.05, z0 + 0.04, z1 - 0.04, 0.05);
      louca(m, [quadra(a, -l / 2, l / 2, -f / 2, f / 2, 0), boca], GRANITO, true);
      louca(m, [boca, quadra(a - 0.008, -x + 0.006, x - 0.006, z0 + 0.006, z1 - 0.006, 0.05), quadra(a - 0.09, -x + 0.03, x - 0.03, z0 + 0.024, z1 - 0.024, 0.05), fundo], CAVADO);
      louca(m, [fundo, fundo.map(([px, , pz]): P3 => [px * 0.05, a - 0.122, (z0 + z1) / 2 + (pz - (z0 + z1) / 2) * 0.05])], CAVADO, true);
      m.tubo([0, a - 0.122, (z0 + z1) / 2], [0, a - 0.117, (z0 + z1) / 2], 0.026, LOUCA, 14, 0.024, true);
      torneira(m, 0, a, -f / 2 + 0.06);
    },
  },
  espelho: {
    l: 1, f: 0.1, a: 0.85, y: 1.15, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, CARVALHO, 'fedcb');
      m.placa(-l / 2 + 0.03, -0.003, 0.03, a - 0.03, f / 2 + 0.002, ESPELHO);
      m.placa(0.003, l / 2 - 0.03, 0.03, a - 0.03, f / 2 + 0.002, ESPELHO);
    },
  },
  box: {
    l: 1.85, f: 0.9, a: 2, corpo: 'nada',
    desenhar({ m, v }, l, f, a) {
      // só a metade de cá é de vidro: por ali se entra no chuveiro
      m.caixa(-l / 2, l / 2, a - 0.04, a, f / 2 - 0.025, f / 2 + 0.025, LOUCA);
      m.caixa(-l / 2, l / 2, 0, 0.03, f / 2 - 0.02, f / 2 + 0.02, LOUCA, 'ftc');
      v.placa(-l / 2, 0.05, 0.03, a - 0.04, f / 2, BRANCO);
      m.caixa(0.04, 0.06, 0.03, a - 0.04, f / 2 - 0.01, f / 2 + 0.01, INOX, 'fted');
      m.tubo([l / 2 - 0.35, 2.12, -f / 2], [l / 2 - 0.35, 2.1, -f / 2 + 0.32], 0.012, LOUCA, 5);
      m.tubo([l / 2 - 0.35, 2.12, -f / 2 + 0.32], [l / 2 - 0.35, 2.02, -f / 2 + 0.32], 0.05, LOUCA, 8, 0.08, true);
    },
  },
  nicho: {
    l: 0.4, f: 0.03, a: 0.3, y: 1.1, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, LOUCA, 'fedcb');
      m.placa(-l / 2 + 0.03, l / 2 - 0.03, 0.03, a - 0.03, f / 2 + 0.001, liso('#a9a59d', 0.5));
      m.caixa(-0.1, -0.04, 0.03, 0.2, f / 2, f / 2 + 0.05, liso('#3b7f8a'), 'fedc');
      m.caixa(0.02, 0.08, 0.03, 0.17, f / 2, f / 2 + 0.05, liso('#d98f3a'), 'fedc');
    },
  },
  camaCasal: { l: 1.6, f: 2.05, a: 0.55, corpo: 'baixo', desenhar: cama },
  camaSolteiro: { l: 0.95, f: 1.98, a: 0.52, corpo: 'baixo', desenhar: cama },
  criado: {
    l: 0.45, f: 0.4, a: 0.5, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0.08, a, -f / 2, f / 2, NOGUEIRA);
      for (const y of [0.12, 0.31]) m.caixa(-l / 2 + 0.02, l / 2 - 0.02, y, y + 0.16, f / 2, f / 2 + 0.014, CARVALHO, 'fedcb');
      m.tubo([0, a, -0.04], [0, a + 0.2, -0.04], 0.015, INOX, 5);
      m.tubo([0, a + 0.18, -0.04], [0, a + 0.36, -0.04], 0.12, liso('#efe3c8', 1.2), 9, 0.08);
      m.caixa(-0.18, -0.06, a, a + 0.03, 0.02, 0.16, liso('#54442f'), 'fedc');
    },
  },
  guardaRoupa: {
    l: 2, f: 0.6, a: 2.3, corpo: 'alto',
    desenhar(p, l, f, a, tinta) {
      const t = tinta ?? CARVALHO;
      p.m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2 - 0.03, t, 'fedc');
      const n = Math.max(2, Math.round(l / 0.55));
      portas(p, -l / 2, l / 2, 0.06, a - 0.02, f / 2 - 0.028, n, t, t);
      for (let i = 0; i < n; i++) p.m.caixa(-l / 2 + (l / n) * i + (i % 2 ? 0.03 : l / n - 0.05), -l / 2 + (l / n) * i + (i % 2 ? 0.05 : l / n - 0.03), 0.9, 1.35, f / 2 - 0.01, f / 2 + 0.015, PRETO, 'fedcb');
    },
  },
  comoda: {
    l: 1, f: 0.45, a: 0.85, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0.06, a, -f / 2, f / 2, CARVALHO);
      for (let i = 0; i < 4; i++) {
        m.caixa(-l / 2 + 0.02, l / 2 - 0.02, 0.09 + i * 0.19, 0.265 + i * 0.19, f / 2, f / 2 + 0.014, BRANCO, 'fedcb');
        m.caixa(-0.06, 0.06, 0.17 + i * 0.19, 0.185 + i * 0.19, f / 2 + 0.014, f / 2 + 0.03, PRETO, 'fcb');
      }
      m.tubo([0.3, a, 0], [0.3, a + 0.22, 0], 0.05, liso('#7e9aa0'), 8, 0.035);
    },
  },
  escrivaninha: {
    l: 1.2, f: 0.55, a: 0.75, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, a - 0.03, a, -f / 2, f / 2, CARVALHO);
      pernas(m, l, f, a - 0.03, PRETO, 0.018);
      m.caixa(-0.3, 0.3, a + 0.1, a + 0.45, -f / 2 + 0.1, -f / 2 + 0.13, PRETO);
      m.placa(-0.285, 0.285, a + 0.115, a + 0.435, -f / 2 + 0.132, liso('#1d3140', 0.25));
      m.caixa(-0.03, 0.03, a, a + 0.12, -f / 2 + 0.08, -f / 2 + 0.11, PRETO, 'fted');
      m.caixa(-0.2, 0.2, a, a + 0.02, 0, 0.13, PRETO, 'fedc');
      cadeira(m, 0, f / 2 + 0.1, -1, PRETO, liso('#2f3236', 1.2));
    },
  },
  estante: {
    l: 0.9, f: 0.3, a: 1.9, corpo: 'alto',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, -f / 2 + 0.02, CARVALHO, 'f');
      for (const s of [-1, 1]) m.caixa(s < 0 ? -l / 2 : l / 2 - 0.025, s < 0 ? -l / 2 + 0.025 : l / 2, 0, a, -f / 2, f / 2, CARVALHO, 'fedc');
      const cores = ['#8b2f2a', '#2f5d62', '#d8c48a', '#31485c', '#5e7a45', '#c98a3b', '#ddd8ca', '#4a3a52'];
      for (let k = 0; k < 6; k++) {
        const y = 0.06 + (k * (a - 0.1)) / 5;
        m.caixa(-l / 2, l / 2, y - 0.025, y, -f / 2, f / 2, CARVALHO, 'fcb');
        if (k === 5) break;
        let x = -l / 2 + 0.05 + (k % 2) * 0.12;
        for (let i = 0; x < l / 2 - 0.12 - ((k * 5) % 3) * 0.12; i++) {
          const [w, h] = [0.028 + ((i * 7 + k * 3) % 4) * 0.008, 0.2 + ((i * 5 + k) % 4) * 0.025];
          m.caixa(x, x + w, y, y + h, -f / 2 + 0.03, f / 2 - 0.08, liso(cores[(i * 3 + k * 5) % cores.length]!, 1), 'fedc');
          x += w + 0.002;
        }
      }
    },
  },
  espreguicadeira: {
    l: 0.6, f: 0.7, a: 0.78, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? CARVALHO;
      pernas(m, l, f, 0.36, t, 0.02);
      for (let i = 0; i < 6; i++) m.caixa(-l / 2, l / 2, 0.36, 0.385, -f / 2 + 0.06 + i * 0.105, -f / 2 + 0.14 + i * 0.105, t);
      for (let i = 0; i < 4; i++) m.caixa(-l / 2, l / 2, 0.44 + i * 0.09, 0.51 + i * 0.09, -f / 2, -f / 2 + 0.025, t);
      for (const s of [-1, 1]) m.caixa(s * (l / 2 - 0.02) - 0.02, s * (l / 2 - 0.02) + 0.02, 0.36, a, -f / 2 - 0.02, -f / 2 + 0.02, t, 'fted');
    },
  },
  berco: {
    l: 1.3, f: 0.7, a: 0.95, corpo: 'baixo',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0.3, 0.36, -f / 2, f / 2, BRANCO);
      macio(m, -l / 2 + 0.04, l / 2 - 0.04, 0.36, 0.48, -f / 2 + 0.04, f / 2 - 0.04, liso('#cfe0e6', 1.4), 0.04);
      pernas(m, l, f, a, BRANCO, 0.022);
      for (const s of [-1, 1]) {
        m.caixa(-l / 2, l / 2, a - 0.04, a, (s * f) / 2 - 0.02, (s * f) / 2 + 0.02, BRANCO);
        for (let i = 1; i < 14; i++) m.caixa(-l / 2 + (l * i) / 14 - 0.008, -l / 2 + (l * i) / 14 + 0.008, 0.36, a - 0.04, (s * f) / 2 - 0.008, (s * f) / 2 + 0.008, BRANCO, 'fted');
        m.caixa((s * l) / 2 - 0.015, (s * l) / 2 + 0.015, 0.36, a, -f / 2, f / 2, BRANCO);
      }
    },
  },
  rede: {
    l: 2.6, f: 0.7, a: 1.9, corpo: 'nada',
    desenhar({ m }, l, f, a, tinta) {
      const pano = tinta ?? liso('#c9694a', 1.5);
      // o pano faz barriga no comprido e se fecha nas pontas; as cordas vão até os ganchos
      const [n, meio] = [10, l * 0.36];
      const em = (i: number, lado: number, sobe = 0): P3 => {
        const t = (i / n) * 2 - 1;
        const abre = (f / 2) * Math.sqrt(1 - 0.85 * t * t);
        return [t * meio, 0.5 + 0.75 * t * t + Math.abs(lado) * 0.16 + sobe, lado * abre];
      };
      for (let i = 0; i < n; i++) for (const [p, q] of [[-1, -0.4], [-0.4, 0.4], [0.4, 1]] as const) {
        m.face([em(i, p, 0.004), em(i, q, 0.004), em(i + 1, q, 0.004), em(i + 1, p, 0.004)], i % 4 === 1 ? LINHO : pano);
        m.face([em(i, p), em(i + 1, p), em(i + 1, q), em(i, q)], pano);
      }
      for (const s of [-1, 1]) for (const lado of [-1, -0.4, 0.4, 1]) m.tubo(em(s < 0 ? 0 : n, lado), [(s * l) / 2, a, 0], 0.006, LINHO_SOMBRA, 3);
    },
  },
  bicicleta: {
    l: 1.65, f: 0.12, a: 0.95, corpo: 'nada',
    desenhar({ m }, l, _f, _a, tinta) {
      const [t, r] = [tinta ?? liso('#b5342c', 0.35), 0.31];
      const [tras, freio] = [-l / 2 + r, l / 2 - r];
      for (const x of [tras, freio]) {
        aro(m, x, r, 0, r - 0.015, 0.016, PRETO, 18);
        for (let i = 0; i < 6; i++) m.tubo([x, r, 0], [x + Math.cos(i * 1.047) * (r - 0.02), r + Math.sin(i * 1.047) * (r - 0.02), 0], 0.002, INOX, 3);
      }
      const [pedal, selim, guidao]: P3[] = [[-0.08, 0.28, 0], [-0.22, 0.72, 0], [freio - 0.13, 0.76, 0]];
      for (const [p, q] of [[[tras, r, 0], pedal], [[tras, r, 0], selim], [pedal, selim], [pedal, guidao], [selim, guidao], [guidao, [freio, r, 0]]] as [P3, P3][]) m.tubo(p, q, 0.015, t, 6);
      m.tubo([-0.24, 0.72, 0], [-0.26, 0.84, 0], 0.012, INOX, 5);
      m.caixa(-0.4, -0.16, 0.83, 0.87, -0.06, 0.06, PRETO);
      m.tubo([freio - 0.13, 0.76, 0], [freio - 0.16, 0.92, 0], 0.012, INOX, 5);
      m.tubo([freio - 0.14, 0.92, -0.05], [freio - 0.14, 0.92, 0.05], 0.012, PRETO, 5);
      m.tubo([-0.08, 0.28, 0.02], [-0.08, 0.28, 0.03], 0.085, INOX, 12, 0.085, true);
    },
  },
  prateleira: {
    l: 1.6, f: 0.3, a: 0.6, y: 1.8, corpo: 'nada',
    desenhar({ m }, l, f) {
      m.caixa(-l / 2, l / 2, 0, 0.025, -f / 2, f / 2, CARVALHO);
      for (const s of [-1, 1]) m.caixa(s * (l / 2 - 0.2) - 0.012, s * (l / 2 - 0.2) + 0.012, -0.2, 0, -f / 2, -f / 2 + 0.02, INOX, 'fted');
      // caixa de ferramenta, latas de tinta, caixa de papelão e galão
      m.caixa(-l / 2 + 0.06, -l / 2 + 0.46, 0.025, 0.2, -0.1, 0.1, liso('#a83226', 0.5));
      m.caixa(-l / 2 + 0.16, -l / 2 + 0.36, 0.2, 0.225, -0.012, 0.012, PRETO);
      for (const [x, c] of [[-0.24, '#d9dcdc'], [-0.05, '#c9b23a']] as const) {
        m.tubo([x, 0.025, 0], [x, 0.215, 0], 0.085, INOX, 12, 0.085, true);
        m.tubo([x, 0.05, 0], [x, 0.18, 0], 0.087, liso(c, 0.6), 12);
      }
      m.caixa(0.1, 0.48, 0.025, 0.33, -0.12, 0.12, liso('#a98458', 1.1));
      m.caixa(l / 2 - 0.26, l / 2 - 0.08, 0.025, 0.27, -0.08, 0.08, liso('#d8d6c8', 0.7));
    },
  },
  mangueira: {
    l: 0.45, f: 0.12, a: 0.45, corpo: 'nada',
    desenhar({ m }, _l, f, a, tinta) {
      const t = tinta ?? liso('#c7a52b', 0.6);
      for (const [r, z] of [[0.19, 0.02], [0.17, 0.05], [0.2, 0.075]] as const) aro(m, 0, a / 2, -f / 2 + z, r, 0.011, t);
      m.caixa(-0.03, 0.03, a / 2 + 0.13, a / 2 + 0.18, -f / 2, f / 2, INOX);
      m.tubo([0.2, a / 2, 0], [0.22, -0.3, 0.02], 0.011, t, 5);
    },
  },
  interfone: {
    l: 0.1, f: 0.03, a: 0.2, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, INOX, 'fedcb');
      m.placa(-0.03, 0.03, a - 0.07, a - 0.03, f / 2 + 0.001, PRETO);
      m.placa(-0.018, 0.018, 0.04, 0.075, f / 2 + 0.001, liso('#e8e8e4'));
    },
  },
  correio: {
    l: 0.32, f: 0.1, a: 0.24, corpo: 'nada',
    desenhar({ m }, l, f, a, tinta) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, tinta ?? liso('#3a3d40', 0.5, true), 'fedcb');
      m.placa(-l / 2 + 0.04, l / 2 - 0.04, a - 0.075, a - 0.05, f / 2 + 0.001, liso('#0b0b0c'));
      m.caixa(-l / 2 - 0.01, l / 2 + 0.01, a, a + 0.012, -f / 2, f / 2 + 0.03, tinta ?? liso('#3a3d40', 0.5, true));
    },
  },
  medidor: {
    l: 0.34, f: 0.08, a: 0.48, corpo: 'nada',
    desenhar({ m, v }, l, f, a) {
      const caixa = liso('#c9cbc8', 0.6);
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, caixa, 'fedcb');
      m.placa(-l / 2 + 0.04, l / 2 - 0.04, a - 0.25, a - 0.05, f / 2 + 0.001, liso('#23282b', 0.3));
      m.tubo([0, a - 0.15, f / 2], [0, a - 0.15, f / 2 + 0.012], 0.07, liso('#dfe1dd', 0.4), 14, 0.07, true);
      m.placa(-0.035, 0.035, a - 0.15, a - 0.125, f / 2 + 0.014, PRETO);
      v.placa(-l / 2 + 0.03, l / 2 - 0.03, a - 0.26, a - 0.04, f / 2 + 0.018, caixa);
      m.caixa(-0.02, 0.02, 0.08, 0.12, f / 2, f / 2 + 0.012, INOX, 'fedcb');
    },
  },
  condensadora: {
    l: 0.78, f: 0.28, a: 0.55, corpo: 'nada',
    desenhar({ m }, l, f, a) {
      m.caixa(-l / 2, l / 2, 0, a, -f / 2, f / 2, liso('#dcdcd6', 0.6));
      m.tubo([-0.1, a / 2, f / 2 - 0.01], [-0.1, a / 2, f / 2 + 0.004], 0.22, RECUO, 16, 0.22, true);
      for (const r of [0.08, 0.14, 0.2]) aro(m, -0.1, a / 2, f / 2 + 0.012, r, 0.004, liso('#cfcfca'), 14);
      m.tubo([l / 2 - 0.06, 0.1, 0], [l / 2 - 0.06, 0.1, -f / 2 - 0.12], 0.02, LOUCA, 6);
      for (const s of [-1, 1]) m.caixa(s * 0.28 - 0.015, s * 0.28 + 0.015, -0.03, 0, -f / 2 - 0.1, f / 2, INOX);
    },
  },
  caixaDagua: {
    l: 1.3, f: 1.3, a: 0.75, corpo: 'nada',
    desenhar({ m }, l, _f, a, tinta) {
      const t = tinta ?? liso('#5d8fb8', 0.7);
      m.tubo([0, 0, 0], [0, a - 0.12, 0], l * 0.42, t, 18, l * 0.48);
      m.tubo([0, a - 0.12, 0], [0, a - 0.06, 0], l * 0.5, t, 18, l * 0.5);
      m.tubo([0, a - 0.06, 0], [0, a, 0], l * 0.5, t, 18, l * 0.12, true);
    },
  },
  vasos: {
    l: 1.5, f: 0.3, a: 0.6, corpo: 'nada',
    desenhar(p, l, _f, a) {
      // três vasos, cada um de um barro e de uma altura
      for (const [i, cor] of ['#a9603f', '#8f9aa0', '#c08a55'].entries()) {
        const [x, r, alto] = [(i - 1) * (l / 3), 0.1 + (i % 2) * 0.035, 0.2 + ((i * 2) % 3) * 0.05];
        p.m.tubo([x, 0, 0], [x, alto, 0], r * 0.75, liso(cor, 1), 12, r);
        p.m.tubo([x, alto - 0.02, 0], [x, alto - 0.015, 0], r * 0.94, liso('#3b2a1f', 1.2), 12, r * 0.94, true);
        for (let k = 0; k < 11; k++) {
          const [g, h, d] = [k * 2.4 + i, alto + (a - alto) * (0.45 + ((k * 7) % 10) / 18), 0.09 + ((k * 3) % 5) * 0.018];
          const [s, c] = [Math.sin(g), Math.cos(g)];
          const ponta: P3 = [x + s * d * 1.6, h, c * d * 1.6];
          const lado = (q: number): P3 => [x + s * d + c * 0.035 * q, alto + (h - alto) * 0.6, c * d - s * 0.035 * q];
          const folha = liso(k % 4 === 0 && i !== 1 ? (i ? '#d8b13a' : '#c2476b') : k % 2 ? '#4a7a3c' : '#38662f', 0.9);
          for (const v of [1, -1]) p.m.face([[x, alto, 0], lado(v), ponta, lado(-v)], folha);
        }
      }
    },
  },
  lixeira: {
    l: 0.5, f: 0.52, a: 0.95, corpo: 'baixo',
    desenhar({ m }, l, f, a, tinta) {
      const t = tinta ?? liso('#3d5a45', 0.8);
      m.caixa(-l / 2 + 0.03, l / 2 - 0.03, 0.08, a - 0.08, -f / 2 + 0.05, f / 2 - 0.04, t);
      m.caixa(-l / 2, l / 2, a - 0.08, a, -f / 2, f / 2, t);
      for (const s of [-1, 1]) m.tubo([s * (l / 2 - 0.05), 0.09, -f / 2 + 0.04], [s * (l / 2), 0.09, -f / 2 + 0.04], 0.09, PRETO, 12, 0.09, true);
    },
  },
  varal: {
    l: 3.4, f: 0.5, a: 1.8, corpo: 'nada',
    desenhar({ m }, l, _f, a) {
      const roupa = ['#e6e3da', '#4b6c8a', '#b5483a', '#e0c36a', '#7b8c74', '#dcd7ec'];
      for (const s of [-1, 1]) m.tubo([(s * l) / 2, 0, 0], [(s * l) / 2, a, 0], 0.025, INOX, 6);
      m.tubo([-l / 2, a - 0.04, 0], [l / 2, a - 0.04, 0], 0.004, PRETO, 3);
      roupa.forEach((c, i) => {
        const [x, w, h] = [-l / 2 + 0.3 + i * 0.5, 0.34 + (i % 3) * 0.05, 0.5 + (i % 2) * 0.22];
        m.caixa(x, x + w, a - 0.05 - h, a - 0.04, -0.008, 0.008, liso(c, 1.5));
      });
    },
  },
};
