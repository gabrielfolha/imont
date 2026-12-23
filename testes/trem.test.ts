import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import { type Conjunto, conjuntos } from '../src/carros/conjuntos';
import type { Pedais } from '../src/fisica/carro';
import { forcaPorEixo } from '../src/fisica/diferencial';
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

/** Segundos para ir de uma velocidade a outra (km/h) com o pé no fundo, já embalado. */
function tempoEntre(ficha: FichaCarro, de: number, ate: number, marcha: Marcha, limite = 60): number {
  const e = Ensaio.naLadeira(J, 0, ficha, 2500);
  e.rodar(1, { marcha: 'D', freio: de ? 0 : 1 });
  const kmh = () => e.carro.velocidade * 3.6;
  if (de) {
    while (kmh() < de - 3) e.rodar(DT, { acelerador: 1 });
    e.rodar(0.8, { marcha, acelerador: 0.2 });
  }
  e.rodar(0, { marcha, acelerador: 1, freio: 0 });
  while (kmh() < de) e.rodar(DT);
  const inicio = e.tempo;
  while (kmh() < ate && e.tempo - inicio < limite) e.rodar(DT);
  const s = e.tempo - inicio;
  e.fim();
  console.log(`${ficha.id} ${de}-${ate} km/h em ${marcha}: ${s.toFixed(1)} s`);
  return s;
}

const perto = (medido: number, real: number, tolerancia: number) => {
  expect(medido).toBeGreaterThan(real * (1 - tolerancia));
  expect(medido).toBeLessThan(real * (1 + tolerancia));
};

describe('desempenho perto do carro de verdade', () => {
  it('0 a 100 km/h, com 10% de tolerância', () => {
    perto(tempoEntre(lumiar4, 0, 100, 'D'), 11.5, 0.1);
    perto(tempoEntre(hatch91, 0, 100, 'D'), 13, 0.1);
  });

  // referência calculada por catálogo, não medida em pista: por isso a folga maior
  it('retomada em quarta e em quinta, com 15% de tolerância', () => {
    perto(tempoEntre(lumiar4, 60, 100, '4'), 9.7, 0.15);
    perto(tempoEntre(lumiar4, 80, 120, '5'), 15, 0.15);
  });

  it.each([['1', 48], ['2', 91], ['3', 129]] as const)('Lumiar 4 corta o giro em %s perto de %i km/h (tolerância de 0,03)', (marcha, real) => {
    const e = Ensaio.naLadeira(J, 0, lumiar4, 2500);
    e.rodar(1, { marcha, freio: 1 });
    e.rodar(marcha === '3' ? 32 : 18, { freio: 0, acelerador: 1 });
    const kmh = e.carro.velocidade * 3.6;
    expect(Math.abs(e.carro.trem.rpm - lumiar4.motor.corte)).toBeLessThan(150);
    e.fim();
    perto(kmh, real, 0.03);
  });
});

describe('motor e marcha', () => {
  it('em quarta numa subida de 20% o motor cai de giro e o carro perde velocidade', () => {
    const e = Ensaio.naLadeira(J, 0.2, lumiar4, 1000);
    e.rodar(1, { marcha: 'D', freio: 1 });
    e.rodar(9, { freio: 0, acelerador: 1 });
    e.rodar(1, { marcha: '4' });
    const [v0, rpm0] = [e.carro.velocidade, e.carro.trem.rpm];
    e.rodar(2);
    const [v1, rpm1] = [e.carro.velocidade, e.carro.trem.rpm];
    e.fim();
    console.log(`quarta na subida: ${rpm0.toFixed(0)} -> ${rpm1.toFixed(0)} rpm`);
    expect(v1).toBeLessThan(v0 - 0.5);
    expect(rpm1).toBeLessThan(rpm0 * 0.93);
  });

  it('marcha baixa segura mais o carro quando o pé sai', () => {
    const perda = (marcha: Marcha) => {
      const e = Ensaio.naLadeira(J, 0, lumiar4, 1000);
      e.rodar(1, { marcha: 'D' });
      while (e.carro.velocidade < 11) e.rodar(DT, { acelerador: 1 });
      e.rodar(1, { marcha, acelerador: 0 });
      const v = e.carro.velocidade;
      e.rodar(1.5);
      const d = v - e.carro.velocidade;
      e.fim();
      return d;
    };
    expect(perda('1')).toBeGreaterThan(perda('3') * 1.8);
  });

  it('o D passa pelas cinco marchas no plano, sem estourar o giro', () => {
    const e = Ensaio.naLadeira(J, 0, lumiar4, 2500);
    e.rodar(1, { marcha: 'D', freio: 1 });
    const marchas: number[] = [];
    let maior = 0;
    e.rodar(45, { freio: 0, acelerador: 1 }, () => {
      const { engatada, rpm } = e.carro.trem;
      if (marchas.at(-1) !== engatada) marchas.push(engatada);
      maior = Math.max(maior, rpm);
    });
    e.fim();
    expect(marchas).toEqual([1, 2, 3, 4, 5]);
    expect(maior).toBeLessThan(lumiar4.motor.corte + 150);
  });

  it('o D não fica indeciso entre duas marchas na subida', () => {
    const e = Ensaio.naLadeira(J, 0.2, lumiar4, 1000);
    e.rodar(1, { marcha: 'D', freio: 1 });
    let trocas = -1;
    let antes = 0;
    e.rodar(20, { freio: 0, acelerador: 1 }, () => {
      if (e.carro.trem.engatada !== antes) trocas++;
      antes = e.carro.trem.engatada;
    });
    const kmh = e.carro.velocidade * 3.6;
    e.fim();
    console.log(`D na subida: ${trocas} trocas, ${kmh.toFixed(0)} km/h`);
    expect(trocas).toBeLessThanOrEqual(2);
    expect(kmh).toBeGreaterThan(40);
  });
});

