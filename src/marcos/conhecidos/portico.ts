import { type Cor, acabamento, cor } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { type Folha, carta } from '../../cenario/plantas/folhagem';
import { sorteio } from '../../cenario/ruido';
import { ACM, ALUMINIO, BRANCO, CHEIO, LUZ, escrever } from '../pecas';
import { araucaria } from '../plantas';
import { forrar } from './chaos';
import { type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, lixeira } from './mobilia';
import { NATIVA } from './parque';
import { curva, faixaDe, trilha } from './trilha';
import { arvore } from './verde';

/*
 * Entrada do Parque do Alvorecer: viga azul comprida com o nome em letra corrida, a lâmina branca curva que a atravessa,
 * o bloco branco da portaria, o espelho d'água azul com a fila de jatos e os canteiros floridos. Lugar, comprimento e
 * largura do pórtico e a araucária do lado são do OpenStreetMap; forma e cor, de fotos de licença livre tiradas da
 * frente. O tamanho do espelho d'água, o piso da esplanada e os fundos são palpite.
 * Base local: x ao longo da viga para quem lê o nome, z para a rodovia.
 */
const O: Ponto = [-1113.07, -3000.97];
const D = { dx: 0.5709, dz: 0.821 };
const mapa = (x: number, z: number): Ponto => [O[0] + x * D.dx - z * D.dz, O[1] + x * D.dz + z * D.dx];
const local = (x: number, z: number): Ponto => [(x - O[0]) * D.dx + (z - O[1]) * D.dz, (z - O[1]) * D.dx - (x - O[0]) * D.dz];
const [L, W] = [31.2, 4.8];
const NIVEL = 65.7;
/** Patamar plano em volta (x0, x1, z0, z1) e até onde ele se desmancha no morro. */
const PLANO = [-4, 38, -13, 15] as const;
const SOME = 14;
/** Do pórtico até o começo do caminho que desce para os lagos. */
const DESCIDA = curva([mapa(12, 0), mapa(12, -9), mapa(13.5, -17), mapa(18, -24.5), [-1073, -2996.6], [-1067.4, -2990.6]]);

export const portico: Marco = {
  id: 'portico-parque',
  nome: 'Entrada do Parque do Alvorecer',
  centro: mapa(17, -1),
  raio: 52,
  ocupa: [[mapa(-0.5, 0.5), mapa(L + 0.5, 0.5), mapa(L + 0.5, -W - 7), mapa(-0.5, -W - 7)]],
  pisos: [[mapa(-1, -9), mapa(L + 1, -9), mapa(L + 1, 31.5), mapa(-1, 31.5)], faixaDe(DESCIDA, 2.2)],
  paredes: [[mapa(22.6, -1.1), mapa(L, -1.1), mapa(L, -W - 6), mapa(22.6, -W - 6)]],
  relevo(x, z, h) {
    const [a, b] = local(x, z);
    const d = Math.hypot(Math.max(PLANO[0] - a, 0, a - PLANO[1]), Math.max(PLANO[2] - b, 0, b - PLANO[3]));
    if (d >= SOME) return h;
    const t = d / SOME;
    return NIVEL + (h - NIVEL) * t * t * (3 - 2 * t);
  },
  erguer,
};

const AZUL = ACM('#2f6db5', 0.2);
const CAL = acabamento('reboco', '#efede6', { sujeira: 0.3 });
const TANQUE = acabamento('reboco', '#4a72ad', { sujeira: 0.4 });
const GRADIL = acabamento('liso', '#2f5a94', { aspereza: 0.6, sujeira: 0.3 });
const AGUA = acabamento('liso', '#3f6f86', { aspereza: 0.08 });
const JATO = acabamento('liso', '#e8f0f2', { aspereza: 0.35 });
const BLOQUETE = acabamento('bloquete', '#c9c4ba', { sujeira: 0.4 });
const TERRA = acabamento('grama', '#6d8053', { sujeira: 0.2 });

