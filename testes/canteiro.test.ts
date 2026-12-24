import { describe, expect, it } from 'vitest';
import type { PecaVia } from '../src/real/formato';
import { Pista } from '../src/real/vias';
import { gerar, lerCidade } from './apoio-real';

const cidade = lerCidade();
const CHAO = new Set(['asfalto', 'paralelepipedo', 'sarjeta', 'guia', 'calcada', 'canteiro', 'grama']);

/** Os triângulos do chão visto de cima, em casas de 2 m. */
function chaoDeCima(): (x: number, z: number) => number {
  const casas = new Map<string, number[][]>();
  for (const k of cidade.blocos.keys()) {
    const [i, j] = k.split('_').map(Number) as [number, number];
    for (const { nome, posicoes: p, indices } of gerar(cidade, i, j).malhas) {
      if (!CHAO.has(nome)) continue;
      const [ox, oz] = [i * cidade.indice.lado, j * cidade.indice.lado];
      for (let t = 0; t < indices.length; t += 3) {
        const v = [0, 1, 2].flatMap((n) => { const q = indices[t + n]! * 3; return [p[q]! + ox, p[q + 1]!, p[q + 2]! + oz]; });
        const [xs, zs] = [[v[0]!, v[3]!, v[6]!], [v[2]!, v[5]!, v[8]!]];
        for (let a = Math.floor(Math.min(...xs) / 2); a <= Math.max(...xs) / 2; a++) for (let b = Math.floor(Math.min(...zs) / 2); b <= Math.max(...zs) / 2; b++) {
          const c = `${a}_${b}`;
          if (!casas.has(c)) casas.set(c, []);
          casas.get(c)!.push(v);
        }
      }
    }
  }
  return (x, z) => {
    let y = -Infinity;
    for (const v of casas.get(`${Math.floor(x / 2)}_${Math.floor(z / 2)}`) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = v as [number, number, number, number, number, number, number, number, number];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
      y = Math.max(y, u * ay + w * by + (1 - u - w) * cy);
    }
    return y;
  };
}

const vias = [...cidade.blocos.values()].flatMap((b) => b.vias).filter((v) => v.canteiro);
/** Metros da guia da outra pista da avenida até o ponto. */
function ateOutra(de: PecaVia, x: number, z: number): number {
  let perto = Infinity;
  for (const v of vias) {
    if (v.trecho === de.trecho) continue;
    for (let i = 1; i < v.estacoes.length; i++) {
      const [a, b] = [v.estacoes[i - 1]!, v.estacoes[i]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const f = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
      if (f < -0.01 || f > 1.01) continue;
      perto = Math.min(perto, Math.hypot(x - a.x - dx * f, z - a.z - dz * f) - v.g);
    }
  }
  return perto;
}

describe('o canteiro do meio da avenida', () => {
  // o terreno passa uns 30 cm abaixo da beirada das pistas: onde a terra do canteiro falta, abre uma vala de paredes escuras
  it('tem chão de guia a guia, sem buraco', () => {
    const altura = chaoDeCima();
    const buracos: string[] = [];
    let pontos = 0;
    for (const via of vias) {
      const p = new Pista(via);
      for (let s = p.s0 + 0.05; s < p.s1; s += 0.25) {
        const q = p.quadro(s);
        for (let u = 0.3; u < 6; u += 0.1) {
          const [x, z] = [q.x + q.nx * via.canteiro! * (via.g + u), q.z + q.nz * via.canteiro! * (via.g + u)];
          const falta = ateOutra(via, x, z);
          if (falta < 0.3) break;
          if (falta + u > 4) continue;
          pontos++;
          const y = altura(x, z) - q.y;
          if (!(y > 0)) buracos.push(`trecho ${via.trecho} s ${s.toFixed(1)} u ${u.toFixed(1)} falta ${falta.toFixed(2)}: ${y.toFixed(2)}`);
        }
      }
    }
    if (buracos.length) console.log(`${buracos.length} de ${pontos} pontos em vala`);
    expect(pontos).toBeGreaterThan(5000);
    // sobram uns palmos soltos nas pontas mais tortas
    expect(buracos.length, buracos.slice(0, 20).join('; ')).toBeLessThan(pontos * 0.003);
  }, 60_000);
});