/** Peso com motorista, raio da roda, peso na frente e segundos de 0 a 100 da ficha técnica. */
const MEDIDAS: Record<keyof typeof conjuntos, [massa: number, raio: number, frente: number, segundos: number]> = {
  'lumiar-s5': [1480, 0.334, 0.61, 9.5],
  vertice: [1489, 0.323, 0.61, 9.5],
  picolo: [1150, 0.302, 0.6, 12],
  major: [2018, 0.359, 0.57, 9.7],
  norte: [1660, 0.352, 0.59, 10],
  tufao: [2205, 0.388, 0.57, 11.4],
  cerrado: [1869, 0.362, 0.57, 8.3],
  sterna: [1615, 0.33, 0.52, 6.8],
  carreto: [1210, 0.314, 0.59, 10.5],
  quadradinho: [900, 0.281, 0.62, 14.2],
  onibus: [11575, 0.522, 0.37, NaN],
};
const CARROCERIA_ONIBUS: Partial<FichaCarro> = {
  lataria: undefined, comprimento: 13.2, largura: 2.5, altura: 3.2, entreEixos: 6.7, balancoDianteiro: 3, bitolaDianteira: 2.09, bitolaTraseira: 1.8,
  larguraPneu: 0.4, vaoLivre: 0.18, alturaCG: 1.1, diametroGiro: 24.8,
};
/** Conjunto da garagem numa carroceria de teste: as medidas finais são de quem modela o carro. */
const com = (id: keyof typeof conjuntos, extra: Partial<FichaCarro> = {}): FichaCarro => {
  const [massa, raioRoda, pesoDianteiro] = MEDIDAS[id];
  return { ...lumiar4, ...(conjuntos[id] as Conjunto), id, massa, raioRoda, pesoDianteiro, ...(id === 'onibus' ? CARROCERIA_ONIBUS : {}), ...extra };
};

describe('conjuntos de motor e câmbio da garagem', () => {
  const ids = Object.keys(conjuntos) as (keyof typeof conjuntos)[];

  it.each(ids.filter((id) => id !== 'onibus'))('%s faz 0 a 100 km/h perto da ficha (tolerância de 0,15)', (id) => {
    perto(tempoEntre(com(id), 0, 100, 'D'), MEDIDAS[id][3], 0.15);
  });

  it('o ônibus chega a 50 km/h entre 10 e 20 segundos', () => {
    perto(tempoEntre(com('onibus'), 0, 50, 'D'), 15, 1 / 3);
  });

  it.each(ids)('%s sobe a ladeira no D, fica parado no freio e anda sozinho devagar', (id) => {
    const e = Ensaio.naLadeira(J, 0.2, com(id), 1000);
    e.rodar(3, { marcha: 'D', freio: 1 });
    const z0 = e.carro.foto().pos[2];
    e.rodar(10);
    expect(Math.abs(e.carro.foto().pos[2] - z0)).toBeLessThan(0.002);
    pisar(e, 6, { freio: 0 });
    expect(e.carro.velocidade * 3.6).toBeGreaterThan(id === 'onibus' ? 8 : 30);
    e.fim();
    const plano = Ensaio.naLadeira(J, 0, com(id));
    plano.rodar(15, { marcha: 'D' });
    const lento = plano.carro.velocidade * 3.6;
    plano.fim();
    expect(lento).toBeGreaterThan(3);
    expect(lento).toBeLessThan(8);
  });

  it('a reduzida multiplica a força: o tufão anda bem mais devagar no mesmo giro', () => {
    const lento = (reduzida: boolean) => {
      const e = Ensaio.naLadeira(J, 0, com('tufao'), 1000);
      e.carro.trem.reduzida = reduzida;
      e.rodar(1, { marcha: '1', freio: 1 });
      e.rodar(12, { freio: 0, acelerador: 1 });
      const v = e.carro.velocidade;
      e.fim();
      return v;
    };
    perto(lento(false) / lento(true), 2.566, 0.05);
  });

  it('integral divide a força entre os eixos', () => {
    expect(forcaPorEixo('integral', 0.4)).toEqual({ dianteiro: 0.4, traseiro: 0.6 });
    expect(forcaPorEixo('integral')).toEqual({ dianteiro: 0.5, traseiro: 0.5 });
  });

  it('CVT: o giro sobe e fica, enquanto a velocidade cresce', () => {
    const cvt = com('norte', {
      transmissao: { tipo: 'cvt', marchas: [2.6, 0.4], re: 2.6, diferencial: 5.4, rendimento: 0.85, conversor: { estol: 2400, multiplica: 1.9 }, controleTracao: true },
    });
    const e = Ensaio.naLadeira(J, 0, cvt, 2500);
    e.rodar(1, { marcha: 'D', freio: 1 });
    e.rodar(8, { freio: 0, acelerador: 1 });
    const [v0, rpm0] = [e.carro.velocidade, e.carro.trem.rpm];
    e.rodar(6);
    const [v1, rpm1] = [e.carro.velocidade, e.carro.trem.rpm];
    e.fim();
    console.log(`CVT: ${(v0 * 3.6).toFixed(0)} -> ${(v1 * 3.6).toFixed(0)} km/h com ${rpm0.toFixed(0)} -> ${rpm1.toFixed(0)} rpm`);
    expect(v1).toBeGreaterThan(v0 * 1.25);
    expect(Math.abs(rpm1 / rpm0 - 1)).toBeLessThan(0.08);
  });
});
