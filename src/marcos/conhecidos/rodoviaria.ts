import { type Acabamento, acabamento } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { INTERIORES, type Interior } from '../interiores';
import { ACM, ALUMINIO, BRANCO, PRETO, escrever, luminaria } from '../pecas';
import { type Marco, type Obrado, solido } from './marco';

/*
 * Terminal rodoviário: prédio baixo e comprido com testeira azul canelada em toda a volta, fileira de empenas em
 * cima (azuis ou de treliça amarela com vidro), pirâmide de chapa no meio, colunas amarelas em V, painéis laranja e
 * muro de pedra na ponta baixa. Contorno do OpenStreetMap; o jeito das coisas foi olhado em fotos de licença livre.
 * Base local: x ao longo da calçada dos táxis, z para ela; do outro lado encostam os ônibus.
 */
const F: Ponto = [-798.41, -505.14];
const D = { dx: 0.75398, dz: -0.6569 };
const [L, W] = [93.68, 33.77];
const mapa = (x: number, z: number): Ponto => [F[0] + x * D.dx - z * D.dz, F[1] + x * D.dz + z * D.dx];

const AZUL = acabamento('fibrocimento', '#2f6cb4', { aspereza: 0.7, sujeira: 0.3, baixo: 'mofo', falha: 0.12 });
const AZUL_LISO = acabamento('liso', '#2b63a6', { aspereza: 0.6, sujeira: 0.35 });
const AMARELO = acabamento('liso', '#e0aa22', { aspereza: 0.6, sujeira: 0.35 });
const CHAPA = acabamento('fibrocimento', '#b9c0c2', { aspereza: 0.65, baixo: 'mofo', falha: 0.2, sujeira: 0.5 });
const LARANJA = acabamento('liso', '#cf6a2a', { aspereza: 0.75, sujeira: 0.35 });
const FORRO = acabamento('liso', '#c9ccca', { aspereza: 0.9 });
const PISO = acabamento('lajota', '#b9b4aa', { sujeira: 0.4 });
const PEDRA = acabamento('pedra', '#b98a72', { sujeira: 0.5 });
const CORPO = { x0: 3, x1: L - 3, z0: -23, z1: -8.5 };
const EMPENAS = 8;

export const rodoviaria: Marco = {
  id: 'rodoviaria',
  nome: 'Terminal rodoviário',
  centro: mapa(L / 2, -W / 2),
  raio: 56,
  ocupa: [[mapa(-1, 1), mapa(L + 1, 1), mapa(L + 1, -W - 1), mapa(-1, -W - 1)]],
  pisos: [[mapa(-0.6, 3.5), mapa(L + 0.6, 3.5), mapa(L + 0.6, -W), mapa(-0.6, -W)]],
  paredes: [[mapa(CORPO.x0, CORPO.z1), mapa(CORPO.x1, CORPO.z1), mapa(CORPO.x1, CORPO.z0), mapa(CORPO.x0, CORPO.z0)]],
  erguer,
};

function erguer(o: Obrado): void {
  const { m, chao } = o;
  const alturas = (...zs: number[]) => zs.flatMap((z) => [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t) => chao(...mapa(L * t, z))));
  const frente = Math.max(...alturas(0, CORPO.z1 / 2, CORPO.z1)) + 0.12;
  const fundo = Math.max(...alturas(-W, CORPO.z0 - 5, CORPO.z0)) + 0.16;
  m.com({ solo: frente - 0.2, semente: 0.61 }, () => m.em({ x: F[0], z: F[1], dx: D.dx, dz: D.dz }, () => {
    pisos(o, frente, fundo);
    corpo(o, frente, fundo);
    cobertura(o, frente);
    colunas(o, frente, fundo);
    moveis(o, frente, fundo);
  }));
}

