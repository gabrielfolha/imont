import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Busca } from '../src/historia/busca';
import type { RuaInteira } from '../src/historia/enderecos';
import { Guia } from '../src/historia/guia';
import { lerNumeros } from '../src/historia/numeros';
import { setasDaRua } from '../src/tela/seta-de-mao';
import { cidadeDaHistoria } from './apoio-historia';

const texto = readFileSync(new URL('../public/cidade/numeros.json', import.meta.url), 'utf8');
const cru = JSON.parse(texto) as { fonte: string; ruas: Record<string, number[][]> };
const cidade = cidadeDaHistoria();
const { ruas, enderecos } = cidade;
const tupi = () => enderecos.comNome('Avenida Tupi')[0]!;

describe('os números do cadastro', () => {
  it('antes de chegarem, a rua aparece sem número; se não vierem, vale a regra dos metros', () => {
    const onde = enderecos.ponto(tupi(), 1200);
    expect(enderecos.escrever(onde)).toBe('Avenida Tupi');
    const { x, z } = ruas.ponto(onde);
    expect(enderecos.altura('Avenida Tupi', x, z)).toBeNull();
    enderecos.usar(null);
    expect(enderecos.escrever(onde)).toMatch(/^Avenida Tupi, 1(19|20)\d$/);
    expect(tupi().ultimo).toBe(Math.floor(tupi().metros));
  });

  it('o arquivo é pequeno, tem o crédito e só guarda pontas de trecho, de 10 em 10', () => {
    const peso = gzipSync(texto).length / 1024;
    const fios = Object.values(cru.ruas).flat();
    console.log(`${Object.keys(cru.ruas).length} ruas em ${fios.length} fios, ${peso.toFixed(0)} KB`);
    expect(peso).toBeLessThan(40);
    expect(cru.fonte).toBe('IBGE, Cadastro Nacional de Endereços, Censo 2022');
    expect(fios.flat().every(Number.isInteger)).toBe(true);
    expect(fios.every((f) => f.length >= 7 && (f.length - 1) % 3 === 0)).toBe(true);
  });

  it('servem para o mapa de agora: quase toda rua que tem números os usa', () => {
    enderecos.usar(lerNumeros(cru));
    const nomes = Object.keys(cru.ruas);
    const usadas = nomes.filter((n) => enderecos.comNome(n).some((r) => r.quadras.some((q) => q.n0 !== q.de || q.n1 !== q.ate)));
    console.log(`${usadas.length} de ${nomes.length} ruas com os números do cadastro`);
    expect(usadas.length / nomes.length).toBeGreaterThan(0.95);
  });

  it('ida e volta: o ponto de um número tem aquele número, e fica na rua dele', () => {
    enderecos.usar(lerNumeros(cru));
    const dentro = (r: RuaInteira, n: number) => r.quadras.some((q) => n >= Math.min(q.n0, q.n1) && n <= Math.max(q.n0, q.n1));
    let [certos, total] = [0, 0];
    for (const r of [...enderecos.nomes].flatMap((n) => enderecos.comNome(n))) {
      for (let n = r.primeiro; n <= r.ultimo; n += Math.max(7, Math.floor((r.ultimo - r.primeiro) / 12))) {
        if (!dentro(r, n)) continue;
        const e = enderecos.numero(enderecos.ponto(r, n))!;
        expect(e.rua).toBe(r);
        total++;
        certos += Number(Math.abs(e.numero - n) < 3);
      }
    }
    console.log(`${certos} de ${total} números voltam iguais`);
    expect(certos / total).toBeGreaterThan(0.97);
  });

  it('a numeração não dá salto de uma quadra para a outra', () => {
    enderecos.usar(lerNumeros(cru));
    const saltos: number[] = [];
    for (const r of [...enderecos.nomes].flatMap((n) => enderecos.comNome(n))) {
      for (const q of r.quadras) saltos.push(Math.abs(Math.abs(q.n1 - q.n0) - ruas.pecas[q.peca]!.tamanho) / Math.max(40, ruas.pecas[q.peca]!.tamanho));
    }
    saltos.sort((a, b) => a - b);
    console.log(`um número por metro: erro de ${(saltos[saltos.length >> 1]! * 100).toFixed(0)}% no meio e ${(saltos[Math.floor(saltos.length * 0.9)]! * 100).toFixed(0)}% em 90% das quadras`);
    expect(saltos[saltos.length >> 1]).toBeLessThan(0.15);
  });

  it('a busca marca o número, e o destino já marcado troca o dele quando a tabela chega', () => {
    enderecos.usar(null);
    const g = new Guia(cidade, () => cidade.casa(), () => []);
    g.marcarNaRua(enderecos.ponto(tupi(), 4000));
    const antes = g.marcado!;
    enderecos.usar(lerNumeros(cru));
    g.numerar();
    expect(g.marcado!.nome).toMatch(/^Avenida Tupi, \d+$/);
    expect(g.marcado).toMatchObject({ x: antes.x, z: antes.z, id: 'ponto' });
    const [a] = new Busca(enderecos).procurar('tupi, 1200', []);
    expect(a && 'rua' in a && a.numero).toBe(1200);
    if (a && 'rua' in a) expect(enderecos.escrever(enderecos.ponto(a.rua, 1200), 1200)).toBe('Avenida Tupi, 1200');
  });
});

describe('as setas de mão única no mapa', () => {
  it('uma por quarteirão, no meio dele, apontando no sentido dos pontos', () => {
    expect(setasDaRua([0, 0, 0, 100])).toEqual([{ x: 0, z: 50, rumo: 0 }]);
    const [s] = setasDaRua([100, 0, 0, 0]);
    expect(s!.x).toBeCloseTo(50);
    expect(s!.rumo).toBeCloseTo(-Math.PI / 2);
  });

  it('a quadra comprida leva mais de uma, e o pedacinho, nenhuma', () => {
    expect(setasDaRua([0, 0, 390, 0])).toHaveLength(3);
    expect(setasDaRua([0, 0, 10, 0])).toEqual([]);
    expect(setasDaRua([])).toEqual([]);
  });

  it('na curva, segue a rua', () => {
    const [s] = setasDaRua([0, 0, 0, 30, 60, 30]);
    expect(s).toEqual({ x: 15, z: 30, rumo: Math.PI / 2 });
  });
});
