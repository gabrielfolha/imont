import { ESPECIES, type MedidasEspecie } from '../../mapa/arvores';
import { type Acabamento, type Cor, acabamento, cor, misturarCor } from '../camadas';
import type { Malha, P3 } from '../malha';
import { type Folha, carta } from './folhagem';

export type Sorte = () => number;
export type Especie = 'ligustro' | 'sibipiruna' | 'extremosa' | 'ipe' | 'jeriva' | 'araucaria' | 'bananeira';

const entre = (r: Sorte, a: number, b: number) => a + (b - a) * r();
const mais = (a: P3, b: P3, t = 1): P3 => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const vezes = (a: P3, t: number): P3 => [a[0] * t, a[1] * t, a[2] * t];
const unir = (a: P3): P3 => vezes(a, 1 / (Math.hypot(...a) || 1));
const cruz = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const CASCA = acabamento('casca', '#c9bfb2');
/** Cal até um metro e pouco, como a prefeitura pinta: a casca aparece onde já saiu. */
const CAL = acabamento('reboco', '#f4f1e8', { baixo: 'casca', falha: 0.42, sujeira: 0.75 });

interface Copa {
  /** Meio e meios-eixos da copa. */
  centro: P3;
  raio: P3;
}

/** Luz e normal de um ponto da copa, como se ela fosse um volume só: claro em cima e na casca, escuro no miolo e embaixo. */
function naCopa({ centro, raio }: Copa, p: P3): { normal: P3; luz: number } {
  const d: P3 = [(p[0] - centro[0]) / raio[0], (p[1] - centro[1]) / raio[1], (p[2] - centro[2]) / raio[2]];
  const longe = Math.min(1.1, Math.hypot(...d));
  return { normal: unir([d[0], d[1] * 0.9 + 0.3, d[2]]), luz: Math.min(1, 0.22 + 0.62 * longe ** 1.6 + 0.2 * Math.max(-0.6, d[1])) };
}

interface Jeito extends MedidasEspecie {
  folhas: readonly (readonly [Folha, number])[];
  casca: Acabamento;
  pernadas: number;
  /** Quanto cada carta mede. */
  ramo: number;
  /** Abertura das pernadas, em radianos a partir da vertical. */
  abre: number;
  tons: readonly Cor[];
}

const JEITOS: Record<'ligustro' | 'sibipiruna' | 'extremosa' | 'ipe', Jeito> = {
  ligustro: { ...ESPECIES.ligustro, folhas: [['larga', 1]], casca: CASCA, pernadas: 5, ramo: 1.0, abre: 0.72, tons: ['#f2f5e6', '#dfe8cf', '#ffffff'].map(cor) },
  sibipiruna: { ...ESPECIES.sibipiruna, folhas: [['miuda', 1]], casca: acabamento('casca', '#a89c8f'), pernadas: 6, ramo: 1.35, abre: 0.88, tons: ['#eef2d8', '#d9e2bf', '#fbfadc'].map(cor) },
  extremosa: { ...ESPECIES.extremosa, folhas: [['miuda', 0.72], ['primavera', 0.28]], casca: acabamento('casca', '#e6d3bd'), pernadas: 5, ramo: 0.85, abre: 0.6, tons: ['#e8eed3', '#d6dfc0'].map(cor) },
  ipe: { ...ESPECIES.ipe, folhas: [['ipe', 1]], casca: acabamento('casca', '#e0d6c8'), pernadas: 5, ramo: 1.15, abre: 0.74, tons: ['#ffffff', '#fff2d0', '#ffe9b0'].map(cor) },
};

/** Raio da copa no porte 1, em metros. */
export const raioDaCopa = (e: Especie): number => (e in JEITOS ? JEITOS[e as keyof typeof JEITOS].copa : 1.5);

