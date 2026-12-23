import { describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { Frota } from '../src/fisica/frota';
import type { Pancada } from '../src/fisica/impacto';
import { Mundo } from '../src/fisica/mundo';
import { mapaDe } from '../src/lugares/mapas';
import { casaEm, placaDe } from '../src/mapa/identidade';
import { criarMissoes } from '../src/mapa/missoes';
import { estacionados } from '../src/mapa/obstaculos';
import { jolt, novaPartida, planoInclinado } from './apoio';

const PARADOS = estacionados(criarMissoes(hatch91), mapaDe('jabuticabas').altura);

describe('identidade', () => {
  it('nenhuma placa se repete, e nenhuma tem o formato de uma placa de verdade', () => {
    const placas = Array.from({ length: 20_000 }, (_, n) => placaDe(n, 1));
    expect(new Set(placas).size).toBe(placas.length);
    for (const p of placas) {
      expect(p).toMatch(/^[B-DF-HJ-NPR-TVXZ]{3} \d{3}[B-DF-HJ-NPR-TVXZ]$/);
      expect(p.replace(' ', '')).not.toMatch(/^[A-Z]{3}\d(\d{3}|[A-Z]\d{2})$/);
    }
  });

  it('na mesma semente, cada carro volta com a mesma placa, cor, modelo e dono', async () => {
    const J = await jolt();
    const documentos = (semente: number) => {
      const mundo = new Mundo(J, planoInclinado(0), []);
      const lista = new Frota(mundo, PARADOS, semente).carros.map((c) => ({ ...c.identidade }));
      mundo.destruir();
      return lista;
    };
    const [a, b, outra] = [documentos(1), documentos(1), documentos(2)];
    expect(a.length).toBeGreaterThan(5);
    expect(b).toEqual(a);
    expect(outra.map((i) => i.placa)).not.toEqual(a.map((i) => i.placa));
    a.forEach((i, n) => {
      const o = PARADOS[n]!;
      expect(o.forma.tipo === 'carro' && [o.forma.ficha.id, o.forma.cor]).toEqual([i.modelo, i.cor]);
      if (i.dono.tipo === 'casa') expect(i.dono).toEqual(casaEm(o.pos[0], o.pos[2]));
      else expect(i.dono.id).toMatch(/^pessoa-/);
    });
    expect(new Set(a.map((i) => i.dono.tipo)).size).toBe(2);
  });

  it('o carro da missão é do jogador, e a placa dele também é só dele', async () => {
    const p = novaPartida(await jolt(), lumiar4);
    expect(p.daMissao.identidade.dono).toEqual({ tipo: 'pessoa', id: 'jogador' });
    const placas = p.frota.carros.map((c) => c.identidade.placa);
    expect(new Set(placas).size).toBe(placas.length);
  });
});

describe('lataria', () => {
  const pancada = (onde: Pancada['onde'], energia: number): Pancada => ({ onde, direcao: [0, 0, -1], velocidade: 2, impulso: 900, energia });

  it('guarda ponto, direção e força nas medidas do carro, junta as do mesmo lugar e fica com as piores', async () => {
    const mundo = new Mundo(await jolt(), planoInclinado(0), []);
    const frota = new Frota(mundo, []);
    // virado para +X: a frente dele aponta para +X e a esquerda para -Z
    const c = frota.por({ nome: 'carro', forma: { tipo: 'carro', ficha: hatch91, cor: '#888888' }, pos: [10, 0, 5], rot: [0, Math.SQRT1_2, 0, Math.SQRT1_2] });
    frota.amassar(c, { ...pancada([12, 0.5, 5.4], 300), direcao: [-1, 0, 0] });
    const [b] = c.batidas;
    expect(b!.onde.map((v) => Math.round(v * 100) / 100 + 0)).toEqual([-0.4, 0.5, 2]);
    expect(b!.direcao.map((v) => Math.round(v * 100) / 100 + 0)).toEqual([0, 0, -1]);
    frota.amassar(c, pancada([12, 0.5, 5.5], 200));
    expect(c.batidas).toHaveLength(1);
    expect([b!.energia, b!.impulso, b!.vezes]).toEqual([500, 1800, 2]);
    // encostada não deixa marca
    frota.amassar(c, pancada([8, 0.5, 5], 20));
    expect([c.batidas.length, frota.versaoDosAmassados]).toEqual([1, 2]);
    for (let i = 0; i < 40; i++) frota.amassar(c, pancada([10 + i * 0.3, 0.5, 5.8], 100 + i));
    expect(c.batidas).toHaveLength(24);
    expect(Math.max(...c.batidas.map((x) => x.energia))).toBe(500);
    frota.repor();
    expect(c.batidas).toHaveLength(0);
    mundo.destruir();
  });
});
