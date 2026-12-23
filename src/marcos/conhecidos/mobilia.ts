import { type Acabamento, acabamento, cor } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { P3 } from '../../cenario/malha';
import { moita } from '../../cenario/plantas/jardim';
import { sorteio } from '../../cenario/ruido';
import { CHEIO, LUZ } from '../pecas';
import { arcada } from './arcos';
import { type Obrado, lugarDeGente, solido } from './marco';

const FERRO = acabamento('liso', '#1c3f3d', { aspereza: 0.5, sujeira: 0.25 });
const PRETO = acabamento('liso', '#25292a', { aspereza: 0.55, sujeira: 0.3 });
const LEITE = acabamento('liso', '#f3efe4', { aspereza: 0.4 });
const RIPA = acabamento('madeira', '#4a4038', { sujeira: 0.3 });
const PEDRA = acabamento('concreto', '#b4b0a8', { sujeira: 0.5 });

/**
 * Poste da praça, de ferro fundido verde-escuro: base de sino em cima de um dado de concreto, fuste fino e lanterna
 * branca em forma de bolota com cinta escura. Quatro metros e vinte no total, como na foto.
 */
export function lampiao(o: Obrado, x: number, z: number, giro = 0, duplo = false, h = 4.2, y = o.chao(x, z)): void {
  const { m } = o;
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => {
    const n = m.simples ? 3 : 7;
    solido(o, -0.22, 0.22, y - 0.1, y + h - 0.8, -0.22, 0.22);
    m.caixa(-0.24, 0.24, y - 0.15, y + 0.36, -0.24, 0.24, PEDRA, 'ftedc');
    if (!m.simples) {
      m.tubo([0, y + 0.36, 0], [0, y + 0.46, 0], 0.2, FERRO, n, 0.19, true);
      m.tubo([0, y + 0.46, 0], [0, y + 0.95, 0], 0.15, FERRO, n, 0.085);
      m.com({ classe: 'miudo' }, () => {
        for (const [a, b, g] of [[0.95, 1.02, 0.11], [2.0, 2.05, 0.085], [h - 0.98, h - 0.92, 0.085]] as const) m.tubo([0, y + a, 0], [0, y + b, 0], g, FERRO, 6, g * 0.8);
      });
    }
    m.tubo([0, y + (m.simples ? 0.36 : 0.95), 0], [0, y + h - 0.92, 0], 0.068, FERRO, n, 0.05);
    for (const s of duplo ? [-1, 1] : [0]) {
      const cx = s * 0.42;
      const b = y + h - 0.78;
      if (s && !m.simples) {
        m.tubo([0, b - 0.42, 0], [cx * 0.75, b - 0.32, 0], 0.03, FERRO, 5);
        m.tubo([cx * 0.75, b - 0.32, 0], [cx, b, 0], 0.03, FERRO, 5);
      }
      m.tubo([cx, y + h - 0.92, 0], [cx, b, 0], 0.05, FERRO, n, 0.1);
      // bolota: abre, passa pela cinta e fecha na ponta
      m.tubo([cx, b, 0], [cx, b + 0.24, 0], 0.1, LEITE, n, 0.185);
      if (!m.simples) m.tubo([cx, b + 0.23, 0], [cx, b + 0.28, 0], 0.2, FERRO, n, 0.2, true);
      m.tubo([cx, b + 0.26, 0], [cx, b + 0.56, 0], 0.18, LEITE, n, 0.07);
      m.tubo([cx, b + 0.55, 0], [cx, b + 0.78, 0], 0.085, FERRO, n, 0.012);
      if (!m.simples) for (let k = 0; k < 2; k++) {
        const a = (k * Math.PI) / 2;
        const [c, d] = [Math.cos(a) * 0.13, Math.sin(a) * 0.13];
        o.x.letraEm(m, CHEIO, [[cx - c, b + 0.05, -d], [cx + c, b + 0.05, d], [cx + c, b + 0.48, d], [cx - c, b + 0.48, -d]], cor(LUZ), 1.2);
      }
    }
  });
}

