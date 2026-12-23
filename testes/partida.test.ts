import { describe, expect, it } from 'vitest';
import { rumoDe } from '../src/fisica/matematica';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { Partida, type ComandoCompleto } from '../src/jogo/partida';
import { DT, jolt } from './apoio';
import { Piloto, baliza } from './piloto';

const NADA: ComandoCompleto = { frente: 0, tras: 0, volante: 0, freioMao: 0, analogico: true, meioPe: false };

/** Põe o piloto automático para dirigir a partida inteira, com placar e tudo. */
function jogar(p: Partida, limite: number): void {
  const piloto = new Piloto((x) => baliza(x, p.carro.geometria.raioMinimo), DT);
  while (!p.resultado && p.tempo < limite) {
    p.avancar(DT, () => {
      const f = p.carro.foto();
      return { ...NADA, ...piloto.comando({ x: f.pos[0], z: f.pos[2], rumo: rumoDe(f.rot), velocidade: p.carro.velocidade }) };
    });
  }
}

describe('partida', () => {
  it('a baliza começa, é avaliada e termina', async () => {
    const p = new Partida(await jolt(), { ...AJUSTES_PADRAO }, 'automatico');
    jogar(p, 90);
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
    const p = new Partida(await jolt(), { ...AJUSTES_PADRAO }, 'automatico');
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
    const p = new Partida(await jolt(), { ...AJUSTES_PADRAO }, 'automatico');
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
