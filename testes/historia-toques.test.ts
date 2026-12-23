import { beforeAll, describe, expect, it } from 'vitest';
import { lumiar4 } from '../src/carros/fichas';
import { Carro } from '../src/fisica/carro';
import type { Jolt } from '../src/fisica/jolt';
import { MundoFisico } from '../src/historia/mundo-fisico';
import type { MalhaFaixa } from '../src/mapa/malha';
import { DT, Ensaio, jolt, malha } from './apoio';

let J: Jolt;
beforeAll(async () => {
  J = await jolt();
});

/** O carro que ele tem de começo, solto a 30 km/h a um metro de z = 0: quantos passos raspou e quantas batidas a história contou. */
function passar(chao: MalhaFaixa[], antes?: (e: Ensaio) => void, depois?: () => void) {
  const e = new Ensaio(J, chao, [], [0, 0, -3.2], undefined, lumiar4);
  antes?.(e);
  const passeio = { mundo: e.mundo, carro: e.carro, ficha: lumiar4, cambio: { marcha: 1 }, frota: { carros: [] }, aoPassar: null as ((dt: number) => void) | null };
  const historia = new MundoFisico(passeio as never, { aoOlhar: () => undefined });
  e.rodar(1, { freioMao: 1 }, () => passeio.aoPassar!(DT));
  const v = e.carro.corpo.GetLinearVelocity();
  v.Set(0, 0, 30 / 3.6);
  e.carro.corpo.SetLinearVelocity(v);
  let raspou = 0;
  e.rodar(2, { freioMao: 0 }, () => {
    passeio.aoPassar!(DT);
    raspou += e.mundo.raspoes.length;
  });
  depois?.();
  e.fim();
  return { raspou, toques: historia.toques };
}

const PLANO = malha(() => 0, [-40, 40], [-60, 0, 60]);

describe('o que a história conta como batida', () => {
  it('o bico raspando no pé de uma ladeira não é', () => {
    const r = passar(malha((_x, z) => 0.45 * Math.max(0, z), [-4, 4], [-60, 0, 60]));
    expect(r.raspou).toBeGreaterThan(0);
    expect(r.toques).toBe(0);
  });

  it('uma parede do próprio terreno é', () => {
    expect(passar(malha((_x, z) => (z < 0 ? 0 : 2), [-4, 4], [-60, -0.01, 0, 60])).toques).toBe(1);
  });

  it('o carro dos outros virado na grama do outro lado da rua não é problema dele', () => {
    let outro: Carro;
    // de rodas para cima: a lataria dele fica encostada no chão o tempo todo
    let alto = 0;
    const r = passar(PLANO, (e) => (outro = new Carro(e.mundo, lumiar4, [12, 1.6, 20], [0, 0, 1, 0])), () => (alto = outro.foto().pos[1]));
    expect(alto).toBeGreaterThan(0.5);
    expect(r).toEqual({ raspou: 0, toques: 0 });
  });
});
