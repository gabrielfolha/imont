import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cor } from '../src/cenario/camadas';
import { type Indice, type Predio, lerBloco } from '../src/real/formato';
import { PlanoDaPaisagem } from '../src/real/paisagem';
import { ALTO, VISTOS, meioDaCaixa, pinturaDe, vistoEm } from '../src/real/vistos';

const ler = (n: string) => readFileSync(new URL(`../public/cidade/${n}`, import.meta.url));
const indice = JSON.parse(ler('indice.json').toString()) as Indice;
const predios: Predio[] = indice.blocos.flatMap((k) => lerBloco(JSON.parse(ler(`b_${k}.json`).toString()), indice.lado).predios);
const altos = predios.filter((p) => p.andares >= ALTO && p.uso !== 'terreno');

describe('os prédios reconhecidos em foto', () => {
  it('cada receita veste um prédio alto só, e o que se contou na foto é o que está em pé', () => {
    const donos = VISTOS.map((v) => ({ v, l: altos.filter((p) => vistoEm(...meioDaCaixa(p.contorno, p.frente)) === v) }));
    expect(donos.filter((d) => d.l.length !== 1).map(({ v, l }) => [v.x, v.z, l.length])).toEqual([]);
    expect(donos.filter(({ v, l }) => v.andares && l[0]!.andares !== v.andares).map(({ v, l }) => [v.x, v.z, v.andares, l[0]!.andares])).toEqual([]);
  });

  it('de longe o prédio alto tem a cor que tem de perto', () => {
    const b = ler('horizonte.bin');
    const plano = new PlanoDaPaisagem({ altura: () => 0 }, indice, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    for (const _ of plano.ler());
    const lista = (plano as unknown as { altos: { n: number; lugar: Float32Array; cor: Uint8Array } }).altos;
    const longe = Array.from({ length: lista.n }, (_, k) => ({ x: lista.lugar[k * 4]!, z: lista.lugar[k * 4 + 2]!, cor: [...lista.cor.slice(k * 4, k * 4 + 3)] }));
    const iguais = altos.filter((p) => p.andares > 7).map((p) => {
      const [x, z] = meioDaCaixa(p.contorno, p.frente);
      const q = longe.reduce((a, c) => (Math.hypot(c.x - x, c.z - z) < Math.hypot(a.x - x, a.z - z) ? c : a));
      return cor(pinturaDe(p).parede).every((c, i) => Math.abs(c * 255 - q.cor[i]!) < 2);
    });
    // na beira de um quadradinho do mapa de cores o arredondamento do horizonte pode cair no vizinho
    expect(iguais.filter(Boolean).length / iguais.length).toBeGreaterThan(0.93);
  });
});

describe('as geminadas', () => {
  it('coladas e iguais, na mesma quadra e com os mesmos andares e telhado', () => {
    const fileiras = new Map<string, Predio[]>();
    for (const p of predios) if (Array.isArray(p.geminada)) fileiras.set(String(p.geminada), [...(fileiras.get(String(p.geminada)) ?? []), p]);
    expect(fileiras.size).toBeGreaterThan(200);
    for (const [k, l] of fileiras) {
      expect(l.length, k).toBeGreaterThan(1);
      expect(new Set(l.map((p) => `${p.andares} ${JSON.stringify(p.telhado)}`)).size, k).toBe(1);
    }
  });
});
