import { numeroDaJanela } from '../../noite/janelas';
import { type Acabamento, acabamento } from '../camadas';
import type { Malha, P3 } from '../malha';
import { GRANITO, type Paleta, type Sorte, chance, entre, escolher } from './paleta';
import type { Vao } from './paredes';

export type TipoJanela = 'correr' | 'veneziana' | 'madeira' | 'basculante' | 'fixa';

/**
 * Folha de vidro com o quarto falso atrás; cada uma fica um tico torta, como na vida real. `meio` é o meio da janela inteira, quando
 * ela tem mais folhas: todas acendem juntas de noite. Nulo é janela que nunca acende.
 */
export function vidro(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, r: Sorte, cortina: number, meio: readonly [number, number] | null = [(x0 + x1) / 2, (y0 + y1) / 2]): void {
  const [a, b] = [(r() - 0.5) * 0.02, (r() - 0.5) * 0.02];
  const n: P3 = [a, b, 1];
  // a sorte da folha na parte quebrada, no meio do degrau que o material lê, e o número da janela na inteira
  const d = [x1 - x0, y1 - y0, (meio ? numeroDaJanela((a, b) => m.noMapa(a, b), ...meio) : 0) + (Math.floor(r() * 997) + 0.5) / 997, cortina] as const;
  m.com({ classe: 'vidro' }, () => m.placa(x0, x1, y0, y1, z, acabamento('liso'), { normais: [n, n, n, n], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], dados: [d, d, d, d] }));
}

/** Quadro de esquadria: quatro perfis em volta do vão. */
function quadro(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, e: number, a: Acabamento, fundo = 0.045): void {
  m.caixa(x0, x0 + e, y0, y1, z - fundo, z, a, 'fd');
  m.caixa(x1 - e, x1, y0, y1, z - fundo, z, a, 'fe');
  m.caixa(x0 + e, x1 - e, y1 - e, y1, z - fundo, z, a, 'fb');
  m.caixa(x0 + e, x1 - e, y0, y0 + e, z - fundo, z, a, 'fc');
}

/** Grade de ferro: barras em pé, travessas e, às vezes, um losango no meio. */
export function grade(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, a: Acabamento, passo = 0.115): void {
  m.com({ classe: 'miudo' }, () => {
    const n = Math.max(2, Math.round((x1 - x0) / passo));
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      m.caixa(x - 0.007, x + 0.007, y0, y1, z - 0.014, z, a, 'fed');
    }
    const k = Math.max(2, Math.round((y1 - y0) / 0.42) + 1);
    for (let i = 0; i < k; i++) {
      const y = y0 + ((y1 - y0 - 0.02) * i) / (k - 1);
      m.caixa(x0, x1, y, y + 0.022, z - 0.018, z + 0.004, a, 'fcb');
    }
  });
}

