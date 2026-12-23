import { BufferGeometry, PlaneGeometry } from 'three';
import { GARAGEM, RUA } from '../mapa/rua';
import { type NomeFaixa, alturaChao, gerarTerreno } from '../mapa/terreno';
import { PREDIO } from '../mapa/obstaculos';
import { type Acabamento, acabamento } from './camadas';
import { type Sorte, chance, entre, escolher } from './construcao/paleta';
import type { LoteMontado } from './lotes';
import type { Malha, P3 } from './malha';
import { sorteio } from './ruido';

type Altura = (x: number, z: number) => number;

/** Retângulo deitado que acompanha o chão. UV em metros divididos por `ladrilho`. */
export function deitado(x0: number, x1: number, z0: number, z1: number, folga: number, ladrilho = 1): BufferGeometry {
  const nx = Math.max(1, Math.ceil((x1 - x0) / 0.5));
  const nz = Math.max(1, Math.ceil((z1 - z0) / 0.5));
  const g = new PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, alturaChao(p.getX(i), p.getZ(i)) + folga);
    uv.setXY(i, p.getX(i) / ladrilho, p.getZ(i) / ladrilho);
  }
  g.computeVertexNormals();
  return g;
}

const PISTA = acabamento('asfalto', '#ffffff', { baixo: 'asfaltoVelho', falha: 0.62 });
const REMENDO = acabamento('asfalto', '#8d8d90', { baixo: 'asfaltoVelho', falha: 0.12, aspereza: 1.06 });
const SARJETA = acabamento('concreto', '#a19c92', { baixo: 'cimentadoVelho', falha: 0.5 });
/** Cal branca comida pelo tempo, com o concreto e a terra aparecendo. */
const GUIA = acabamento('concreto', '#dedbd0', { baixo: 'cimentadoVelho', falha: 0.62 });
const FAIXA_BRANCA = acabamento('liso', '#c9c7bf', { baixo: 'asfalto', falha: 0.62, aspereza: 0.8 });
const FAIXA_AMARELA = acabamento('liso', '#bd8f2c', { baixo: 'asfalto', falha: 0.66, aspereza: 0.8 });
const GARAGEM_PISO = acabamento('cimentado', '#c4c0b8', { baixo: 'cimentadoVelho', falha: 0.35, aspereza: 0.8 });

/** Quanto o chão inclina ali: sem isto a ladeira sairia em facetas. */
function normalDoChao(altura: Altura, x: number, z: number): P3 {
  const e = 0.12;
  const [dx, dz] = [(altura(x + e, z) - altura(x - e, z)) / (2 * e), (altura(x, z + e) - altura(x, z - e)) / (2 * e)];
  const l = Math.hypot(dx, 1, dz);
  return [-dx / l, 1 / l, -dz / l];
}

/** Pano deitado com vértice em cada cruzamento das linhas pedidas, na altura do chão. */
export function pano(m: Malha, xs: readonly number[], zs: readonly number[], altura: Altura, a: Acabamento, folga = 0): void {
  for (let j = 0; j + 1 < zs.length; j++) {
    for (let i = 0; i + 1 < xs.length; i++) {
      const cantos = [[xs[i]!, zs[j + 1]!], [xs[i + 1]!, zs[j + 1]!], [xs[i + 1]!, zs[j]!], [xs[i]!, zs[j]!]] as const;
      m.face(cantos.map(([x, z]): P3 => [x, altura(x, z) + folga, z]), a, { normais: cantos.map(([x, z]) => normalDoChao(altura, x, z)) });
    }
  }
}

const cortar = (a: number, b: number, passo: number) => {
  const n = Math.max(1, Math.ceil((b - a) / passo));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};

