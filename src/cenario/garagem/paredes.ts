import type { P3 } from '../malha';
import { cortar } from '../../mapa/malha';
import { ANDAR, DEPOSITO, ESCADA, LOTE, PILAR, PILARES, PORTOES, RAMPA, SALAO } from '../../lugares/restaurante/medidas';
import { alturaRampa } from '../../lugares/restaurante/pedaco';
import { type Setor, VAGAS, type VagaMarcada } from '../../lugares/restaurante/vagas';
import { visto } from '../../mapa/vaga';
import { type Acabamento, acabamento } from '../camadas';
import type { Montador } from '../montador';
import { sorteio } from '../ruido';
import { TETO, TOPO, claridade, quina } from './claridade';
import { type Decalques, direitaDe } from './decalques';
import { COR_DO_SETOR } from './sinais';

type P2 = readonly [x: number, z: number];

/** Face de parede do estacionamento. Quem olha para ela tem `a` à esquerda e `b` à direita. */
export interface Face {
  a: P2;
  b: P2;
  y0: number;
  y1: number;
  setor: Setor;
}

const [OESTE, LESTE, FUNDO] = [LOTE.x0 + LOTE.parede, LOTE.x1 - LOTE.parede, LOTE.z1 - LOTE.parede];
const { entrada, saida } = PORTOES;
/** Face da parede da rampa que olha para as vagas. */
const DIVISA = RAMPA.z0 - 0.2;
const MURO = 2.6;
const face = (setor: Setor, a: P2, b: P2, y0: number, y1: number): Face => ({ a, b, y0, y1, setor });

export const FACES: readonly Face[] = [
  // térreo: entrada e fundo
  face('A', [LESTE, 0.2], [LESTE, ANDAR.z0], 0, MURO), face('A', [LESTE, ANDAR.z0], [LESTE, FUNDO], 0, TETO), face('A', [LESTE, FUNDO], [RAMPA.x0, FUNDO], 0, TETO),
  // miolo, depósito e saída
  face('B', [RAMPA.boca, DIVISA], [DEPOSITO.x1, DIVISA], 0, TETO), face('B', [DEPOSITO.x1, DIVISA], [DEPOSITO.x1, DEPOSITO.z], 0, TETO), face('B', [DEPOSITO.x1, DEPOSITO.z], [OESTE, DEPOSITO.z], 0, TETO),
  face('B', [OESTE, DEPOSITO.z], [OESTE, ANDAR.z0], 0, TETO), face('B', [OESTE, ANDAR.z0], [OESTE, 0.2], 0, MURO),
  // muro da frente, por dentro
  face('B', [OESTE, 0.2], [saida.x0, 0.2], 0, MURO), face('B', [saida.x1, 0.2], [SALAO.x0, 0.2], 0, MURO), face('A', [SALAO.x1, 0.2], [entrada.x0, 0.2], 0, MURO), face('A', [entrada.x1, 0.2], [LESTE, 0.2], 0, MURO),
  // paredes do salão que dão para o pátio
  face('B', [SALAO.x0, 0.2], [SALAO.x0, SALAO.z1], 0, SALAO.altura), face('B', [SALAO.x0, SALAO.z1], [SALAO.x1, SALAO.z1], 0, SALAO.altura), face('A', [SALAO.x1, SALAO.z1], [SALAO.x1, 0.2], 0, SALAO.altura),
  // muretas do andar de cima
  face('C', [OESTE, ANDAR.z0 + 0.15], [ESCADA.x0 - 0.1, ANDAR.z0 + 0.15], ANDAR.y, TOPO), face('C', [ESCADA.x1, ANDAR.z0 + 0.15], [LESTE, ANDAR.z0 + 0.15], ANDAR.y, TOPO),
  face('C', [LESTE, ANDAR.z0 + 0.15], [LESTE, FUNDO], ANDAR.y, TOPO), face('C', [LESTE, FUNDO], [RAMPA.boca + 0.15, FUNDO], ANDAR.y, TOPO), face('C', [RAMPA.boca + 0.15, FUNDO], [RAMPA.boca + 0.15, DIVISA], ANDAR.y, TOPO),
  face('C', [RAMPA.boca + 0.15, DIVISA], [RAMPA.x1, DIVISA], ANDAR.y, TOPO), face('C', [RAMPA.x1, FUNDO], [OESTE, FUNDO], ANDAR.y, TOPO), face('C', [OESTE, FUNDO], [OESTE, ANDAR.z0 + 0.15], ANDAR.y, TOPO),
];

