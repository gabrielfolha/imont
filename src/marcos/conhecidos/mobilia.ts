import { acabamento } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { P3 } from '../../cenario/malha';
import { cor } from '../../cenario/camadas';
import { CHEIO, LUZ } from '../pecas';
import { type Obrado, solido } from './marco';

const FERRO = acabamento('liso', '#1f5560', { aspereza: 0.55, sujeira: 0.25 });
const LEITE = acabamento('liso', '#efeadc', { aspereza: 0.4 });
const MADEIRA = acabamento('madeira', '#8a5a35');

/** Poste de ferro da praça, com um ou dois lampiões brancos. */
export function lampiao(o: Obrado, x: number, z: number, giro = 0, duplo = false, h = 3.6): void {
  const { m } = o;
  const y = o.chao(x, z);
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => {
    const n = m.simples ? 3 : 6;
    if (!m.simples) m.tubo([0, y - 0.1, 0], [0, y + 0.55, 0], 0.13, FERRO, n, 0.1);
    m.tubo([0, y + 0.5, 0], [0, y + h, 0], 0.055, FERRO, n, 0.045);
    solido(o, -0.1, 0.1, y, y + h, -0.1, 0.1);
    for (const s of duplo ? [-1, 1] : [0]) {
      const cx = s * 0.55;
      if (s) m.com({ classe: 'miudo' }, () => {
        m.tubo([0, y + h - 0.35, 0], [cx * 0.7, y + h - 0.05, 0], 0.025, FERRO, 3);
        m.tubo([cx * 0.7, y + h - 0.05, 0], [cx, y + h, 0], 0.025, FERRO, 3);
      });
      // lanterna sextavada com chapéu
      m.tubo([cx, y + h, 0], [cx, y + h + 0.42, 0], 0.1, LEITE, n, 0.17);
      m.tubo([cx, y + h + 0.42, 0], [cx, y + h + 0.6, 0], 0.21, FERRO, n, 0.03);
      if (!m.simples) for (let k = 0; k < 2; k++) {
        const a = (k * Math.PI) / 2;
        const [c, d] = [Math.cos(a) * 0.115, Math.sin(a) * 0.115];
        o.x.letraEm(m, CHEIO, [[cx - c, y + h + 0.05, -d], [cx + c, y + h + 0.05, d], [cx + c, y + h + 0.38, d], [cx - c, y + h + 0.38, -d]], cor(LUZ), 1.2);
      }
    }
  });
}

/** Banco de ripas com pés de ferro, de costas para -z. */
export function banco(o: Obrado, x: number, z: number, giro: number): void {
  const { m } = o;
  const y = o.chao(x, z);
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => {
    if (m.simples) return m.placa(-0.9, 0.9, y + 0.3, y + 0.85, 0, MADEIRA);
    for (let i = 0; i < 4; i++) m.caixa(-0.9, 0.9, y + 0.42, y + 0.455, -0.2 + i * 0.11, -0.11 + i * 0.11, MADEIRA, 'ftcb');
    for (let i = 0; i < 3; i++) {
      const [h, t] = [y + 0.55 + i * 0.13, -0.24 - i * 0.03];
      const f: P3[] = [[-0.9, h, t], [0.9, h, t], [0.9, h + 0.09, t - 0.02], [-0.9, h + 0.09, t - 0.02]];
      m.face(f, MADEIRA);
      m.face([...f].reverse(), MADEIRA);
    }
    m.com({ classe: 'miudo' }, () => {
      for (const s of [-0.8, 0.8]) {
        m.tubo([s, y, 0.2], [s, y + 0.44, 0.17], 0.022, FERRO, 4);
        m.tubo([s, y, -0.26], [s, y + 0.92, -0.31], 0.022, FERRO, 4);
        m.tubo([s, y + 0.62, -0.28], [s, y + 0.62, 0.2], 0.018, FERRO, 3);
        m.tubo([s, y + 0.62, 0.2], [s, y + 0.44, 0.17], 0.018, FERRO, 3);
      }
    });
    solido(o, -0.9, 0.9, y, y + 0.5, -0.25, 0.25);
  });
}

/** Lixeira dupla de coleta. */
export function lixeira(o: Obrado, x: number, z: number, giro = 0): void {
  const { m } = o;
  const y = o.chao(x, z);
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => m.com({ classe: 'miudo' }, () => {
    m.tubo([0, y, 0], [0, y + 1.1, 0], 0.035, FERRO, 6);
    for (const [s, c] of [[-0.26, '#3b7a45'], [0.26, '#8a5a35']] as const) m.tubo([s, y + 0.4, 0], [s, y + 0.95, 0], 0.17, acabamento('liso', c, { aspereza: 0.6, sujeira: 0.3 }), 9, 0.2);
  }));
}

/** Floreira redonda ou quadrada de concreto. */
export function floreira(o: Obrado, x: number, z: number, l = 1.1, h = 0.5): void {
  const { m } = o;
  const y = o.chao(x, z);
  m.caixa(x - l / 2, x + l / 2, y - 0.2, y + h, z - l / 2, z + l / 2, CONCRETO, 'ftedc', { topo: y + h });
  m.piso(x - l / 2 + 0.09, x + l / 2 - 0.09, y + h + 0.01, z - l / 2 + 0.09, z + l / 2 - 0.09, acabamento('terra'));
  solido(o, x - l / 2, x + l / 2, y, y + h, z - l / 2, z + l / 2);
}