/** Mancha de contorno torto deitada no chão: remendo, terra ou grama que escapou do canteiro. */
export function mancha(m: Malha, altura: Altura, cx: number, cz: number, l: number, c: number, a: Acabamento, r: Sorte, quadrada = 5, folga = 0.005): void {
  const n = 18;
  const borda = Array.from({ length: n }, (_, i): readonly [number, number] => {
    const t = (i / n) * Math.PI * 2;
    const k = (1 / (Math.abs(Math.cos(t)) ** quadrada + Math.abs(Math.sin(t)) ** quadrada) ** (1 / quadrada)) * (0.92 + r() * 0.13);
    return [cx + (Math.cos(t) * k * l) / 2, cz - (Math.sin(t) * k * c) / 2];
  });
  const no = ([x, z]: readonly [number, number]): P3 => [x, altura(x, z) + folga, z];
  const cima: P3 = normalDoChao(altura, cx, cz);
  borda.forEach((p, i) => m.face([no([cx, cz]), no(p), no(borda[(i + 1) % n]!)], a, { normais: [cima, cima, cima] }));
}

/** Pista, sarjeta e guia, com a mesma malha que a física usa. */
function criarPista(m: Malha): number[] {
  const acabamentos: Partial<Record<NomeFaixa, Acabamento>> = { asfalto: PISTA, sarjeta: SARJETA, guia: GUIA };
  const cortes = new Set<number>();
  for (const f of gerarTerreno()) {
    const a = acabamentos[f.nome];
    const no = (i: number): P3 => [f.posicoes[i * 3]!, f.posicoes[i * 3 + 1]!, f.posicoes[i * 3 + 2]!];
    if (f.nome === 'calcada') for (let i = 2; i < f.posicoes.length; i += 3) cortes.add(f.posicoes[i]!);
    if (!a) continue;
    m.marcar(`pista ${f.nome}`);
    // cada quadro são dois triângulos seguidos: volta a ser uma face só
    for (let t = 0; t < f.indices.length; t += 6) {
      const [i, j, k, ...resto] = f.indices.slice(t, t + 6) as [number, number, number, number, number, number];
      const l = resto.find((v) => v !== i && v !== j && v !== k)!;
      const pontos = [i, j, l, k].map(no);
      m.face(pontos, a, f.nome !== 'guia' ? { normais: pontos.map((p) => normalDoChao(alturaChao, Math.sign(p[0]) * Math.min(Math.abs(p[0]), RUA.meiaLargura - 0.13), p[2])) } : {});
    }
  }
  return [...cortes].sort((a, b) => a - b);
}

/** Cada dono faz a sua calçada: piso, idade e faixa de grama mudam na divisa. */
export function criarCalcada(m: Malha, l: LoteMontado, r: Sorte, cortesZ: readonly number[], guia: number, muro: number, altura: Altura): void {
  const s = l.lote.lado === 'esquerdo' ? 1 : -1;
  const idade = r();
  const piso = l.uso === 'muro' || l.uso === 'obra'
    ? escolher(r, [acabamento('terra', '#ffffff', { baixo: 'grama', falha: 0.6 }), acabamento('cimentadoVelho', '#ffffff', { baixo: 'terra', falha: 0.55 })])
    : escolher(r, [
      acabamento('petitPave', '#ffffff', { baixo: 'terra', falha: idade * 0.3 }), acabamento('petitPave', '#ffffff', { baixo: 'cimentado', falha: idade * 0.35 }),
      acabamento('lajota', '#ffffff', { baixo: 'terra', falha: idade * 0.34 }), acabamento('lajota', '#ffffff', { baixo: 'grama', falha: idade * 0.3 }),
      acabamento('bloquete', '#ffffff', { baixo: 'grama', falha: idade * 0.3 }), acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.5 }),
      acabamento('cimentadoVelho', '#ffffff', { baixo: 'grama', falha: 0.2 + idade * 0.25 }),
    ]);
  const grama = acabamento('grama', '#ffffff', { baixo: 'terra', falha: entre(r, 0.1, 0.45) });
  const cimento = acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.5 });
  const temGrama = l.uso !== 'loja' && chance(r, 0.62);
  const canteiro = entre(r, 0.75, 1.05);
  const xs = (a: number, b: number) => [a, ...[guia + 1.36].filter((v) => v > a + 0.02 && v < b - 0.02), b].map((x) => s * x).sort((p, q) => p - q);
  const portoes = [l.carro, l.gente].filter((v) => v !== undefined).map(([a, b]) => [l.zDe(a), l.zDe(b)].sort((p, q) => p - q) as [number, number]).sort((a, b) => a[0] - b[0]);
  const trecho = (z0: number, z1: number, portao: boolean) => {
    if (z1 - z0 < 0.01) return;
    const zs = [z0, ...cortesZ.filter((z) => z > z0 + 0.02 && z < z1 - 0.02), z1];
    if (portao) pano(m, xs(guia, muro), zs, altura, cimento);
    else if (temGrama) {
      pano(m, xs(guia, guia + canteiro), zs, altura, grama);
      pano(m, xs(guia + canteiro, muro), zs, altura, piso);
    } else pano(m, xs(guia, muro), zs, altura, piso);
  };
  m.marcar('calcada');
  let z = l.lote.z0;
  for (const [a, b] of portoes) {
    trecho(z, a, false);
    trecho(Math.max(z, a), b, true);
    z = b;
  }
  trecho(z, l.lote.z1, false);
  // terra e mato que o vento junta no pé do muro
  m.com({ classe: 'tinta' }, () => {
    for (let k = 0; k < 3; k++) {
      const zc = entre(r, l.lote.z0 + 0.8, l.lote.z1 - 0.8);
      if (portoes.some(([a, b]) => zc > a - 0.5 && zc < b + 0.5)) continue;
      mancha(m, altura, s * (muro - 0.13), zc, 0.24, entre(r, 0.5, 1.4), chance(r, 0.6) ? acabamento('terra') : grama, r, 2.4);
    }
  });
}

