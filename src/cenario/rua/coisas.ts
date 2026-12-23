import { SphereGeometry } from 'three';
import { COISAS, type Feitio, type NomeCoisa, rumoDaCoisa } from '../../mapa/coisas';
import type { PedacoRua } from '../../mapa/pedacoRua';
import { type Acabamento, acabamento } from '../camadas';
import { CONCRETO, type Sorte, TIJOLO, ZINCO, chance, entre, escolher } from '../construcao/paleta';
import type { Malha, P3, Quadro } from '../malha';
import { sorteio } from '../ruido';
import { type Escrito, escrever } from './escritos';

const LARANJA = acabamento('liso', '#dd4d14', { aspereza: 0.65, sujeira: 0.25 });
const CLARO = acabamento('liso', '#e9e4d8', { aspereza: 0.7, sujeira: 0.3 });
const SACO = acabamento('liso', '#232428', { aspereza: 0.62 });
const FERRO = acabamento('liso', '#4a4f52', { aspereza: 0.6 });
const RIPA = acabamento('madeira', '#a5713f', { aspereza: 0.8, sujeira: 0.3 });
const AREIA = acabamento('terra', '#f0dcb8');

/** Casca de revolução aberta: `perfil` são pares de raio e altura, de baixo para cima, vista por dentro e por fora. */
function casca(m: Malha, perfil: readonly (readonly [raio: number, y: number])[], de: number, ate: number, fora: Acabamento, dentro: Acabamento): void {
  const n = 12;
  // inclinação da casca em cada anel, tirada dos vizinhos: a luz corre lisa de um para o outro
  const inclina = perfil.map((_, j) => {
    const [a, b] = [perfil[Math.max(0, j - 1)]!, perfil[Math.min(perfil.length - 1, j + 1)]!];
    const l = Math.hypot(a[0] - b[0], b[1] - a[1]);
    return [(b[1] - a[1]) / l, (a[0] - b[0]) / l] as const;
  });
  const no = (j: number, t: number): P3 => [Math.sin(t) * perfil[j]![0], perfil[j]![1], Math.cos(t) * perfil[j]![0]];
  const normal = (j: number, t: number, s: number): P3 => [Math.sin(t) * inclina[j]![0] * s, inclina[j]![1] * s, Math.cos(t) * inclina[j]![0] * s];
  for (let j = 0; j + 1 < perfil.length; j++) for (let i = 0; i < n; i++) {
    const [a, b] = [de + ((ate - de) * i) / n, de + ((ate - de) * (i + 1)) / n];
    const cantos = [[j, a], [j, b], [j + 1, b], [j + 1, a]] as const;
    m.face(cantos.map(([k, t]) => no(k, t)), fora, { normais: cantos.map(([k, t]) => normal(k, t, 1)) });
    const volta = [...cantos].reverse();
    m.com({ luz: 0.65 }, () => m.face(volta.map(([k, t]) => no(k, t)), dentro, { normais: volta.map(([k, t]) => normal(k, t, -1)) }));
  }
}

/** Monte torto deitado no chão, com o meio a `alto`. */
function monte(m: Malha, x: number, z: number, raio: number, alto: number, a: Acabamento, r: Sorte, base = -0.02): void {
  const n = 14;
  const aneis = [[1, 0], [0.72, 0.42], [0.4, 0.8], [0, 1]] as const;
  const torto = Array.from({ length: n }, () => entre(r, 0.86, 1.08));
  const no = (k: number, i: number): P3 => {
    const t = (i / n) * Math.PI * 2;
    const d = raio * aneis[k]![0] * torto[i % n]!;
    return [x + Math.cos(t) * d, base + alto * aneis[k]![1], z - Math.sin(t) * d];
  };
  const inclina = alto / raio;
  const normal = (i: number, k: number): P3 => {
    const t = (i / n) * Math.PI * 2;
    const f = k === 3 ? 0 : inclina;
    return [Math.cos(t) * f, 1, -Math.sin(t) * f];
  };
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
    const cantos = k === 2 ? [[k, i], [k, i + 1], [3, i]] : [[k, i], [k, i + 1], [k + 1, i + 1], [k + 1, i]];
    m.face(cantos.map(([q, j]) => no(q!, j!)), a, { normais: cantos.map(([q, j]) => normal(j!, q!)) });
  }
}