function erguer(o: Obrado): void {
  const { m, chao } = o;
  m.com({ solo: NIVEL, semente: 0.31 }, () => {
    m.marcar('piso');
    forrar(o, [mapa(0, -8), mapa(L, -8), mapa(L, 31), mapa(0, 31)], BLOQUETE, 0.05);
    trilha(o, DESCIDA, 2.2, BLOQUETE, 0.16);
    m.em({ x: O[0], z: O[1], dx: D.dx, dz: D.dz }, () => {
      viga(o);
      lamina(o);
      portaria(o);
      espelho(o);
      canteiros(o);
      gradil(o);
      gente(o);
    });
    m.marcar('verde');
    // a araucária da direita está no mapa; as outras árvores fecham o fundo como na foto
    const [ax, az]: Ponto = [-1085.2, -2966.1];
    araucaria(o, ax, chao(ax, az), az, 16.5, 47);
    solido(o, ax - 0.4, ax + 0.4, chao(ax, az), chao(ax, az) + 8, az - 0.4, az + 0.4);
    for (const [i, [x, z, e]] of ([[-8, -10, 1.05], [2, -17, 0.95], [23.5, -17.5, 1.1], [33, -15, 1], [41, -9, 1.15], [47, -1, 0.95]] as const).entries()) arvore(o, ...mapa(x, z), NATIVA, 700 + i, e);
  });
}

function viga(o: Obrado): void {
  const { m } = o;
  m.marcar('viga');
  const [y0, y1] = [NIVEL + 4.2, NIVEL + 5.7];
  m.caixa(0, L, y0, y1, -W + 0.4, 0, AZUL, 'ftec', { topo: y1 });
  m.com({ luz: 0.55 }, () => m.piso(0, L, y0, -W + 0.4, 0, BRANCO, true));
  // a ponta direita é cortada enviesada, para a frente
  m.face([[L, y0, 0], [L, y0, -W + 0.4], [L, y1, -W + 0.4], [L + 0.5, y1, 0]], AZUL);
  m.face([[L, y0, 0], [L + 0.5, y1, 0], [L, y1, 0]], AZUL);
  escrever(o, 'Parque do Alvorecer', 4.6, 20.6, y0 - 0.12, y1 + 0.34, 0.02, '#f7f6f1', { relevo: 0.1, brilho: 0.5 });
  if (m.simples) return;
  // luminárias compridas embutidas por baixo
  for (const x of [4.5, 10.5, 15.5, 20]) o.x.letraEm(m, CHEIO, [[x - 0.9, y0 - 0.01, -1.6], [x + 0.9, y0 - 0.01, -1.6], [x + 0.9, y0 - 0.01, -1.2], [x - 0.9, y0 - 0.01, -1.2]], cor(LUZ), 1.1);
}

/** Lâmina branca que sai do chão, passa por trás da testeira e fecha a curva acima dela. */
function lamina(o: Obrado): void {
  const { m } = o;
  m.marcar('lamina');
  const n = m.simples ? 3 : 9;
  const alto = 9.3;
  const [largo, fundo, frente] = [1.15, -3.5, -0.35];
  /** Beira esquerda: quase em pé no meio, abre para a direita em cima e um pouco embaixo. */
  const x = (t: number) => 8.1 + 1.55 * (t - 0.28) ** 2 * 2.1 - 0.35 * Math.max(0, 0.25 - t);
  for (let i = 0; i < n; i++) {
    const [t, u] = [i / n, (i + 1) / n];
    const [a, b, h, g] = [x(t), x(u), NIVEL - 0.3 + alto * t, NIVEL - 0.3 + alto * u];
    m.face([[a, h, frente], [a + largo, h, frente], [b + largo, g, frente], [b, g, frente]], CAL);
    m.face([[a + largo, h, fundo], [a, h, fundo], [b, g, fundo], [b + largo, g, fundo]], CAL);
    m.face([[a, h, fundo], [a, h, frente], [b, g, frente], [b, g, fundo]], CAL);
    m.face([[a + largo, h, frente], [a + largo, h, fundo], [b + largo, g, fundo], [b + largo, g, frente]], CAL);
  }
  const [a, h] = [x(1), NIVEL - 0.3 + alto];
  m.face([[a, h, frente], [a + largo, h, frente], [a + largo, h, fundo], [a, h, fundo]], CONCRETO);
  solido(o, 7.9, 9.4, NIVEL - 0.3, NIVEL + 6, fundo, frente);
}

