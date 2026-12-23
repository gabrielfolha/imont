import { BufferAttribute, BufferGeometry, type Material, PlaneGeometry } from 'three';
import type { Mapa } from '../mapa/mapa';
import { type NomeFaixa, cortar } from '../mapa/malha';
import { type PedacoRua, tracos } from '../mapa/pedacoRua';
import { LARGURA_GUIA } from '../mapa/perfilRua';
import type { Relevo } from '../mapa/relevo';
import { alturaChao } from '../mapa/terreno';
import { type Acabamento, acabamento } from './camadas';
import { type Sorte, chance, entre, escolher } from './construcao/paleta';
import type { LoteMontado } from './lotes';
import type { Malha, P3 } from './malha';
import { type Materiais, sombrio } from './materiais';
import type { Montador } from './montador';
import { sorteio } from './ruido';

type Altura = (x: number, z: number) => number;
/** Tinta e remendo: acompanham o chão, não fazem sombra e não têm corpo. */
export const NO_CHAO = { solido: false, sombra: false } as const;

const PISTA = acabamento('asfalto', '#ffffff', { baixo: 'asfaltoVelho', falha: 0.62 });
const REMENDO = acabamento('asfalto', '#8d8d90', { baixo: 'asfaltoVelho', falha: 0.12, aspereza: 1.06, classe: 'tinta' });
const SARJETA = acabamento('concreto', '#a19c92', { baixo: 'cimentadoVelho', falha: 0.5 });
/** Cal branca comida pelo tempo, com o concreto e a terra aparecendo. */
const GUIA = acabamento('concreto', '#dedbd0', { baixo: 'cimentadoVelho', falha: 0.62 });

/** De que é cada faixa do chão. Calçada e quintal ficam de fora: cada terreno faz o seu. */
const pisosDe = (m: Materiais): Partial<Record<NomeFaixa, Acabamento>> => ({ asfalto: PISTA, sarjeta: SARJETA, guia: GUIA, liso: m.patio, coberto: sombrio(m.piso) });

/** Lençol com vértice em cada cruzamento das linhas pedidas, na altura do chão. UV em metros divididos por `ladrilho`. */
export function tapete(xs: readonly number[], zs: readonly number[], folga: number, ladrilho: number, altura: Altura): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const z of zs) {
    for (const x of xs) {
      pos.push(x, altura(x, z) + folga, z);
      uv.push(x / ladrilho, z / ladrilho);
    }
  }
  const n = xs.length;
  for (let j = 0; j + 1 < zs.length; j++) {
    for (let i = 0; i + 1 < n; i++) {
      const p = j * n + i;
      idx.push(p, p + n, p + 1, p + 1, p + n, p + n + 1);
    }
  }
  return geometria(pos, uv, idx);
}

function geometria(pos: number[], uv: number[], idx: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Retângulo deitado que acompanha o chão. */
export const deitado = (x0: number, x1: number, z0: number, z1: number, folga: number, ladrilho = 1, altura: Altura = alturaChao, passo = 0.5): BufferGeometry =>
  tapete(cortar(x0, x1, passo), cortar(z0, z1, passo), folga, ladrilho, altura);

/** Disco que acompanha o chão, com a textura inteira dentro dele. */
function disco(cx: number, cz: number, raio: number, aneis: number, folga: number, altura: Altura): BufferGeometry {
  const N = 24;
  const pos = [cx, altura(cx, cz) + folga, cz];
  const uv = [0.5, 0.5];
  const idx: number[] = [];
  for (let k = 1; k <= aneis; k++) {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const [s, c] = [Math.sin(a) * (k / aneis), Math.cos(a) * (k / aneis)];
      pos.push(cx + s * raio, altura(cx + s * raio, cz + c * raio) + folga, cz + c * raio);
      uv.push(0.5 + s / 2, 0.5 + c / 2);
      const [p, q] = [1 + (k - 1) * N + i, 1 + (k - 1) * N + ((i + 1) % N)];
      if (k === 1) idx.push(0, p, q);
      else idx.push(p - N, p, q, p - N, q, q - N);
    }
  }
  return geometria(pos, uv, idx);
}