/** Galho torto em `partes` pedaços, afinando. Devolve a ponta e a direção em que ela saiu. */
function galho(m: Malha, de: P3, dir: P3, comprimento: number, r0: number, r1: number, a: Acabamento, r: Sorte, sobe: number, partes = 2, lados = 5): { ponta: P3; dir: P3 } {
  let [p, d] = [de, dir];
  for (let i = 0; i < partes; i++) {
    const q = mais(p, d, comprimento / partes);
    m.tubo(p, q, r0 + ((r1 - r0) * i) / partes, a, lados, r0 + ((r1 - r0) * (i + 1)) / partes);
    p = q;
    d = unir([d[0] + entre(r, -0.16, 0.16), d[1] + sobe, d[2] + entre(r, -0.16, 0.16)]);
  }
  return { ponta: p, dir: d };
}

/** O verde de cada árvore: umas pegaram sol e amarelaram, outras são fundas ou empoeiradas da rua. As flores só mudam de força. */
const VERDES: readonly Cor[] = [[0.80, 0.90, 0.78], [1.06, 1.0, 0.76], [0.88, 0.96, 0.94], [0.99, 0.95, 0.86], [0.94, 1.02, 0.84], [0.72, 0.82, 0.72]];
function tingida(j: Jeito, semente: number): Jeito {
  const [k, f] = [Math.floor(semente * VERDES.length) % VERDES.length, (semente * 97) % 1];
  const q: Cor = j.folhas[0]![0] === 'ipe' ? [0.88 + 0.14 * f, 0.86 + 0.14 * f, 0.9] : misturarCor(VERDES[k]!, VERDES[(k + 1) % VERDES.length]!, f);
  return { ...j, tons: j.tons.map((t): Cor => [Math.min(1, t[0] * q[0]), Math.min(1, t[1] * q[1]), Math.min(1, t[2] * q[2])]) };
}

/** Duas cartas atravessadas na ponta de um ramo. */
function tufo(m: Malha, copa: Copa, p: P3, dir: P3, tamanho: number, j: Pick<Jeito, 'folhas' | 'tons'>, r: Sorte, vezesQue = 2): void {
  const sorte = r();
  let soma = 0;
  const folha = (j.folhas.find(([, peso]) => (soma += peso) >= sorte) ?? j.folhas[0]!)[0];
  const tom = j.tons[Math.floor(r() * j.tons.length)]!;
  const base = unir(cruz(dir, Math.abs(dir[1]) > 0.93 ? [1, 0, 0] : [0, 1, 0]));
  const outro = cruz(dir, base);
  const giro = r() * Math.PI;
  for (let k = 0; k < vezesQue; k++) {
    const g = giro + (k * Math.PI) / vezesQue + entre(r, -0.2, 0.2);
    const l = tamanho * entre(r, 0.88, 1.12);
    const lado = mais(vezes(base, Math.cos(g) * l * 0.5), outro, Math.sin(g) * l * 0.5);
    const pe = mais(p, dir, -l * 0.22);
    const eixo = vezes(unir([dir[0] + entre(r, -0.2, 0.2), dir[1] + entre(r, -0.25, 0.15), dir[2] + entre(r, -0.2, 0.2)]), l);
    const [aqui, la] = [naCopa(copa, pe), naCopa(copa, mais(pe, eixo))];
    carta(m, folha, { pe, eixo, lado, normal: aqui.normal, normalPonta: la.normal, tom, luz: (aqui.luz + la.luz) / 2, vento: 0.035 + 0.02 * l });
  }
}

