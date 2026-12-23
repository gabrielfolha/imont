import { type Acabamento, acabamento } from '../camadas';
import type { Malha, P3 } from '../malha';
import { CIMENTO_VELHO, CONCRETO, FIO, type Paleta, PVC, type Sorte, TIJOLO, ZINCO, chance, entre } from './paleta';

const AZUL = acabamento('liso', '#3a6a93', { aspereza: 0.65, sujeira: 0.5 });
const BRANCO = acabamento('liso', '#d9d7ce', { aspereza: 0.6, sujeira: 0.5 });
const ESCURO = acabamento('liso', '#1e2021', { aspereza: 0.8 });
const VIDRO_SOLAR = acabamento('liso', '#141c2b', { aspereza: 0.22 });
const BARRO = acabamento('liso', '#a0593a', { aspereza: 1, sujeira: 0.4 });

/** Caixa-d'água de plástico, no tijolinho de apoio, com a tampa e o cano. */
export function caixaDagua(m: Malha, x: number, y: number, z: number, r: Sorte): void {
  const a = chance(r, 0.65) ? AZUL : acabamento('concreto', '#8d8b84', { sujeira: 0.8 });
  const k = entre(r, 0.85, 1.05);
  m.com({ solo: y }, () => {
    m.caixa(x - 0.6, x + 0.6, y, y + 0.16, z - 0.6, z + 0.6, CIMENTO_VELHO, 'fedtc');
    m.tubo([x, y + 0.16, z], [x, y + 1.02 * k, z], 0.56 * k, a, 14, 0.7 * k);
    m.tubo([x, y + 1.02 * k, z], [x, y + 1.08 * k, z], 0.76 * k, a, 14, 0.74 * k);
    m.tubo([x, y + 1.08 * k, z], [x, y + 1.2 * k, z], 0.74 * k, a, 14, 0.2 * k, true);
  });
  m.com({ classe: 'miudo' }, () => m.tubo([x + 0.58, y + 0.5, z], [x + 0.95, y - 0.1, z], 0.025, PVC, 5));
}

/** Condensadora de ar-condicionado na mão-francesa, com a mangueira escorrendo na parede. */
export function arCondicionado(m: Malha, x: number, y: number, z = 0, noAlto = false): void {
  if (noAlto) {
    // do terceiro andar para cima só se veem a caixa e a boca da hélice
    m.caixa(x, x + 0.78, y, y + 0.54, z + 0.1, z + 0.38, BRANCO, 'fedb');
    return m.com({ classe: 'miudo' }, () => m.placa(x + 0.09, x + 0.49, y + 0.07, y + 0.47, z + 0.385, ESCURO));
  }
  m.caixa(x, x + 0.78, y, y + 0.54, z + 0.1, z + 0.38, BRANCO);
  m.com({ classe: 'miudo' }, () => {
    const c: P3 = [x + 0.29, y + 0.27, z + 0.385];
    const volta = Array.from({ length: 12 }, (_, i): P3 => [c[0] + Math.cos((i / 12) * Math.PI * 2) * 0.22, c[1] + Math.sin((i / 12) * Math.PI * 2) * 0.22, c[2]]);
    m.face(volta, ESCURO);
    for (let i = -3; i <= 3; i++) m.caixa(c[0] - 0.2, c[0] + 0.2, c[1] + i * 0.055 - 0.005, c[1] + i * 0.055 + 0.005, c[2], c[2] + 0.008, BRANCO, 'f');
    for (const dx of [0.1, 0.66]) {
      m.caixa(x + dx, x + dx + 0.03, y - 0.03, y, z, z + 0.4, ZINCO, 'fedb');
      m.tubo([x + dx + 0.015, y - 0.3, z + 0.01], [x + dx + 0.015, y - 0.03, z + 0.34], 0.012, ZINCO, 4);
    }
    m.tubo([x + 0.72, y + 0.12, z + 0.1], [x + 0.86, y - 0.5, z + 0.015], 0.02, PVC, 5);
    m.tubo([x + 0.86, y - 0.5, z + 0.015], [x + 0.86, y - 1.5, z + 0.015], 0.014, PVC, 5);
  });
}

