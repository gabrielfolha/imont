import { describe, expect, it } from 'vitest';
import { type EstadoDaPessoa, escrever, ler } from '../src/junto/mensagens';
import { RastroDaPessoa, Relogios } from '../src/junto/rastro';
import type { Corpo } from '../src/pessoas/anim/animador';
import { menorAngulo } from '../src/pessoas/anim/passos';
import { andar } from './passada';

const estado = (c: Corpo, t: number, olha = 0): EstadoDaPessoa => ({ tipo: 'pessoa', t, pos: [c.x, c.y, c.z], rumo: c.rumo, vx: c.vx, vz: c.vz, modo: 'aPe', porta: 'E', carona: null, olhar: null, noPredio: false, olha, abre: false });
const naRede = (e: EstadoDaPessoa): EstadoDaPessoa => ler(escrever(e).slice().buffer) as EstadoDaPessoa;

/** O que o amigo vê: 15 notícias por segundo, cada uma com a sua demora. */
function pelaRede(): (c: Corpo, t: number) => Corpo {
  const rastro = new RastroDaPessoa(new Relogios());
  const fila: [number, EstadoDaPessoa][] = [];
  let [semente, contei, rumo, mexia] = [11, -9, 0, false];
  return (c, t) => {
    const mexe = Math.hypot(c.vx, c.vz) > 0.02 || Math.abs(menorAngulo(c.rumo - rumo)) > 0.02;
    if (mexe !== mexia || t - contei > (mexe ? 1 / 15 : 0.6) - 0.002) {
      [contei, rumo, mexia] = [t, c.rumo, mexe];
      semente = (semente * 16807) % 2147483647;
      fila.push([t + 0.03 + (semente / 2147483647) * 0.03, naRede(estado(c, t + 50))]);
    }
    while (fila[0] && fila[0][0] <= t) rastro.chegou(fila.shift()![1], t);
    const p = rastro.em(t);
    return p ? { x: p.pos[0], y: p.pos[1], z: p.pos[2], rumo: p.rumo, vx: p.vx, vz: p.vz } : c;
  };
}

describe('o amigo a pé, visto daqui', () => {
  it.each([
    ['anda e para', (t: number) => ({ frente: t > 0.8 && t < 2.8 ? 1 : 0 }), 4],
    ['corre e para', (t: number) => ({ frente: t > 0.8 && t < 2.8 ? 1 : 0, correr: true }), 4.4],
    ['vira a esquina', (t: number) => (t < 1.8 ? { frente: 1 } : { lado: 1 }), 3.6],
    ['dá meia-volta correndo', (t: number) => ({ frente: t < 1.8 ? 1 : -1, correr: true }), 4],
    ['parado, sai para trás', (t: number) => ({ frente: t < 1.2 ? 0 : -1 }), 3],
  ] as const)('%s sem escorregar nem dar tranco', (_n, roteiro, segundos) => {
    const m = andar(roteiro, segundos, undefined, pelaRede());
    const l = m.quadros.filter((q) => q.t > 0.4);
    expect(Math.max(...m.escorregou)).toBeLessThan(0.03);
    expect(Math.max(...l.map((q) => q.estalo))).toBeLessThan(33);
    // a notícia vem em pedaços: o corpo dele balança um pouco mais que o daqui
    expect(Math.max(...l.map((q) => q.tranco))).toBeLessThan(85);
  });
  it('a mão que ele leva à porta chega ao amigo, sem trocar a porta do carro nem o que ele faz', () => {
    const c: Corpo = { x: 1, y: 0, z: 2, rumo: 0.4, vx: 0, vz: 0 };
    for (const abre of [true, false]) for (const porta of ['E', 'D'] as const) for (const modo of ['aPe', 'entrando'] as const) expect(naRede({ ...estado(c, 3), abre, porta, modo })).toMatchObject({ abre, porta, modo });
  });
  it('conta para onde olha, dentro do que um pescoço vira', () => {
    const c: Corpo = { x: 1, y: 0, z: 2, rumo: 0.4, vx: 0, vz: 0 };
    expect(naRede(estado(c, 3, -0.8)).olha).toBeCloseTo(-0.8, 1);
    expect(naRede(estado(c, 3, 9)).olha).toBeLessThan(1.31);
    const torto = escrever(estado(c, 3)).slice();
    torto[torto.length - 4] = 0x80;
    expect((ler(torto.buffer) as EstadoDaPessoa).olha).toBeGreaterThan(-1.31);
  });
});
