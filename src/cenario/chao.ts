import { BufferAttribute, BufferGeometry, Group, type Material, Mesh, type MeshStandardMaterial, PlaneGeometry } from 'three';
import type { Mapa } from '../mapa/mapa';
import { type NomeFaixa, cortar } from '../mapa/malha';
import { type PedacoRua, tracos } from '../mapa/pedacoRua';
import type { Relevo } from '../mapa/relevo';
import { alturaChao } from '../mapa/terreno';
import type { Materiais } from './materiais';
import type { Montador } from './montador';
import { sombrio } from './predio';
import { sorteio } from './ruido';

type Altura = (x: number, z: number) => number;
/** Tinta e remendo: acompanham o chão, não fazem sombra e não têm corpo. */
export const NO_CHAO = { solido: false, sombra: false } as const;

/** Metros por repetição da textura em cada faixa do chão. */
const LADRILHO: Record<NomeFaixa, number> = { asfalto: 4, sarjeta: 2, guia: 2, calcada: 2.4, piso: 3, liso: 3, coberto: 3, rampa: 1.2 };

const materialDe = (nome: NomeFaixa, m: Materiais): MeshStandardMaterial => {
  switch (nome) {
    case 'liso': return m.patio;
    case 'coberto': return sombrio(m.piso, m);
    case 'rampa': return m.ranhurado;
    default: return m[nome];
  }
};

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

/** O chão de onde se roda e se anda: a mesma malha que a física usa. */
export function criarChao(m: Materiais, mapa: Mapa): Group {
  const grupo = new Group();
  for (const f of mapa.malhas()) {
    const lado = LADRILHO[f.nome];
    const malha = new Mesh(geometria(f.posicoes, f.uvs.map((v) => v / lado), f.indices), materialDe(f.nome, m));
    malha.receiveShadow = true;
    malha.matrixAutoUpdate = false;
    grupo.add(malha);
  }
  return grupo;
}

/** Tinta, remendos, tampas e flores caídas de uma rua, nas coordenadas dela. */
export function pintarRua(b: Montador, m: Materiais, rua: PedacoRua): void {
  const { config: c, altura } = rua;
  const por = (g: BufferGeometry, mat: Material) => b.por(mat, g, 0, 0, 0, NO_CHAO);
  const amarela = m.tinta('#d9a521');
  const branca = m.tinta('#dcdcd6');
  const faixa = (x0: number, x1: number, z0: number, z1: number, mat: Material, passo = 0.5) => por(deitado(Math.min(x0, x1), Math.max(x0, x1), z0, z1, 0.008, 1.7, altura, passo), mat);
  const meia = c.meiaLargura;
  c.relevos.forEach((r, i) => {
    if (r.tipo === 'remendo') por(remendo(r, 200 + i, altura), m.remendo);
    else if (r.tipo === 'bueiro') por(disco(r.x, r.z, r.raio, 1, 0.004, altura), m.tampa);
    else if (r.tipo === 'buraco') por(disco(r.x, r.z, r.raio * 1.05, 6, 0.006, altura), m.terra);
    else if (r.tipo === 'valeta') por(tapete(cortar(0.4 - meia, meia - 0.4, 0.5), [r.z - r.comprimento / 2, r.z, r.z + r.comprimento / 2], 0.004, 2, altura), m.sarjeta);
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
