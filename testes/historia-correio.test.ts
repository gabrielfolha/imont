import { describe, expect, it } from 'vitest';
import { cadernoNovo } from '../src/historia/caderno';
import { Correio, TOTAL } from '../src/historia/correio';
import { acabarTurno, comecarTurno, dormir } from '../src/historia/dia';
import { MISSOES } from '../src/historia/missoes';
import { Motor } from '../src/historia/motor';
import type { MundoDaHistoria } from '../src/historia/tipos';
import { cidadeDaHistoria } from './apoio-historia';

const cidade = cidadeDaHistoria();
const NENHUM: MundoDaHistoria = { porPressao: () => undefined, porPeso: () => undefined, porTanque: () => undefined, porTanquePara: () => undefined, porCarro: () => undefined, tirarCarro: () => undefined };
const novo = () => {
  const correio = new Correio(cidade);
  return { correio, motor: new Motor(cadernoNovo(), cidade, NENHUM, correio.missaoDe) };
};
const deixar = (c: Correio, m: Motor, segundos: number) => {
  const vieram: string[] = [];
  for (let t = 0; t < segundos; t++) vieram.push(...[c.passo(1, m)].flatMap((v) => (v ? [v.id] : [])));
  return vieram;
};

describe('no balcão', () => {
  it('quem passa a pé na porta ouve o pedido na hora, e uma vez só', () => {
    const { correio, motor } = novo();
    const ditas: string[] = [];
    motor.ouvintes = { ...motor.ouvintes, falou: (quem) => ditas.push(quem) };
    const { porta } = cidade.marco('confeitaria');
    // ela ainda não o conhece
    expect(correio.passou(porta, motor)).toBeNull();
    for (const id of ['ovos-na-sacola', 'primeira-corrida']) motor.caderno.feitas[id] = { final: 'x', nota: 3, vezes: 1 };
    expect(correio.passou({ x: porta.x + 30, z: porta.z }, motor)).toBeNull();
    expect(correio.passou(porta, motor)?.id).toBe('bolo-da-marli');
    expect(correio.passou(porta, motor)).toBeNull();
    expect(ditas).toEqual(['marli']);
    expect(correio.abertos(motor).map((m) => m.id)).toEqual(['bolo-da-marli']);
  });
});

describe('convites', () => {
  it('o primeiro chega logo e nunca passam de três abertos', () => {
    const { correio, motor } = novo();
    expect(deixar(correio, motor, 10)).toEqual(['ovos-na-sacola']);
    deixar(correio, motor, 2000);
    expect(correio.abertos(motor).length).toBeLessThanOrEqual(3);
  });

  it('no meio de uma missão ninguém chama', () => {
    const { correio, motor } = novo();
    motor.comecar('ovos-na-sacola');
    expect(deixar(correio, motor, 500)).toEqual([]);
  });

  it('quem ouviu "agora não" volta a chamar depois', () => {
    const { correio, motor } = novo();
    deixar(correio, motor, 10);
    correio.recusar(motor, 'ovos-na-sacola');
    expect(correio.abertos(motor).map((m) => m.id)).not.toContain('ovos-na-sacola');
    // com três na fila ninguém mais chama; aberta a vez, ela volta
    deixar(correio, motor, 500);
    for (const m of correio.abertos(motor)) correio.recusar(motor, m.id);
    expect(deixar(correio, motor, 300)).toContain('ovos-na-sacola');
  });

  it('chega às cem, misturando as escritas com as de gente desconhecida', () => {
    const { correio, motor } = novo();
    const ordem: string[] = [];
    for (let t = 0; t < 60_000 && ordem.length < TOTAL; t++) {
      const m = correio.passo(1, motor);
      if (!m) continue;
      ordem.push(m.id);
      motor.caderno.feitas[m.id] = { final: 'x', nota: 2, vezes: 1 };
      if (ordem.length % 2) continue;
      // há quem só chame no domingo ou depois do primeiro turno
      const { dia } = motor.caderno;
      if (comecarTurno(dia)) acabarTurno(dia, { gorjeta: 10, humor: 0.5, estrelas: 2, toques: 0, servicos: 2 });
      dormir(dia);
    }
    expect(ordem.length).toBe(TOTAL);
    expect(new Set(ordem).size).toBe(TOTAL);
    expect(correio.feitas(motor)).toBe(TOTAL);
    expect(MISSOES.every((m) => ordem.includes(m.id))).toBe(true);
    // as escritas saem nas primeiras 25, com alguma gerada no meio
    expect(Math.max(...MISSOES.map((m) => ordem.indexOf(m.id)))).toBeLessThan(25);
  }, 30_000);
});