function pisos(o: Obrado, y: number, yf: number): void {
  const { m, chao } = o;
  m.marcar('piso');
  const base = Math.min(...[0, 0.5, 1].flatMap((t) => [chao(...mapa(L * t, 0)), chao(...mapa(L * t, -W))])) - 1;
  // calçada que desce da plataforma até a rua dos táxis
  const n = m.simples ? 4 : 12;
  m.com({ classe: 'chao', solo: -99 }, () => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [-0.6 + ((L + 1.2) * i) / n, -0.6 + ((L + 1.2) * (i + 1)) / n];
      const rua = (x: number): P3 => { const [mx, mz] = mapa(x, 3.5); return [x, chao(mx, mz) + 0.14, 3.5]; };
      m.face([rua(a), rua(b), [b, y, 0], [a, y, 0]], acabamento('petitPave'));
    }
    for (let i = 0; i < n; i++) {
      const [a, b] = [(L * i) / n, (L * (i + 1)) / n];
      m.piso(a, b, y, CORPO.z1, 0, PISO);
      m.piso(a, b, yf, -W, CORPO.z0, PISO);
      // faixa amarela na beira em que o ônibus encosta
      m.piso(a, b, yf + 0.008, -W + 0.35, -W + 0.55, AMARELO);
    }
    for (const [a, b] of [[0, CORPO.x0], [CORPO.x1, L]] as const) m.face([[a, y, CORPO.z1], [b, y, CORPO.z1], [b, yf, CORPO.z0], [a, yf, CORPO.z0]], PISO);
  });
  m.caixa(0, L, base, yf, -W, -W + 0.01, CONCRETO, 't');
  for (const [x, f] of [[0, 'e'], [L, 'd']] as const) m.caixa(x - 0.01, x + 0.01, base, Math.min(y, yf), -W, 0, PEDRA, f);
  // na ponta baixa, muro de pedra avermelhada
  m.caixa(L - 0.4, L, base, y + 0.9, -W + 6, -1, PEDRA, 'ftdec', { topo: y + 0.9 });
  solido(o, L - 0.4, L, base, y + 0.9, -W + 6, -1);
}

const LOJAS: readonly Interior[] = ['lanchonete', 'conveniencia', 'recepcao', 'papelaria', 'lanchonete', 'farmacia', 'recepcao', 'padaria'];

function corpo(o: Obrado, y: number, yf: number): void {
  const { m, x } = o;
  m.marcar('corpo');
  const { x0, x1, z0, z1 } = CORPO;
  const teto = y + 4.7;
  const base = Math.min(y, yf) - 0.5;
  for (const s of [1, -1] as const) {
    const piso = s > 0 ? y : yf;
    // x corre da esquerda para a direita de quem olha
    m.em({ x: s > 0 ? 0 : L, z: s > 0 ? z1 : z0, dx: s, dz: 0 }, () => {
      const l = x1 - x0;
      const n = 14;
      const p = l / n;
      m.placa(x0, x1, base, piso + 3.3, 0, LARANJA, { topo: piso + 3.3 });
      m.placa(x0, x1, piso + 3.3, teto, 0, PRETO);
      for (let i = 0; i < n; i++) {
        const [a, b] = [x0 + p * i + 0.35, x0 + p * (i + 1) - 0.35];
        const qual = (i * 3 + (s > 0 ? 0 : 1)) % LOJAS.length;
        const passagem = i === 4 || i === 9;
        const alto = passagem ? 2.9 : 2.7;
        x.vitrine(m, a, b, piso + (passagem ? 0 : 0.75), piso + alto, 0.02, INTERIORES.indexOf(passagem ? 'recepcao' : LOJAS[qual]!), piso, [a - 0.3, b + 0.3], 0.9, passagem);
        if (m.simples) continue;
        m.com({ classe: 'miudo' }, () => {
          const e = passagem ? 0 : 0.75;
          for (const q of [a, (a + b) / 2, b]) if (!passagem || q !== (a + b) / 2) m.caixa(q - 0.05, q + 0.05, piso + e, piso + alto, 0, 0.1, PRETO, 'fed');
          m.caixa(a - 0.05, b + 0.05, piso + alto, piso + alto + 0.09, 0, 0.1, PRETO, 'fcb');
          if (!passagem) m.caixa(a - 0.05, b + 0.05, piso + 0.68, piso + 0.76, 0, 0.14, PRETO, 'fcb');
          // veneziana escura em cima
          for (let h = 0; h < 5; h++) m.placa(a - 0.3, b + 0.3, piso + 3.5 + h * 0.22, piso + 3.58 + h * 0.22, 0.02, acabamento('liso', '#5a6064', { aspereza: 0.7 }));
        });
        if (passagem) escrever(o, s > 0 ? 'EMBARQUE' : 'DESEMBARQUE', a, b, piso + 2.98, piso + 3.24, 0.02, '#ffffff', { brilho: 0.6 });
      }
    });
  }
  // cabeceiras brancas
  m.caixa(x0, x1, base, teto, z0, z1, BRANCO, 'ed', { topo: teto });
}

