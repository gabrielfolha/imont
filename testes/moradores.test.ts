import { describe, expect, it } from 'vitest';
import { carros, hatch91 } from '../src/carros';
import { contorno } from '../src/fisica/forma';
import { rumoDe } from '../src/fisica/matematica';
import { catalogo } from '../src/garagem/catalogo';
import { noMapa } from '../src/jogo/arredores';
import { escola } from '../src/jogo/palco';
import { tocam } from '../src/jogo/sair';
import type { Ponto } from '../src/jogo/via';
import { JABUTICABAS, RUA } from '../src/mapa/rua';

const parados = (id = 'hatch91') => escola(catalogo.find((c) => c.id === id)!.ficha).soltos.flatMap((o) => (o.forma.tipo === 'carro' ? [{ o, ficha: o.forma.ficha }] : []));
const corpo = ({ o, ficha }: ReturnType<typeof parados>[number], folga = 0): Ponto[] => noMapa(contorno(ficha, folga), o.pos[0], o.pos[2], rumoDe(o.rot));

describe('carros de quem mora na rua', () => {
  it('a rua tem mais de vinte, de vários modelos', () => {
    const l = parados();
    expect(l.length).toBeGreaterThan(20);
    expect(new Set(l.map((c) => c.ficha.id)).size).toBeGreaterThan(4);
  });

  it.each(['hatch91', 'tufao'])('nenhum encosta em outro nem em nada do mapa, com o jogador de %s', (id) => {
    const l = parados(id);
    const { mapa } = escola(hatch91);
    l.forEach((a, i) => {
      for (const b of l.slice(i + 1)) expect(tocam(corpo(a, 0.25), corpo(b, 0.25)), `${a.o.pos} e ${b.o.pos}`).toBe(false);
      for (const [x, z] of corpo(a)) if (z < 0 && x < -RUA.meiaLargura) return;
      for (const [x, z] of corpo(a)) expect(mapa.rodavel(x, z)).toBe(true);
    });
  });

  it('ninguém na frente de garagem nem na faixa de pedestres, e sobra rua para passar', () => {
    for (const c of parados()) {
      const p = corpo(c);
      const [z0, z1] = [Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))];
      const naRua = p.every(([x]) => Math.abs(x) < RUA.meiaLargura);
      if (!naRua) continue;
      const lado = p[0]![0] > 0 ? 'esquerdo' : 'direito';
      for (const r of JABUTICABAS.rebaixos) if (r.lado === lado) expect(z1 < r.z - r.largura / 2 || z0 > r.z + r.largura / 2, `garagem ${r.z}`).toBe(true);
      expect(z1 < 27.5 || z0 > 31.4).toBe(true);
      expect(Math.min(...p.map(([x]) => Math.abs(x)))).toBeGreaterThan(2.1);
    }
  });

  it('os carros que vêm com o jogo continuam sendo os que cercam as vagas', () => {
    expect(new Set(parados().slice(0, 8).map((c) => c.ficha.id))).toEqual(new Set(carros.map((c) => c.ficha.id)));
  });
});
