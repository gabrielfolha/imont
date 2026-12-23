import { describe, expect, it } from 'vitest';
import { lumiar4 } from '../src/carros';
import { Cambio } from '../src/jogo/cambio';
import { Pedais } from '../src/jogo/pedais';

const DT = 1 / 240;
const AJUSTES = { tempoFreio: 1, meioPe: 0.5 };
const pisar = (p: Pedais, freio: number, segundos: number, meio = false, analogico = false) => {
  let v = 0;
  for (let t = 0; t < segundos - 1e-9; t += DT) v = p.passo({ acelerador: 0, freio }, analogico, meio, AJUSTES, DT).freio;
  return v;
};

describe('pedal no teclado', () => {
  it('toque curto é freada leve e 1 segundo chega ao fundo', () => {
    expect(pisar(new Pedais(), 1, 0.12)).toBeLessThan(0.25);
    expect(pisar(new Pedais(), 1, 0.45)).toBeGreaterThan(0.45);
    expect(pisar(new Pedais(), 1, 0.45)).toBeLessThan(0.65);
    expect(pisar(new Pedais(), 1, 1)).toBeCloseTo(1, 2);
  });

  it('meio pé segura o pedal no meio curso, mesmo se já estava no fundo', () => {
    const p = new Pedais();
    expect(pisar(p, 1, 3, true)).toBe(0.5);
    pisar(p, 1, 2);
    expect(pisar(p, 1, 0.5, true)).toBe(0.5);
  });

  it('soltar alivia rápido, mas não na hora', () => {
    const p = new Pedais();
    pisar(p, 1, 1.2);
    expect(pisar(p, 0, 0.1)).toBeGreaterThan(0.4);
    expect(pisar(p, 0, 0.25)).toBe(0);
  });

  it('comando analógico vai direto', () => {
    expect(pisar(new Pedais(), 0.37, DT, false, true)).toBeCloseTo(0.37, 6);
  });
});

describe('câmbio', () => {
  const nada = { frente: 0, tras: 0, volante: 0, freioMao: 0 };
  it('S freia andando, segura parado em P e só um novo toque engata a ré', () => {
    const c = new Cambio('automatico', lumiar4.transmissao);
    c.passo(nada, 0, DT);
    expect(c.passo({ ...nada, frente: 1 }, 0, DT)).toMatchObject({ marcha: 'D', acelerador: 1 });
    expect(c.passo({ ...nada, tras: 1 }, 2, DT)).toMatchObject({ marcha: 'D', freio: 1 });
    for (let i = 0; i < 240; i++) c.passo({ ...nada, tras: 1 }, 0, DT);
    expect(c.marcha).toBe('P');
    c.passo(nada, 0, DT);
    expect(c.passo({ ...nada, tras: 1 }, 0, DT)).toMatchObject({ marcha: 'R', acelerador: 1 });
    expect(c.passo({ ...nada, frente: 1 }, -1, DT)).toMatchObject({ marcha: 'R', freio: 1 });
  });
});