/** Antena: a espinha de peixe na haste ou o prato da parabólica. */
export function antena(m: Malha, x: number, y: number, z: number, r: Sorte): void {
  m.com({ classe: 'miudo' }, () => {
    const h = entre(r, 1.6, 2.6);
    m.tubo([x, y - 0.3, z], [x, y + h, z], 0.018, ZINCO, 5);
    if (chance(r, 0.5)) {
      m.tubo([x - 0.55, y + h - 0.1, z], [x + 0.55, y + h - 0.1, z], 0.01, ZINCO, 4);
      for (let i = 0; i < 9; i++) {
        const [px, l] = [x - 0.5 + i * 0.125, 0.42 - i * 0.03];
        m.tubo([px, y + h - 0.1, z - l], [px, y + h - 0.1, z + l], 0.006, ZINCO, 3);
      }
    } else {
      const c: P3 = [x, y + h * 0.55, z + 0.1];
      const n = 14;
      const aro = Array.from({ length: n }, (_, i): P3 => [c[0] + Math.cos((i / n) * Math.PI * 2) * 0.32, c[1] + Math.sin((i / n) * Math.PI * 2) * 0.3, c[2] + 0.12 + Math.sin((i / n) * Math.PI * 2) * -0.1]);
      const prato = acabamento('liso', '#8c8f90', { aspereza: 0.6 });
      for (let i = 0; i < n; i++) {
        const [p, q] = [aro[i]!, aro[(i + 1) % n]!];
        m.face([c, p, q], prato);
        m.face([c, q, p], prato);
      }
      m.tubo([c[0], c[1] - 0.28, c[2] + 0.2], [c[0], c[1], c[2] + 0.42], 0.01, ZINCO, 4);
    }
  });
}

/** Padrão de luz: caixa do medidor embutida, eletroduto subindo e o ramal até o poste da rua. */
export function medidor(m: Malha, x: number, chao: number, z: number, ate: number): void {
  m.caixa(x - 0.17, x + 0.17, chao + 1.25, chao + 1.75, z, z + 0.035, acabamento('liso', '#8f9291', { aspereza: 0.7, sujeira: 0.4 }), 'fedcb');
  m.com({ classe: 'miudo' }, () => {
    m.placa(x - 0.09, x + 0.09, chao + 1.48, chao + 1.66, z + 0.037, ESCURO);
    m.tubo([x + 0.1, chao + 1.75, z + 0.03], [x + 0.1, ate, z + 0.03], 0.024, PVC, 6);
    m.tubo([x + 0.1, ate, z + 0.03], [x + 0.1, ate - 0.08, z + 0.2], 0.024, PVC, 6);
  });
}

/** Interfone com a capinha e a caixa de correio ao lado do portão. */
export function interfone(m: Malha, x: number, chao: number, z: number): void {
  m.com({ classe: 'miudo' }, () => {
    m.caixa(x - 0.06, x + 0.06, chao + 1.3, chao + 1.5, z, z + 0.035, BRANCO, 'fedcb');
    m.placa(x - 0.035, x + 0.035, chao + 1.4, chao + 1.47, z + 0.037, ESCURO);
    m.placa(x - 0.015, x + 0.015, chao + 1.33, chao + 1.36, z + 0.037, ZINCO);
  });
  m.caixa(x + 0.2, x + 0.5, chao + 1.05, chao + 1.25, z, z + 0.02, ESCURO, 'fedcb');
}

/** Descida da calha encostada na quina, com o joelho em cima e embaixo. */
export function descida(m: Malha, x: number, y0: number, y1: number, z: number, beiral: number): void {
  m.com({ classe: 'miudo' }, () => {
    m.tubo([x, y1 + 0.06, z + beiral], [x, y1 - 0.32, z + 0.05], 0.038, PVC, 6);
    m.tubo([x, y1 - 0.32, z + 0.05], [x, y0 + 0.12, z + 0.05], 0.038, PVC, 6);
    m.tubo([x, y0 + 0.12, z + 0.05], [x, y0 + 0.03, z + 0.16], 0.038, PVC, 6);
  });
}

/** Chaminé de churrasqueira ou fogão a lenha, com o chapéu. */
export function chamine(m: Malha, x: number, y0: number, y1: number, z: number, r: Sorte): void {
  const a: Acabamento = chance(r, 0.5) ? { ...TIJOLO, camada: 'tijolinho' } : CIMENTO_VELHO;
  m.caixa(x - 0.26, x + 0.26, y0, y1, z - 0.22, z + 0.22, a, 'fedtc', { topo: y1 });
  for (const dx of [-0.22, 0.14]) m.caixa(x + dx, x + dx + 0.08, y1, y1 + 0.2, z - 0.2, z + 0.2, a, 'fedt');
  m.caixa(x - 0.33, x + 0.33, y1 + 0.2, y1 + 0.26, z - 0.3, z + 0.3, CONCRETO);
}

