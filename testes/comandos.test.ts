import { describe, expect, it } from 'vitest';
import { lumiar4 } from '../src/carros';
import { conjuntos } from '../src/carros/conjuntos';
import { AJUSTES_PADRAO, limparAjustes } from '../src/jogo/ajustes';
import { Cambio } from '../src/jogo/cambio';
import { Dedo } from '../src/jogo/dedo';
import { ACOES } from '../src/jogo/entrada';
import { VolanteTeclado, volantePorDedo } from '../src/jogo/volante';
import { DT, Ensaio, NADA, jolt, novaPartida, planoInclinado } from './apoio';

const nada = { frente: 0, tras: 0, volante: 0, freioMao: 0 };
const caixa = lumiar4.transmissao;

describe('câmbio manual', () => {
  it('Shift sobe, Ctrl desce; F entra e sai do carro, Q e E são as setas', () => {
    expect([ACOES.ShiftLeft, ACOES.ShiftRight, ACOES.ControlLeft, ACOES.ControlRight]).toEqual(['subir', 'subir', 'descer', 'descer']);
    expect([ACOES.KeyF, ACOES.KeyQ, ACOES.KeyE]).toEqual(['porta', 'setaEsquerda', 'setaDireita']);
  });

  it('sobe e desce em sequência, passando pelo N, sem pular marcha', () => {
    const c = new Cambio('manual', caixa);
    expect(c.marcha).toBe('N');
    const vistas = [1, 1, 1, 1, 1, 1].map(() => (c.trocar(1, 3), c.marcha));
    expect(vistas).toEqual(['1', '2', '3', '4', '5', '5']);
    for (let i = 0; i < 5; i++) c.trocar(-1, 3);
    expect(c.marcha).toBe('N');
  });

  it('a alavanca tem as marchas da ficha: nove numa, uma só no CVT', () => {
    const nove = new Cambio('manual', conjuntos.major.transmissao);
    for (let i = 0; i < 12; i++) nove.trocar(1, 3);
    expect(nove.marcha).toBe('9');
    const cvt = new Cambio('manual', { tipo: 'cvt', marchas: [2.4, 0.4] });
    expect(cvt.posicoes).toEqual(['R', 'N', 'D']);
    cvt.alternarRe(0);
    cvt.alternarRe(0);
    expect(cvt.marcha).toBe('D');
  });

  it('a reduzida multiplica a força e recomeçar a missão desengata', async () => {
    const p = novaPartida(await jolt(), { ...lumiar4, ...conjuntos.tufao });
    // em primeira, com o motor colado nas rodas, a velocidade por giro cai na relação da caixa
    const porGiro = (reduzida: boolean) => {
      p.trocarCambio('manual');
      p.comecar(2);
      p.carro.trem.reduzida = reduzida;
      p.cambio.trocar(1, 0);
      for (let t = 0; t < 3; t += DT) p.avancar(DT, () => ({ ...NADA, frente: 0.5 }));
      return p.carro.velocidade / p.carro.trem.rpm;
    };
    expect(porGiro(false) / porGiro(true)).toBeCloseTo(conjuntos.tufao.transmissao.reduzida, 0);
    p.carro.trem.reduzida = true;
    p.comecar(0);
    expect(p.carro.trem.reduzida).toBe(false);
    p.destruir();
  });

  it('ré só entra quase parado, pela sequência e pela tecla R', () => {
    const c = new Cambio('manual', caixa);
    expect(c.trocar(-1, 2)).toBe(false);
    expect(c.alternarRe(2)).toBe(false);
    expect(c.marcha).toBe('N');
    expect(c.alternarRe(0.2)).toBe(true);
    expect(c.marcha).toBe('R');
    c.alternarRe(0);
    expect(c.marcha).toBe('1');
  });

  it('R também engata a ré no automático', () => {
    const c = new Cambio('automatico', caixa);
    c.passo(nada, 0, DT);
    c.alternarRe(0);
    expect(c.passo({ ...nada, tras: 1 }, 0, DT)).toMatchObject({ marcha: 'R', acelerador: 1 });
    c.alternarRe(0);
    expect(c.marcha).toBe('D');
  });

  it('anda de verdade: sai em primeira melhor que em terceira', async () => {
    const J = await jolt();
    const andar = (marcha: '1' | '3') => {
      const e = new Ensaio(J, planoInclinado(0));
      e.rodar(0.5, { marcha: 'N', freio: 0.3 });
      e.rodar(2.5, { marcha, acelerador: 1, freio: 0 });
      const z = e.carro.foto().pos[2];
      e.fim();
      return z;
    };
    const [primeira, terceira] = [andar('1'), andar('3')];
    expect(primeira).toBeGreaterThan(terceira * 1.8);
  });
});

