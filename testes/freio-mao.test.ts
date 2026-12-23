import { describe, expect, it } from 'vitest';
import { carros } from '../src/carros';
import { FreioDeMao } from '../src/jogo/freio-mao';
import { DT, NADA, jolt, novaPartida } from './apoio';

const segurar = (f: FreioDeMao, segundos: number, v = 0) => {
  for (let t = 0; t < segundos; t += DT) f.passo(true, v, DT);
};

describe('freio de mão de alavanca', () => {
  it('um toque puxa e fica; outro toque solta', () => {
    const f = new FreioDeMao();
    segurar(f, 0.1);
    expect(f.passo(false, 0, DT)).toBe(true);
    segurar(f, 2);
    expect(f.passo(false, 0, DT)).toBe(false);
    // parado, segurar por muito tempo também deixa puxado
    segurar(f, 2);
    expect(f.passo(false, 0, DT)).toBe(true);
  });

  it('andando, segurar puxa só enquanto segura, e um toque curto fica', () => {
    const f = new FreioDeMao();
    segurar(f, 0.8, 5);
    expect(f.puxado).toBe(true);
    expect(f.passo(false, 1, DT)).toBe(false);
    segurar(f, 0.1, 5);
    expect(f.passo(false, 5, DT)).toBe(true);
  });

  it('quem segura até o carro parar fica com ele puxado', () => {
    const f = new FreioDeMao();
    segurar(f, 0.8, 5);
    segurar(f, 0.2, 0);
    expect(f.passo(false, 0, DT)).toBe(true);
  });

  it('no de botão, andando, soltar a tecla sempre solta o freio', () => {
    const f = new FreioDeMao();
    f.eletrico = true;
    segurar(f, 0.1, 5);
    expect(f.puxado).toBe(true);
    expect(f.passo(false, 5, DT)).toBe(false);
    // parado, um toque puxa e fica
    segurar(f, 0.1);
    expect(f.passo(false, 0, DT)).toBe(true);
  });

  it('a tecla que pulou a apresentação não puxa a alavanca', () => {
    const f = new FreioDeMao();
    f.zerar(true);
    segurar(f, 0.5);
    expect(f.passo(false, 0, DT)).toBe(false);
    segurar(f, 0.1);
    expect(f.puxado).toBe(true);
  });

  it.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('%s: puxado, o carro resiste ao acelerador; solto, anda', async (id, ficha) => {
    const p = novaPartida(await jolt(), ficha);
    const andar = (freioMao: number) => {
      p.comecar(2);
      const { z } = p.missao.inicio;
      for (let t = 0; t < 0.1; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao }));
      for (let t = 0; t < 3; t += DT) p.avancar(DT, () => ({ ...NADA, frente: 1, freioMao }));
      return p.carro.foto().pos[2] - z;
    };
    const [solto, puxado] = [andar(0), andar(1)];
    console.log(`${id}: 3 s com o pé no fundo, solto ${solto.toFixed(1)} m, puxado ${puxado.toFixed(1)} m`);
    expect(solto).toBeGreaterThan(5);
    expect(puxado).toBeLessThan(solto * 0.25);
    p.destruir();
  });
});