/** Árvore de copa redonda: tronco caiado, pernadas que se dividem duas vezes e ramos com folha nas pontas. */
function copada(m: Malha, j: Jeito, e: number, r: Sorte): void {
  const h = j.tronco * e;
  const pe = j.pe * e;
  // até a altura do para-choque o tronco quase não entorta: a colisão é um cilindro em pé
  const torto: P3 = [entre(r, -0.03, 0.03), 1, entre(r, -0.03, 0.03)];
  const cal = Math.min(1.15, h * 0.5);
  const meio = vezes(unir(torto), cal);
  m.marcar('tronco');
  m.tubo([0, -0.35, 0], [0, 0.1, 0], pe * 1.5, CAL, 9, pe * 1.04);
  m.tubo([0, 0.1, 0], meio, pe * 1.04, CAL, 9, pe * 0.86);
  const forquilha = mais([0, 0, 0], unir([torto[0] * 1.6, 1, torto[2] * 1.6]), h);
  m.tubo(meio, forquilha, pe * 0.86, j.casca, 9, pe * 0.74);
  const raio: P3 = [j.copa * e, ((j.alto - j.tronco) * e) / 1.75, j.copa * e];
  const copa: Copa = { centro: [forquilha[0], h + raio[1] * 0.78, forquilha[2]], raio };
  m.calado(() => {
    for (let i = 0; i < j.pernadas; i++) {
      const a = ((i + entre(r, 0.1, 0.7)) / j.pernadas) * Math.PI * 2;
      const abre = i === 0 ? 0.15 : j.abre * entre(r, 0.75, 1.15);
      const d = unir([Math.cos(a) * Math.sin(abre), Math.cos(abre), Math.sin(a) * Math.sin(abre)]);
      const c = raio[1] * entre(r, 0.72, 0.95);
      const g1 = galho(m, forquilha, d, c, pe * 0.52, pe * 0.3, j.casca, r, -0.02, 3);
      for (let k = 0; k < 4; k++) {
        const b = r() * Math.PI * 2;
        const [u, v] = [unir(cruz(g1.dir, [0.3, 0.1, 1])), 0];
        const w = cruz(g1.dir, u);
        const solta = entre(r, 0.55, 1.05) + v;
        const d2 = unir(mais(mais(vezes(g1.dir, Math.cos(solta)), u, Math.cos(b) * Math.sin(solta)), w, Math.sin(b) * Math.sin(solta)));
        const de = k < 2 ? mais(forquilha, mais(g1.ponta, forquilha, -1), entre(r, 0.55, 0.85)) : g1.ponta;
        // o galho fino só se vê de perto, e a sombra dele some na das folhas
        const fino = { ponta: de, dir: d2 };
        m.com({ classe: 'miudo' }, () => Object.assign(fino, galho(m, de, d2, j.copa * e * entre(r, 0.42, 0.68), pe * 0.24, pe * 0.09, j.casca, r, 0.06, 2, 4)));
        tufo(m, copa, fino.ponta, fino.dir, j.ramo * e, j, r);
        tufo(m, copa, mais(fino.ponta, mais(fino.ponta, de, -1), -0.4), unir([fino.dir[0] + entre(r, -0.9, 0.9), fino.dir[1] + entre(r, -0.3, 0.6), fino.dir[2] + entre(r, -0.9, 0.9)]), j.ramo * e, j, r);
      }
      tufo(m, copa, g1.ponta, g1.dir, j.ramo * e * 1.1, j, r);
    }
    // casca da copa: fecha os buracos sem encher o miolo
    for (let i = 0; i < 16; i++) {
      const y = entre(r, -0.35, 1);
      const a = r() * Math.PI * 2;
      const s = Math.sqrt(1 - Math.min(1, y * y));
      const d: P3 = [Math.cos(a) * s, y, Math.sin(a) * s];
      tufo(m, copa, [copa.centro[0] + d[0] * raio[0] * 0.72, copa.centro[1] + d[1] * raio[1] * 0.72, copa.centro[2] + d[2] * raio[2] * 0.72], unir([d[0] + entre(r, -0.5, 0.5), d[1] + entre(r, -0.3, 0.5), d[2] + entre(r, -0.5, 0.5)]), j.ramo * e, j, r, 1);
    }
  });
}

