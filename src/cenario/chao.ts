import { BufferAttribute, BufferGeometry, Group, type Material, Mesh, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GARAGEM, RUA } from '../mapa/rua';
import { type NomeFaixa, alturaChao, gerarTerreno } from '../mapa/terreno';
import { ARVORES } from '../mapa/obstaculos';
import type { Materiais } from './materiais';
import { sorteio } from './ruido';

/** Metros por repetição da textura em cada faixa do chão. */
const LADRILHO: Record<NomeFaixa, number> = { asfalto: 4, sarjeta: 2, guia: 2, calcada: 2.4, piso: 3 };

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

/** Remendo de asfalto com contorno irregular. */
function remendo(cx: number, cz: number, l: number, c: number, semente: number): BufferGeometry {
  const r = sorteio(semente);
  const n = 22;
  const pos: number[] = [cx, alturaChao(cx, cz) + 0.004, cz];
  const uv: number[] = [cx / 4 + 0.37, cz / 4 + 0.21];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // superelipse: remendo é um retângulo mal cortado
    const k = 1 / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** 0.2;
    const f = k * (0.93 + r() * 0.12);
    const x = cx + (Math.cos(a) * f * l) / 2;
    const z = cz + (Math.sin(a) * f * c) / 2;
    pos.push(x, alturaChao(x, z) + 0.004, z);
    uv.push(x / 4 + 0.37, z / 4 + 0.21);
    idx.push(0, 1 + ((i + 1) % n), 1 + i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function criarChao(m: Materiais): Group {
  const grupo = new Group();
  const lotes = new Map<Material, BufferGeometry[]>();
  const por = (g: BufferGeometry, mat: Material) => {
    const l = lotes.get(mat);
    if (l) l.push(g);
    else lotes.set(mat, [g]);
  };
  for (const f of gerarTerreno()) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(f.posicoes), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(f.uvs.map((v) => v / LADRILHO[f.nome])), 2));
    g.setIndex(f.indices);
    g.computeVertexNormals();
    por(g, m[f.nome]);
  }

  // remendos: valas atravessadas, tapa-buraco e a faixa da obra do cano
  const remendos: [number, number, number, number][] = [
    [-1.4, -3.5, 1.6, 2.6], [1.2, 21.5, 2.3, 1.2], [0, 17, 8.0, 0.9], [2.4, -18, 1.3, 3.4], [-2.6, -26, 1.8, 1.5],
    [0.8, 25, 1.1, 1.6], [-1.9, 41, 1.7, 2.4], [1.6, 57, 1.2, 3.8], [0, 69, 7.6, 0.8], [2.9, -33, 1.2, 1.2],
  ];
  remendos.forEach(([x, z, l, c], i) => por(remendo(x, z, l, c, 200 + i), m.remendo));

  const amarela = m.tinta('#d9a521');
  const branca = m.tinta('#dcdcd6');
  // linha central tracejada
  for (let z = RUA.zInicio + 3; z < RUA.zFim - 4; z += 5.2) {
    if (z > 24 && z < 32) continue;
    por(deitado(-0.05, 0.05, z, z + 2.6, 0.008, 1.7), amarela);
  }
  // faixa de pedestres antes da ladeira e linha de retenção
  for (let x = -3.9; x < 3.6; x += 0.82) por(deitado(x, x + 0.42, 28.4, 31.4, 0.009, 1.7), branca);
  por(deitado(-4.0, -0.25, 27.3, 27.65, 0.009, 1.7), branca);
  // proibido parar em frente ao portão: hachura amarela junto à guia
  for (let i = 0; i < 7; i++) {
    const z = GARAGEM.z - 1.9 + i * 0.6;
    por(deitado(-4.02, -3.1, z, z + 0.14, 0.009, 1.7), amarela);
  }

  // flores de ipê caídas
  const r = sorteio(7);
  for (const a of ARVORES.filter((v) => v.flor === 'amarela')) {
    for (let i = 0; i < 26; i++) {
      const ang = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 2.7;
      const x = a.x + Math.cos(ang) * d;
      const z = a.z + Math.sin(ang) * d;
      if (Math.abs(x) > 7.2 || Math.abs(Math.abs(x) - RUA.meiaLargura) < 0.45) continue;
      const g = new PlaneGeometry(0.4 + r() * 0.4, 0.4 + r() * 0.4);
      g.rotateX(-Math.PI / 2);
      g.rotateY(r() * 6);
      g.translate(x, alturaChao(x, z) + 0.012, z);
      por(g, m.petala);
    }
  }

  for (const [mat, partes] of lotes) {
    const malha = new Mesh(mergeGeometries(partes), mat);
    malha.receiveShadow = true;
    malha.matrixAutoUpdate = false;
    grupo.add(malha);
  }
  return grupo;
}
