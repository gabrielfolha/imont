import { type BufferGeometry, type Material, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { type Terreno, type Uso, construir } from '../src/cenario/construcao';
import { Malha, type MateriaisMalha } from '../src/cenario/malha';

const material = new MeshStandardMaterial();
const materiais = new Proxy({}, { get: (): Material => material }) as unknown as MateriaisMalha;

function erguer(t: Terreno): BufferGeometry[] {
  const m = new Malha();
  construir(m, t);
  const saida: BufferGeometry[] = [];
  m.montar(materiais).traverse((o) => { if (o instanceof Mesh) saida.push(o.geometry as BufferGeometry); });
  return saida;
}

const numeros = (gs: BufferGeometry[]) => gs.flatMap((g) => ['position', 'normal', 'uv', 'camada', 'cor', 'gasto'].flatMap((n) => [...g.attributes[n]!.array]));
/** Terreno de 9 m de frente, do lado esquerdo da rua, com a calçada subindo `rampa` metros por metro. */
const lote = (uso: Uso, semente: number, rampa = 0): Terreno => ({ frente: [[7.5, 0], [7.5, 9]], chao: (a) => 0.165 + a * rampa, uso, semente });
const USOS: Uso[] = ['casa', 'madeira', 'sobrado', 'obra', 'loja', 'predio', 'muro'];

describe('construções', () => {
  it.each(USOS)('%s sai igual para a mesma semente e diferente para outra', (uso) => {
    const [a, b, c] = [numeros(erguer(lote(uso, 5))), numeros(erguer(lote(uso, 5))), numeros(erguer(lote(uso, 6)))];
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it.each(USOS)('%s não tem número quebrado, no plano nem na ladeira de 20%', (uso) => {
    for (const rampa of [0, 0.2, -0.2]) for (let s = 0; s < 12; s++) expect(numeros(erguer(lote(uso, s, rampa))).every(Number.isFinite)).toBe(true);
  });

  it('na ladeira o muro acompanha a rua: nunca fica buraco debaixo dele', () => {
    for (let s = 0; s < 20; s++) {
      const t = lote('casa', s, 0.2);
      const m = new Malha(true);
      construir(m, t);
      m.montar(materiais);
      const muros = m.partes.filter((p) => p.nome === 'muro');
      expect(muros.length).toBeGreaterThan(1);
      for (const { geometria } of muros) {
        geometria.computeBoundingBox();
        const { min, max } = geometria.boundingBox!;
        const chao = [min.z, max.z].map((z) => t.chao(z));
        expect(min.y).toBeLessThan(Math.min(...chao));
        expect(max.y).toBeGreaterThan(Math.max(...chao) + 0.1);
      }
    }
  });

  it('aceita contorno solto: em L, torto e em qualquer sentido, com os andares pedidos', () => {
    const emL = [[10, 0], [10, 12], [16, 12], [16, 6], [22, 6], [22, 0]] as const;
    const torto = [[9, 1], [10.5, 9], [18, 8], [17, 0.5]] as const;
    for (const uso of ['casa', 'sobrado', 'loja', 'predio'] as const) {
      for (const contorno of [emL, [...emL].reverse(), torto, [...torto].reverse()]) {
        const gs = erguer({ frente: [[7.5, 0], [7.5, 12]], chao: () => 0, uso, semente: 3, contorno, andares: 4, semFrente: true });
        expect(numeros(gs).every(Number.isFinite)).toBe(true);
        let [topo, dentro] = [0, true];
        for (const g of gs) {
          g.computeBoundingBox();
          const b = g.boundingBox!;
          topo = Math.max(topo, b.max.y);
          dentro &&= b.min.x > 7.4 && b.max.x < 24 && b.min.z > -2 && b.max.z < 14;
        }
        expect(topo).toBeGreaterThan(10);
        expect(dentro).toBe(true);
      }
    }
  });
});