/** Banco de ripa escura com pé de ferro torcido, encosto para -z. `duplo` põe outro de costas para ele. */
export function banco(o: Obrado, x: number, z: number, giro: number, duplo = false, y = o.chao(x, z)): void {
  const { m } = o;
  const um = (): void => {
    if (m.simples) return m.caixa(-0.9, 0.9, y + 0.38, y + 0.46, 0.05, 0.5, RIPA, 'ftc');
    // assento e encosto levemente curvos
    for (let i = 0; i < 4; i++) m.caixa(-0.9, 0.9, y + 0.42 + Math.abs(i - 1.5) * 0.012, y + 0.45 + Math.abs(i - 1.5) * 0.012, 0.08 + i * 0.115, 0.175 + i * 0.115, RIPA, 'ftcb');
    for (let i = 0; i < 4; i++) {
      const [h, t] = [y + 0.53 + i * 0.125, 0.045 - i * 0.022];
      const f: P3[] = [[-0.9, h, t], [0.9, h, t], [0.9, h + 0.085, t - 0.016], [-0.9, h + 0.085, t - 0.016]];
      m.face(f, RIPA);
      m.face([...f].reverse(), RIPA);
    }
    m.com({ classe: 'miudo' }, () => {
      for (const s of [-0.78, 0, 0.78]) {
        m.tubo([s, y, 0.56], [s, y + 0.2, 0.42], 0.022, PRETO, 3);
        m.tubo([s, y + 0.2, 0.42], [s, y + 0.42, 0.5], 0.022, PRETO, 3);
        m.tubo([s, y, 0.02], [s, y + 0.42, 0.1], 0.024, PRETO, 3);
        m.tubo([s, y + 0.42, 0.06], [s, y + 1.0, -0.04], 0.022, PRETO, 3);
        if (!s) continue;
        m.tubo([s, y + 0.66, 0.02], [s, y + 0.67, 0.42], 0.018, PRETO, 3);
        m.tubo([s, y + 0.67, 0.42], [s, y + 0.42, 0.5], 0.018, PRETO, 3);
      }
    });
    solido(o, -0.9, 0.9, y, y + 0.45, 0, 0.56);
    for (const s of [-0.48, 0.42]) lugarDeGente(o, 'sentar', s, y + 0.46, 0.28);
  };
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, um);
  if (duplo) m.em({ x, z, dx: -Math.cos(giro), dz: -Math.sin(giro) }, um);
}

/** Par de lixeiras de coleta: placas quadradas, uma verde e outra amarela, no mesmo poste. */
export function lixeira(o: Obrado, x: number, z: number, giro = 0, y = o.chao(x, z)): void {
  const { m } = o;
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => m.com({ classe: 'miudo' }, () => {
    for (const s of [-0.62, 0, 0.62]) m.caixa(s - 0.025, s + 0.025, y, y + 1.08, -0.025, 0.025, PRETO, 'ftedc');
    m.caixa(-0.62, 0.62, y + 1.03, y + 1.08, -0.025, 0.025, PRETO, 'ftcb');
    for (const [s, c] of [[-0.31, '#2f7a3f'], [0.31, '#e0a72a']] as const) {
      const a = acabamento('liso', c, { aspereza: 0.55, sujeira: 0.5 });
      m.caixa(s - 0.25, s + 0.25, y + 0.38, y + 0.94, -0.19, 0.19, a, 'ftedb');
      m.caixa(s - 0.27, s + 0.27, y + 0.94, y + 0.98, -0.21, 0.21, a, 'ftedcb');
      m.placa(s - 0.17, s + 0.17, y + 0.78, y + 0.9, 0.195, PRETO);
      m.placa(s - 0.11, s + 0.11, y + 0.5, y + 0.7, 0.195, LEITE);
    }
  }));
}