/** Remendo de asfalto: retângulo mal cortado, com a beirada subindo ou descendo onde a física sobe ou desce. */
function remendo(r: Extract<Relevo, { tipo: 'remendo' }>, semente: number, altura: Altura): BufferGeometry {
  const sorte = sorteio(semente);
  const [l, c, b] = [r.largura / 2, r.comprimento / 2, 0.08];
  const linhas = (meio: number, m: number) => [meio - m, ...cortar(meio - m + b, meio + m - b, 0.4), meio + m];
  const [xs, zs] = [linhas(r.x, l), linhas(r.z, c)];
  const g = tapete(xs, zs, 0.004, 4, altura);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const [bx, bz] = [Math.abs(Math.abs(x - r.x) - l) < 1e-4, Math.abs(Math.abs(z - r.z) - c) < 1e-4];
    if (!bx && !bz) continue;
    const [nx, nz] = [x + (bx ? Math.sign(x - r.x) * sorte() * 0.05 : 0), z + (bz ? Math.sign(z - r.z) * sorte() * 0.05 : 0)];
    p.setXYZ(i, nx, altura(nx, nz) + 0.004, nz);
  }
  return g;
}

/** Pista, guia e pisos de garagem: a mesma malha que a física usa, em coordenadas do mapa. */
export function criarChao(b: Montador, m: Materiais, mapa: Mapa): void {
  const { malha } = b;
  const pisos = pisosDe(m);
  for (const f of mapa.malhas()) {
    const a = pisos[f.nome];
    const g = geometria(f.posicoes, f.uvs, f.indices);
    if (f.nome === 'rampa') b.por(m.ranhurado(), escalar(g, 1 / 1.2), 0, 0, 0, NO_CHAO);
    if (!a) continue;
    const n = g.attributes.normal!;
    const no = (i: number): P3 => [f.posicoes[i * 3]!, f.posicoes[i * 3 + 1]!, f.posicoes[i * 3 + 2]!];
    malha.marcar(`pista ${f.nome}`);
    malha.com({ classe: 'chao' }, () => {
      // cada quadro são dois triângulos seguidos: volta a ser uma face só, dobrada na mesma diagonal
      for (let t = 0; t < f.indices.length; t += 6) {
        const [i, j, k, ...resto] = f.indices.slice(t, t + 6) as [number, number, number, number, number, number];
        const quadro = [j, resto.find((v) => v !== i && v !== j && v !== k)!, k, i];
        malha.face(quadro.map(no), a, { normais: quadro.map((v): P3 => [n.getX(v), n.getY(v), n.getZ(v)]) });
      }
    });
  }
}

function escalar(g: BufferGeometry, k: number): BufferGeometry {
  const uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  return g;
}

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

/** Dois cortes mais perto que isto são o mesmo. */
const JUNTA = 0.002;
const emOrdem = (xs: number[], s: number) => xs.map((x) => s * x).sort((p, q) => p - q);