/** Janela recuada, com esquadria, vidro que reflete, peitoril de pedra e, se for o caso, grade ou veneziana. */
export function janela(p: Paleta, r: Sorte, tipo: TipoJanela, o: { grade?: boolean; peitoril?: Acabamento; fechada?: boolean } = {}): NonNullable<Vao['desenhar']> {
  const cortina = chance(r, 0.25) ? 1 : chance(r, 0.2) ? 0 : entre(r, 0.25, 0.75);
  return (m, v) => {
    const { x0, x1, y0, y1, recuo } = v;
    const [l, z, e] = [x1 - x0, -recuo + 0.045, 0.04];
    const a = p.esquadria;
    const meio = [(x0 + x1) / 2, (y0 + y1) / 2] as const;
    m.com({ classe: 'miudo' }, () => quadro(m, x0, x1, y0, y1, z, e, a));
    if (tipo === 'veneziana') {
      // três folhas: duas de palheta e uma de vidro, no trilho de fora e no de dentro
      const f = l / 3;
      const qual = Math.floor(r() * 3);
      for (let i = 0; i < 3; i++) {
        const [a0, a1] = [x0 + f * i + 0.01, x0 + f * (i + 1) - 0.01];
        const zi = z - (i === qual && !o.fechada ? 0.03 : 0.012);
        if (i === qual && !o.fechada) vidro(m, a0, a1, y0 + e, y1 - e, zi - 0.02, r, cortina, meio);
        else m.placa(a0, a1, y0 + e, y1 - e, zi - 0.014, { ...a, camada: 'enrolar' }, { aperto: 1.35 });
        m.com({ classe: 'miudo' }, () => quadro(m, a0, a1, y0 + 0.02, y1 - 0.02, zi, 0.05, a, 0.03));
      }
    } else if (tipo === 'madeira') {
      vidro(m, x0 + e, x1 - e, y0 + e, y1 - e, z - 0.03, r, cortina, meio);
      m.com({ classe: 'miudo' }, () => {
        // cruzeta de pinázios
        const xm = (x0 + x1) / 2;
        m.caixa(xm - 0.03, xm + 0.03, y0 + e, y1 - e, z - 0.03, z - 0.002, a, 'fed');
        for (const t of [0.36, 0.7]) m.caixa(x0 + e, x1 - e, y0 + (y1 - y0) * t, y0 + (y1 - y0) * t + 0.025, z - 0.03, z - 0.01, a, 'fcb');
      });
      // folhas de veneziana abertas contra a parede, cada uma num ângulo
      const folha = l / 2 - 0.02;
      for (const s of [-1, 1]) {
        const abre = o.fechada ? 0.02 : entre(r, 0.03, 0.16);
        const [de, ate] = s < 0 ? [x0 - folha, x0] : [x1, x1 + folha];
        const pts: P3[] = s < 0
          ? [[de, y0, abre], [ate, y0, 0.03], [ate, y1, 0.03], [de, y1, abre]]
          : [[de, y0, 0.03], [ate, y0, abre], [ate, y1, abre], [de, y1, 0.03]];
        m.face(pts, { ...p.esquadria, camada: 'enrolar' }, { aperto: 1.1 });
        m.com({ classe: 'miudo' }, () => {
          for (const [q0, q1] of [[0, 0.055], [0.945, 1]] as const) {
            const no = (t: number): P3 => [de + (ate - de) * t, 0, (s < 0 ? abre + (0.03 - abre) * t : 0.03 + (abre - 0.03) * t) + 0.012];
            const [c, d] = [no(q0), no(q1)];
            m.face([[c[0], y0, c[2]], [d[0], y0, d[2]], [d[0], y1, d[2]], [c[0], y1, c[2]]], a);
          }
          const beira = s < 0 ? de : ate;
          m.face(s < 0 ? [[beira, y0, 0], [beira, y0, abre + 0.012], [beira, y1, abre + 0.012], [beira, y1, 0]] : [[beira, y0, abre + 0.012], [beira, y0, 0], [beira, y1, 0], [beira, y1, abre + 0.012]], a);
        });
      }
    } else {
      const folhas = tipo === 'fixa' ? Math.max(1, Math.round(l / 1.1)) : tipo === 'basculante' ? 1 : l > 1.7 ? 4 : 2;
      for (let i = 0; i < folhas; i++) {
        const [a0, a1] = [x0 + (l * i) / folhas, x0 + (l * (i + 1)) / folhas];
        const frente = folhas > 1 && (i === 0 || i === folhas - 1) ? 0 : 0.02;
        vidro(m, a0 + 0.02, a1 - 0.02, y0 + e * 0.6, y1 - e * 0.6, z - 0.03 - frente, r, tipo === 'basculante' ? 1 : cortina, meio);
        if (tipo !== 'fixa') m.com({ classe: 'miudo' }, () => quadro(m, a0 + 0.004, a1 - 0.004, y0 + 0.02, y1 - 0.02, z - 0.008 - frente, 0.045, a, 0.03));
        else if (i > 0) m.com({ classe: 'miudo' }, () => m.caixa(a0 - 0.02, a0 + 0.02, y0, y1, z - 0.04, z, a, 'fed'));
      }
      if (tipo === 'basculante') m.com({ classe: 'miudo' }, () => {
        for (const t of [0.33, 0.66]) m.caixa(x0, x1, y0 + (y1 - y0) * t, y0 + (y1 - y0) * t + 0.03, z - 0.03, z + 0.006, a, 'fcb');
      });
    }
    // peitoril com pingadeira, passando dos lados e da frente da parede
    const q = o.peitoril ?? GRANITO;
    m.caixa(x0 - 0.05, x1 + 0.05, y0 - 0.035, y0, -0.01, 0.045, q, 'fedcb');
    m.piso(x0, x1, y0 + 0.002, -recuo, 0, q);
    if (o.grade) grade(m, x0 + 0.01, x1 - 0.01, y0 + 0.01, y1 - 0.01, -0.02, p.ferro);
  };
}

/** Porta de uma folha, com batente, almofada e puxador; `vidrada` deixa um rasgo de vidro. */
export function porta(p: Paleta, r: Sorte, vidrada = chance(r, 0.3)): NonNullable<Vao['desenhar']> {
  return (m, { x0, x1, y0, y1, recuo }) => {
    const z = -recuo + 0.05;
    m.abertura('porta', x0, x1, y0, y1, recuo);
    m.com({ classe: 'miudo' }, () => quadro(m, x0, x1, y0 - 0.02, y1, z + 0.02, 0.05, p.esquadria));
    const [a, b, c, d] = [x0 + 0.05, x1 - 0.05, y0 + 0.01, y1 - 0.05];
    if (vidrada) {
      vidro(m, a + 0.12, b - 0.12, c + 0.9, d - 0.12, z - 0.02, r, 1);
      m.caixa(a, a + 0.12, c, d, z - 0.04, z, p.porta, 'fd');
      m.caixa(b - 0.12, b, c, d, z - 0.04, z, p.porta, 'fe');
      m.caixa(a + 0.12, b - 0.12, d - 0.12, d, z - 0.04, z, p.porta, 'fb');
      m.caixa(a + 0.12, b - 0.12, c, c + 0.9, z - 0.04, z, p.porta, 'fc');
    } else {
      m.placa(a, b, c, d, z, p.porta);
      m.com({ classe: 'miudo' }, () => {
        for (const [e, f] of [[0.1, 0.42], [0.5, 0.92]] as const) m.caixa(a + 0.1, b - 0.1, c + (d - c) * e, c + (d - c) * f, z, z + 0.014, p.porta, 'fedcb');
      });
    }
    m.com({ classe: 'miudo' }, () => {
      m.caixa(b - 0.09, b - 0.05, c + 0.95, c + 1.13, z, z + 0.012, INOX, 'fedcb');
      m.tubo([b - 0.17, c + 1.07, z + 0.05], [b - 0.05, c + 1.07, z + 0.05], 0.009, INOX, 5);
    });
    m.caixa(x0, x1, y0 - 0.03, y0 + 0.012, -recuo, 0.03, GRANITO, 'fc');
  };
}
const INOX = acabamento('liso', '#a9a9a6', { aspereza: 0.4, metal: true });

