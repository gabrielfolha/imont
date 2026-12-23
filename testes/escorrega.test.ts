import { describe, expect, it } from 'vitest';
import { type V3, emVolta } from '../src/fisica/matematica';
import type { Piso } from '../src/fisica/pisos';
import { type RodaOuvida, ouvirRodas, trepida } from '../src/som/escorrega';

const RAIO = 0.3;
const ler = ([x, y, z]: V3) => ({ GetX: () => x, GetY: () => y, GetZ: () => z });

interface Jeito {
  piso?: Piso;
  molhado?: number;
  /** Velocidade do carro nos eixos dele, em m/s: esquerda, cima, frente. */
  vel?: V3;
  /** A que velocidade o pneu gira, em m/s; sem isto, rola limpo com o carro. */
  gira?: number;
  uso?: number;
  carga?: number;
  esterco?: number;
  rumo?: number;
}

/** Um carro de mentira com as quatro rodas iguais, no jeito pedido. */
function ouvir({ piso = 'asfalto', molhado = 0, vel = [0, 0, 15], gira = vel[2], uso = 1, carga = 3000, esterco = 0, rumo = 0 }: Jeito): RodaOuvida {
  const [qx, qy, qz, qw] = emVolta([0, 1, 0], rumo);
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const roda = (x: number, z: number) => ({ x, z, esterco, omega: gira / RAIO, uso, carga, cargaNominal: 3000 });
  const carro = {
    corpo: {
      GetRotation: () => ({ ...ler([qx, qy, qz]), GetW: () => qw }),
      GetPosition: () => ler([0, 0, 0]),
      GetLinearVelocity: () => ler([vel[0] * c + vel[2] * s, vel[1], -vel[0] * s + vel[2] * c]),
      GetAngularVelocity: () => ler([0, 0, 0]),
    },
    ficha: { alturaCG: 0.55, entreEixos: 2.5, pesoDianteiro: 0.6, raioRoda: RAIO },
    rodas: [roda(0.7, 1.25), roda(-0.7, 1.25), roda(0.7, -1.25), roda(-0.7, -1.25)],
    pisoEm: () => piso,
    molhadoEm: () => molhado,
  };
  return ouvirRodas(carro as unknown as Parameters<typeof ouvirRodas>[0])[0]!;
}

describe('o pneu soa pelo quanto escorrega', () => {
  it('rolando limpo não se ouve borracha, nem no limite da aderência, nem com o carro virado para outro lado', () => {
    for (const rumo of [0, 0.7, 2.5, -1.6]) {
      const r = ouvir({ rumo });
      expect(r.arrasta).toBeLessThan(1e-6);
      expect(r.canta).toBe(0);
      expect(r.raspa).toBe(0);
    }
  });

  it('travado canta mais do que segurado pelo ABS, e mais agudo', () => {
    const [travado, abs] = [ouvir({ gira: 0 }), ouvir({ gira: 13.2 })];
    expect(travado.arrasta).toBeCloseTo(15, 3);
    expect(travado.canta).toBeGreaterThan(0.9);
    expect(abs.canta).toBeGreaterThan(0.25);
    expect(abs.canta).toBeLessThan(0.7 * travado.canta);
    expect(travado.hz).toBeGreaterThan(abs.hz + 100);
  });

  it('escorregar de lado e patinar na arrancada também cantam', () => {
    expect(ouvir({ vel: [4, 0, 12] }).canta).toBeGreaterThan(0.6);
    expect(ouvir({ vel: [0, 0, 2], gira: 8 }).canta).toBeGreaterThan(0.6);
    // a roda virada para onde o carro vai rola limpo
    const a = Math.atan2(4, 12);
    expect(ouvir({ vel: [4, 0, 12], gira: Math.hypot(4, 12), esterco: a }).canta).toBe(0);
  });

  it('no liso da garagem a nota é mais alta; na terra, na grama e no cascalho não canta, raspa', () => {
    const rua = ouvir({ gira: 0 });
    const garagem = ouvir({ gira: 0, piso: 'concreto' });
    expect(garagem.hz).toBeGreaterThan(1.15 * rua.hz);
    expect(garagem.afina).toBeGreaterThan(rua.afina);
    for (const piso of ['terra', 'grama', 'cascalho', 'lama'] as const) {
      const r = ouvir({ gira: 0, piso });
      expect(r.canta, piso).toBe(0);
      expect(r.raspa, piso).toBeGreaterThan(3 * rua.raspa);
    }
  });

  it('no molhado ele quase não canta, e chia', () => {
    const [seco, molhado] = [ouvir({ gira: 0 }), ouvir({ gira: 0, molhado: 1 })];
    expect(molhado.canta).toBeLessThan(0.2 * seco.canta);
    expect(molhado.raspa).toBeGreaterThan(2 * seco.raspa);
  });

  it('roda no ar não faz barulho, e a mais carregada faz mais', () => {
    const noAr = ouvir({ gira: 0, carga: 0 });
    expect([noAr.canta, noAr.raspa]).toEqual([0, 0]);
    expect(ouvir({ gira: 0, carga: 4500 }).canta).toBeGreaterThan(ouvir({ gira: 0, carga: 1500 }).canta);
  });
});

describe('a pedra trepida', () => {
  it('só na pedra, e tanto mais depressa quanto mais depressa se anda', () => {
    for (const piso of ['asfalto', 'asfaltoGasto', 'concreto', 'calcada'] as const) expect(trepida(piso, 10).forca, piso).toBe(0);
    expect(trepida('pedra', 10).forca).toBeGreaterThan(0.9);
    expect(trepida('pedra', 0).forca).toBe(0);
    expect(trepida('pedra', 10).hz).toBeGreaterThan(1.8 * trepida('pedra', 5).hz);
  });
});