function cobertura(o: Obrado, y: number): void {
  const { m } = o;
  m.marcar('cobertura');
  const [y0, y1] = [y + 4.1, y + 5.55];
  const [a0, a1, b0, b1] = [-0.8, L + 0.8, -W - 0.8, 0.8];
  // testeira azul em volta, inclinada para dentro embaixo
  const lado = (l: number) => {
    const n = m.simples ? 1 : Math.max(1, Math.round(l / 12));
    for (let i = 0; i < n; i++) m.placa((l * i) / n, (l * (i + 1)) / n, y0, y1, 0, AZUL);
    m.com({ luz: 0.7 }, () => m.face([[1.1, y0 - 0.45, -1.1], [l - 1.1, y0 - 0.45, -1.1], [l, y0, 0], [0, y0, 0]], AZUL_LISO));
    m.placa(0, l, y1, y1 + 0.1, 0.03, BRANCO);
  };
  const canto: readonly Ponto[] = [[a0, b1], [a1, b1], [a1, b0], [a0, b0]];
  canto.forEach((p, i) => m.entre(p, canto[(i + 1) % 4]!, lado));
  m.com({ luz: 0.6 }, () => m.piso(a0 + 1.1, a1 - 1.1, y0 - 0.45, b0 + 1.1, b1 - 1.1, FORRO, true));
  m.piso(a0, a1, y1, b0, b1, CHAPA);
  // empenas em fila, com o telhado correndo até os ônibus
  const p = (a1 - a0) / EMPENAS;
  const h = 2.7;
  for (let i = 0; i < EMPENAS; i++) {
    const [e, d] = [a0 + p * i, a0 + p * (i + 1)];
    const x = (e + d) / 2;
    const cume = y1 + h;
    const [f, t] = [b1 - 0.15, b0 + 0.15];
    m.face([[e, y1, f], [x, cume, f], [x, cume, t], [e, y1, t]], CHAPA, { girar: true });
    m.face([[x, cume, f], [d, y1, f], [d, y1, t], [x, cume, t]], CHAPA, { girar: true });
    const cheia = i % 3 === 0 || i === EMPENAS - 1;
    for (const s of [1, -1]) {
      m.em({ x, z: s > 0 ? f : t, dx: s, dz: 0 }, () => {
        const w = p / 2;
        if (cheia) m.face([[-w, y1, 0], [w, y1, 0], [0, cume, 0]], AZUL);
        else {
          m.com({ classe: 'vidro' }, () => m.face([[-w, y1, -0.1], [w, y1, -0.1], [0, cume, -0.1]], acabamento('liso', '#8fa3ad'), { uvs: [[0, 0], [1, 0], [0.5, 1]], dados: [0, 1, 2].map(() => [w * 2, h, 0.3, 0.1]) }));
          if (!m.simples) for (let k = -3; k <= 3; k++) {
            const q = (w * k) / 4;
            m.tubo([q, y1, 0], [q, y1 + h * (1 - Math.abs(q) / w), 0], 0.05, AMARELO, 4);
            if (k < 3) m.tubo([q, y1, 0], [q + w / 4, y1 + h * (1 - Math.abs(q + w / 4) / w), 0], 0.04, AMARELO, 4);
          }
        }
        for (const l of [-1, 1]) m.tubo([l * w, y1 + 0.05, 0.03], [0, cume + 0.05, 0.03], 0.11, cheia ? AZUL_LISO : AMARELO, m.simples ? 3 : 5);
      });
    }
  }
  // pirâmide de chapa por cima do saguão
  const [px, pz, k] = [L * 0.5, -W / 2, 8.6];
  const c: P3[] = [[px - k, y1 + 1.2, pz + k], [px + k, y1 + 1.2, pz + k], [px + k, y1 + 1.2, pz - k], [px - k, y1 + 1.2, pz - k]];
  c.forEach((q, i) => m.face([q, c[(i + 1) % 4]!, [px, y1 + 7.6, pz]], CHAPA));
  for (const q of c) m.tubo(q, [px, y1 + 7.6, pz], 0.09, ALUMINIO, 4);
  escrever(o, 'TERMINAL RODOVIÁRIO', L / 2 - 9, L / 2 + 9, y0 + 0.28, y1 - 0.25, b1 + 0.03, '#f4f2ea', { relevo: 0.1, brilho: 0.7 });
}

