import { BoxGeometry, BufferAttribute, type BufferGeometry, CylinderGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Malha, type MateriaisMalha, type Peca } from '../src/cenario/malha';
import { acabamento } from '../src/cenario/camadas';
import { Montador } from '../src/cenario/montador';
import { devolver, esconder, extrair } from '../src/cenario/quebra/fatias';
import { FiosSoltos } from '../src/cenario/quebra/fios';
import { amassar, cortar, dobrar, vincar } from '../src/cenario/quebra/talho';
import { ligarPostes } from '../src/cenario/rua/postes';
import type { V3 } from '../src/fisica/matematica';

const m0 = new MeshStandardMaterial();
const unicos: MateriaisMalha = { grosso: m0, miudo: m0, chao: m0, tinta: m0, longe: m0, vidro: m0, escrito: m0, folha: m0, folhaBaixa: m0, mato: m0, caidas: m0, folhaLonge: m0 };

const area = (g: BufferGeometry): number => {
  const p = g.attributes.position as BufferAttribute;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let soma = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    soma += b.cross(c).length() / 2;
  }
  return soma;
};

describe('fatias', () => {
  const montar = () => {
    const b = new Montador();
    const [m1, m2] = [new MeshStandardMaterial(), new MeshStandardMaterial()];
    b.caixa(m1, 0, 1, 0, 1, 0, 1);
    b.peca('lixeira', 5, 3, () => {
      b.caixa(m1, 4.8, 5.2, 0, 1, 2.8, 3.2);
      b.caixa(m1, 4.9, 5.1, 1, 1.1, 2.9, 3.1);
      b.caixa(m2, 4.7, 5.3, 1, 1.2, 2.8, 3.2);
    });
    b.caixa(m1, 8, 9, 0, 1, 3, 4);
    const grupo = b.montar(unicos);
    return { grupo, peca: b.malha.derrubaveis[0]! };
  };

  it('a peça sabe onde está nas malhas em grupo, com vizinhos juntos', () => {
    const { peca, grupo } = montar();
    expect(grupo.children).toHaveLength(2);
    expect(peca.fatias.map((f) => [f.inicio, f.total])).toEqual([[36, 72], [0, 36]]);
  });

  it('tirar leva a mesma forma, some do grupo sem mexer no resto, e devolver deixa igual', () => {
    const { peca } = montar();
    const [f] = peca.fatias as [(typeof peca.fatias)[number]];
    const p = f.malha.geometry.attributes.position as BufferAttribute;
    const antes = p.array.slice();
    const solta = extrair(f, [5, 0, 3]);
    solta.computeBoundingBox();
    expect(solta.boundingBox!.min.toArray().map((v) => +v.toFixed(3))).toEqual([-0.2, 0, -0.2]);
    const total = area(f.malha.geometry);
    const guardado = esconder(f);
    expect(area(f.malha.geometry)).toBeCloseTo(total - area(solta), 5);
    expect([...p.array.slice(0, 36 * 3)]).toEqual([...antes.slice(0, 36 * 3)]);
    devolver(f, guardado);
    expect([...p.array]).toEqual([...antes]);
  });

  it('a peça da malha única leva junto o acabamento, com a normal inteira', () => {
    const b = new Montador();
    const ferro = acabamento('liso', '#2b2e30', { aspereza: 0.6, metal: true });
    b.em({ x: 10, y: 1, z: 20, rumo: Math.PI / 2 }, () => {
      b.caixa(ferro, -3, -2, 0, 1, 0, 1);
      b.peca('lixeira', 4, 2, () => b.caixa(ferro, 3.8, 4.2, 0, 1, 1.9, 2.1));
      b.caixa(ferro, 6, 7, 0, 1, 0, 1);
    });
    b.montar(unicos);
    const [peca] = b.malha.derrubaveis as [Peca];
    expect([peca.x, peca.z].map((v) => +v.toFixed(3))).toEqual([12, 16]);
    const total = peca.fatias.reduce((s, f) => s + f.total, 0);
    expect(total).toBe(36);
    for (const f of peca.fatias) {
      const g = extrair(f, [12, 1, 16]);
      g.computeBoundingBox();
      expect(g.boundingBox!.min.toArray().every((v) => v > -0.21)).toBe(true);
      expect(g.boundingBox!.max.toArray().every((v) => v < 1.01)).toBe(true);
      expect(g.attributes.normal!.array).toBeInstanceOf(Float32Array);
      const de = f.malha.geometry;
      const i = de.index!.getX(f.inicio);
      for (const nome of ['camada', 'cor', 'gasto', 'uv']) {
        const [x, y] = [g.attributes[nome] as BufferAttribute, de.attributes[nome] as BufferAttribute];
        for (let k = 0; k < x.itemSize; k++) expect(x.getComponent(0, k)).toBeCloseTo(y.getComponent(i, k), 5);
      }
      const cortada = cortar(g, 0.5);
      expect((cortada.cima!.attributes.camada as BufferAttribute).getX(0)).toBe((g.attributes.camada as BufferAttribute).getX(0));
    }
  });

  it('vale também para malha com índice', () => {
    const malha = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
    malha.position.x = 3;
    malha.updateMatrixWorld();
    const f = { malha, inicio: 6, total: 12 };
    const antes = [...malha.geometry.index!.array];
    const solta = extrair(f, [3, 0, 0]);
    expect(area(solta)).toBeCloseTo(2, 6);
    const guardado = esconder(f);
    expect(new Set([...malha.geometry.index!.array].slice(6, 18)).size).toBe(1);
    devolver(f, guardado);
    expect([...malha.geometry.index!.array]).toEqual(antes);
  });
});