const CAL = acabamento('reboco', '#e2e0d6', { baixo: 'concreto', falha: 0.1 });
const RODAPE = acabamento('concreto', '#7d7f80', { aspereza: 0.8 });
/** Esmalte sintético: brilha um pouco e solta em placas onde o para-choque pega. */
const barra = (s: Setor): Acabamento => acabamento('reboco', COR_DO_SETOR[s], { baixo: 'concreto', falha: 0.24, aspereza: 0.66 });
const [BARRA, BARRA_DA_MURETA] = [1.1, 0.7];

/** Rodapé, barra na cor do setor, filete e cal, de baixo para cima. */
function camadas(alto: number, s: Setor): (readonly [y0: number, y1: number, a: Acabamento])[] {
  const topo = alto > 1.5 ? BARRA : BARRA_DA_MURETA;
  const cor = barra(s);
  const baixas = [[0, 0.1, RODAPE], [0.1, 0.35, cor], [0.35, topo, cor], [topo, topo + 0.06, CAL], [topo + 0.06, topo + 0.11, cor]] as const;
  const resto = [topo + 0.11, ...(alto - topo > 0.9 ? [alto - 0.35] : []), alto];
  return [...baixas, ...resto.slice(1).map((y, i) => [resto[i]!, y, CAL] as const)];
}

/** Meio milímetro não basta: de longe a pele brigaria com o muro que está atrás. */
const PELE = 0.006;

function pintarFace({ malha }: Montador, f: Face): void {
  const { a, b, y0, y1, setor } = f;
  const coberta = y1 === TETO;
  malha.entre(a, b, (l) => {
    const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const luz = (x: number, y: number) => claridade(a[0] + x * dx - 0.35 * dz, y0 + y, a[1] + x * dz + 0.35 * dx) * quina(x) * quina(l - x) * quina(y) * (coberta ? quina(y1 - y0 - y) : 1);
    const xs = l > 1.5 ? [0, ...cortar(0.45, l - 0.45, coberta ? 1.1 : 3), l] : [0, l];
    for (const [ya, yb, tinta] of camadas(y1 - y0, setor)) for (let i = 0; i + 1 < xs.length; i++) {
      const [xa, xb] = [xs[i]!, xs[i + 1]!];
      malha.placa(xa, xb, y0 + ya, y0 + yb, PELE, tinta, { luzes: [luz(xa, ya), luz(xb, ya), luz(xb, yb), luz(xa, yb)] });
    }
  });
}

/** As duas paredes da rampa: a barra sobe junto com ela. */
function paredesDaRampa({ malha }: Montador): void {
  const cor = barra('C');
  const xs = cortar(RAMPA.x1, RAMPA.x0, 0.8);
  for (const [z, s] of [[RAMPA.z0, 1], [FUNDO, -1]] as const) {
    for (let i = 0; i + 1 < xs.length; i++) {
      const [x0, x1] = [xs[i]!, Math.min(xs[i + 1]!, s > 0 ? RAMPA.boca : Infinity)];
      if (x1 - x0 < 0.01) continue;
      const [p, q] = [alturaRampa(x0), alturaRampa(x1)];
      const luz = (x: number, y: number, chao: number) => claridade(x, y, RAMPA.z0 + 1.6) * quina(y - chao);
      const faixa = (de: number, ate: number, a: Acabamento) => {
        const [u, v] = s > 0 ? [[x0, p], [x1, q]] as const : [[x1, q], [x0, p]] as const;
        const cantos: P3[] = [[u[0], u[1] + de, z + s * PELE], [v[0], v[1] + de, z + s * PELE], [v[0], Math.min(TOPO, v[1] + ate), z + s * PELE], [u[0], Math.min(TOPO, u[1] + ate), z + s * PELE]];
        malha.face(cantos, a, { luzes: cantos.map((c, k) => luz(c[0], c[1], k === 0 || k === 3 ? u[1] : v[1])) });
      };
      for (const [de, ate, a] of [[0, 0.1, RODAPE], [0.1, 0.35, cor], [0.35, 0.9, cor], [0.9, 0.96, CAL], [0.96, 1.01, cor], [1.01, 4, CAL]] as const) if (Math.min(p, q) + de < TOPO - 0.01) faixa(de, ate, a);
    }
  }
}

