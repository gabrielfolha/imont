import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import type { Pedais } from '../src/fisica/carro';
import type { Jolt } from '../src/fisica/jolt';
import type { Marcha } from '../src/fisica/trem';
import { DT, Ensaio, jolt } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

/** Cinco pessoas e porta-malas cheio: mais peso no total e mais dele atrás. */
const carregado = (f: FichaCarro): FichaCarro => ({ ...f, massa: f.massa + 330, pesoDianteiro: f.pesoDianteiro - 0.06 });

/** Pisa como o teclado: o pedal começa em 0,1 e enche em 0,9 s. */
function pisar(e: Ensaio, segundos: number, pedais: Partial<Pedais>, aCada?: () => void): void {
  const inicio = e.tempo;
  e.rodar(segundos, { ...pedais, acelerador: 0.1 }, () => {
    e.carro.pedais.acelerador = Math.min(1, 0.1 + (e.tempo - inicio) / 0.9);
    aCada?.();
  });
}

/** Parado na ladeira no freio de mão; pisa e solta o freio de mão no mesmo instante, que é o pior caso. */
function arrancar(ficha: FichaCarro, marcha: Marcha, inclinacao: number, segundos: number) {
  const e = Ensaio.naLadeira(J, inclinacao, ficha, 1000);
  e.rodar(2, { marcha, freioMao: 1 });
  const z0 = e.carro.foto().pos[2];
  const sobe = marcha === 'R' ? -1 : 1;
  const r = { recuo: 0, segundosAte15: Infinity, menorRpm: Infinity, kmh: 0, avanco: 0 };
  let n = 0;
  pisar(e, segundos, { freioMao: 0 }, () => {
    n++;
    const kmh = sobe * e.carro.velocidade * 3.6;
    r.recuo = Math.max(r.recuo, sobe * (z0 - e.carro.foto().pos[2]));
    if (kmh > 15) r.segundosAte15 = Math.min(r.segundosAte15, n * DT);
    r.menorRpm = Math.min(r.menorRpm, e.carro.trem.rpm);
  });
  r.kmh = sobe * e.carro.velocidade * 3.6;
  r.avanco = sobe * (e.carro.foto().pos[2] - z0);
  e.fim();
  console.log(`${ficha.id} ${ficha.massa} kg em ${marcha}, ${inclinacao * 100}%: ${r.kmh.toFixed(1)} km/h em ${segundos} s, 15 km/h em ${r.segundosAte15.toFixed(1)} s, recuo ${(r.recuo * 100).toFixed(0)} cm, menor giro ${r.menorRpm.toFixed(0)}`);
  return r;
}

describe('ladeira de 20% com o pedal do teclado', () => {
  it.each([lumiar4, carregado(lumiar4), hatch91, carregado(hatch91)])('$id com $massa kg arranca parado e sobe em primeira', (ficha) => {
    const r = arrancar(ficha, '1', 0.2, 6);
    expect(r.segundosAte15).toBeLessThan(4);
    expect(r.recuo).toBeLessThan(0.7);
    expect(r.menorRpm).toBeGreaterThan(0.7 * ficha.motor.lenta);
  });

  it.each([lumiar4, carregado(lumiar4), hatch91])('$id com $massa kg sobe de ré', (ficha) => {
    const r = arrancar(ficha, 'R', -0.2, 6);
    expect(r.segundosAte15).toBeLessThan(4);
    expect(r.recuo).toBeLessThan(0.7);
  });

  it.each([lumiar4, hatch91])('$id não sobe arrancando em quarta', (ficha) => {
    const r = arrancar(ficha, '4', 0.2, 8);
    expect(r.kmh).toBeLessThan(0);
    expect(r.avanco).toBeLessThan(0);
  });
});