describe('volante', () => {
  const a = { rapidez: AJUSTES_PADRAO.giroVolante, retorno: AJUSTES_PADRAO.voltaVolante };
  it('fica onde está com o carro parado e desvira andando', () => {
    const v = new VolanteTeclado(11);
    for (let i = 0; i < 240; i++) v.passo(1, 0, a, DT);
    const virado = v.angulo;
    expect(virado).toBeGreaterThan(3);
    for (let i = 0; i < 480; i++) v.passo(0, 0, a, DT);
    expect(v.angulo).toBe(virado);
    for (let i = 0; i < 960; i++) v.passo(0, 2.8, a, DT);
    expect(Math.abs(v.angulo)).toBeLessThan(0.2);
  });

  it('responde rápido e não guarda embalo', () => {
    const v = new VolanteTeclado(11.9);
    for (let i = 0; i < 0.9 / DT; i++) v.passo(1, 0, a, DT);
    expect(v.angulo).toBeCloseTo(11.9, 3);
    const antes = v.angulo;
    v.passo(-1, 0, a, DT);
    expect(v.angulo).toBeLessThan(antes - 0.1);
    for (let i = 0; i < 0.42 / DT; i++) v.passo(-1, 0, a, DT);
    expect(v.angulo).toBeLessThan(0.05);
  });

  it('um toque curto é um acerto fino', () => {
    const v = new VolanteTeclado(11.9);
    for (let i = 0; i < 0.06 / DT; i++) v.passo(1, 0, a, DT);
    expect(v.angulo).toBeGreaterThan(0.2);
    expect(v.angulo).toBeLessThan(0.7);
  });

  it('no trackpad gira com o dedo, para no batente e não volta sozinho', () => {
    expect(volantePorDedo(0, 100, 0.9, 11)).toBeCloseTo((-90 * Math.PI) / 180, 6);
    expect(volantePorDedo(1, -50, 1, 11)).toBeCloseTo(1 + (50 * Math.PI) / 180, 6);
    expect(volantePorDedo(-10.9, 500, 1, 11)).toBe(-11);
    expect(volantePorDedo(2, 0, 1, 11)).toBe(2);
  });
});

describe('pedais no trackpad', () => {
  const zona = AJUSTES_PADRAO.zonaNeutra;
  const andar = (d: Dedo, dx: number, dy: number, vezes: number) => {
    let giro = 0;
    for (let i = 0; i < vezes; i++) giro += d.mover(dx, dy, AJUSTES_PADRAO.sensibilidadePedal);
    return giro;
  };

  it('frente acelera, trás freia, aos poucos, com neutro no meio', () => {
    const d = new Dedo();
    andar(d, 0, -5, 5);
    expect(d.pedais(zona)).toEqual({ frente: 0, tras: 0 });
    andar(d, 0, -5, 15);
    const meio = d.pedais(zona).frente;
    expect(meio).toBeGreaterThan(0.2);
    expect(meio).toBeLessThan(0.5);
    andar(d, 0, -5, 60);
    expect(d.pedais(zona)).toEqual({ frente: 1, tras: 0 });
    andar(d, 0, 5, 100);
    expect(d.pedais(zona)).toEqual({ frente: 0, tras: 1 });
    d.soltar();
    expect(d.pedais(zona)).toEqual({ frente: 0, tras: 0 });
  });

  it('girar o volante torto não mexe no pedal, e a diagonal faz os dois', () => {
    const d = new Dedo();
    expect(andar(d, 8, 1, 60)).toBeCloseTo(480, 0);
    expect(d.pe).toBe(0);
    expect(Math.abs(andar(d, 1, -8, 20))).toBeLessThan(6);
    d.soltar();
    expect(andar(d, 5, -5, 20)).toBeGreaterThan(80);
    expect(d.pe).toBeGreaterThan(0.3);
  });

  it('no automático os pedais não trocam de papel na ré, e a ré é pela tecla R', () => {
    const c = new Cambio('automatico', caixa);
    const pes = { ...nada, pes: true };
    c.passo(pes, 0, DT);
    expect(c.passo({ ...pes, tras: 1 }, 0, DT)).toMatchObject({ acelerador: 0, freio: 1 });
    expect(c.passo({ ...pes, frente: 0.4 }, 0, DT)).toMatchObject({ marcha: 'D', acelerador: 0.4, freio: 0 });
    expect(c.alternarRe(0)).toBe(true);
    for (let i = 0; i < 480; i++) c.passo({ ...pes, tras: 1 }, 0, DT);
    expect(c.passo({ ...pes, frente: 0.3 }, 0, DT)).toMatchObject({ marcha: 'R', acelerador: 0.3, freio: 0 });
    for (let i = 0; i < 480; i++) c.passo({ ...pes, freioMao: 1 }, 0, DT);
    expect(c.marcha).toBe('P');
  });
});

describe('ajustes salvos', () => {
  it('ignora lixo e segura os valores na faixa', () => {
    expect(limparAjustes(null)).toEqual(AJUSTES_PADRAO);
    expect(limparAjustes({ forcaFreio: 'x', marchaLenta: 99, meioPe: NaN, outro: 1 })).toEqual({ ...AJUSTES_PADRAO, marchaLenta: 10 });
  });
});
