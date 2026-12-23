import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { criarComPortas, criarComPortasAosPoucos } from '../src/carros/onibus';
import { tecerAosPoucos, tecerPessoa } from '../src/pessoas/corpo';
import { porDados } from '../src/pessoas/corpo/dados';
import { criarEsqueleto } from '../src/pessoas/esqueleto';
import { sortearAparencia } from '../src/pessoas/aparencia';
import type { Servico } from '../src/vida/servicos';

/** Quantos passos deu, e o que saiu no fim. */
function contar<T>(s: Servico<T>): { passos: number; maior: number; fim: T } {
  let maior = 0;
  for (let passos = 1; ; passos++) {
    const antes = performance.now();
    const r = s.next();
    maior = Math.max(maior, performance.now() - antes);
    if (r.done) return { passos, maior, fim: r.value };
  }
}

describe('o que é montado com o jogo já na tela', () => {
  it('o ônibus sai em muitos passos pequenos, e na segunda vez já está pronto', () => {
    const triangulos = (m: ReturnType<typeof criarComPortas>) => {
      let n = 0;
      m.grupo.traverse((o) => (n += ((o as Mesh).geometry?.index?.count ?? 0) / 3));
      return n;
    };
    const aos = contar(criarComPortasAosPoucos());
    expect(aos.passos).toBeGreaterThan(20);
    expect(triangulos(aos.fim)).toBeGreaterThan(5000);
    expect(triangulos(criarComPortas())).toBe(triangulos(aos.fim));
  });

  it('a roupa de uma pessoa sai em passos, com a mesma malha de quando é feita de uma vez', () => {
    porDados(new Uint8Array(gunzipSync(readFileSync('public/pessoas/corpo.bin'))));
    const a = sortearAparencia(3);
    const e = criarEsqueleto(a);
    const aos = contar(tecerAosPoucos(a, e, 0));
    const inteira = tecerPessoa(a, e, 0)!;
    expect(aos.passos).toBeGreaterThan(8);
    expect(aos.fim!.index!.count).toBe(inteira.index!.count);
    expect(Array.from(aos.fim!.attributes.position!.array.slice(0, 3000))).toEqual(Array.from(inteira.attributes.position!.array.slice(0, 3000)));
  });
});
