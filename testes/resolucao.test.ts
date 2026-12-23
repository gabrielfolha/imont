import { describe, expect, it } from 'vitest';
import { Resolucao } from '../src/tela/resolucao';

const rodar = (r: Resolucao, segundos: number, fps: number, gpuMs: number | null = null) => {
  for (let t = 0; t < segundos; t += 1 / fps) r.quadro(1 / fps, gpuMs);
};

describe('resolução automática', () => {
  it('os primeiros segundos lentos e um engasgo solto não cortam nada', () => {
    const r = new Resolucao(2);
    r.quadro(1.2, null);
    rodar(r, 3.5, 31);
    rodar(r, 6, 60);
    r.quadro(0.4, null);
    rodar(r, 6, 60);
    expect(r.valor).toBe(2);
  });

  it('corta quando a placa não aguenta, para no piso e volta ao cheio com folga', () => {
    const r = new Resolucao(2);
    r.descansar(0);
    rodar(r, 4, 35);
    expect(r.valor).toBeLessThan(2);
    rodar(r, 60, 35);
    expect(r.valor).toBe(0.8);
    rodar(r, 60, 120);
    expect(r.valor).toBe(2);
  });

  it('placa folgada com quadro lento não perde nitidez', () => {
    const r = new Resolucao(2);
    r.descansar(0);
    rodar(r, 20, 35, 3);
    expect(r.valor).toBe(2);
  });

  it('se subir faz engasgar, tenta cada vez menos', () => {
    const r = new Resolucao(2);
    r.descansar(0);
    let trocas = 0;
    let antes = r.valor;
    for (let t = 0; t < 180; ) {
      const fps = r.valor > 1.6 ? 40 : 60;
      if (r.quadro(1 / fps, null)) trocas += Number(r.valor > antes);
      antes = r.valor;
      t += 1 / fps;
    }
    expect(trocas).toBeLessThan(10);
  });
});