/** Cada dono faz a sua calçada: piso, idade e faixa de grama mudam na divisa. */
export function criarCalcada(m: Malha, l: LoteMontado, r: Sorte, cortesZ: readonly number[], guia: number, muro: number, altura: Altura): void {
  const s = l.lote.lado === 'esquerdo' ? 1 : -1;
  const idade = r();
  const piso = l.uso === 'muro' || l.uso === 'obra'
    ? escolher(r, [acabamento('terra', '#ffffff', { baixo: 'grama', falha: 0.6 }), acabamento('cimentadoVelho', '#ffffff', { baixo: 'terra', falha: 0.55 })])
    : escolher(r, [
      acabamento('petitPave', '#ffffff', { baixo: 'terra', falha: idade * 0.2 }), acabamento('petitPave', '#ffffff', { baixo: 'cimentado', falha: idade * 0.35 }),
      acabamento('lajota', '#ffffff', { baixo: 'terra', falha: idade * 0.24 }), acabamento('lajota', '#ffffff', { baixo: 'grama', falha: idade * 0.12 }),
      acabamento('bloquete', '#ffffff', { baixo: 'grama', falha: idade * 0.12 }), acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.5 }),
      acabamento('cimentadoVelho', '#ffffff', { baixo: 'grama', falha: 0.06 + idade * 0.1 }),
    ]);
  const grama = acabamento('grama', '#ffffff', { baixo: 'terra', falha: entre(r, 0.05, 0.3) });
  const cimento = acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.5 });
  const temGrama = l.uso !== 'loja' && chance(r, 0.3);
  const canteiro = entre(r, 0.75, 1.05);
  const xs = (a: number, b: number) => emOrdem([a, ...[guia + 1.36].filter((v) => v > a + 0.02 && v < b - 0.02), b], s);
  const portoes = [l.carro, l.gente].filter((v) => v !== undefined).map(([a, b]) => [l.zDe(a), l.zDe(b)].sort((p, q) => p - q) as [number, number]).sort((a, b) => a[0] - b[0]);
  const trecho = (z0: number, z1: number, portao: boolean) => {
    if (z1 - z0 < 0.01) return;
    const zs = [z0, ...cortesZ.filter((z) => z > z0 + JUNTA && z < z1 - JUNTA), z1];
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
    for (let k = 0; k < (l.uso === 'muro' || l.uso === 'obra' ? 3 : 1); k++) {
      const zc = entre(r, l.lote.z0 + 0.8, l.lote.z1 - 0.8);
      if (portoes.some(([a, b]) => zc > a - 0.5 && zc < b + 0.5)) continue;
      mancha(m, altura, s * (muro - 0.13), zc, 0.24, entre(r, 0.5, 1.4), chance(r, 0.6) ? acabamento('terra') : grama, r, 2.4);
    }
  });
}

/** As calçadas de uma rua, nas coordenadas dela: a de cada terreno e, onde não há terreno, uma só de fora a fora. */
export function criarCalcadas(m: Malha, rua: PedacoRua, lotes: readonly LoteMontado[]): void {
  const r = sorteio(rua.config.semente + 77);
  const { perfil, altura, config: c } = rua;
  const cortes = new Set<number>();
  for (const f of perfil.malhas()) if (f.nome === 'calcada') for (let i = 2; i < f.posicoes.length; i += 3) cortes.add(f.posicoes[i]!);
  const zs = [...cortes].sort((p, q) => p - q);
  const guia = c.meiaLargura + LARGURA_GUIA;
  m.com({ classe: 'chao' }, () => {
    for (const l of lotes) criarCalcada(m, l, r, zs, guia, perfil.muro, altura);
    m.marcar('calcada');
    for (const lado of ['esquerdo', 'direito'] as const) {
      const s = lado === 'esquerdo' ? 1 : -1;
      let z = c.z0;
      for (const l of [...c.lotes.filter((v) => v.lado === lado), { z0: c.z1, z1: c.z1 }].sort((p, q) => p.z0 - q.z0)) {
        if (l.z0 - z > 0.01) pano(m, emOrdem([guia, guia + 1.36, perfil.muro], s), [z, ...zs.filter((v) => v > z + JUNTA && v < l.z0 - JUNTA), l.z0], altura, acabamento('petitPave', '#ffffff', { baixo: 'cimentado', falha: 0.12 }));
        z = l.z1;
      }
    }
  });
}

