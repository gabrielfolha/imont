import { type BufferGeometry, Material, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CLASSES, type Classe } from '../src/cenario/camadas';
import { construir } from '../src/cenario/construcao';
import { type Morada, planejar } from '../src/cenario/construcao/bairro/morada';
import { Malha, type MateriaisMalha } from '../src/cenario/malha';
import { terrenoDe } from '../src/real/fachadas';
import type { Predio } from '../src/real/formato';
import type { Chao } from '../src/real/terreno';

const PLANTAS: ReadonlySet<Classe> = new Set(['folha', 'folhaBaixa', 'mato', 'caidas', 'folhaLonge']);
const materiais = Object.fromEntries(CLASSES.map((c) => {
  const m = new Material();
  m.name = c;
  return [c, m];
})) as MateriaisMalha;

/** Cada lote num lugar da cidade, porque o tipo da casa sai da vizinhança. */
const lote = (s: number, L: number, divisas: number[]): { casa: Morada | null; x: number; z: number } => {
  const [x, z] = [(s % 13) * 190 - 1100, (s % 7) * 260 - 800];
  return {
    x, z,
    casa: planejar({
      contorno: [[x, z], [x + L, z], [x + L, z - 11], [x, z - 11]], frente: 0, andares: 1 + (s % 2), semente: s * 37 + 5, edicula: false, divisas,
      chao: () => 0, assente: () => 0.05, borda: (_, q) => z + (s % 3 ? 3.5 : 0.4) - q, ocupado: () => false, entradas: [],
    }),
  };
};

/** Quanto o desenho passa da divisa e quantos cantos de vidro há encostados nela. */
function medir(desenhar: (m: Malha) => void, simples: boolean, passa: (x: number, z: number) => number): { pior: number; vidro: number; onde: string } {
  const m = new Malha();
  m.simples = simples;
  desenhar(m);
  let [pior, vidro, onde] = [-9, 0, ''];
  m.montar(materiais).traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const classe = (o.material as Material).name as Classe;
    if (PLANTAS.has(classe)) return;
    const p = (o.geometry as BufferGeometry).attributes['position']!;
    for (let k = 0; k < p.count; k++) {
      const v = passa(p.getX(k), p.getZ(k));
      if (v > pior) [pior, onde] = [v, `${classe} ${v.toFixed(3)} em ${[p.getX(k), p.getY(k), p.getZ(k)].map((q) => q.toFixed(2)).join(' ')}`];
      if (classe === 'vidro' && v > -0.05) vidro++;
    }
  });
  return { pior, vidro, onde };
}

describe('a parede de divisa', () => {
  it.each([[[1]], [[3]], [[1, 3]], [[1, 2, 3]]])('nos lados %j nada passa da divisa e não há janela, de perto e de longe', (divisas) => {
    const tipos = new Set<string>();
    const ruins: string[] = [];
    for (let s = 0; s < 60; s++) {
      const L = 7 + (s % 5) * 1.4;
      const { casa, x, z } = lote(s, L, divisas);
      if (!casa) continue;
      tipos.add(casa.tipo);
      const quem = `${casa.tipo}, lote ${s}`;
      // quanto um ponto passa da divisa, e se ele está encostado nela por dentro
      const passa = (px: number, pz: number): number => Math.max(divisas.includes(1) ? px - L : -9, divisas.includes(3) ? -px : -9, divisas.includes(2) ? -11 - pz : -9);
      for (const c of casa.solidos) for (const [px, pz] of c.contorno) expect(passa(px - x, pz - z), quem).toBeLessThan(0.0201);
      for (const simples of [false, true]) {
        const { pior, vidro, onde } = medir((m) => m.em({ x: -x, z: -z, dx: 1, dz: 0 }, () => casa.desenhar(m)), simples, passa);
        if (pior > 0.045 || vidro) ruins.push(`${quem}: ${onde}, ${vidro} de vidro`);
      }
    }
    expect(ruins).toEqual([]);
    expect(tipos.size).toBeGreaterThan(5);
  });

  it('a casa de quinas tortas, recortada rente ao lote do vizinho, também não passa dele', () => {
    const chao = { altura: () => 0, medir: (_x: number, z: number) => ({ borda: 3.2 - z }), ateLote: () => Infinity } as unknown as Chao;
    const ruins: string[] = [];
    // a divisa é o lado 3 ou o 1, e abre ou fecha conforme entra no lote
    for (const torta of [0.73, -0.73]) for (const lado of [3, 1]) {
      const contorno: [number, number][] = lado === 3 ? [[0, 0], [6.1, 0], [6.1, -14.5], [-torta, -14.6]] : [[0, 0], [6.1, 0], [6.1 + torta, -14.6], [0, -14.5]];
      const l = Math.hypot(torta, 14.6);
      const passa = (x: number, z: number): number => (lado === 3 ? -x * 14.6 + z * torta : (x - 6.1) * 14.6 + z * torta) / l;
      for (let s = 0; s < 40; s++) for (const simples of [false, true]) {
        const p: Predio = { contorno, frente: 0, yFrente: 0, uso: 'casa', andares: 1 + (s % 2), semente: s, porRegra: false };
        const { pior, vidro, onde } = medir((m) => void construir(m, terrenoDe(p, chao, [lado])), simples, passa);
        if (pior > 0.045 || vidro) ruins.push(`lado ${lado} torta ${torta}, casa ${s}: ${onde}, ${vidro} de vidro`);
      }
    }
    expect(ruins).toEqual([]);
  });
});