/** Bloco da portaria e dos banheiros: passa por cima da viga e a cobertura cai para a direita. */
function portaria(o: Obrado): void {
  const { m } = o;
  m.marcar('portaria');
  const [x0, x1, z0, z1] = [22.6, L, -W - 6, -1.1];
  const [he, hd] = [NIVEL + 6.9, NIVEL + 6.1];
  const y = NIVEL - 0.4;
  const p = (x: number, z: number): readonly [P3, P3] => [[x, y, z], [x, x === x0 ? he : hd, z]];
  const canto = [p(x0, z1), p(x1, z1), p(x1, z0), p(x0, z0)];
  canto.forEach((a, i) => { const b = canto[(i + 1) % 4]!; m.face([a[0], b[0], b[1], a[1]], CAL, { topo: he }); });
  m.face(canto.map((c) => c[1]), CONCRETO);
  solido(o, x0, x1, y, NIVEL + 6, z0, z1);
  if (m.simples) return;
  const vidro = acabamento('liso', '#5e92a8', { aspereza: 0.12 });
  // janela da portaria: três folhas de vidro azulado com travessa
  const [j0, j1, k0, k1] = [27.4, 29.5, NIVEL + 1, NIVEL + 2.15];
  m.caixa(j0 - 0.07, j1 + 0.07, k0 - 0.07, k1 + 0.07, z1, z1 + 0.03, BRANCO, 'fedtb');
  m.placa(j0, j1, k0, k1, z1 + 0.035, vidro);
  for (const f of [1 / 3, 2 / 3]) { const x = j0 + (j1 - j0) * f; m.caixa(x - 0.03, x + 0.03, k0, k1, z1 + 0.03, z1 + 0.055, BRANCO, 'fed'); }
  m.caixa(j0, j1, (k0 + k1) / 2 - 0.025, (k0 + k1) / 2 + 0.025, z1 + 0.03, z1 + 0.055, BRANCO, 'ftb');
  // guichê e portas do lado que dá para a passagem
  m.em({ x: x0, z: z0, dx: 0, dz: 1 }, () => {
    const l = z1 - z0;
    const porta = ACM('#5b7ea3');
    for (const x of [1.6, 4.4]) m.caixa(x, x + 0.95, NIVEL, NIVEL + 2.15, 0, 0.05, porta, 'fedt');
    m.caixa(l - 2.6, l - 1.2, NIVEL + 1, NIVEL + 2.05, 0, 0.05, vidro, 'fedt');
    m.caixa(l - 2.8, l - 1, NIVEL + 0.93, NIVEL + 1, 0, 0.32, ALUMINIO, 'ftedb');
  });
}

/** Tanque azul baixo com a fila de jatos: uns retos, outros que se curvam. */
function espelho(o: Obrado): void {
  const { m } = o;
  m.marcar('espelho');
  const [x0, x1, z0, z1] = [9.4, 29.4, 5.4, 8.8];
  const y = NIVEL + 0.72;
  m.caixa(x0, x1, NIVEL - 0.3, y, z0, z1, TANQUE, 'fdec', { topo: y });
  for (const [a, b, c, d] of [[x0, x1, z1 - 0.28, z1], [x0, x1, z0, z0 + 0.28], [x0, x0 + 0.28, z0 + 0.28, z1 - 0.28], [x1 - 0.28, x1, z0 + 0.28, z1 - 0.28]] as const) m.piso(a, b, y, c, d, TANQUE);
  m.piso(x0 + 0.28, x1 - 0.28, y - 0.14, z0 + 0.28, z1 - 0.28, AGUA);
  solido(o, x0, x1, NIVEL - 0.3, y, z0, z1);
  if (m.simples) return;
  const zc = (z0 + z1) / 2;
  m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i < 14; i++) {
      const x = x0 + 1 + (i * (x1 - x0 - 2)) / 13;
      const alto = 2.5 + ((i * 5) % 7) * 0.16;
      const cai = i % 3 === 2 ? 0 : (i % 2 ? 1 : -1) * 0.55;
      m.tubo([x, y - 0.14, zc], [x + cai * 0.15, y + alto * 0.8, zc], 0.018, JATO, 4, 0.024);
      m.tubo([x + cai * 0.15, y + alto * 0.8, zc], [x + cai * 0.55, y + alto, zc], 0.024, JATO, 4, 0.045);
      if (cai) m.tubo([x + cai * 0.55, y + alto, zc], [x + cai, y + alto * 0.72, zc], 0.045, JATO, 4, 0.012);
      for (let k = 0; k < 2; k++) { const a = i * 1.7 + k * 2.4; m.piso(x + Math.cos(a) * 0.3 - 0.12, x + Math.cos(a) * 0.3 + 0.12, y - 0.13, zc + Math.sin(a) * 0.3 - 0.12, zc + Math.sin(a) * 0.3 + 0.12, JATO); }
    }
  });
}

