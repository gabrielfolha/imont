import { describe, expect, it } from 'vitest';
import { lumiar4 as ficha } from '../src/carros';
import { pontas } from '../src/fisica/forma';
import type { Arredores } from '../src/jogo/arredores';
import { SensorEstacionamento } from '../src/jogo/sensor';
import type { Ponto } from '../src/jogo/via';

const { frente, traseira } = pontas(ficha);
const meia = ficha.largura / 2;
const caixa = (x0: number, x1: number, z0: number, z1: number) => ({ pontos: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as Ponto[] });
const em = (...o: ReturnType<typeof caixa>[]) => ({ objetos: o, vaos: {}, guia: {} }) as unknown as Arredores;
const parede = (d: number) => em(caixa(-5, 5, traseira - d - 1, traseira - d));
const DT = 1 / 60;

describe('sensor de estacionamento', () => {
  it('acende o setor certo', () => {
    const s = new SensorEstacionamento(ficha);
    const acesos = (a: Arredores) => Object.entries(s.medir(a)).filter(([, v]) => v !== null).map(([k]) => k).sort();
    expect(acesos(parede(1))).toEqual(['tras']);
    expect(acesos(parede(0.3))).toEqual(['tras', 'trasDireita', 'trasEsquerda']);
    expect(acesos(em(caixa(-0.1, 0.1, frente + 0.6, frente + 0.8)))).toEqual(['frente']);
    expect(acesos(em(caixa(meia + 0.3, meia + 0.4, frente + 0.2, frente + 0.3)))).toEqual(['frenteEsquerda']);
    // carro ao lado da porta, sem nada na quina: o sensor não vê
    expect(acesos(em(caixa(meia + 0.3, meia + 2, -0.6, 0.6)))).toEqual([]);
  });

  it('muda de cor e o bipe acelera até ficar contínuo', () => {
    const s = new SensorEstacionamento(ficha);
    const ler = (d: number) => s.atualizar(parede(d), -0.5, 'R', false, DT);
    const [longe, meio, perto, colado] = [ler(1.3), ler(0.7), ler(0.35), ler(0.1)];
    expect([longe, meio, perto].map((l) => l.niveis.tras)).toEqual([0, 1, 2]);
    expect(longe.bipe!.onde).toBe('tras');
    expect(longe.bipe!.intervalo).toBeGreaterThan(meio.bipe!.intervalo);
    expect(meio.bipe!.intervalo).toBeGreaterThan(perto.bipe!.intervalo);
    expect(colado.bipe!.intervalo).toBe(0);
    expect(ler(2).visivel).toBe(false);
  });

  it('só em baixa velocidade, calado em P, com o freio de mão e parado', () => {
    const s = new SensorEstacionamento(ficha);
    expect(s.atualizar(parede(0.7), -4, 'R', false, DT).visivel).toBe(false);
    expect(s.atualizar(parede(0.7), -1, 'R', false, DT).visivel).toBe(true);
    expect(s.atualizar(parede(0.7), 0, 'P', false, DT)).toMatchObject({ visivel: true, bipe: null });
    expect(s.atualizar(parede(0.7), 0, 'R', true, DT).visivel).toBe(false);
    for (let t = 0; t < 2; t += DT) s.atualizar(parede(0.7), 0, 'R', false, DT);
    const parado = s.atualizar(parede(0.7), 0, 'R', false, DT);
    expect([parado.visivel, parado.bipe]).toEqual([true, null]);
    // indo para a frente, a parede de trás aparece mas não apita
    const indo = s.atualizar(parede(0.7), 0.5, 'D', false, DT);
    expect([indo.niveis.tras, indo.bipe]).toEqual([1, null]);
  });
});
