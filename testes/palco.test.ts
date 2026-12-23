import { describe, expect, it } from 'vitest';
import { mapaDe } from '../src/lugares/mapas';
import { criarRestaurante } from '../src/lugares/restaurante/pedaco';
import { VAGAS } from '../src/lugares/restaurante/vagas';
import { Grade } from '../src/mapa/grade';
import { Mapa } from '../src/mapa/mapa';
import { type Lugar3D, levar, levarPose } from '../src/mapa/pedaco';

describe('palco', () => {
  it('a grade acha o que está perto, uma vez só e na ordem em que entrou', () => {
    const g = new Grade<string>(10);
    g.por('comprido', { x0: -40, x1: 40, z0: 0, z1: 1 }).por('perto', { x0: 2, x1: 3, z0: 2, z1: 3 }).por('longe', { x0: 60, x1: 61, z0: 0, z1: 1 });
    expect(g.perto(0, 0, 5)).toEqual(['comprido', 'perto']);
    expect(g.perto(30, 0, 5)).toEqual(['comprido']);
    expect(g.perto(0, 50, 5)).toEqual([]);
  });

  it('fixos e planta por perto são os mesmos que se acham procurando no mapa todo', () => {
    const m = mapaDe('jabuticabas');
    const [x, z, raio] = [3, 12, 9];
    const perto = new Set(m.fixosPerto(x, z, raio));
    for (const o of m.fixos) if (Math.abs(o.pos[0] - x) < raio && Math.abs(o.pos[2] - z) < raio) expect(perto.has(o)).toBe(true);
    expect(perto.size).toBeLessThan(m.fixos.length / 2);
    expect(m.plantaPerto(x, z, raio).length).toBeGreaterThan(0);
    const ordem = m.plantaPerto(x, z, raio).map((a) => m.planta.indexOf(a));
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
  });

  it('um lote responde igual em qualquer rumo e altura da cidade', () => {
    const pedaco = criarRestaurante();
    const lugar: Lugar3D = { x: 231.4, y: 7.35, z: -118.2, rumo: 0.37 };
    const m = new Mapa('restaurante', 'Panela Torta', [{ pedaco, lugar }]);
    for (const { vaga } of VAGAS) {
      const p = levarPose(lugar, vaga);
      expect(m.altura(p.x, p.z, p.y)).toBeCloseTo(lugar.y + pedaco.altura(vaga.x, vaga.z, vaga.y), 6);
      expect(m.rodavel(p.x, p.z, p.y)).toBe(true);
    }
    const { area: a } = pedaco;
    // dentro da caixa que envolve o lote girado, mas fora do lote
    const [x, , z] = levar(lugar, [a.x0 - 0.5, 0, (a.z0 + a.z1) / 2]);
    expect(m.rodavel(x, z)).toBe(false);
    expect(m.fixosPerto(lugar.x, lugar.z, 200)).toHaveLength(pedaco.fixos.length);
  });
});