describe('talho', () => {
  const tronco = () => new CylinderGeometry(0.1, 0.14, 2, 10).translate(0, 1, 0).toNonIndexed();

  it('cortar não perde nem inventa superfície', () => {
    const g = tronco();
    const { cima, baixo, corte } = cortar(g, 0.5);
    expect(area(cima!) + area(baixo!)).toBeCloseTo(area(g), 5);
    cima!.computeBoundingBox();
    baixo!.computeBoundingBox();
    expect(cima!.boundingBox!.min.y).toBeCloseTo(0.5, 5);
    expect(baixo!.boundingBox!.max.y).toBeCloseTo(0.5, 5);
    expect(corte!.raio).toBeCloseTo(0.13, 2);
  });

  it('dobrar mantém o comprimento e tomba para o lado pedido', () => {
    const reta = vincar(tronco(), [0.1, 0.2, 0.3, 0.4]);
    const g = reta.clone();
    dobrar(g, reta, [0, 1], 0, 0.1, 0.4);
    const p = g.attributes.position as BufferAttribute;
    for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) expect(p.getComponent(i, k)).toBeCloseTo((reta.attributes.position as BufferAttribute).getComponent(i, k), 3);
    dobrar(g, reta, [0, 1], 1, 0.1, 0.4);
    g.computeBoundingBox();
    expect(area(g) / area(reta)).toBeCloseTo(1, 1);
    expect(g.boundingBox!.max.z).toBeGreaterThan(1.2);
    expect(g.boundingBox!.max.y).toBeLessThan(1.4);
    expect(Math.abs(g.boundingBox!.max.x)).toBeLessThan(0.15);
  });

  it('amassar mexe só perto da batida', () => {
    const g = new BoxGeometry(3, 2, 0.02).toNonIndexed();
    const nova = amassar(g, [1, 0, 0.01], [0, 0, -1], { fundo: 0.2, borda: 0 }, 0.3);
    nova.computeBoundingBox();
    expect(nova.boundingBox!.min.z).toBeLessThan(-0.15);
    const p = nova.attributes.position as BufferAttribute;
    for (let i = 0; i < p.count; i++) if (p.getX(i) < 0) expect(Math.abs(p.getZ(i))).toBeLessThan(0.0101); // nasce ponto também na espessura
  });
});

describe('fios', () => {
  const m = new Malha();
  ligarPostes(m, { x: 0, y: 0, z: 0, dx: 1, dz: 0 }, { x: 0, y: 0, z: 25, dx: 1, dz: 0 });
  const vao = m.vaos[0]!;
  const novo = () => new FiosSoltos(vao, new MeshStandardMaterial(), () => 0);
  const parado = (_l: 0 | 1, p: V3) => p;

  it('parados, continuam onde estavam e sossegam', () => {
    const f = novo();
    const p = f.malha.geometry.attributes.position as BufferAttribute;
    const antes = p.array.slice();
    for (let t = 0; t < 4; t += 1 / 60) f.avancar(1 / 60, parado);
    expect(Math.max(...p.array.map((v, i) => Math.abs(v - antes[i]!)))).toBeLessThan(0.08);
    expect(f.quietos).toBe(true);
  });

  it('se um poste sai do lugar, arrebentam e caem até o chão sem atravessar', () => {
    const f = novo();
    const estouros: V3[] = [];
    for (let t = 0; t < 5; t += 1 / 60) estouros.push(...f.avancar(1 / 60, (l, p) => (l === 1 ? [p[0] + Math.min(6, t * 4), Math.max(0.2, p[1] - t * 4), p[2] + Math.min(3, t * 3)] : p)));
    expect(estouros.length).toBe(vao.fios.length);
    f.malha.geometry.computeBoundingBox();
    expect(f.malha.geometry.boundingBox!.min.y).toBeGreaterThan(-0.03);
    expect(f.malha.geometry.boundingBox!.min.y).toBeLessThan(0.1);
  });
});
