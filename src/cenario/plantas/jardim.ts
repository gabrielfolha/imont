import { type Cor, acabamento } from '../camadas';
import type { Malha, P3 } from '../malha';
import type { Sorte } from './arvores';
import { type Folha, carta } from './folhagem';

const entre = (r: Sorte, a: number, b: number) => a + (b - a) * r();
const VERDES: readonly Cor[] = [[1, 1, 1], [0.9, 0.96, 0.82], [1, 1, 0.84]];
const verde = (r: Sorte): Cor => VERDES[Math.floor(r() * VERDES.length)]!;

/** Tufo de capim: duas ou três cartas em pé, atravessadas. Some ao longe. */
export function capim(m: Malha, x: number, y: number, z: number, tamanho: number, r: Sorte, folha: Folha = 'capim', n = 2): void {
  const g = r() * Math.PI;
  const tom: Cor = r() < 0.3 ? [1.0, 0.92, 0.62] : verde(r);
  m.com({ classe: 'mato' }, () => {
    for (let k = 0; k < n; k++) {
      const a = g + (k * Math.PI) / n;
      const h = tamanho * entre(r, 0.75, 1.15);
      const lado: P3 = [Math.cos(a) * tamanho * 0.55, 0, Math.sin(a) * tamanho * 0.55];
      carta(m, folha, { pe: [x, y - 0.015, z], eixo: [entre(r, -0.1, 0.1) * h, h, entre(r, -0.1, 0.1) * h], lado, normal: [0, 1, 0], tom, luz: 0.85, vento: 0.02 });
    }
  });
}

/** Moita redonda com o pé em (x, y, z): cartas saindo do meio para todos os lados. */
export function moita(m: Malha, x: number, y: number, z: number, raio: number, altura: number, folha: Folha, r: Sorte, n = 9): void {
  const tom = verde(r);
  m.com({ classe: 'folhaBaixa' }, () => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + r();
      const sobe = i < 3 ? entre(r, 1.1, 1.45) : entre(r, 0.35, 1.0);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const d: P3 = [c * Math.cos(sobe), Math.sin(sobe), s * Math.cos(sobe)];
      const g = r() * Math.PI;
      const u: P3 = [-s, 0, c];
      const w: P3 = [-c * Math.sin(sobe), Math.cos(sobe), -s * Math.sin(sobe)];
      const l = raio * 0.72;
      carta(m, folha, {
        pe: [x + d[0] * raio * 0.1, y + d[1] * altura * 0.12, z + d[2] * raio * 0.1],
        eixo: [d[0] * raio, d[1] * altura * 0.95, d[2] * raio],
        lado: [(u[0] * Math.cos(g) + w[0] * Math.sin(g)) * l, (u[1] * Math.cos(g) + w[1] * Math.sin(g)) * l, (u[2] * Math.cos(g) + w[2] * Math.sin(g)) * l],
        normal: [c * 0.3, 0.95, s * 0.3], normalPonta: [c * 0.65, 0.76, s * 0.65], tom, luz: 0.55 + 0.42 * Math.sin(sobe), vento: 0.02,
      });
    }
  });
}