/** Tijolos soltos em volta de um ponto. */
function tijolos(m: Malha, x: number, z: number, raio: number, n: number, y: number, r: Sorte): void {
  for (let i = 0; i < n; i++) {
    const [t, d] = [r() * 6.283, Math.sqrt(r()) * raio];
    const g = r() * 6.283;
    m.em({ x: x + Math.cos(t) * d, z: z + Math.sin(t) * d, dx: Math.cos(g), dz: Math.sin(g) }, () => m.caixa(-0.1, 0.1, y - 0.03, y + entre(r, 0.05, 0.09), -0.05, 0.05, TIJOLO, 'ftedc'));
  }
}

type Desenho = (m: Malha, r: Sorte, f: Feitio) => void;

const plastico = (tom: string): Acabamento => acabamento('liso', tom, { aspereza: 0.55, sujeira: 0.2 });

const DESENHOS: Record<NomeCoisa, Desenho> = {
  lixeira(m, r) {
    // cesto de ferro em dois pés, com o saco do dia dentro
    const [l, f] = [0.35, 0.21];
    for (const x of [-l + 0.12, l - 0.12]) m.tubo([x, 0, 0], [x, 0.52, 0], 0.022, FERRO, 5);
    m.caixa(-l, l, 0.5, 0.52, -f, f, FERRO, 'ftedb');
    for (let k = 0; k < 6; k++) {
      const y = 0.5 + k * 0.105;
      for (const z of [-f, f - 0.02]) m.caixa(-l, l, y, y + 0.03, z, z + 0.02, FERRO, 'ftc');
      for (const x of [-l, l - 0.02]) m.caixa(x, x + 0.02, y, y + 0.03, -f, f, FERRO, 'edc');
    }
    for (const x of [-l, l - 0.02]) for (const z of [-f, f - 0.02]) m.caixa(x, x + 0.02, 0.5, 1.05, z, z + 0.02, FERRO, 'fted');
    for (const x of chance(r, 0.6) ? [-0.14, 0.15] : [entre(r, -0.1, 0.1)]) m.em({ x, z: 0, dx: 1, dz: 0 }, () => m.tubo([0, 0.53, 0], [entre(r, -0.03, 0.03), entre(r, 0.86, 1), 0], 0.17, SACO, 9, 0.09, true));
  },
  cone(m) {
    m.caixa(-0.18, 0.18, 0, 0.035, -0.18, 0.18, acabamento('liso', '#26272a'), 'ftedc');
    const raio = (y: number) => 0.135 - (y / 0.7) * 0.105;
    for (const [a, b, claro] of [[0.035, 0.24, 0], [0.24, 0.35, 1], [0.35, 0.44, 0], [0.44, 0.53, 1], [0.53, 0.7, 0]] as const) m.tubo([0, a, 0], [0, b, 0], raio(a), claro ? CLARO : LARANJA, 12, raio(b), b === 0.7);
  },
  cavalete(m) {
    for (const x of [-0.5, 0.5]) for (const s of [-1, 1]) m.tubo([x, 0, s * 0.2], [x, 0.97, s * 0.015], 0.024, RIPA, 4);
    for (const y of [0.42, 0.76]) for (let k = 0; k < 8; k++) {
      const [x, z] = [-0.6 + k * 0.15, 0.02 + (0.97 - y) * 0.19];
      m.caixa(x, x + 0.15, y, y + 0.17, z, z + 0.022, k % 2 ? CLARO : LARANJA, 'ftcb');
    }
  },
  saco(m, r) {
    const g = new SphereGeometry(0.27, 11, 8);
    const p = g.attributes.position!;
    const f = r() * 6;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(z, x);
      // barriga em cima do chão, pregas subindo para o nó
      const k = (0.98 + 0.05 * Math.sin(a * 5 + f) + 0.07 * Math.sin(a * 2 + y * 11 + f)) * (y > 0 ? 1 - (y / 0.27) ** 1.5 * 0.5 : 1);
      p.setXYZ(i, x * k, Math.max(-0.2, y * 0.95) + 0.2, z * k);
    }
    g.computeVertexNormals();
    m.geometria(g, chance(r, 0.25) ? acabamento('liso', '#2f5f96', { aspereza: 0.5 }) : SACO);
    m.tubo([0, 0.43, 0], [entre(r, -0.04, 0.04), 0.52, 0.02], 0.025, SACO, 6, 0.05);
  },
  orelhao(m) {
    const cor = acabamento('liso', '#d8641c', { aspereza: 0.5, sujeira: 0.45 });
    m.tubo([0, 0, 0], [0, 0.03, 0], 0.14, FERRO, 12, 0.14, true);
    m.tubo([0, 0, 0], [0, 1.72, 0], 0.045, FERRO, 10);
    m.caixa(-0.1, 0.1, 1.41, 1.72, -0.14, -0.03, acabamento('liso', '#24508c', { aspereza: 0.55 }));
    m.calado(() => {
      m.caixa(-0.08, -0.03, 1.43, 1.65, -0.19, -0.14, acabamento('liso', '#1b1c1e'));
      m.caixa(0.0, 0.08, 1.44, 1.56, -0.145, -0.135, ZINCO, 'ft');
      // a concha de fibra, aberta para a calçada
      casca(m, [[0.3, 1.42], [0.36, 1.55], [0.39, 1.75], [0.375, 1.98], [0.31, 2.18], [0.19, 2.33], [0.08, 2.4], [0.001, 2.42]], -1.95, 1.95, cor, { ...cor, tinta: [0.86, 0.8, 0.7] });
    });
  },
  mesa(m, _, { tom = '#e6e2d8' }) {
    const a = plastico(tom);
    m.caixa(-0.36, 0.36, 0.7, 0.74, -0.36, 0.36, a);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) m.tubo([x * 0.33, 0, z * 0.33], [x * 0.28, 0.7, z * 0.28], 0.018, a, 4);
  },
  cadeira(m, _, { tom = '#e6e2d8' }) {
    const a = plastico(tom);
    m.caixa(-0.2, 0.2, 0.41, 0.45, -0.2, 0.2, a);
    m.caixa(-0.2, 0.2, 0.45, 0.84, 0.18, 0.21, a);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) m.caixa(x * 0.18 - 0.015, x * 0.18 + 0.015, 0, 0.41, z * 0.18 - 0.015, z * 0.18 + 0.015, a, 'fted');
  },
  bandeirola(m, _, { tom = '#c8321f' }) {
    // base de borracha, mastro curvo e a lona em pé, com uma tarja clara
    m.caixa(-0.2, 0.2, 0, 0.05, -0.2, 0.2, acabamento('liso', '#26272a'), 'ftedc');
    m.tubo([0, 0.05, 0], [0, 2.1, 0], 0.014, FERRO, 5);
    const [lona, tarja] = [plastico(tom), CLARO];
    const pano = (vela: readonly (readonly [number, number])[], a: Acabamento, z: number) => {
      m.face(vela.map(([x, y]): P3 => [x, y, z]), a);
      m.face(vela.map(([x, y]): P3 => [x, y, -z]).reverse(), a);
    };
    pano([[0, 0.45], [0.5, 0.6], [0.54, 1.7], [0.46, 2.1], [0.26, 2.36], [0, 2.42]], lona, 0.012);
    pano([[0.06, 1.0], [0.44, 1.06], [0.46, 1.5], [0.06, 1.44]], tarja, 0.014);
  },
  corrente(m, _, { tom = '#d8a91f', medida = 0, sobe = 0 }) {
    m.tubo([0, -0.05, 0], [0, 0.85, 0], 0.055, plastico(tom), 6, 0.055, true);
    if (!medida) return;
    // a barriga da corrente até o poste seguinte
    const c = (t: number): P3 => [medida * t, sobe * t + 0.78 - Math.sin(Math.PI * t) * 0.24, 0];
    for (let k = 0; k < 5; k++) m.tubo(c(k / 5), c((k + 1) / 5), 0.018, k % 2 ? CLARO : plastico('#e0b01e'), 4);
  },
  banco(m) {
    for (const x of [-0.55, 0.55]) {
      m.caixa(x - 0.05, x + 0.05, 0, 0.4, -0.2, 0.2, CONCRETO);
      m.tubo([x, 0.4, -0.18], [x, 0.84, -0.25], 0.022, FERRO, 5);
    }
    for (let k = 0; k < 4; k++) m.caixa(-0.75, 0.75, 0.4, 0.435, -0.19 + k * 0.105, -0.1 + k * 0.105, RIPA);
    for (let k = 0; k < 2; k++) m.caixa(-0.75, 0.75, 0.55 + k * 0.15, 0.65 + k * 0.15, -0.235 - k * 0.02, -0.21 - k * 0.02, RIPA);
  },
  propaganda(m, r) {
    const e = escolher(r, ['pastel', 'prato', 'corte'] as const satisfies readonly Escrito[]);
    for (const s of [1, -1]) {
      const [p, q] = [0.25 * s, 0.03 * s];
      // de costas para a outra: quem vem de cada lado lê a sua
      const cantos: readonly [P3, P3, P3, P3] = [[-0.3 * s, 0.06, p], [0.3 * s, 0.06, p], [0.3 * s, 0.96, q], [-0.3 * s, 0.96, q]];
      escrever(m, e, cantos);
      m.com({ luz: 0.4 }, () => m.face([cantos[1], cantos[0], cantos[3], cantos[2]], RIPA));
      for (const x of [-0.28, 0.28]) m.tubo([x, 0, p * 1.02], [x, 0.98, q], 0.014, FERRO, 4);
    }
  },
  banca(m) {
    const lata = acabamento('liso', '#2c6b4a', { aspereza: 0.55, sujeira: 0.6 });
    const [l, f, alto] = [1.1, 0.48, 2.12];
    m.caixa(-l, l, 0, 0.1, -f, f, CONCRETO, 'ftedc');
    m.caixa(-l, l, 0.1, alto, -f + 0.03, f, lata, 'fed', { topo: alto });
    // boca virada para a calçada, com o balcão e as revistas penduradas
    m.com({ luz: 0.5 }, () => escrever(m, 'revistas', [[l - 0.08, 0.86, -0.1], [-l + 0.08, 0.86, -0.1], [-l + 0.08, 2.06, -0.1], [l - 0.08, 2.06, -0.1]]));
    m.caixa(-l, l, 0.1, 0.84, -f, -f + 0.03, lata, 't');
    m.caixa(-l, l, 0.82, 0.86, -f, -0.1, CLARO, 'tedc');
    for (const x of [-l, l - 0.07]) m.caixa(x, x + 0.07, 0.86, alto, -f, -0.1, lata, 'fted');
    m.calado(() => {
      m.caixa(-l - 0.12, l + 0.12, alto, alto + 0.08, -f - 0.5, f + 0.06, { ...lata, tinta: [0.86, 0.84, 0.78] }, 'ftedcb');
      m.caixa(-l, l, alto + 0.08, alto + 0.46, f - 0.06, f, lata, 'ftedc');
      escrever(m, 'banca', [[-0.62, alto + 0.09, f + 0.004], [0.62, alto + 0.09, f + 0.004], [0.62, alto + 0.45, f + 0.004], [-0.62, alto + 0.45, f + 0.004]]);
      escrever(m, 'carreto', [[-0.9, 1.5, f + 0.006], [-0.35, 1.5, f + 0.006], [-0.35, 1.74, f + 0.006], [-0.9, 1.74, f + 0.006]]);
    });
  },
  ponto(m) {
    const [pe1, pe2, banco, painel] = COISAS.ponto;
    const azul = acabamento('liso', '#2a4f7c', { aspereza: 0.5, sujeira: 0.35 });
    for (const p of [pe1, pe2]) m.tubo([p.x, 0, p.z], [p.x, 2.34, p.z], 0.05, azul, 8);
    m.caixa(banco.x0, banco.x1, 0.42, 0.47, banco.z0 + 0.03, banco.z1, RIPA);
    for (const x of [-0.75, 0.65]) m.caixa(x - 0.04, x + 0.04, 0, 0.42, -0.34, -0.06, azul, 'fted');
    m.caixa(painel.x0, painel.x1, 0.32, 2.08, painel.z0, painel.z1, azul);
    m.tubo([1.3, 0, 0.36], [1.3, 0.32, 0.36], 0.03, azul, 6);
    escrever(m, 'prato', [[painel.x0 - 0.004, 0.42, painel.z0 + 0.06], [painel.x0 - 0.004, 0.42, painel.z1 - 0.06], [painel.x0 - 0.004, 1.98, painel.z1 - 0.06], [painel.x0 - 0.004, 1.98, painel.z0 + 0.06]]);
    escrever(m, 'corte', [[painel.x1 + 0.004, 0.42, painel.z1 - 0.06], [painel.x1 + 0.004, 0.42, painel.z0 + 0.06], [painel.x1 + 0.004, 1.98, painel.z0 + 0.06], [painel.x1 + 0.004, 1.98, painel.z1 - 0.06]]);
    m.calado(() => {
      // cobertura curva, com a calha de trás mais baixa
      const n = 6;
      const telhado = (i: number, folga: number): readonly [number, number] => { const t = i / n; return [2.3 + Math.sin(t * 1.9 + 0.25) * 0.2 + folga, -0.52 + t * 1.06]; };
      for (let i = 0; i < n; i++) {
        const [[y0, z0], [y1, z1]] = [telhado(i, 0.03), telhado(i + 1, 0.03)];
        m.face([[-1.6, y1, z1], [1.6, y1, z1], [1.6, y0, z0], [-1.6, y0, z0]], azul);
        m.com({ luz: 0.6 }, () => m.face([[1.6, y1 - 0.03, z1], [-1.6, y1 - 0.03, z1], [-1.6, y0 - 0.03, z0], [1.6, y0 - 0.03, z0]], CLARO));
      }
      const [y, z] = telhado(n, 0);
      m.caixa(-1.6, 1.6, y - 0.06, y + 0.05, z - 0.02, z + 0.01, azul);
      m.tubo([-1.3, 2.3, -0.3], [-1.3, 3.05, -0.3], 0.025, ZINCO, 6);
      for (const s of [1, -1]) escrever(m, 'onibus', [[-1.3 - 0.23 * s, 2.62, -0.3 + 0.012 * s], [-1.3 + 0.23 * s, 2.62, -0.3 + 0.012 * s], [-1.3 + 0.23 * s, 3.08, -0.3 + 0.012 * s], [-1.3 - 0.23 * s, 3.08, -0.3 + 0.012 * s]]);
    });
  },
  cacamba(m, r) {
    const cor = acabamento('liso', '#d9a21c', { baixo: 'terra', falha: 0.16, sujeira: 0.7, aspereza: 0.75 });
    const [topo, pe, f, y0, y1] = [1.33, 0.92, 0.78, 0.1, 1.12];
    // casco: laterais em trapézio, pontas inclinadas
    for (const s of [1, -1]) m.face(s > 0 ? [[-pe, y0, f], [pe, y0, f], [topo, y1, f], [-topo, y1, f]] : [[pe, y0, -f], [-pe, y0, -f], [-topo, y1, -f], [topo, y1, -f]], cor, { topo: y1 });
    m.face([[pe, y0, f], [pe, y0, -f], [topo, y1, -f], [topo, y1, f]], cor, { topo: y1 });
    m.face([[-pe, y0, -f], [-pe, y0, f], [-topo, y1, f], [-topo, y1, -f]], cor, { topo: y1 });
    for (const z of [-f, f]) m.tubo([-topo, y1, z], [topo, y1, z], 0.035, cor, 6);
    for (const x of [-topo, topo]) m.tubo([x, y1, -f], [x, y1, f], 0.035, cor, 6);
    // nervuras e os olhais do caminhão
    for (const x of [-0.62, 0, 0.62]) for (const s of [1, -1]) m.caixa(x - 0.04, x + 0.04, y0, y1, Math.min(s * f, s * (f + 0.03)), Math.max(s * f, s * (f + 0.03)), cor, 'fted');
    for (const x of [-0.8, 0.8]) m.caixa(x - 0.05, x + 0.05, 0, y0, -0.7, 0.7, FERRO, 'fted');
    // faixa refletiva
    for (let k = 0; k < 8; k++) m.caixa(-0.9 + k * 0.225, -0.9 + (k + 1) * 0.225, 0.62, 0.7, f + 0.03, f + 0.034, k % 2 ? CLARO : acabamento('liso', '#b3261e', { aspereza: 0.5 }), 'f');
    // carga: terra, caliça e pedaço de tábua, abaixo da borda
    m.com({ solo: 0.6 }, () => {
      m.piso(-topo + 0.04, topo - 0.04, 0.9, -f + 0.02, f - 0.02, acabamento('terra', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.55 }));
      monte(m, -0.25, 0.05, 0.72, 0.26, acabamento('cimentadoVelho', '#ffffff', { baixo: 'terra', falha: 0.45 }), r, 0.9);
      tijolos(m, 0.35, 0, 0.6, 16, 1.0, r);
      m.tubo([0.2, 0.92, -0.5], [1.05, 1.2, 0.35], 0.04, RIPA, 4);
    });
  },
  grade(m) {
    const amarelo = acabamento('liso', '#e3a915', { aspereza: 0.6, sujeira: 0.4 });
    for (const x of [-0.68, 0.68]) m.tubo([x, 0, 0], [x, 1, 0], 0.026, amarelo, 8, 0.026, true);
    for (const y of [0.18, 0.97]) m.tubo([-0.68, y, 0], [0.68, y, 0], 0.02, amarelo, 7);
    for (let k = 1; k < 10; k++) m.tubo([-0.68 + k * 0.136, 0.18, 0], [-0.68 + k * 0.136, 0.97, 0], 0.009, amarelo, 5);
  },
  entulho(m, r) {
    monte(m, 0, 0, 0.82, 0.5, AREIA, r);
    m.calado(() => {
      tijolos(m, 0.55, 0.12, 0.42, 9, 0.02, r);
      // pilha de tijolo de seis furos, baixa
      for (let k = 0; k < 2; k++) for (let i = 0; i < 4 - k; i++) m.caixa(-1.15 + i * 0.01, -0.86, k * 0.095, k * 0.095 + 0.09, -0.34 + i * 0.2, -0.16 + i * 0.2, TIJOLO, 'ftedc');
    });
  },
};

/** Tudo que se largou na calçada e na beira da pista, com o pé no chão dali. */
export function criarCoisas(m: Malha, rua: PedacoRua): void {
  for (const c of [...rua.config.lixeiras.map((l) => ({ nome: 'lixeira' as const, ...l, aoLongo: true })), ...(rua.config.coisas ?? [])]) {
    const [dx, dz] = rumoDaCoisa(c);
    desenharCoisa(m, c.nome, { x: c.x, y: rua.altura(c.x, c.z), z: c.z, dx, dz });
  }
}

/** Uma coisa só, com o pé em `q`: o x dela é o comprido e o z a frente. */
export function desenharCoisa(m: Malha, nome: NomeCoisa, q: Required<Quadro> & Feitio): void {
  m.marcar(nome);
  m.em(q, () => m.peca(nome, 0, 0, () => m.com({ solo: 0, semente: Math.abs(q.x * 3.1 + q.z * 1.7) % 1 }, () => DESENHOS[nome](m, sorteio(Math.round(q.x * 100 + q.z * 737) >>> 0), q))));
}
