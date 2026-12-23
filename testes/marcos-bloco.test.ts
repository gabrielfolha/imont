import { readFileSync } from 'node:fs';
import { type Material, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { MateriaisMalha } from '../src/cenario/malha';
import { MARCOS, type MateriaisColados, TIPOS, acertoDosMarcos } from '../src/marcos';
import { chaoVisto, emPisoDeMarco, erguerComercios, erguerMarcos, naVagaDeMarco, pendurar, soltarPecas, tipoDoPredio } from '../src/marcos/bloco';
import { type Bloco, type Indice, type Predio, lerBloco } from '../src/real/formato';
import { chaoDe } from '../src/real/gerar';
import { Relevo } from '../src/real/relevo';

// montar centenas de prédios passa dos 5 s quando a máquina está cheia
vi.setConfig({ testTimeout: 30000 });

const ler = (n: string) => readFileSync(new URL(`../public/cidade/${n}`, import.meta.url));
const indice = JSON.parse(ler('indice.json').toString()) as Indice;
const cru = ler('relevo.bin');
const relevo = new Relevo(indice.relevo, cru.buffer.slice(cru.byteOffset, cru.byteOffset + cru.byteLength) as ArrayBuffer);
const CENTRO = ['-2_-1', '-1_-1', '0_-1', '-2_0', '-1_0', '0_0', '-2_1', '-1_1', '0_1'].filter((k) => indice.blocos.includes(k));
const blocos: Bloco[] = CENTRO.map((k) => lerBloco(JSON.parse(ler(`b_${k}.json`).toString()), indice.lado));
const terreno = chaoDe(blocos, relevo.altura);
const chao = (x: number, z: number) => acertoDosMarcos(x, z, terreno.altura(x, z));
const borda = (x: number, z: number) => terreno.medir(x, z).borda;
const praca = MARCOS.find((k) => k.id === 'praca')!;

const material: Material = new MeshStandardMaterial();
const malha = new Proxy({}, { get: () => material }) as MateriaisMalha;
const colados: MateriaisColados = { letras: material, vitrine: material, folha: material, janelas: material };
const triangulos = (pecas: { indices: ArrayLike<number> }[]) => pecas.reduce((s, p) => s + p.indices.length / 3, 0);

const predio = (o: Partial<Predio>): Predio => ({ contorno: [[0, 0], [12, 0], [12, -14], [0, -14]], frente: 0, yFrente: 0, uso: 'comercio', andares: 1, semente: 7, porRegra: false, ...o });

describe('marcos e comércios por bloco', () => {
  it('não sobra prédio em cima da praça nem entre as pistas em volta dela', () => {
    for (const b of blocos) for (const p of b.predios) {
      if (naVagaDeMarco(p)) continue;
      const [mx, mz] = [p.contorno.reduce((s, c) => s + c[0], 0) / p.contorno.length, p.contorno.reduce((s, c) => s + c[1], 0) / p.contorno.length];
      expect(emPisoDeMarco(mx, mz), `${p.uso} em ${mx.toFixed(0)}, ${mz.toFixed(0)}`).toBe(false);
      expect(p.contorno.filter(([x, z]) => emPisoDeMarco(x, z)).length).toBeLessThan(2);
    }
  });

  it('só tira prédio de perto de um marco', () => {
    for (const b of blocos) for (const p of b.predios) if (naVagaDeMarco(p)) expect(MARCOS.some((k) => Math.hypot(p.contorno[0]![0] - k.centro[0], p.contorno[0]![1] - k.centro[1]) < k.raio + 30)).toBe(true);
    expect(naVagaDeMarco(predio({}))).toBe(false);
  });

  it('todo prédio do centro vira um comércio inteiro, uma casa do cenário ou dá lugar a um marco', () => {
    for (const b of blocos) {
      const { feitos, resto } = erguerComercios(b.predios, b.i * indice.lado, b.j * indice.lado, chao, borda, true);
      expect(feitos.length + resto.length + b.predios.filter(naVagaDeMarco).length).toBe(b.predios.length);
      for (const p of b.predios.filter((q) => !naVagaDeMarco(q))) {
        for (const simples of [false, true]) {
          const { pecas } = erguerComercios([p], 0, 0, chao, borda, simples);
          expect(triangulos(pecas), `${p.uso} de ${p.andares} andares`).toBeLessThanOrEqual(simples ? 1500 : 6000);
          for (const q of pecas) for (const a of q.atributos) expect((a.vetor as Float32Array).every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it('as peças saem relativas ao canto do bloco e voltam iguais do outro lado', () => {
    const { lado } = indice;
    const b = blocos.find((q) => q.i === -1 && q.j === 0)!;
    const { pecas, feitos } = erguerComercios(b.predios, b.i * lado, b.j * lado, chao, borda, false);
    const soltos = soltarPecas(pecas);
    expect(new Set(soltos).size).toBe(soltos.length);
    const grupo = pendurar(pecas, malha, colados);
    let tri = 0;
    grupo.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      tri += o.geometry.index!.count / 3;
      const p = o.geometry.attributes['position']!;
      for (let k = 0; k < p.count; k++) if (Math.abs(p.getX(k) - lado / 2) > 160 || Math.abs(p.getZ(k) - lado / 2) > 160) throw new Error('peça longe do bloco dela');
    });
    expect(tri).toBe(triangulos(pecas));
    // já a porta e as vagas ficam nas coordenadas da cidade
    for (const f of feitos) expect(Math.hypot(f.porta.x - f.predio.contorno[0]![0], f.porta.z - f.predio.contorno[0]![1])).toBeLessThan(90);
  });

  it('juntar por quadra não perde triângulo e deixa poucas peças por bloco', () => {
    for (const b of blocos) {
      const { pecas } = erguerComercios(b.predios, b.i * indice.lado, b.j * indice.lado, chao, borda, false);
      expect(pecas.length).toBeLessThan(110);
      for (const p of pecas) {
        const vertices = p.atributos[0]!.vetor.length / p.atributos[0]!.tamanho;
        for (const q of p.atributos) expect(q.vetor.length / q.tamanho).toBe(vertices);
        expect(Array.from(p.indices).reduce((m, i) => Math.max(m, i), 0)).toBe(vertices - 1);
      }
      // a soma dos prédios um a um é a do bloco inteiro
      expect(triangulos(pecas)).toBe(b.predios.reduce((s, p) => s + triangulos(erguerComercios([p], 0, 0, chao, borda, false).pecas), 0));
    }
  });

  it('cada marco sai num bloco só, com paredes e chão para a física', () => {
    const { lado } = indice;
    const [i, j] = [Math.floor(praca.centro[0] / lado), Math.floor(praca.centro[1] / lado)];
    const perto = erguerMarcos(i, j, lado, chao, false);
    const longe = erguerMarcos(i, j, lado, chao, true);
    expect(triangulos(longe.pecas)).toBeLessThan(triangulos(perto.pecas) / 2);
    expect(perto.paredes.length).toBeGreaterThan(0);
    expect(perto.solidos.length).toBeGreaterThan(20);
    expect(erguerMarcos(i + 1, j + 9, lado, chao, false).pecas.length).toBe(0);
    const { posicoes, indices } = perto.chao;
    expect(indices.length).toBeGreaterThan(3000);
    // o piso do marco acompanha o terreno: nada de degrau que a roda não suba
    for (let k = 0; k < posicoes.length; k += 3) {
      const [x, y, z] = [posicoes[k]! + i * lado, posicoes[k + 1]!, posicoes[k + 2]! + j * lado];
      if (borda(x, z) > 0.5) expect(Math.abs(y - chao(x, z)), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(1.3);
    }
  });

  it('o uso do mapa escolhe o tipo, sempre o mesmo para a mesma semente', () => {
    expect(tipoDoPredio(predio({ uso: 'casa' }))).toBeNull();
    expect(tipoDoPredio(predio({ uso: 'farmacia' }))).toBe('farmacia');
    expect(tipoDoPredio(predio({ uso: 'farmacia', andares: 6 }))).toBe('galeria');
    expect(tipoDoPredio(predio({ uso: 'posto', contorno: [[0, 0], [24, 0], [24, -18], [0, -18]] }))).toBe('posto');
    const vistos = new Set(Array.from({ length: 300 }, (_, semente) => tipoDoPredio(predio({ semente }))));
    expect(vistos.size).toBeGreaterThan(14);
    for (const t of vistos) expect(TIPOS).toContain(t);
    for (let semente = 0; semente < 20; semente++) expect(tipoDoPredio(predio({ semente }))).toBe(tipoDoPredio(predio({ semente })));
  });

  it('o terreno murado vira estacionamento, ganha propaganda ou fica com a cidade', () => {
    const lote = (semente: number, largura = 18): Predio => predio({ uso: 'terreno' as Predio['uso'], porRegra: true, semente, contorno: [[0, 0], [largura, 0], [largura, -10], [0, -10]] });
    const conta = (largura: number) => Array.from({ length: 400 }, (_, s) => tipoDoPredio(lote(s * 7919 + 3, largura))).reduce<Record<string, number>>((c, t) => ({ ...c, [String(t)]: (c[String(t)] ?? 0) + 1 }), {});
    expect(Object.keys(conta(18)).sort()).toEqual(['estacionamento', 'null', 'outdoor']);
    expect(conta(18)['null']).toBeGreaterThan(150);
    // estreito não dá manobra
    expect(conta(8)['estacionamento']).toBeUndefined();
  });

  it('o piso dos pátios passa por cima da malha do terreno que se vê', () => {
    const baixada = (x: number, z: number) => ((x - 7) ** 2 + (z + 5) ** 2) * 0.02;
    const visto = chaoVisto(baixada);
    for (let x = -4; x < 20; x += 0.7) for (let z = -16; z < 4; z += 0.7) {
      expect(visto(x, z)).toBeGreaterThanOrEqual(baixada(x, z));
      expect(visto(x, z)).toBeLessThan(baixada(x, z) + 0.05);
    }
    expect(visto(7, -5)).toBeGreaterThan(baixada(7, -5) + 0.01);
  });
});