/** As vagas que dividem este pilar, da esquerda para a direita de quem olha para a face `n`. */
function vizinhas(x: number, z: number, n: P2): VagaMarcada[] {
  const d = direitaDe(n);
  return VAGAS.filter(({ vaga }) => {
    const { frente, esquerda } = visto(vaga, x, z);
    return !vaga.y && Math.sin(vaga.rumo) * n[0] + Math.cos(vaga.rumo) * n[1] > 0.7 && Math.abs(frente) < vaga.comprimento / 2 + 0.5 && Math.abs(Math.abs(esquerda) - vaga.largura / 2) < 0.4;
  }).sort((p, q) => (p.vaga.x - q.vaga.x) * d[0] + (p.vaga.z - q.vaga.z) * d[2]);
}

const LADOS: readonly P2[] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const BORRACHA = acabamento('liso', '#1a1b1c', { aspereza: 1.05, classe: 'miudo' });
const setorEm = (x: number): Setor => (x > 6 ? 'A' : 'B');

/** Pilar caiado, listrado até 1,20 m, com borracha nas quinas e o endereço em cima. */
function pilar(b: Montador, d: Decalques, [x, z]: P2): void {
  const { malha } = b;
  const q = PILAR / 2;
  const setor = setorEm(x);
  for (const n of LADOS) {
    const e = direitaDe(n);
    const em = (s: number, y: number, fora: number): P3 => [x + n[0] * (q + fora) + e[0] * s, y, z + n[1] * (q + fora) + e[2] * s];
    const luz = (y: number) => claridade(x + n[0] * 0.5, y, z + n[1] * 0.5) * quina(y) * quina(TETO - y);
    const ys = [-0.02, 0.35, 1.2, 2.1, TETO];
    for (let i = 0; i + 1 < ys.length; i++) {
      const [y0, y1] = [ys[i]!, ys[i + 1]!];
      malha.face([em(-q, y0, 0), em(q, y0, 0), em(q, y1, 0), em(-q, y1, 0)], CAL, { luzes: [luz(y0), luz(y0), luz(y1), luz(y1)] });
    }
    d.naParede('zebra', x + n[0] * q, 0.6, z + n[1] * q, n, PILAR, 1.2);
    malha.calado(() => {
      for (const s of [-1, 1]) {
        const [s0, s1] = s < 0 ? [-q, -q + 0.045] : [q - 0.045, q];
        malha.face([em(s0, 0.04, 0.014), em(s1, 0.04, 0.014), em(s1, 1.12, 0.014), em(s0, 1.12, 0.014)], BORRACHA, { luzes: [luz(0.1), luz(0.1), luz(1.1), luz(1.1)] });
      }
    });
    d.naParede('cheia', x + n[0] * q, 1.5, z + n[1] * q, n, PILAR, 0.44, { tinta: COR_DO_SETOR[setor] });
    d.escreverNaParede(setor, x + n[0] * (q + 0.002), 1.5, z + n[1] * (q + 0.002), n, 0.36);
    // o número de cada vaga do lado em que ela está
    const viz = vizinhas(x, z, n);
    for (const v of viz) {
      const lado = Math.sign((v.vaga.x - x) * e[0] + (v.vaga.z - z) * e[2]);
      const s = viz.length > 1 ? lado * 0.079 : 0;
      d.escreverNaParede(v.id.padStart(2, '0'), x + n[0] * q + e[0] * s, 1.84, z + n[1] * q + e[2] * s, n, viz.length > 1 ? 0.105 : 0.13, { tinta: '#26282a' });
    }
    if (viz.length > 1) d.naParede('cheia', x + n[0] * q, 1.84, z + n[1] * q, n, 0.007, 0.13, { tinta: '#26282a' });
  }
}

/** Letra do setor, grande, num bloco de tinta que sobe do chão. */
function letreirao(d: Decalques, s: Setor, x: number, z: number, n: P2, y = 0, alto = 2): void {
  d.naParede('cheia', x, y + alto / 2, z, n, alto * 0.72, alto, { tinta: COR_DO_SETOR[s] });
  const e = [x + n[0] * 0.002, z + n[1] * 0.002] as const;
  d.escreverNaParede(s, e[0], y + alto * 0.46, e[1], n, alto * 0.62);
  if (alto > 1.2) d.naParede('setor', e[0], y + alto * 0.88, e[1], n, alto * 0.4);
}

