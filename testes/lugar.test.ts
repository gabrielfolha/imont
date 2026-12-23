import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hatch91 as ficha } from '../src/carros';
import { avaliarLugar } from '../src/jogo/lugar';
import type { Partida } from '../src/jogo/partida';
import { assentar } from '../src/mapa/objetos';
import { GARAGEM, RUA } from '../src/mapa/rua';
import { DT, NADA, jolt, novaPartida } from './apoio';

let p: Partida;
beforeAll(async () => void (p = novaPartida(await jolt())));
afterAll(() => p.destruir());

/** Meio do carro encostado no meio-fio da direita, com o pneu a 25 cm da guia. */
const NA_GUIA = -RUA.meiaLargura + 0.25 + (ficha.bitolaTraseira + ficha.larguraPneu) / 2;

/** Põe o carro parado num ponto do mapa e devolve o que o jogo acha do lugar. */
function em(x: number, z: number, rumo = 0) {
  const { pos, rot } = assentar(ficha, x, z, rumo, p.palco.mapa.altura);
  p.carro.colocar(pos, rot);
  p.avancar(DT, () => NADA);
  return avaliarLugar(p.carro.foto(), ficha, p.missao, p.encaixe, p.obstaculos, p.sonda);
}

describe('estacionar onde e como quiser', () => {
  it('na vaga marcada vale nos dois sentidos, com as medidas vistas do carro', () => {
    p.comecar(0);
    const { vaga } = p.missao;
    const z = (vaga.z0 + vaga.z1) / 2;
    expect(em(NA_GUIA, z)).toMatchObject({ vale: true, onde: 'marcada' });
    const normal = p.encaixe;
    expect(em(NA_GUIA, z, Math.PI)).toMatchObject({ vale: true, onde: 'marcada' });
    expect([normal.invertido, p.encaixe.invertido]).toEqual([false, true]);
    expect(p.encaixe.angulo).toBeCloseTo(0, 3);
    expect(p.encaixe.guia!).toBeCloseTo(normal.guia!, 0);
    expect(p.encaixe.sobra.direita).toBeCloseTo(normal.sobra.esquerda, 0);
  });

  it('outra vaga na guia vale, dos dois lados da rua', () => {
    expect(em(NA_GUIA, 26)).toMatchObject({ vale: true, onde: 'outra', passagem: 'livre', calcada: true });
    expect(em(-NA_GUIA, 28, Math.PI)).toMatchObject({ vale: true, onde: 'outra', passagem: 'livre' });
  });

  it('meio da rua, fila dupla e portão de garagem não valem', () => {
    expect(em(0, 26).vale).toBe(false);
    expect(em(-1.3, 3.2).vale).toBe(false);
    expect(em(0, 26, Math.PI / 2).vale).toBe(false);
    expect(em(NA_GUIA, GARAGEM.z).vale).toBe(false);
  });

  it('duas rodas na calçada valem se sobra lugar para o pedestre; a calçada inteira, não fica de graça', () => {
    expect(em(NA_GUIA - 0.9, 26)).toMatchObject({ vale: true, calcada: true });
    expect(em(-RUA.meiaLargura - 1.6, 26)).toMatchObject({ vale: true, calcada: false });
  });

  it('longe da marca não termina a missão', () => {
    expect(em(NA_GUIA, 58)).toMatchObject({ vale: false, onde: 'longe' });
  });

  it('o freio de mão termina fora da vaga marcada e avisa uma vez quando não dá', () => {
    p.comecar(0);
    const recusas: string[] = [];
    p.aoRecusar = (l) => recusas.push(l.onde);
    const ficar = (x: number, z: number, segundos: number) => {
      const { pos, rot } = assentar(ficha, x, z, 0, p.palco.mapa.altura);
      p.carro.colocar(pos, rot);
      for (let t = 0; t < 0.2; t += DT) p.avancar(DT, () => ({ ...NADA, tras: 0.3 }));
      for (let t = 0; t < segundos; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    };
    ficar(0, 26, 2);
    expect(p.resultado).toBeNull();
    expect(recusas).toEqual(['outra']);
    ficar(NA_GUIA, 26, 2);
    expect(p.resultado).toMatchObject({ estrelas: 3, seta: null, lugar: { onde: 'outra' } });
    p.aoRecusar = () => undefined;
  });
});