/** Tinta, remendos, tampas e flores caídas de uma rua, nas coordenadas dela. */
export function pintarRua(b: Montador, m: Materiais, rua: PedacoRua): void {
  const { config: c, altura } = rua;
  const por = (g: BufferGeometry, mat: Material | Acabamento) => b.por(mat, g, 0, 0, 0, NO_CHAO);
  const amarela = m.tinta('#f0b429');
  const branca = m.tinta('#f7f6f0');
  const faixa = (x0: number, x1: number, z0: number, z1: number, mat: Acabamento, passo = 0.5) => por(deitado(Math.min(x0, x1), Math.max(x0, x1), z0, z1, 0.008, 1.7, altura, passo), mat);
  const meia = c.meiaLargura;
  c.relevos.forEach((r, i) => {
    if (r.tipo === 'remendo') por(remendo(r, 200 + i, altura), REMENDO);
    else if (r.tipo === 'bueiro') por(disco(r.x, r.z, r.raio, 1, 0.004, altura), m.tampa);
    else if (r.tipo === 'buraco') por(disco(r.x, r.z, r.raio * 1.05, 6, 0.006, altura), m.terra);
    else if (r.tipo === 'valeta') por(tapete(cortar(0.4 - meia, meia - 0.4, 0.5), [r.z - r.comprimento / 2, r.z, r.z + r.comprimento / 2], 0.004, 2, altura), { ...SARJETA, classe: 'tinta' });
    else for (let x = -meia + 0.5; x < meia - 0.6; x += 0.9) faixa(x, x + 0.45, r.z - r.comprimento / 2, r.z + r.comprimento / 2, amarela, 0.12);
  });
  const retencao = (z: number, sentido: 1 | -1) => faixa(sentido > 0 ? 0.5 - meia : 0.25, sentido > 0 ? (c.mao ? meia - 0.5 : -0.25) : meia - 0.5, z - 0.17, z + 0.17, branca);
  for (const p of c.pintura) {
    if (p.tipo === 'eixo') for (const z of tracos(c, p.pula)) faixa(-0.05, 0.05, z, z + 2.6, amarela);
    else if (p.tipo === 'retencao') retencao(p.z, p.sentido);
    else if (p.tipo === 'pedestres') {
      for (let x = -meia + 0.6; x < meia - 0.9; x += 0.82) faixa(x, x + 0.42, p.z0, p.z1, branca);
      for (const r of p.retencao) retencao(r.z, r.sentido);
    } else if (p.tipo === 'portao') {
      // hachura junto à guia: ali não se para
      const s = p.lado === 'direito' ? -1 : 1;
      for (let z = p.z0; z < p.z1 - 0.1; z += 0.6) faixa(s * (meia - 0.48), s * (meia - 1.4), z, z + 0.14, amarela);
    } else por(setaNoChao(p.x, p.z, p.sentido, altura), branca);
  }
  petalas(b, m, rua);
}

/** Seta de 2,6 m pintada no chão, apontando para +Z (ou -Z). */
export function setaNoChao(x: number, z: number, sentido: 1 | -1, altura: Altura, deLado = false): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const pontos = [[0.09, -1.3], [-0.09, -1.3], [0.09, 0.1], [-0.09, 0.1], [0.34, 0.1], [-0.34, 0.1], [0, 1.3]] as const;
  for (const [a, d] of pontos) {
    const [px, pz] = deLado ? [x + d * sentido, z - a * sentido] : [x + a * sentido, z + d * sentido];
    pos.push(px, altura(px, pz) + 0.008, pz);
    uv.push(px / 1.7, pz / 1.7);
  }
  return geometria(pos, uv, [0, 1, 2, 2, 1, 3, 4, 5, 6]);
}

function petalas(b: Montador, m: Materiais, rua: PedacoRua): void {
  const r = sorteio(7);
  const { meiaLargura } = rua.config;
  for (const a of rua.config.arvores.filter((v) => v.flor === 'amarela')) {
    for (let i = 0; i < 26; i++) {
      const ang = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 2.7;
      const [x, z] = [a.x + Math.cos(ang) * d, a.z + Math.sin(ang) * d];
      const [l, giro] = [0.4 + r() * 0.4, r() * 6];
      if (Math.abs(x) > rua.perfil.muro - 0.3 || Math.abs(Math.abs(x) - meiaLargura) < 0.45) continue;
      // flor não fica pendurada na quina de um degrau
      if ([-1, 1].some((s) => Math.abs(rua.altura(x, z + s * l * 0.7) - rua.altura(x, z)) > 0.07)) continue;
      const g = new PlaneGeometry(l, l);
      g.rotateX(-Math.PI / 2);
      g.rotateY(giro);
      b.por(m.petala, g, x, rua.altura(x, z) + 0.012, z, NO_CHAO);
    }
  }
}