/** Fronde em pedaços que caem de peso. */
function fronde(m: Malha, folha: Folha, de: P3, a: number, sobe: number, comprimento: number, largura: number, partes: number, tom: Cor, luz: number, vento: number): void {
  let p = de;
  let inclina = sobe;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let i = 0; i < partes; i++) {
    const passo = comprimento / partes;
    const eixo: P3 = [c * Math.cos(inclina) * passo, Math.sin(inclina) * passo, s * Math.cos(inclina) * passo];
    const proxima = inclina - (1.5 * (i + 1)) / partes / 1.4;
    const normal = (t: number): P3 => unir([-c * Math.sin(t) + c * 0.25, Math.cos(t), -s * Math.sin(t) + s * 0.25]);
    carta(m, folha, { pe: p, eixo, lado: [-s * largura, 0, c * largura], normal: normal(inclina), normalPonta: normal(proxima), tom, luz: luz * (0.7 + (0.3 * (i + 1)) / partes), vento, trecho: [i / partes, (i + 1) / partes] });
    p = mais(p, eixo);
    inclina = proxima;
  }
}

function jeriva(m: Malha, e: number, r: Sorte): void {
  const h = ESPECIES.jeriva.tronco * e;
  const estipe = acabamento('concreto', '#b5ab99', { baixo: 'mofo', falha: 0.2, sujeira: 0.3 });
  m.marcar('tronco');
  m.tubo([0, -0.3, 0], [0, 1.1, 0], ESPECIES.jeriva.pe * e, CAL, 10, 0.115 * e);
  const topo: P3 = [entre(r, -0.25, 0.25), h, entre(r, -0.25, 0.25)];
  m.tubo([0, 1.1, 0], [topo[0] * 0.3, h * 0.6, topo[2] * 0.3], 0.115 * e, estipe, 10, 0.1 * e);
  m.calado(() => {
    m.tubo([topo[0] * 0.3, h * 0.6, topo[2] * 0.3], topo, 0.1 * e, estipe, 10, 0.085 * e);
    m.tubo(topo, mais(topo, [0, 0.7 * e, 0]), 0.1 * e, acabamento('madeira', '#8d8a52'), 8, 0.03 * e);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + entre(r, -0.2, 0.2);
      const sobe = 1.25 - (i / n) * 1.55;
      fronde(m, 'jeriva', mais(topo, [0, 0.45 * e, 0]), a, sobe, entre(r, 2.5, 3.1) * e, 0.85 * e, 4, misturarCor([1, 1, 0.92], [0.78, 0.74, 0.5], i > n - 3 ? 0.9 : r() * 0.25), 0.95 - (i / n) * 0.35, 0.09);
    }
    // cacho de coquinho
    for (let i = 0; i < 2; i++) m.tubo(mais(topo, [0, 0.1, 0]), mais(topo, [Math.cos(i * 2.6) * 0.5, -0.65 * e, Math.sin(i * 2.6) * 0.5]), 0.05, acabamento('liso', '#c98a2e'), 6, 0.12, true);
  });
}