/** Floreira comprida de concreto, com a grade escura em cima e planta de verdade. */
export function floreira(o: Obrado, x: number, z: number, giro: number, l = 2.3, w = 0.75, h = 0.5, semente = 1): void {
  const { m } = o;
  const y = o.chao(x, z);
  const r = sorteio(semente * 97 + 5);
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => {
    m.caixa(-l / 2, l / 2, y - 0.25, y + h, -w / 2, w / 2, CONCRETO, 'ftedc', { topo: y + h });
    m.piso(-l / 2 + 0.09, l / 2 - 0.09, y + h + 0.01, -w / 2 + 0.09, w / 2 - 0.09, acabamento('terra'));
    solido(o, -l / 2, l / 2, y - 0.1, y + h, -w / 2, w / 2);
    if (m.simples) return;
    for (let i = 0; i < 4; i++) moita(m, -l / 2 + 0.35 + (i * (l - 0.7)) / 3, y + h, (r() - 0.5) * 0.2, 0.42, 0.5, i % 2 ? 'canteiro' : 'larga', r, 5);
    m.com({ classe: 'miudo' }, () => {
      for (const t of [0.28, 0.5]) m.caixa(-l / 2, l / 2, y + h + t, y + h + t + 0.03, -w / 2 + 0.02, -w / 2 + 0.05, PRETO, 'ftcb');
      for (let i = 0; i <= 5; i++) { const a = -l / 2 + 0.02 + ((l - 0.04) * i) / 5; m.caixa(a - 0.012, a + 0.012, y + h, y + h + 0.52, -w / 2 + 0.02, -w / 2 + 0.045, PRETO, 'fted'); }
    });
  });
}

/** Portal estreito de arco, com cornija reta: ficam em fila de um lado do chafariz. */
export function portal(o: Obrado, x: number, z: number, a: number, cal: Acabamento, l = 1.24, h = 2.55): void {
  const { m } = o;
  const y = o.chao(x, z);
  const [e, g] = [l / 2, 0.24];
  m.em({ x, z, dx: -Math.sin(a), dz: Math.cos(a) }, () => {
    if (m.simples) return m.caixa(-e, e, y, y + h, -g, g, cal, 'ftdec');
    arcada(m, -e, e, y - 0.2, y + h - 0.2, g, g * 2, [{ x: 0, l: 0.74, reta: 1.78 }], cal, 6);
    for (const s of [-1, 1]) m.face(s < 0 ? [[-e, y - 0.2, -g], [-e, y - 0.2, g], [-e, y + h - 0.2, g], [-e, y + h - 0.2, -g]] : [[e, y - 0.2, g], [e, y - 0.2, -g], [e, y + h - 0.2, -g], [e, y + h - 0.2, g]], cal, { topo: y + h - 0.2 });
    m.caixa(-e - 0.07, e + 0.07, y + h - 0.2, y + h, -g - 0.07, g + 0.07, cal, 'ftedcb', { topo: y + h });
    for (const s of [-1, 1]) { m.caixa(s * (e - 0.13) - 0.16, s * (e - 0.13) + 0.16, y - 0.1, y + 0.16, -g - 0.04, g + 0.04, cal, 'ftedc'); solido(o, s * (e - 0.12) - 0.13, s * (e - 0.12) + 0.13, y - 0.2, y + h, -g, g); }
  });
}

/** Corrimão de cano, com um apoio a cada passo, pela linha de pontos dada no mapa (altura do piso). */
export function corrimao(o: Obrado, pontos: readonly P3[], a: Acabamento, h = 0.92): void {
  const { m } = o;
  m.com({ classe: 'miudo' }, () => pontos.forEach((p, i) => {
    m.tubo(p, [p[0], p[1] + h, p[2]], 0.024, a, 5);
    const q = pontos[i + 1];
    if (!q) return;
    for (const k of [h, h * 0.55]) m.tubo([p[0], p[1] + k, p[2]], [q[0], q[1] + k, q[2]], 0.024, a, 5);
  }));
}