/** Cerca-viva aparada: um bloco de folha entre x0 e x1, com a frente em z. */
export function cercaViva(m: Malha, x0: number, x1: number, y: number, z: number, altura: number, fundo: number, r: Sorte): void {
  const passo = altura * 0.62;
  const n = Math.max(1, Math.round((x1 - x0) / passo));
  const tom = verde(r);
  m.com({ classe: 'folhaBaixa' }, () => {
    // por dentro, escuro: nenhuma fresta mostra o outro lado
    m.caixa(x0 + 0.08, x1 - 0.08, y, y + altura * 0.8, z - fundo + 0.1, z - 0.1, { ...acabamento('grama', '#5c6b48'), luz: 0.35, classe: 'miudo' }, 'ftedc');
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const l = passo * entre(r, 0.72, 0.9);
      const e = entre(r, -0.04, 0.04);
      carta(m, 'trepadeira', { pe: [x, y - 0.05, z + e], eixo: [0, altura + 0.1, -0.08], lado: [l, 0, e], normal: [0, 0.35, 0.94], normalPonta: [0, 0.75, 0.66], tom, luz: 0.92, vento: 0.008 });
      carta(m, 'trepadeira', { pe: [x + passo * 0.4, y + altura * 0.93, z + 0.06], eixo: [0, 0.03, -fundo - 0.1], lado: [l, 0, 0], normal: [0, 1, 0], tom, luz: 1, vento: 0.008 });
      if (i % 2) carta(m, 'trepadeira', { pe: [x, y - 0.05, z - fundo], eixo: [0, altura + 0.08, 0.06], lado: [l, 0, 0], normal: [0, 0.35, -0.94], tom, luz: 0.8, vento: 0.008 });
    }
  });
}

/** Trepadeira ou primavera que sobe por trás do muro e cai para a rua, com o topo do muro em `topo`. */
export function cacho(m: Malha, x0: number, x1: number, topo: number, folha: Folha, cai: number, r: Sorte): void {
  const n = Math.max(3, Math.round((x1 - x0) / 0.33));
  m.com({ classe: 'folha' }, () => {
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + r())) / n;
      const meio = Math.sin(((x - x0) / (x1 - x0)) * Math.PI);
      const l = entre(r, 0.55, 0.85);
      const desce = r() < 0.55;
      const d: P3 = desce ? [entre(r, -0.3, 0.3), -0.85, 0.42] : [entre(r, -0.6, 0.6), 0.8, entre(r, -0.5, 0.6)];
      const c = (desce ? cai * entre(r, 0.6, 1) : l) * (0.6 + 0.4 * meio);
      const q = Math.hypot(...d);
      carta(m, r() < 0.2 ? 'larga' : folha, {
        pe: [x, topo + entre(r, -0.05, 0.2), entre(r, -0.35, desce ? 0.06 : -0.05)], eixo: [(d[0] / q) * c, (d[1] / q) * c, (d[2] / q) * c],
        lado: [l * 0.5, entre(r, -0.15, 0.15), entre(r, -0.12, 0.12)], normal: [0, 0.6, 0.8], normalPonta: desce ? [d[0] * 0.4, 0.2, 0.95] : [d[0] * 0.4, 0.85, 0.5], luz: desce ? 0.85 : 1, vento: 0.04,
      });
    }
  });
}

/** Folha seca ou flor de ipê caída: cartas deitadas um dedo acima do chão. `altura` é a do chão; `serve` diz onde pode cair. */
export function caidas(m: Malha, altura: (x: number, z: number) => number, cx: number, cz: number, raio: number, n: number, flor: boolean, serve: (x: number, z: number, l: number) => boolean, r: Sorte): void {
  m.com({ classe: 'caidas' }, () => {
    for (let i = 0; i < n; i++) {
      const [a, d, l, g] = [r() * 6.283, Math.sqrt(r()) * raio, entre(r, 0.55, 1.0), r() * 6.283];
      const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
      if (!serve(x, z, l)) continue;
      const [c, s] = [Math.cos(g) * l * 0.5, Math.sin(g) * l * 0.5];
      const e = 0.2;
      const [dx, dz] = [(altura(x + e, z) - altura(x - e, z)) / (2 * e), (altura(x, z + e) - altura(x, z - e)) / (2 * e)];
      const no = (px: number, pz: number): P3 => [px, px * dx + pz * dz, pz];
      // meia célula da imagem: o dobro de largo
      const [pe, eixo] = [no(-c / 2, -s / 2), no(c, s)];
      carta(m, 'caidas', { trecho: flor ? [0.5, 1] : [0, 0.5], pe: [x + pe[0], altura(x, z) + 0.012 + pe[1], z + pe[2]], eixo, lado: no(-s, c), normal: [-dx, 1, -dz], luz: 0.95, vento: 0 });
    }
  });
}