const FLORES: readonly (readonly [Folha, Cor])[] = [['canteiro', [1, 1, 1]], ['canteiro', [1, 0.95, 0.9]], ['primavera', [0.95, 1, 1]], ['ipe', [1, 0.72, 0.6]], ['canteiro', [0.95, 1, 1]], ['ipe', [1, 1, 0.95]]];

/** Boca-de-leão em manchas de cor, na frente e atrás do tanque. */
function canteiros(o: Obrado): void {
  const { m } = o;
  m.marcar('canteiros');
  const r = sorteio(58);
  for (const [x0, x1, z0, z1, n] of [[8.4, 30.4, 9.2, 13.4, 118], [10, 29, 3, 4.7, 52], [1.4, 6.2, 9.6, 12.6, 22]] as const) {
    m.caixa(x0, x1, NIVEL - 0.2, NIVEL + 0.16, z0, z1, CONCRETO, 'fedc');
    m.com({ classe: 'chao' }, () => m.piso(x0, x1, NIVEL + 0.16, z0, z1, TERRA));
    solido(o, x0, x1, NIVEL - 0.2, NIVEL + 0.3, z0, z1);
    const quantas = m.simples ? Math.ceil(n / 7) : n;
    for (let i = 0; i < quantas; i++) {
      const [x, z] = [x0 + 0.3 + r() * (x1 - x0 - 0.6), z0 + 0.25 + r() * (z1 - z0 - 0.5)];
      const a = r() * Math.PI;
      const l = (m.simples ? 1.5 : 0.62) * (0.85 + r() * 0.3);
      // manchas: a cor muda a cada metro e pouco
      const [folha, tom] = FLORES[(Math.floor(x / 1.7) * 7 + Math.floor(z / 1.3) * 3) % FLORES.length]!;
      const h = m.simples ? 0.6 : 0.6 + r() * 0.16;
      m.com({ classe: 'folhaBaixa' }, () => { for (const g of m.simples ? [a] : [a, a + 1.6]) carta(m, folha, { pe: [x, NIVEL + 0.12, z], eixo: [(r() - 0.5) * 0.25, h, (r() - 0.5) * 0.25], lado: [Math.cos(g) * l, 0, Math.sin(g) * l], normal: [0, 1, 0], tom, luz: 0.95, vento: 0.03 }); });
    }
  }
}

/** Gradil azul que fecha o parque dos dois lados do pórtico. */
function gradil(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('gradil');
  for (const [a, b] of [[[L, -3], [L + 14, -3]], [[-0.2, -2], [-13, -2]]] as const) m.entre(a, b, (l) => {
    const n = Math.round(l / 2.4);
    for (let k = 0; k < n; k++) {
      const [x0, x1] = [(l * k) / n, (l * (k + 1)) / n];
      const y = chao(...m.noMapa((x0 + x1) / 2, 0));
      m.caixa(x0 - 0.04, x0 + 0.04, y - 0.4, y + 2.15, -0.04, 0.04, GRADIL, 'fedct');
      if (m.simples) { m.caixa(x0, x1, y + 1.85, y + 1.95, -0.02, 0.02, GRADIL, 'fc'); continue; }
      for (const h of [0.18, 1.85]) m.caixa(x0, x1, y + h, y + h + 0.05, -0.02, 0.02, GRADIL, 'fctb');
      m.com({ classe: 'miudo' }, () => { for (let x = x0 + 0.16; x < x1 - 0.05; x += 0.16) m.caixa(x - 0.011, x + 0.011, y + 0.1, y + 2.05, -0.011, 0.011, GRADIL, 'fedc'); });
      solido(o, x0, x1, y, y + 2.1, -0.05, 0.05);
    }
  });
}

function gente(o: Obrado): void {
  const { m } = o;
  if (m.simples) return;
  m.marcar('mobilia');
  for (const [x, z, g] of [[3.2, 17.5, Math.PI], [14, 17.8, Math.PI], [24.5, 17.8, Math.PI]] as const) banco(o, x, z, g, false, NIVEL + 0.05);
  for (const [x, z] of [[8.6, 17.6], [6.4, -0.6]] as const) lixeira(o, x, z, Math.PI, NIVEL + 0.05);
  for (const [x, z, g] of [[13, 15, Math.PI], [14.2, 15.2, 2.7], [19, -2.4, 0], [21.9, -3, 1.6], [5, 6, 0.6], [5.9, 6.6, -2.4], [26, 14.8, 3]] as const) lugarDeGente(o, 'ficar', x, NIVEL + 0.05, z, g);
}