/** Araucária adulta: tronco reto e a taça de galhos que sobem na ponta, com um tufo em cada um. */
export function araucaria(m: Malha, e: number, r: Sorte, simples = false): void {
  const h = 13 * e;
  const casca = acabamento('casca', '#9a8d80');
  const lados = simples ? 4 : 9;
  m.marcar('tronco');
  m.tubo([0, -0.4, 0], [0, h * 0.55, 0], 0.3 * e, casca, lados, 0.2 * e);
  m.calado(() => {
    m.tubo([0, h * 0.55, 0], [0, h, 0], 0.2 * e, casca, lados, 0.08 * e);
    const tons: Cor[] = [[1, 1, 1], [0.88, 0.94, 0.86], [1, 0.98, 0.8]];
    const andares = simples ? 2 : 4;
    for (let k = 0; k < andares; k++) {
      const t = k / (andares - 1);
      const y = h * (0.8 + 0.2 * t);
      const alcance = (3.9 - 1.5 * t) * e;
      const n = simples ? 6 : 8;
      for (let i = 0; i < n; i++) {
        const a = ((i + k * 0.5) / n) * Math.PI * 2 + entre(r, -0.15, 0.15);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const l = alcance * entre(r, 0.85, 1.1);
        const [meio, ponta]: [P3, P3] = [[c * l * 0.62, y - 0.12 * l, s * l * 0.62], [c * l, y + 0.2 * l, s * l]];
        if (!simples) {
          m.tubo([0, y, 0], meio, 0.055 * e, casca, 4, 0.04 * e);
          m.tubo(meio, ponta, 0.04 * e, casca, 4, 0.03 * e);
        }
        const d = unir([c * 0.55, 0.85, s * 0.55]);
        for (let q = 0; q < (simples ? 1 : 3); q++) {
          const g = q * 1.05 + r();
          const u: P3 = [-s, 0, c];
          const w = cruz(d, u);
          const tam = (simples ? 2.5 : 1.55) * e;
          const lado = mais(vezes(u, Math.cos(g) * tam * 0.62), w, Math.sin(g) * tam * 0.62);
          carta(m, 'araucaria', { pe: mais(ponta, d, -0.45 * tam), eixo: vezes(d, tam), lado: simples ? vezes(u, tam * 0.8) : lado, normal: unir([c * 0.6, 0.5, s * 0.6]), normalPonta: unir([c * 0.3, 1, s * 0.3]), tom: tons[Math.floor(r() * 3)]!, luz: 0.62 + 0.3 * t, vento: 0.03 });
        }
      }
    }
    if (simples) for (const [x, z] of [[1, 0], [0, 1]] as const) carta(m, 'araucaria', { pe: [0, h - 0.9 * e, 0], eixo: [0, 2.6 * e, 0], lado: [x * 2 * e, 0, z * 2 * e], normal: [0.2, 0.98, 0.1], luz: 0.95, vento: 0.03 });
  });
}

function bananeira(m: Malha, e: number, r: Sorte): void {
  m.calado(() => {
    const pes = 2 + Math.floor(r() * 2);
    for (let k = 0; k < pes; k++) {
      const [x, z] = [entre(r, -0.45, 0.45) * k, entre(r, -0.45, 0.45) * k];
      const h = entre(r, 1.7, 2.5) * e;
      m.tubo([x, -0.1, z], [x, h, z], 0.13 * e, acabamento('madeira', '#8f8f4e', { baixo: 'casca', falha: 0.3 }), 7, 0.07 * e);
      for (let i = 0; i < 7; i++) fronde(m, 'bananeira', [x, h - 0.1, z], i * 2.4 + r(), 1.25 - i * 0.14, entre(r, 1.5, 2.1) * e, 0.55 * e, 3, misturarCor([1, 1, 0.9], [0.8, 0.75, 0.45], r() * 0.3), 0.9 - i * 0.05, 0.1);
    }
  });
}

/** A folha de cada espécie vista de longe: a do meio da copa e as da beira. O ipê é amarelo de qualquer distância. */
const FOLHA_AO_LONGE: Partial<Record<Especie, readonly [Folha, Folha]>> = { ipe: ['ipe', 'ipe'], extremosa: ['miuda', 'primavera'], ligustro: ['trepadeira', 'larga'] };
const tomAoLonge = (e: Especie | undefined, t: number): Cor => (e === 'ipe' ? misturarCor([0.95, 0.88, 0.7], [1, 0.97, 0.82], t) : misturarCor([0.6, 0.72, 0.56], [0.95, 0.98, 0.66], t));

