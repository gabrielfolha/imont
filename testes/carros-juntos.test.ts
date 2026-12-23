import { Color, InstancedMesh, Matrix4, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { carregarMeio, geometriaDeLonge, geometriaDoMeio, idsDeLonge } from '../src/carros/longe';
import { CarrosNaRua } from '../src/cenario/carros';
import { SO_SOMBRA } from '../src/cenario/ceu';
import type { Objeto } from '../src/mapa/objetos';
import { CarrosJuntos } from '../src/real/carros-juntos';
import { FrotaParada, criarMeio } from '../src/real/frota-parada';
import { jolt, novaPartida } from './apoio';

const carro = (x: number, ficha = hatch91): Objeto => ({ nome: 'carro', forma: { tipo: 'carro', ficha, cor: '#aa2211' }, pos: [x, 0, 0], rot: [0, 0, 0, 1] });
const lugar = (j: CarrosJuntos, n: number) => new Vector3().setFromMatrixPosition(j.malha.getMatrixAt(n, new Matrix4())).x;

beforeAll(carregarMeio);

describe('carros parados num desenho só', () => {
  it('cabem mais carros e mais modelos do que se reservou, e quem sai dá o lugar', () => {
    const j = new CarrosJuntos(geometriaDoMeio, 2);
    expect(j.malha.visible).toBe(false);
    const numeros = [...idsDeLonge, ...idsDeLonge].map((id, i) => j.entrar(id, new Matrix4().makeTranslation(i, 0, 0), new Color('#ffffff')));
    expect(new Set(numeros).size).toBe(numeros.length);
    numeros.forEach((n, i) => {
      expect(lugar(j, n)).toBe(i);
      const { vertexCount, indexCount } = j.malha.getGeometryRangeAt(j.malha.getGeometryIdAt(n))!;
      const g = geometriaDoMeio(idsDeLonge[i % idsDeLonge.length]!);
      expect([vertexCount, indexCount]).toEqual([g.attributes.position!.count, g.index!.count]);
    });
    j.sair(numeros[3]!);
    expect(j.entrar('hatch91', new Matrix4().makeTranslation(99, 0, 0), new Color('#ffffff'))).toBe(numeros[3]);
    numeros.forEach((n) => j.sair(n));
    expect(j.malha.visible).toBe(false);
  });

  it('perto vira a malha do meio, físico some das duas, e volta onde foi largado', () => {
    const meio = criarMeio();
    const f = new FrotaParada([carro(0), carro(200, lumiar4)], meio);
    const longe = f.grupo.children[0] as CarrosJuntos['malha'];
    const naLonge = () => [0, 1].map((n) => longe.getVisibleAt(n));
    expect(naLonge()).toEqual([true, true]);
    f.seguir(10, 0);
    expect([naLonge(), meio.malha.instanceCount]).toEqual([[false, true], 1]);
    f.virar(0, null);
    expect([naLonge(), meio.malha.instanceCount]).toEqual([[false, true], 0]);
    f.seguir(10, 0);
    expect(meio.malha.instanceCount).toBe(0);
    f.virar(0, { pos: [7, 0, 0], rot: [0, 0, 0, 1] });
    expect([naLonge(), meio.malha.instanceCount, lugar(meio, 0)]).toEqual([[false, true], 1, 7]);
    f.seguir(200, 0);
    expect([naLonge(), meio.malha.instanceCount]).toEqual([[true, false], 1]);
    f.descartar();
    expect(meio.malha.instanceCount).toBe(0);
  });

  it('a malha do meio nasce vazia, mas já com a cor de quatro canais e a de cada carro, que o shader da abertura pede', () => {
    const { malha } = criarMeio();
    expect([malha.visible, malha.instanceCount]).toEqual([false, 0]);
    expect(malha.geometry.attributes.color!.itemSize).toBe(4);
    expect((malha as unknown as { _colorsTexture: unknown })._colorsTexture).not.toBeNull();
  });

  it('bloco sem carro nenhum não desenha nada', () => {
    expect(new FrotaParada([], criarMeio()).grupo.children).toEqual([]);
  });

  it('todos os modelos de longe cabem no espaço contado antes', () => {
    const j = new CarrosJuntos(geometriaDeLonge, idsDeLonge.length, idsDeLonge);
    for (const id of idsDeLonge) j.entrar(id, new Matrix4(), new Color('#ffffff'));
    expect([j.malha.unusedVertexCount, j.malha.unusedIndexCount]).toEqual([0, 0]);
  });
});

describe('a sombra dos carros da rua', () => {
  it('é uma malha só, do tamanho do carro, e mais ninguém dele faz sombra', async () => {
    const p = novaPartida(await jolt(), lumiar4);
    const rua = new CarrosNaRua();
    rua.atualizar(p.frota.carros, null, (c) => p.foto(c));
    const malhas = rua.grupo.children.filter((o) => o instanceof InstancedMesh);
    const fazem = malhas.filter((m) => m.castShadow);
    expect(fazem.length).toBeGreaterThan(0);
    expect(fazem.every((m) => m.name === 'silhueta' && m.layers.mask === 1 << SO_SOMBRA)).toBe(true);
    expect(malhas.length).toBeGreaterThan(fazem.length * 5);
    for (const m of fazem) {
      m.geometry.computeBoundingBox();
      const { min, max } = m.geometry.boundingBox!;
      expect(max.y).toBeGreaterThan(1.2);
      expect(Math.abs(min.y)).toBeLessThan(0.1);
      expect(max.z - min.z).toBeGreaterThan(3);
      expect(max.x - min.x).toBeLessThan(2.6);
    }
  });
});
