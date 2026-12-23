import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { Malha } from '../src/cenario/malha';
import { pontas } from '../src/fisica/forma';
import type { Jolt } from '../src/fisica/jolt';
import { type CoisaLeve, TIPOS, type TipoComercio, erguerComercio } from '../src/marcos';
import { Colados } from '../src/marcos/colados';
import { Quebra } from '../src/quebra/quebra';
import { energiaParaSoltar, reacaoDe } from '../src/quebra/reacoes';
import { objetosDe } from '../src/real/soltas';
import { DT, Ensaio, jolt, planoInclinado } from './apoio';
import { lugar } from './apoio-comercio';

const NOMES = ['mesa', 'cadeira', 'propaganda', 'bandeirola', 'corrente'] as const;
const erguer = (tipo: TipoComercio, s: number, simples: boolean, rampa = 0): CoisaLeve[] => {
  const m = new Malha();
  m.simples = simples;
  return erguerComercio(m, new Colados(), lugar(tipo, s, rampa, { calcada: 3 })).leves;
};

describe('o que a loja só apoia na calçada', () => {
  it('é o mesmo de longe e de perto, e aparece em alguma loja', () => {
    const vistos = new Set<string>();
    for (const tipo of TIPOS) for (let s = 0; s < 10; s++) for (const rampa of [0, 0.08]) {
      const [perto, longe] = [erguer(tipo, s, false, rampa), erguer(tipo, s, true, rampa)];
      expect(longe, `${tipo} ${s}`).toEqual(perto);
      for (const c of perto) {
        vistos.add(c.nome);
        expect([c.x, c.y, c.z, c.dx, c.dz].every(Number.isFinite)).toBe(true);
        expect(Math.hypot(c.dx, c.dz)).toBeCloseTo(1, 5);
      }
    }
    expect([...vistos].sort()).toEqual([...NOMES].sort());
  });
});

describe('o carro contra a coisa leve', () => {
  let J: Jolt;
  beforeAll(async () => void (J = await jolt()));
  it.each(NOMES)('%s sai da frente a 15 km/h e o carro segue', (nome) => {
    const objetos = objetosDe({ nome, x: 0, y: 0, z: pontas(hatch91).frente + 0.8, dx: 1, dz: 0 });
    const [v, m] = [15 / 3.6, hatch91.massa];
    expect(energiaParaSoltar(reacaoDe(objetos[0]!))).toBeLessThan(0.2 * 0.5 * m * v * v);
    const e = new Ensaio(J, planoInclinado(0), objetos, [0, 0.02, 0], undefined, hatch91);
    const quebra = new Quebra(e.mundo, () => 0);
    const de = new J.Vec3(0, 0, v);
    e.carro.corpo.SetLinearVelocity(de);
    J.destroy(de);
    e.carro.pedais.marcha = 'N';
    for (const r of e.carro.rodas) r.omega = v / hatch91.raioRoda;
    for (let i = 0; i < 1.5 / DT; i++) {
      e.passo();
      quebra.passo(DT);
    }
    const mexido = quebra.mexidos.get(objetos[0]!);
    expect(mexido && (mexido.solto || mexido.cedido > 0)).toBeTruthy();
    expect(e.carro.corpo.GetLinearVelocity().GetZ()).toBeGreaterThan(v * 0.6);
    quebra.destruir();
    e.fim();
  });
});
