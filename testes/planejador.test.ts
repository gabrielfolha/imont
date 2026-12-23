import { describe, expect, it } from 'vitest';
import { carros } from '../src/carros';
import { geometriaDirecao } from '../src/fisica/direcao';
import type { Objeto } from '../src/mapa/objetos';
import { type Pose, difRumo } from '../src/mapa/vaga';
import { buscar } from '../src/planejador/busca';
import { Colisao } from '../src/planejador/colisao';
import { andar, comprimento, contarManobras, percorrer } from '../src/planejador/plano';
import { reedsShepp } from '../src/planejador/reedsShepp';

const PLANO = { altura: () => 0, rodavel: () => true };
const caixa = (x: number, z: number, a: number, c: number): Objeto => ({ nome: 'muro', forma: { tipo: 'caixa', meia: [a, 1, c] }, pos: [x, 1, z], rot: [0, 0, 0, 1] });

describe('Reeds-Shepp', () => {
  it('sempre liga duas poses e nunca é mais curto que a reta', () => {
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 400; i++) {
      const [a, b] = [{ x: r() * 8, z: r() * 8, rumo: r() * 3 }, { x: r() * 8, z: r() * 8, rumo: r() * 3 }];
      const c = reedsShepp(a, b, 4.5);
      expect(c.length).toBeGreaterThan(0);
      const menor = Math.min(...c.map(comprimento));
      const reta = Math.hypot(a.x - b.x, a.z - b.z);
      expect(menor).toBeGreaterThan(reta - 1e-6);
      expect(menor).toBeLessThan(reta + 4.5 * 7.2);
    }
  });
});

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('busca com %s', (_id, f) => {
  const raio = geometriaDirecao(f).raioMinimo * 1.06;
  const conferir = (objetos: Objeto[], inicio: Pose, fim: Pose, folga: number) => {
    const planta = new Colisao(f, objetos, PLANO);
    const t0 = performance.now();
    const t = buscar({ planta, inicio, fim, raio, folga })!;
    const ms = performance.now() - t0;
    expect(t).not.toBeNull();
    let p = inicio;
    for (const x of t) p = andar(p, x.curva, x.metros);
    expect(Math.hypot(p.x - fim.x, p.z - fim.z)).toBeLessThan(0.02);
    expect(Math.abs(difRumo(p.rumo, fim.rumo))).toBeLessThan(0.01);
    expect(planta.folgaEm(percorrer(inicio, t, 0.05))).toBeGreaterThan(folga - 0.03);
    console.log(`${ms.toFixed(0)} ms, ${contarManobras(t)} manobras, ${comprimento(t).toFixed(1)} m:`, t.map((x) => `${x.metros.toFixed(1)}${x.curva === 0 ? '' : x.curva > 0 ? 'E' : 'D'}`).join(' '));
  };

  it('baliza entre dois muros com o carro mais 1,2 m', () => {
    const vao = f.comprimento / 2 + 0.6;
    const l = f.largura / 2;
    const meio = f.comprimento / 2 - f.balancoDianteiro - f.entreEixos;
    conferir([caixa(-2.2, -vao - 2, l, 2), caixa(-2.2, vao + 2, l, 2)], { x: 0.6, z: -9, rumo: 0 }, { x: -2.2, z: meio, rumo: 0 }, 0.12);
  });

  it('ré em noventa graus num corredor de 6 m', () => {
    const l = f.largura / 2 + 0.35;
    const fundo = f.comprimento + 0.5;
    conferir(
      [caixa(-3 - fundo / 2, l + 2, fundo / 2, 2), caixa(-3 - fundo / 2, -l - 2, fundo / 2, 2), caixa(3.2, 0, 0.2, 20), caixa(-3.4 - fundo, 0, 0.2, 5)],
      { x: 0, z: -11, rumo: 0 }, { x: -3 - f.balancoDianteiro - f.entreEixos - 0.2, z: 0, rumo: Math.PI / 2 }, 0.12,
    );
  });
});
