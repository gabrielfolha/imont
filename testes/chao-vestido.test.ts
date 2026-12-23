import { describe, expect, it } from 'vitest';
import { detalharBloco } from '../src/real/gerar';
import { marcar } from '../src/real/marca-asfalto';
import { emVolta, gerar, lerCidade } from './apoio-real';

/** Beira de rodovia, com rua de bairro e grama. */
const BEIRA = { x: -1103.5, z: -678.3 };

describe('o chão vestido', () => {
  it('a marca do asfalto cabe inteira num número do vértice', () => {
    const maior = marcar({ idade: 'velha', g: 40, faixas: 9, vagas: [true, true], semGuia: true, semente: 1 });
    expect(Math.fround(maior)).toBe(maior);
    expect(Math.fround(maior + 1)).toBe(maior + 1);
  });

  it('todo asfalto diz a rua dele, e a medida ao longo dela só anda', () => {
    const c = lerCidade(emVolta(BEIRA));
    const [i, j] = [Math.floor(BEIRA.x / c.indice.lado), Math.floor(BEIRA.z / c.indice.lado)];
    const b = gerar(c, i, j);
    const asfalto = b.malhas.find((m) => m.nome === 'asfalto')!;
    let comRua = 0;
    for (let k = 0; k < asfalto.cores!.length; k += 3) {
      const [marca, u, s] = [asfalto.cores![k]!, asfalto.cores![k + 1]!, asfalto.cores![k + 2]!];
      expect(Number.isInteger(marca) && marca >= 0).toBe(true);
      const g = (Math.floor(marca / 4) % 256) / 10;
      if (g > 0) {
        comRua++;
        expect(Math.abs(u)).toBeLessThan(g + 1);
        expect(Number.isFinite(s)).toBe(true);
      }
    }
    expect(comRua).toBeGreaterThan(50);
  });

  it('a touceira de capim nasce sempre no mesmo lugar e não pesa', () => {
    const c = lerCidade(emVolta(BEIRA));
    const L = c.indice.lado;
    const [i, j] = [Math.floor(BEIRA.x / L), Math.floor(BEIRA.z / L)];
    const fazer = () => detalharBloco(i, j, L, [...c.blocos.values()], c.relevo.altura, Object.values(c.indice.lotes ?? {})).malhas.filter((m) => m.classe === 'mato');
    const [a, b] = [fazer(), fazer()];
    const cartas = a.reduce((s, m) => s + m.indices.length / 6, 0);
    expect(cartas).toBeGreaterThan(20);
    expect(cartas).toBeLessThan(6000);
    expect(b.map((m) => m.indices.length)).toEqual(a.map((m) => m.indices.length));
    expect(b[0]!.atributos[0]!.vetor).toEqual(a[0]!.atributos[0]!.vetor);
  });
});