/** A face em que o carro da vaga encosta a traseira, se houver uma logo atrás, e o ponto dela no meio da vaga. */
function atras({ vaga }: VagaMarcada): { x: number; z: number; n: P2 } | null {
  const [s, c] = [Math.sin(vaga.rumo), Math.cos(vaga.rumo)];
  const [x, z] = [vaga.x - (s * vaga.comprimento) / 2, vaga.z - (c * vaga.comprimento) / 2];
  for (const f of FACES) {
    if (Math.abs(f.y0 - (vaga.y ?? 0)) > 0.1) continue;
    const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    const n: P2 = [-(f.b[1] - f.a[1]) / l, (f.b[0] - f.a[0]) / l];
    if (n[0] * s + n[1] * c < 0.7) continue;
    const longe = (x - f.a[0]) * n[0] + (z - f.a[1]) * n[1];
    const ao = ((x - f.a[0]) * (f.b[0] - f.a[0]) + (z - f.a[1]) * (f.b[1] - f.a[1])) / l;
    if (longe > -0.05 && longe < 0.5 && ao > 0.3 && ao < l - 0.3) return { x: x - n[0] * longe, z: z - n[1] * longe, n };
  }
  return null;
}
export const COM_PAREDE: readonly { v: VagaMarcada; x: number; z: number; n: P2 }[] = VAGAS.flatMap((v) => {
  const p = v.paralela ? null : atras(v);
  return p ? [{ v, ...p }] : [];
});

/** Barra do setor, pilares numerados e as marcas de quem estacionou de ouvido. */
export function criarParedes(b: Montador, d: Decalques): void {
  const { malha } = b;
  malha.marcar('pele');
  for (const f of FACES) pintarFace(b, f);
  paredesDaRampa(b);
  for (const p of PILARES) {
    malha.marcar('pilar');
    pilar(b, d, p);
  }
  malha.marcar('resto');
  // cada vaga com o número na parede, na altura dos olhos de quem dá ré
  for (const { v, x, z, n } of COM_PAREDE) {
    const alto = (v.vaga.y ?? 0) > 0;
    if (alto) {
      d.escreverNaParede(v.nome, x + n[0] * PELE, ANDAR.y + 0.42, z + n[1] * PELE, n, 0.36);
      continue;
    }
    // branco num quadro da cor do setor: a cal embaixo da laje é cinza e engole letra colorida
    const luz = Math.max(0.6, claridade(x + n[0], 1.5, z + n[1]));
    d.naParede('cheia', x + n[0] * PELE, 1.52, z + n[1] * PELE, n, 1.5, 0.58, { tinta: COR_DO_SETOR[v.setor], luz });
    d.escreverNaParede(v.nome, x + n[0] * (PELE + 0.002), 1.52, z + n[1] * (PELE + 0.002), n, 0.42, { luz });
  }
  const r = sorteio(173);
  for (const { v, x, z, n } of COM_PAREDE) {
    if (r() < 0.45) continue;
    const e = direitaDe(n);
    const s = (r() - 0.5) * 0.9;
    d.naParede('raspao', x + n[0] * PELE + e[0] * s, (v.vaga.y ?? 0) + 0.5 + r() * 0.12, z + n[1] * PELE + e[2] * s, n, 0.8 + r() * 0.6, 0.16, { espelhar: r() < 0.5 });
  }
  for (const [x, z] of PILARES) {
    if (r() < 0.5) continue;
    const n = LADOS[Math.floor(r() * 4)]!;
    d.naParede('raspao', x + n[0] * (PILAR / 2 + 0.002), 0.5 + r() * 0.15, z + n[1] * (PILAR / 2 + 0.002), n, PILAR, 0.1, { recorte: [0, 0.4, 0, 1] });
  }
  letreirao(d, 'A', 11.6, FUNDO - PELE, [0, -1]);
  letreirao(d, 'A', LESTE - PELE, 0.75, [-1, 0], 0, 1.8);
  letreirao(d, 'B', OESTE + PELE, 12.2, [1, 0]);
  letreirao(d, 'B', -13.9, DEPOSITO.z - PELE, [0, -1]);
  letreirao(d, 'C', OESTE + PELE, 18, [1, 0], ANDAR.y, 0.94);
  letreirao(d, 'C', LESTE - PELE, 18, [-1, 0], ANDAR.y, 0.94);
  // onde a laje escorre
  for (const [x, z, n, l] of [[LESTE - PELE, 14.4, [-1, 0], 1.3], [LESTE - PELE, 25.9, [-1, 0], 0.9], [8.1, FUNDO - PELE, [0, -1], 1.5], [OESTE + PELE, 16.4, [1, 0], 1.2], [-1.4, SALAO.z1 + PELE, [0, 1], 1.6]] as const) d.naParede('escorrido', x, TETO - 0.75, z, n, l, 1.5);
}