/** Colunas amarelas em V, na divisa das empenas, dos dois lados. */
function colunas(o: Obrado, y: number, yf: number): void {
  const { m } = o;
  m.marcar('colunas');
  const topo = y + 3.7;
  const n = m.simples ? 4 : 8;
  for (let i = 0; i <= EMPENAS; i++) {
    const x = Math.min(Math.max((L * i) / EMPENAS, 1), L - 1);
    for (const [z, piso, cor] of [[-1.6, y, AMARELO], [-W + 1.6, yf, i % 2 ? AMARELO : acabamento('liso', '#8f9698', { aspereza: 0.7, sujeira: 0.4 })]] as [number, number, Acabamento][]) {
      for (const s of i === 0 ? [1] : i === EMPENAS ? [-1] : [-1, 1]) m.tubo([x, piso + 0.45, z], [x + s * 1.7, topo + 0.1, z], 0.17, cor, n);
      m.caixa(x - 0.38, x + 0.38, piso - 0.2, piso + 0.55, z - 0.38, z + 0.38, CONCRETO, 'ftedc', { topo: piso + 0.55 });
      solido(o, x - 0.38, x + 0.38, piso - 0.2, piso + 2, z - 0.38, z + 0.38);
      if (!m.simples && i < EMPENAS) luminaria(o, x + L / EMPENAS / 2, topo - 0.06, z - Math.sign(z + W / 2) * 1.6, 0.6);
    }
  }
}

function moveis(o: Obrado, y: number, yf: number): void {
  const { m } = o;
  if (m.simples) return;
  m.marcar('moveis');
  // números das plataformas, para quem chega de ônibus e para quem espera
  (['1', '2', '3', '4', '5', '6', '7', '8'] as const).forEach((t, i) => {
    const x = (L * (i + 0.5)) / 8;
    m.caixa(x - 0.4, x + 0.4, yf + 2.75, yf + 3.45, -W + 0.9, -W + 1.05, ACM('#2b63a6'), 'ftedcb');
    escrever(o, t, x - 0.35, x + 0.35, yf + 2.83, yf + 3.37, -W + 1.055, '#ffffff', { brilho: 0.6 });
    m.em({ x, z: -W + 0.9, dx: -1, dz: 0 }, () => escrever(o, t, -0.35, 0.35, yf + 2.83, yf + 3.37, 0.005, '#ffffff', { brilho: 0.6 }));
    m.caixa(x - 1.1, x + 1.1, yf, yf + 0.16, -W + 0.02, -W + 0.3, AMARELO, 'ftedc');
  });
  // fileiras de assento azul na espera
  const assento = acabamento('liso', '#2d5f9e', { aspereza: 0.5, sujeira: 0.2 });
  m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i < 10; i++) {
      const x = 6 + i * 8.6;
      m.caixa(x - 1.35, x + 1.35, yf + 0.36, yf + 0.41, -W + 5.4, -W + 5.5, ALUMINIO, 'ftedb');
      for (let k = 0; k < 4; k++) {
        const q = x - 1.05 + k * 0.7;
        m.caixa(q - 0.28, q + 0.28, yf + 0.42, yf + 0.47, -W + 5.2, -W + 5.7, assento, 'ftedcb');
        m.caixa(q - 0.28, q + 0.28, yf + 0.5, yf + 0.88, -W + 5.7, -W + 5.74, assento, 'ftedc');
      }
      for (const q of [-1.1, 1.1]) m.tubo([x + q, yf, -W + 5.45], [x + q, yf + 0.38, -W + 5.45], 0.03, ALUMINIO, 5);
    }
  });
  // postes altos de quatro lâmpadas na calçada dos táxis
  for (const x of [14, 47, 80]) {
    const [mx, mz] = mapa(x, 3);
    const b = o.chao(mx, mz);
    m.tubo([x, b - 0.2, 3], [x, b + 10, 3], 0.11, ALUMINIO, 7, 0.07);
    solido(o, x - 0.12, x + 0.12, b, b + 10, 2.88, 3.12);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      m.tubo([x, b + 9.7, 3], [x + dx * 0.9, b + 10.1, 3 + dz * 0.9], 0.04, ALUMINIO, 4);
      m.caixa(x + dx * 1.15 - 0.3, x + dx * 1.15 + 0.3, b + 10.05, b + 10.17, 3 + dz * 1.15 - 0.3, 3 + dz * 1.15 + 0.3, ALUMINIO);
    }
  }
  // placa do ponto de táxi
  const [tx, tz] = [58, 2.7];
  const b = o.chao(...mapa(tx, tz));
  m.tubo([tx, b, tz], [tx, b + 2.6, tz], 0.03, ALUMINIO, 6);
  m.caixa(tx - 0.45, tx + 0.45, b + 2.1, b + 2.6, tz - 0.02, tz + 0.02, ACM('#e0aa22'));
  escrever(o, 'TÁXI', tx - 0.4, tx + 0.4, b + 2.17, b + 2.53, tz + 0.025, '#1f2224');
  m.em({ x: tx, z: tz, dx: -1, dz: 0 }, () => escrever(o, 'TÁXI', -0.4, 0.4, b + 2.17, b + 2.53, 0.025, '#1f2224'));
}
