import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { esterco, geometriaDirecao } from '../src/fisica/direcao';
import type { Jolt } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import { SEM_GIRO } from '../src/mapa/objetos';
import { mapaDe } from '../src/lugares/mapas';
import { Ensaio, distancia, jolt, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

describe('direção', () => {
  it('as duas rodas apontam para o mesmo centro de giro (Ackermann)', () => {
    const g = geometriaDirecao(hatch91);
    const { de, dd } = esterco(hatch91, g, 0.7);
    const centroPor = (a: number, x: number) => x + hatch91.entreEixos / Math.tan(a);
    expect(centroPor(de, hatch91.bitolaDianteira / 2)).toBeCloseTo(centroPor(dd, -hatch91.bitolaDianteira / 2), 6);
    expect(de).toBeGreaterThan(dd);
  });

  it.each([1, -1])('diâmetro de giro bate com a ficha (lado %i)', (lado) => {
    const e = new Ensaio(J, planoInclinado(0));
    e.rodar(6, { marcha: 'D', volante: lado });
    let min = Infinity;
    let max = -Infinity;
    // borda de fora do pneu dianteiro externo, como se mede entre guias
    e.rodar(35, {}, () => {
      const f = e.carro.foto();
      const r = f.rodas[lado > 0 ? 1 : 0];
      const a = rumoDe(f.rot);
      const x = f.pos[0] + r.centro[0] * Math.cos(a) + r.centro[2] * Math.sin(a) - (lado * Math.cos(a + r.esterco) * hatch91.larguraPneu) / 2;
      min = Math.min(min, x);
      max = Math.max(max, x);
    });
    e.fim();
    console.log(`giro medido: ${(max - min).toFixed(3)} m, ficha: ${hatch91.diametroGiro} m`);
    expect(Math.abs(max - min - hatch91.diametroGiro) / hatch91.diametroGiro).toBeLessThan(0.02);
  });

  it('girar o volante parado não move o carro', () => {
    const e = new Ensaio(J, planoInclinado(0));
    e.rodar(1, { marcha: 'P' });
    const antes = e.carro.foto().pos;
    for (const volante of [1, -1, 0.5]) e.rodar(1, { volante });
    expect(distancia(antes, e.carro.foto().pos)).toBeLessThan(0.0005);
    e.fim();
  });
});

describe('ladeira', () => {
  it.each([
    [0.2, 'freio'], [0.3, 'freio'], [0.2, 'mao'], [0.3, 'mao'], [0.2, 'P'], [0.3, 'P'],
  ] as const)('parado em %f segurando com %s por 60 s', (inclinacao, modo) => {
    const e = Ensaio.naLadeira(J, inclinacao);
    e.rodar(2, { marcha: modo === 'P' ? 'P' : 'D', freio: modo === 'freio' ? 1 : 0, freioMao: modo === 'mao' ? 1 : 0 });
    const antes = e.carro.foto().pos;
    e.rodar(60);
    const mm = distancia(antes, e.carro.foto().pos) * 1000;
    e.fim();
    console.log(`ladeira ${inclinacao * 100}% com ${modo}: ${mm.toFixed(3)} mm em 60 s`);
    expect(mm).toBeLessThan(2);
  });

  it('sem freio e em neutro o carro desce', () => {
    const e = Ensaio.naLadeira(J, 0.2);
    e.rodar(2, { marcha: 'N' });
    expect(e.carro.velocidade).toBeLessThan(-2);
    e.fim();
  });

  it('sai na subida de 20% com o freio de mão e volta menos de 5 cm', () => {
    const e = Ensaio.naLadeira(J, 0.2);
    e.rodar(2, { marcha: 'D', freioMao: 1 });
    const z0 = e.carro.foto().pos[2];
    let recuo = 0;
    const olhar = () => void (recuo = Math.max(recuo, z0 - e.carro.foto().pos[2]));
    e.rodar(0.5, { acelerador: 0.85 }, olhar);
    e.rodar(3, { freioMao: 0 }, olhar);
    expect(recuo).toBeLessThan(0.05);
    expect(e.carro.velocidade).toBeGreaterThan(1);
    e.fim();
  });
});

describe('andar e parar', () => {
  it('anda sozinho em marcha lenta, para a frente e de ré', () => {
    const e = new Ensaio(J, planoInclinado(0));
    e.rodar(20, { marcha: 'D' });
    const frente = e.carro.velocidade * 3.6;
    e.rodar(3, { freio: 0.4 });
    e.rodar(20, { marcha: 'R', freio: 0 });
    const re = e.carro.velocidade * 3.6;
    e.fim();
    console.log(`marcha lenta: ${frente.toFixed(2)} km/h, ré ${re.toFixed(2)} km/h`);
    expect(frente).toBeGreaterThan(5);
    expect(frente).toBeLessThan(7);
    expect(re).toBeLessThan(-5);
    expect(re).toBeGreaterThan(-7);
  });

  it('freia de 20 km/h em distância plausível e não passa de 40 km/h', () => {
    const e = new Ensaio(J, planoInclinado(0));
    e.rodar(8, { marcha: 'D', acelerador: 1 });
    expect(e.carro.velocidade * 3.6).toBeLessThan(41);
    e.rodar(3, { acelerador: 0, freio: 1 });
    while (e.carro.velocidade < 20 / 3.6) e.rodar(1 / 240, { acelerador: 0.7, freio: 0 });
    const p = e.carro.foto().pos;
    e.rodar(3, { acelerador: 0, freio: 1 });
    const metros = distancia(p, e.carro.foto().pos);
    e.fim();
    console.log(`frenagem de 20 km/h: ${metros.toFixed(2)} m`);
    expect(metros).toBeGreaterThan(1.6);
    expect(metros).toBeLessThan(3.2);
  });

  it('parar com freada leve não dá tranco', () => {
    const e = new Ensaio(J, planoInclinado(0));
    e.rodar(12, { marcha: 'D' });
    let maisLonge = -Infinity;
    e.rodar(4, { freio: 0.35 }, () => void (maisLonge = Math.max(maisLonge, e.carro.foto().pos[2])));
    const balanco = (maisLonge - e.carro.foto().pos[2]) * 1000;
    e.fim();
    console.log(`volta depois de parar: ${balanco.toFixed(2)} mm`);
    expect(balanco).toBeLessThan(5);
  });

  it('duas rodadas iguais terminam no mesmo lugar', () => {
    const rodada = () => {
      const e = new Ensaio(J, [...mapaDe('jabuticabas').malhas()]);
      e.rodar(1, { marcha: 'D' });
      e.rodar(3, { acelerador: 0.4, volante: 0.3 });
      e.rodar(2, { acelerador: 0, freio: 0.5, volante: -0.6 });
      const f = e.carro.foto();
      e.fim();
      return JSON.stringify([f.pos, f.rot]);
    };
    expect(rodada()).toBe(rodada());
  });
});

describe('guia e batida', () => {
  it('sobe a guia devagar com um pouco de motor, sem pular', () => {
    const rumo: [number, number, number, number] = [0, -Math.SQRT1_2, 0, Math.SQRT1_2]; // olhando para a calçada direita
    const e = new Ensaio(J, [...mapaDe('jabuticabas').malhas()], [], [-1.8, 0.05, -2], rumo);
    e.rodar(1, { marcha: 'P' });
    let maiorSalto = 0;
    e.rodar(5, { marcha: 'D', acelerador: 0.62 }, () => {
      if (e.carro.velocidade > 1) e.carro.pedais.acelerador = 0;
      else e.carro.pedais.acelerador = 0.62;
      maiorSalto = Math.max(maiorSalto, Math.abs(e.carro.corpo.GetLinearVelocity().GetY()));
    });
    const f = e.carro.foto();
    e.fim();
    expect(f.pos[0]).toBeLessThan(-4.6);
    expect(maiorSalto).toBeLessThan(1);
  });

  it('raspar o pneu de lado na guia segura o carro na rua', () => {
    const e = new Ensaio(J, [...mapaDe('jabuticabas').malhas()], [], [-3.2, 0.03, -2], SEM_GIRO);
    e.rodar(1, { marcha: 'P' });
    e.rodar(4, { marcha: 'D', volante: -0.12 });
    const f = e.carro.foto();
    e.fim();
    expect(f.pos[1]).toBeLessThan(0.08);
    expect(f.pos[0]).toBeGreaterThan(-3.85);
  });

  it('encostar num muro conta toque, com folga de milímetros', () => {
    const muro = { nome: 'muro' as const, forma: { tipo: 'caixa' as const, meia: [3, 1, 0.1] as const }, pos: [0, 1, 4] as const, rot: SEM_GIRO };
    const e = new Ensaio(J, planoInclinado(0), [muro]);
    e.rodar(1, { marcha: 'P' });
    e.rodar(8, { marcha: 'D' });
    const frente = e.carro.foto().pos[2] + hatch91.entreEixos / 2 + hatch91.balancoDianteiro;
    e.fim();
    expect(e.toques).toBeGreaterThan(0);
    expect(Math.abs(frente - 3.9)).toBeLessThan(0.02);
  });
});