export function criarChao(m: Malha, lotes: readonly LoteMontado[]): void {
  const r = sorteio(77);
  m.com({ classe: 'chao' }, () => {
    const cortes = criarPista(m);
    const guia = RUA.meiaLargura + RUA.larguraGuia;
    for (const l of lotes) criarCalcada(m, l, r, cortes, guia, RUA.linhaMuro, alturaChao);
    // frente e chão da garagem do prédio
    const p = PREDIO;
    const zs = [p.z0, ...cortes.filter((z) => z > p.z0 && z < p.z1), p.z1];
    pano(m, [-RUA.linhaMuro, -guia - 1.36, -guia], zs, alturaChao, acabamento('petitPave', '#ffffff', { baixo: 'cimentado', falha: 0.2 }));
    m.com({ luz: 0.42 }, () => pano(m, cortar(p.x0, p.x1, 2.5), zs, alturaChao, GARAGEM_PISO));
  });

  m.marcar('pintura');
  m.com({ classe: 'tinta' }, () => {
    // remendos: valas atravessadas, tapa-buraco e a faixa da obra do cano
    const remendos: [number, number, number, number][] = [
      [-1.4, -3.5, 1.6, 2.6], [1.2, 21.5, 2.3, 1.2], [0, 17, 8.0, 0.9], [2.4, -18, 1.3, 3.4], [-2.6, -26, 1.8, 1.5],
      [0.8, 25, 1.1, 1.6], [-1.9, 41, 1.7, 2.4], [1.6, 57, 1.2, 3.8], [0, 69, 7.6, 0.8], [2.9, -33, 1.2, 1.2],
    ];
    for (const [x, z, l, c] of remendos) mancha(m, alturaChao, x, z, l, c, REMENDO, r, 6, 0.006);
    const tinta = (x0: number, x1: number, z0: number, z1: number, a: Acabamento, folga = 0.009) => pano(m, cortar(x0, x1, 1), cortar(z0, z1, 1.3), alturaChao, a, folga);
    // linha central tracejada
    for (let z = RUA.zInicio + 3; z < RUA.zFim - 4; z += 5.2) if (z < 24 || z > 32) tinta(-0.05, 0.05, z, z + 2.6, FAIXA_AMARELA);
    // faixa de pedestres antes da ladeira e linha de retenção
    for (let x = -3.9; x < 3.6; x += 0.82) tinta(x, x + 0.42, 28.4, 31.4, FAIXA_BRANCA);
    tinta(-4.0, -0.25, 27.3, 27.65, FAIXA_BRANCA);
    // proibido parar em frente ao portão: hachura amarela junto à guia
    for (let i = 0; i < 7; i++) tinta(-4.02, -3.1, GARAGEM.z - 1.9 + i * 0.6, GARAGEM.z - 1.76 + i * 0.6, FAIXA_AMARELA);
  });
}
