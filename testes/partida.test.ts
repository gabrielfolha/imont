import { describe, expect, it } from 'vitest';
import { DT, NADA, dirigir, jolt, novaPartida } from './apoio';

describe('partida', () => {
  it('a baliza começa, é avaliada e termina', async () => {
    const p = novaPartida(await jolt());
    dirigir(p, 0, 90);
    expect(p.resultado).not.toBeNull();
    expect(p.resultado!.toques).toBe(0);
    expect(p.resultado!.encaixe.dentro).toBe(true);
    expect(p.resultado!.encaixe.guia!).toBeLessThan(35);
    console.log('resultado da baliza', JSON.stringify(p.resultado));
    p.comecar(0);
    expect([p.tempo, p.toques, p.resultado]).toEqual([0, 0, null]);
    p.destruir();
  });

  it('encostar conta um toque só, avisa e não recomeça', async () => {
    const p = novaPartida(await jolt());
    const batidas: string[] = [];
    p.aoBater = (e) => batidas.push(e.nome);
    // volante todo para a direita e acelera: pega o carro bege
    for (let t = 0; t < 4; t += DT) p.avancar(DT, () => ({ ...NADA, frente: t > 0.05 ? 0.35 : 0, volante: -1 }));
    expect(batidas).toEqual(['carro']);
    expect(p.toques).toBe(1);
    expect(p.resultado).toBeNull();
    p.destruir();
  });

  it('dentro da vaga, o freio de mão termina; quem ainda mexe no volante não é interrompido', async () => {
    const p = novaPartida(await jolt());
    const v = p.missao.vaga;
    // põe o carro no meio da vaga por conta própria
    const carro = p.carro.foto();
    p.carro.colocar([v.x0 + 0.98, carro.pos[1], (v.z0 + v.z1) / 2], carro.rot);
    let giro = 0;
    for (let t = 0; t < 6; t += DT) p.avancar(DT, () => ({ ...NADA, tras: 0, volante: (giro = Math.sin(t)) }));
    expect(giro).not.toBe(0);
    expect(p.certo).toBe(true);
    expect(p.resultado).toBeNull();
    for (let t = 0; t < 0.7; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    expect(p.resultado).not.toBeNull();
    p.destruir();
  });
});