/** Árvore de longe: uma bola de folha em três cartas, sem tronco nem sombra. */
export function bola(m: Malha, x: number, y: number, z: number, altura: number, r: Sorte, especie?: Especie): void {
  const l = altura * entre(r, 0.42, 0.6);
  const g = r() * Math.PI;
  const tom = tomAoLonge(especie, r());
  const [meio, beira] = (especie && FOLHA_AO_LONGE[especie]) || (['trepadeira', 'miuda'] as const);
  for (let k = 0; k < 3; k++) {
    const a = g + (k * Math.PI) / 3;
    carta(m, k ? meio : beira, { pe: [x, y - altura * 0.08, z], eixo: [0, altura, 0], lado: [Math.cos(a) * l, 0, Math.sin(a) * l], normal: [-Math.sin(a) * 0.3, 0.55, Math.cos(a) * 0.3], normalPonta: [0, 1, 0], tom, luz: 0.8, vento: 0 });
  }
}

/** Árvore solta a meia distância, onde a bola mostra a folha gigante: miolo escuro e ramos saindo dele, um maior que o outro. */
export function copaSolta(m: Malha, x: number, y: number, z: number, altura: number, r: Sorte, especie: Especie): void {
  const l = altura * entre(r, 0.42, 0.6);
  const g = r() * Math.PI;
  const tom = tomAoLonge(especie, r());
  const [meio, beira] = FOLHA_AO_LONGE[especie] ?? (['miuda', 'miuda'] as const);
  const fundo: Cor = [tom[0] * 0.8, tom[1] * 0.82, tom[2] * 0.8];
  const centro: P3 = [x, y + altura * 0.40, z];
  for (let k = 0; k < 2; k++) {
    const a = g + (k * Math.PI) / 2;
    carta(m, meio, { pe: [x, y + altura * 0.02, z], eixo: [0, altura * 0.72, 0], lado: [Math.cos(a) * l * 0.72, 0, Math.sin(a) * l * 0.72], normal: [-Math.sin(a) * 0.3, 0.55, Math.cos(a) * 0.3], normalPonta: [0, 1, 0], tom: fundo, luz: 0.55, vento: 0 });
  }
  const RAMOS = 11;
  for (let k = 0; k < RAMOS; k++) {
    // três em cima, os outros em volta, uns caindo e uns subindo
    const alto = k < 3;
    const a = g + (alto ? k * 2.1 : ((k - 3) / (RAMOS - 3)) * Math.PI * 2) + entre(r, -0.3, 0.3);
    const sobe = alto ? entre(r, 0.75, 1.2) : entre(r, -0.25, 0.65);
    const d = unir([Math.cos(a) * Math.cos(sobe), Math.sin(sobe), Math.sin(a) * Math.cos(sobe)]);
    const tam = altura * entre(r, 0.36, 0.50);
    const pe: P3 = [centro[0] + d[0] * l * 0.42, centro[1] + d[1] * altura * 0.20, centro[2] + d[2] * l * 0.42];
    const lado = unir(cruz(d, unir([entre(r, -0.5, 0.5), 1, entre(r, -0.5, 0.5)])));
    const claro = entre(r, 0.86, 1.06);
    carta(m, beira, { pe, eixo: vezes(d, tam), lado: vezes(lado, tam * 0.56), normal: unir([d[0] * 0.8, d[1] * 0.6 + 0.35, d[2] * 0.8]), normalPonta: unir([d[0], d[1] + 0.4, d[2]]), tom: [Math.min(1, tom[0] * claro), Math.min(1, tom[1] * claro), Math.min(1, tom[2] * claro)], luz: 0.72 + 0.26 * Math.max(0, d[1]), vento: 0.02 });
  }
}

/** Uma árvore com o pé em (x, y, z) da base em uso. */
export function plantar(m: Malha, especie: Especie, x: number, y: number, z: number, porte: number, r: Sorte): void {
  m.em({ x, y, z, dx: 1, dz: 0 }, () => m.peca('arvore', 0, 0, () => m.com({ solo: 0, semente: r() }, () => {
    if (especie === 'jeriva') jeriva(m, porte, r);
    else if (especie === 'araucaria') araucaria(m, porte, r);
    else if (especie === 'bananeira') bananeira(m, porte, r);
    else copada(m, tingida(JEITOS[especie], m.semente), porte, r);
  })));
}
