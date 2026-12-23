import { DataTexture, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RGBAFormat } from 'three';
import type { FichaCarro } from '../carros';

/** Quanto a mancha passa da lataria, em metros. */
const BEIRA = 0.22;
const [L, C] = [64, 128];

let material: MeshBasicMaterial | null = null;

/** Mancha escura no meio que clareia até a beira, em pontos de uma lataria de carro comum. */
function mancha(): MeshBasicMaterial {
  if (material) return material;
  const pontos = new Uint8Array(L * C * 4);
  const [meiaL, meioC] = [1.1, 2.35];
  for (let j = 0; j < C; j++) {
    for (let i = 0; i < L; i++) {
      const x = Math.abs(((i + 0.5) / L) * 2 - 1) * meiaL;
      const z = Math.abs(((j + 0.5) / C) * 2 - 1) * meioC;
      // distância até a borda de um retângulo de cantos redondos, negativa por dentro
      const [dx, dz] = [x - (meiaL - 0.62), z - (meioC - 0.62)];
      const d = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - 0.62;
      const t = Math.min(1, Math.max(0, -d / 0.62));
      pontos[(j * L + i) * 4 + 3] = 255 * t * t * (3 - 2 * t);
    }
  }
  const t = new DataTexture(pontos, L, C, RGBAFormat);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return (material = new MeshBasicMaterial({ map: t, transparent: true, opacity: 0.62, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

/** A sombra que todo carro tem embaixo, mesmo onde o sol não bate. Vai deitada no chão do carro, no lugar e no giro dele. */
export function sombraDeContato(f: Pick<FichaCarro, 'largura' | 'comprimento' | 'entreEixos' | 'balancoDianteiro'>): Mesh {
  const g = new PlaneGeometry(f.largura + 2 * BEIRA, f.comprimento + 2 * BEIRA).rotateX(-Math.PI / 2);
  // a origem do carro é o meio do entre-eixos, e não o meio da lataria
  g.translate(0, 0.012, f.entreEixos / 2 + f.balancoDianteiro - f.comprimento / 2);
  const m = new Mesh(g, mancha());
  m.name = 'contato';
  m.renderOrder = 1;
  return m;
}
