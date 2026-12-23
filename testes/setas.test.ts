import { describe, expect, it } from 'vitest';
import { Setas } from '../src/jogo/setas';
import { DT, NADA, dirigir, jolt, novaPartida } from './apoio';

const rodar = (s: Setas, segundos: number, volante = 0) => {
  for (let t = 0; t < segundos; t += DT) s.passo(volante, DT);
};

describe('setas', () => {
  it('pisca com o relé batendo e desliga na mesma tecla', () => {
    const s = new Setas();
    const batidas: boolean[] = [];
    s.aoBater = (a) => batidas.push(a);
    s.alternar('direita');
    expect(s.luz('direita')).toBe(true);
    expect(s.luz('esquerda')).toBe(false);
    rodar(s, 2.1);
    expect(batidas).toEqual([true, false, true, false, true, false, true]);
    s.alternar('direita');
    expect(s.acesa).toBe(false);
    rodar(s, 1);
    expect(batidas.length).toBe(8);
  });

  it('desliga sozinha quando o volante volta, mas não antes de virar', () => {
    const s = new Setas();
    s.alternar('direita');
    rodar(s, 0.5, 0);
    rodar(s, 0.2, 0.4);
    expect(s.lado).toBe('direita');
    rodar(s, 0.2, -3);
    expect(s.lado).toBe('direita');
    rodar(s, 0.1, 0);
    expect(s.lado).toBeNull();
  });

  it('o pisca-alerta acende os dois lados e não desliga com o volante', () => {
    const s = new Setas();
    s.alternarAlerta();
    rodar(s, 0.1, -3);
    rodar(s, 0.1, 0);
    expect(s.luz('direita') && s.luz('esquerda')).toBe(true);
  });

  it('esquecer a seta tira ponto e não tira estrela', async () => {
    const p = novaPartida(await jolt());
    dirigir(p, 0);
    const esquecida = p.resultado!;
    dirigir(p, 0, 120, () => {
      if (!p.setas.lado && p.sinalizou === false && !p.resultado) p.setas.alternar('direita');
    });
    const usada = p.resultado!;
    expect([esquecida.seta, usada.seta]).toEqual([false, true]);
    expect(usada.nota - esquecida.nota).toBe(5);
    expect(usada.estrelas).toBe(esquecida.estrelas);
    p.comecar(0);
    expect([p.setas.lado, p.sinalizou]).toEqual([null, false]);
    // seta para o lado errado não vale
    p.setas.alternar('esquerda');
    for (let t = 0; t < 2; t += DT) p.avancar(DT, () => NADA);
    expect(p.sinalizou).toBe(false);
    p.destruir();
  });
});
