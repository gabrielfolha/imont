import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { carros, hatch91, lumiar4 } from '../src/carros';
import { criarPonteiros } from '../src/carros/comum/ponteiros';
import { capacidadeDe, gasto, nivelDe } from '../src/fisica/tanque';
import { daGasolina, gorjeta } from '../src/jogo/turno/gorjeta';
import { DT, Ensaio, jolt, planoInclinado } from './apoio';

const plano = async (ficha = lumiar4) => new Ensaio(await jolt(), planoInclinado(0, 900), [], [0, 0, 0], undefined, ficha);

describe('consumo', () => {
  it('uns vinte minutos de cidade gastam perto de um terço do tanque, e parado ligado também gasta', () => {
    const cidade = gasto(9000, 20 * 60, lumiar4) / capacidadeDe(lumiar4);
    expect(cidade).toBeGreaterThan(0.17);
    expect(cidade).toBeLessThan(0.38);
    expect(gasto(0, 60, lumiar4)).toBeGreaterThan(0.03);
    expect(gasto(-5000, 60, lumiar4)).toBe(gasto(0, 60, lumiar4));
  });

  it('todo carro tem tanque de tamanho plausível, e o dos outros vem sempre com o mesmo tanto', () => {
    for (const { ficha } of carros) {
      expect(capacidadeDe(ficha), ficha.id).toBeGreaterThanOrEqual(38);
      expect(capacidadeDe(ficha), ficha.id).toBeLessThanOrEqual(300);
    }
    for (let d = 0; d < 300; d++) {
      const n = nivelDe(d);
      expect(n).toBe(nivelDe(d));
      expect(n >= 0.3 && n <= 0.9).toBe(true);
    }
  });

  it('acelerar gasta mais que ficar parado, e subir gasta mais por metro que andar no plano', async () => {
    const e = await plano();
    const parado = e.carro.tanque;
    e.rodar(10, { marcha: 'P', acelerador: 0, freio: 0, freioMao: 1 });
    const lenta = parado - e.carro.tanque;
    const antes = e.carro.tanque;
    e.rodar(10, { marcha: 'D', acelerador: 0.45, freioMao: 0 });
    const acelerando = antes - e.carro.tanque;
    expect(lenta).toBeGreaterThan(0);
    expect(acelerando).toBeGreaterThan(lenta * 2);
    const porMetro = async (rampa: number) => {
      const s = Ensaio.naLadeira(await jolt(), rampa, lumiar4, 900);
      const [litros, z] = [s.carro.tanque, s.carro.foto().pos[2]];
      s.rodar(12, { marcha: 'D', acelerador: 0.7, freio: 0, freioMao: 0 });
      const r = (litros - s.carro.tanque) / (s.carro.foto().pos[2] - z);
      s.mundo.destruir();
      return r;
    };
    expect(await porMetro(0.1)).toBeGreaterThan((await porMetro(0)) * 1.2);
    e.mundo.destruir();
  });

  it('sem ninguém dentro, o motor está desligado e nada se gasta', async () => {
    const e = await plano();
    e.carro.ocupado = false;
    const antes = e.carro.tanque;
    e.rodar(3, { marcha: 'P', freioMao: 1 });
    expect(e.carro.tanque).toBe(antes);
    e.mundo.destruir();
  });
});

describe('pane seca', () => {
  it('o motor apaga, o carro segue no embalo e o freio ainda para', async () => {
    const e = await plano();
    e.rodar(5, { marcha: 'D', acelerador: 0.6, freio: 0, freioMao: 0 });
    e.carro.tanque = 1e-4;
    e.rodar(2);
    expect([e.carro.tanque, e.carro.ligado]).toEqual([0, false]);
    expect(e.carro.trem.rpm).toBeLessThan(60);
    const v = e.carro.velocidade;
    expect(v).toBeGreaterThan(4);
    e.rodar(3);
    expect(e.carro.velocidade).toBeLessThan(v);
    expect(e.carro.velocidade).toBeGreaterThan(v * 0.6);
    e.rodar(8, { acelerador: 0, freio: 0.8 });
    expect(Math.abs(e.carro.velocidade)).toBeLessThan(0.05);
    e.mundo.destruir();
  });

  it('empurrando, anda a passo de gente no plano e não vence a ladeira', async () => {
    const e = await plano(hatch91);
    e.carro.tanque = 0;
    e.rodar(2, { marcha: 'D', acelerador: 1, freio: 0, freioMao: 0 });
    expect(Math.abs(e.carro.velocidade)).toBeLessThan(0.05);
    e.carro.empurrado = true;
    e.rodar(12);
    expect(e.carro.velocidade).toBeGreaterThan(0.4);
    expect(e.carro.velocidade).toBeLessThan(1.4);
    e.mundo.destruir();
    const s = Ensaio.naLadeira(await jolt(), 0.12, hatch91);
    s.carro.tanque = 0;
    s.carro.empurrado = true;
    s.rodar(4, { marcha: 'D', acelerador: 1, freio: 0, freioMao: 0 });
    expect(s.carro.velocidade).toBeLessThan(0);
    s.mundo.destruir();
  });

  it('com gasolina de novo o motor pega, e ninguém mais empurra', async () => {
    const e = await plano();
    e.carro.tanque = 0;
    e.carro.empurrado = true;
    e.rodar(2, { marcha: 'D', acelerador: 0, freio: 0.5, freioMao: 0 });
    e.carro.tanque = 5;
    e.rodar(1);
    expect(e.carro.trem.rpm).toBeGreaterThan(500);
    expect(e.carro.empurrado).toBe(false);
    e.rodar(4, { acelerador: 0.6, freio: 0 });
    expect(e.carro.velocidade).toBeGreaterThan(3);
    e.mundo.destruir();
  });

  it('o carro que sai do mundo e volta traz o tanque como estava', async () => {
    const e = await plano();
    e.carro.tanque = 7.5;
    const estado = e.carro.guardar();
    e.carro.tanque = 30;
    e.carro.repor(estado);
    expect(e.carro.tanque).toBe(7.5);
    e.rodar(DT);
    e.mundo.destruir();
  });
});

it('o ponteiro do tanque anda com o nível', () => {
  const { malha, definir } = criarPonteiros(new Matrix4(), [{ centro: [0, 0], raio: 1, ler: (l) => l.combustivel ?? 0.75, angulo: (k) => Math.PI * (k - 0.5) }]);
  const ponta = (combustivel: number) => {
    definir({ velocidade: 0, rpm: 0, marcha: 'P', combustivel });
    const p = malha.geometry.getAttribute('position');
    return [p.getX(2), p.getY(2)];
  };
  const [cheio, meio, vazio] = [ponta(1), ponta(0.5), ponta(0)];
  expect(cheio[1]).toBeCloseTo(0.84, 5);
  expect(meio[0]).toBeCloseTo(0.84, 5);
  expect(vazio[1]).toBeCloseTo(-0.84, 5);
});

it('o cliente nota a gasolina que sumiu, mas não o que se gasta manobrando', () => {
  const s = { base: 10, paciencia: 1, toques: 0, corredor: false, longe: false };
  expect(gorjeta({ ...s, sumiu: 1.8 })).toEqual(gorjeta(s));
  expect(gorjeta({ ...s, sumiu: 7 }).valor).toBeLessThan(gorjeta(s).valor);
  expect(gorjeta({ ...s, sumiu: 7 }).linhas.at(-1)![0]).toBe('Gasolina a menos');
  expect(daGasolina(40)).toBe(6);
});
