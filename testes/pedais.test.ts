import { describe, expect, it } from 'vitest';
import { lumiar4 } from '../src/carros';
import { Cambio, type ModoCambio } from '../src/jogo/cambio';
import type { ComandoCompleto } from '../src/jogo/partida';
import { Pedais } from '../src/jogo/pedais';
import { DT, NADA, jolt, novaPartida } from './apoio';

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

describe('pedais como no carro: W sempre acelera e S sempre freia', () => {
  const nada = { frente: 0, tras: 0, volante: 0, freioMao: 0 };
  /** Todas as entradas na ré, em cada câmbio, até a marcha estar engatada. */
  const entradas: [string, ModoCambio, (c: Cambio) => void][] = [
    ['automático, do P', 'automatico', (c) => c.alternarRe(0)],
    ['automático, do D parado', 'automatico', (c) => { c.passo(nada, 0, DT); c.passo({ ...nada, frente: 1 }, 0, DT); c.alternarRe(0); }],
    ['automático, andando devagar', 'automatico', (c) => { c.passo(nada, 0, DT); c.passo({ ...nada, frente: 1 }, 1.5, DT); c.alternarRe(1.5); c.passo(nada, 1.5, DT); c.passo(nada, 0.1, DT); }],
    ['automático, com o S no fundo', 'automatico', (c) => { c.passo({ ...nada, tras: 1 }, 0, DT); c.alternarRe(0); c.passo({ ...nada, tras: 1 }, 0, DT); }],
    ['automático, com o W no fundo', 'automatico', (c) => { c.passo({ ...nada, frente: 1 }, 0, DT); c.alternarRe(0); c.passo({ ...nada, frente: 1 }, 0, DT); }],
    ['automático, do N', 'automatico', (c) => { c.marcha = 'N'; c.alternarRe(0); }],
    ['manual, pela tecla R', 'manual', (c) => c.alternarRe(0)],
    ['manual, andando devagar', 'manual', (c) => { c.trocar(1, 0); c.alternarRe(2); c.passo(nada, 2, DT); c.passo(nada, 0.1, DT); }],
    ['manual, pela sequência', 'manual', (c) => c.trocar(-1, 0)],
  ];

  it.each(entradas)('%s', (_nome, modo, entrar) => {
    const c = new Cambio(modo, lumiar4.transmissao);
    entrar(c);
    expect([c.marcha, c.esperando]).toEqual(['R', null]);
    for (const v of [0, -0.3, -2, 0.3]) {
      c.passo(nada, v, DT);
      expect(c.passo({ ...nada, frente: 0.8 }, v, DT)).toEqual({ marcha: 'R', acelerador: 0.8, freio: 0 });
      expect(c.passo({ ...nada, tras: 0.8 }, v, DT)).toEqual({ marcha: 'R', acelerador: 0, freio: 0.8 });
      expect(c.passo({ ...nada, frente: 1, tras: 0.5 }, v, DT)).toEqual({ marcha: 'R', acelerador: 1, freio: 0.5 });
    }
    c.alternarRe(0);
    expect(c.marcha).toBe(modo === 'manual' ? '1' : 'D');
  });

  it('quem começa com o W já apertado sai depois de insistir um instante', () => {
    const c = new Cambio('automatico', lumiar4.transmissao);
    const pisar = (s: number) => { for (let t = 0; t < s; t += DT) c.passo({ ...nada, frente: 1 }, 0, DT); return c.marcha; };
    expect([pisar(0.2), pisar(0.3)]).toEqual(['P', 'D']);
  });

  it('segurar, soltar e bater no S parado nunca dá ré, nem com o freio de mão', () => {
    const c = new Cambio('automatico', lumiar4.transmissao);
    c.passo(nada, 0, DT);
    c.passo({ ...nada, frente: 1 }, 0, DT);
    for (let i = 0; i < 1200; i++) {
      const d = c.passo({ ...nada, tras: i % 60 < 30 ? 1 : 0, freioMao: i > 600 ? 1 : 0 }, 0, DT);
      expect([d.marcha, d.acelerador]).toEqual(['D', 0]);
    }
  });

  it('R andando devagar freia de leve, espera e engata; de novo desiste; rápido demais recusa', () => {
    const c = new Cambio('automatico', lumiar4.transmissao);
    c.passo(nada, 0, DT);
    c.passo({ ...nada, frente: 1 }, 0, DT);
    expect(c.alternarRe(8)).toBe(false);
    expect(c.alternarRe(2)).toBe(true);
    const d = c.passo({ ...nada, frente: 1 }, 2, DT);
    expect([c.marcha, c.esperando, d.acelerador]).toEqual(['D', 'R', 0]);
    expect(d.freio).toBeGreaterThan(0.1);
    c.alternarRe(2);
    expect(c.passo({ ...nada, frente: 1 }, 2, DT)).toEqual({ marcha: 'D', acelerador: 1, freio: 0 });
  });

  it('o jogador de verdade: anda, pede a ré andando, volta e freia com o S', async () => {
    const p = novaPartida(await jolt(), lumiar4);
    const v = () => p.carro.velocidade;
    const rodar = (s: number, c: Partial<ComandoCompleto>) => { for (let t = 0; t < s; t += DT) p.avancar(DT, () => ({ ...NADA, ...c })); };
    rodar(0.1, {});
    rodar(1.2, { frente: 0.6 });
    expect(v()).toBeGreaterThan(1);
    expect(p.cambio.alternarRe(v())).toBe(true);
    rodar(2, {});
    expect(p.cambio.marcha).toBe('R');
    rodar(1, { frente: 0.5 });
    expect(v()).toBeLessThan(-0.8);
    rodar(1.5, { tras: 0.6 });
    expect(Math.abs(v())).toBeLessThan(0.02);
    rodar(1, { tras: 1 });
    rodar(0.2, {});
    rodar(1, { tras: 1 });
    expect(Math.abs(v())).toBeLessThan(0.02);
    expect(p.cambio.marcha).toBe('R');
    p.destruir();
  });
});

describe('pedais como em jogo', () => {
  const nada = { frente: 0, tras: 0, volante: 0, freioMao: 0, emJogo: true };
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