/** Placas de energia solar deitadas no telhado. A base local já vem na inclinação da água, com o pé em `y`. */
export function placasSolares(m: Malha, x0: number, y: number, z: number, colunas: number, linhas: number, caimento: number): void {
  const k = 1 / Math.hypot(1, caimento);
  const [l, a] = [1.0, 1.66];
  const no = (x: number, s: number, h: number): P3 => [x, y + s * k * caimento + h * k, z - s * k + h * caimento * k];
  for (let i = 0; i < colunas; i++) {
    for (let j = 0; j < linhas; j++) {
      const [x, s] = [x0 + i * (l + 0.03), j * (a + 0.03)];
      m.face([no(x, s, 0.09), no(x + l, s, 0.09), no(x + l, s + a, 0.09), no(x, s + a, 0.09)], ZINCO);
      m.face([no(x + 0.025, s + 0.025, 0.094), no(x + l - 0.025, s + 0.025, 0.094), no(x + l - 0.025, s + a - 0.025, 0.094), no(x + 0.025, s + a - 0.025, 0.094)], VIDRO_SOLAR);
      if (j === 0) m.face([no(x, 0, 0), no(x + l, 0, 0), no(x + l, 0, 0.09), no(x, 0, 0.09)], ZINCO);
    }
  }
}

const ROUPAS = ['#c9c4ba', '#4f6277', '#8d4740', '#b4a06c', '#5f6f58', '#d8d4cc', '#3a3f4a'] as const;

/** Varal com roupa: panos pendurados, cada um de um tamanho. */
export function varal(m: Malha, x0: number, x1: number, y: number, z: number, r: Sorte): void {
  m.com({ classe: 'miudo' }, () => {
    m.tubo([x0, y, z], [x1, y, z], 0.005, FIO, 3);
    for (let x = x0 + 0.1; x < x1 - 0.3; ) {
      const l = entre(r, 0.28, 0.62);
      if (x + l > x1) break;
      const [h, t] = [entre(r, 0.45, 0.95), entre(r, -0.05, 0.05)];
      const a = acabamento('liso', ROUPAS[Math.floor(r() * ROUPAS.length)]!, { aspereza: 1.1 });
      const p: P3[] = [[x, y - h, z + t], [x + l / 2, y - h - 0.02, z - t], [x + l, y - h + entre(r, 0, 0.05), z + t], [x + l, y, z], [x, y, z]];
      m.face(p, a);
      m.face([...p].reverse(), a);
      x += l + entre(r, 0.04, 0.3);
    }
  });
}

/** Vaso de barro ou de cimento. A planta entra com a vegetação. */
export function vaso(m: Malha, x: number, y: number, z: number, k: number): void {
  m.tubo([x, y, z], [x, y + 0.34 * k, z], 0.12 * k, BARRO, 9, 0.18 * k);
  m.tubo([x, y + 0.34 * k, z], [x, y + 0.39 * k, z], 0.2 * k, BARRO, 9);
  m.com({ classe: 'miudo' }, () => m.tubo([x, y + 0.36 * k, z], [x, y + 0.362 * k, z], 0.19 * k, acabamento('terra'), 9, 0.19 * k, true));
}

/** Escada de concreto subindo de frente para trás, encostada na parede em x0. */
export function escada(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, a: Acabamento, ferro: Acabamento): void {
  const n = Math.round((y1 - y0) / 0.18);
  const [h, p] = [(y1 - y0) / n, 0.28];
  for (let i = 0; i < n; i++) {
    const zi = z - i * p;
    m.caixa(x0, x1, y0 + i * h - 0.12, y0 + (i + 1) * h, zi - p, zi, a, 'fedcb');
  }
  m.com({ classe: 'miudo' }, () => {
    m.tubo([x1 - 0.03, y0 + 0.95, z], [x1 - 0.03, y1 + 0.95, z - n * p], 0.02, ferro, 6);
    for (let i = 0; i <= n; i += 3) m.tubo([x1 - 0.03, y0 + i * h, z - i * p], [x1 - 0.03, y0 + i * h + 0.95, z - i * p], 0.012, ferro, 5);
  });
}

/** Sacada ou varanda: guarda-corpo entre dois pontos na frente. */
export function guardaCorpo(m: Malha, x0: number, x1: number, y: number, z: number, p: Paleta, tipo: 'ferro' | 'alvenaria' | 'madeira'): void {
  if (tipo === 'alvenaria') {
    m.caixa(x0, x1, y, y + 0.95, z - 0.12, z, p.parede, 'ftedc', { topo: y + 0.95 });
    m.caixa(x0 - 0.03, x1 + 0.03, y + 0.95, y + 0.99, z - 0.15, z + 0.03, p.detalhe, 'ftedcb');
    return;
  }
  const a = tipo === 'ferro' ? p.ferro : p.detalhe;
  const [passo, e] = tipo === 'ferro' ? [0.12, 0.008] : [0.16, 0.035];
  m.caixa(x0, x1, y + 0.92, y + 0.98, z - 0.06, z, a);
  m.caixa(x0, x1, y + 0.08, y + 0.12, z - 0.05, z - 0.01, a);
  const n = Math.max(1, Math.round((x1 - x0) / passo));
  m.com({ classe: tipo === 'ferro' ? 'miudo' : 'grosso' }, () => {
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      m.caixa(x - e, x + e, y + 0.12, y + 0.92, z - 0.03 - e, z - 0.03 + e, a, 'fedt');
    }
  });
}