export type TipoPortao = 'ripado' | 'tubos' | 'chapa' | 'lambril';

/** Portão de carro ou de gente, no plano z = 0 da base, com o carro da rua batendo nele de frente. */
export function portao(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, tipo: TipoPortao, a: Acabamento): void {
  const e = 0.05;
  m.caixa(x0, x0 + e, y0, y1, z - 0.05, z, a, 'fedt');
  m.caixa(x1 - e, x1, y0, y1, z - 0.05, z, a, 'fedt');
  m.caixa(x0 + e, x1 - e, y1 - e, y1, z - 0.05, z, a, 'fcbt');
  m.caixa(x0 + e, x1 - e, y0 + 0.03, y0 + 0.03 + e, z - 0.05, z, a, 'fcbt');
  const [a0, a1, b0, b1] = [x0 + e, x1 - e, y0 + 0.08, y1 - e];
  if (tipo === 'chapa' || tipo === 'lambril') {
    m.placa(a0, a1, b0, b1, z - 0.02, tipo === 'chapa' ? a : { ...a, camada: 'enrolar' }, tipo === 'lambril' ? { girar: true, aperto: 0.55 } : {});
    m.com({ classe: 'miudo' }, () => {
      const n = Math.max(1, Math.round((a1 - a0) / 1));
      for (let i = 1; i < n; i++) m.caixa(a0 + ((a1 - a0) * i) / n - 0.02, a0 + ((a1 - a0) * i) / n + 0.02, b0, b1, z - 0.02, z, a, 'fed');
      m.caixa(a0, a1, (b0 + b1) / 2 - 0.02, (b0 + b1) / 2 + 0.02, z - 0.02, z, a, 'fcb');
    });
  } else if (tipo === 'ripado') {
    const n = Math.round((b1 - b0) / 0.125);
    for (let i = 0; i < n; i++) {
      const y = b0 + ((b1 - b0) * i) / n;
      m.caixa(a0, a1, y + 0.012, y + 0.112, z - 0.035, z - 0.012, a, 'fcb');
    }
  } else {
    const n = Math.round((a1 - a0) / 0.105);
    for (let i = 0; i < n; i++) {
      const x = a0 + ((a1 - a0) * (i + 0.5)) / n;
      m.caixa(x - 0.012, x + 0.012, b0, b1, z - 0.037, z - 0.013, a, 'fed');
    }
    m.caixa(a0, a1, (b0 + b1) / 2, (b0 + b1) / 2 + 0.03, z - 0.04, z - 0.01, a, 'fcb');
  }
}

/** Porta de aço de enrolar, com as guias, a soleira e a caixa do rolo. Sem cômodo atrás, `escuro` tapa a parte aberta: ali também se bate. */
export function enrolar(a: Acabamento, aberta = 0, escuro?: Acabamento): NonNullable<Vao['desenhar']> {
  return (m, { x0, x1, y0, y1, recuo }) => {
    const z = -recuo + 0.03;
    m.abertura('aco', x0, x1, y0, y1, recuo);
    const baixo = y0 + (y1 - y0) * aberta;
    m.placa(x0, x1, baixo, y1, z, a, { topo: y1, aperto: 0.75 });
    if (aberta && escuro) m.com({ luz: 0.12 }, () => m.placa(x0, x1, y0, baixo, z - 0.01, escuro));
    m.caixa(x0, x1, baixo, baixo + 0.07, z - 0.01, z + 0.025, acabamento('liso', '#6b6c6b', { aspereza: 0.6, metal: true }), 'fcb');
    m.com({ classe: 'miudo' }, () => {
      for (const [p, q] of [[x0, x0 + 0.06], [x1 - 0.06, x1]] as const) m.caixa(p, q, y0, y1, z - 0.02, z + 0.04, acabamento('liso', '#7b7d7d', { aspereza: 0.6, metal: true }), 'fed');
      if (!aberta) m.caixa((x0 + x1) / 2 - 0.09, (x0 + x1) / 2 + 0.09, y0 + 0.1, y0 + 0.16, z, z + 0.03, acabamento('liso', '#3a3a3a', { aspereza: 0.6 }), 'fedcb');
    });
  };
}

export const sortearTipoPortao = (r: Sorte): TipoPortao => escolher(r, ['ripado', 'tubos', 'tubos', 'lambril', 'chapa'] as const);
