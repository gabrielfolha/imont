import { beforeAll, describe, expect, it } from 'vitest';
import type { FichaCarro } from '../src/carros';
import { esterco, geometriaDirecao } from '../src/fisica/direcao';
import type { Jolt } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import { catalogo } from '../src/garagem/catalogo';
import { GuiasRe, type NoChao, curvatura } from '../src/jogo/guias-re';
import { anguloEm, naImagem, noDesenho } from '../src/tela/lente-re';
import { Ensaio, jolt, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

const fichas = catalogo.map((c) => c.ficha);

/** Vira o volante parado, dá ré devagar por 3 m e devolve o maior desvio entre as guias e por onde a traseira passou. */
function desvio(ficha: FichaCarro, volante: number): { maior: number; em3m: number } {
  const e = new Ensaio(J, planoInclinado(0), [], [0, 0, 0], undefined, ficha);
  e.rodar(1.2, { marcha: 'P', volante });
  const { rodas, pos, rot } = e.carro.foto();
  const guias = new GuiasRe(ficha);
  guias.virar(rodas[0].esterco, rodas[1].esterco);
  const meia = -ficha.entreEixos / 2;
  /** Um ponto do carro de agora, visto de onde ele estava quando a ré começou. */
  const doComeco = ([x, z]: NoChao): NoChao => {
    const f = e.carro.foto();
    const [a, b] = [rumoDe(f.rot), rumoDe(rot)];
    const [mx, mz] = [f.pos[0] + x * Math.cos(a) + z * Math.sin(a) - pos[0], f.pos[2] - x * Math.sin(a) + z * Math.cos(a) - pos[2]];
    return [mx * Math.cos(b) - mz * Math.sin(b), mx * Math.sin(b) + mz * Math.cos(b)];
  };
  let [andou, maior, em3m] = [0, 0, 0];
  let antes = doComeco([0, meia]);
  for (let t = 0; andou < 3 && t < 30; t += 1 / 60) {
    e.rodar(1 / 60, { marcha: 'R', acelerador: Math.abs(e.carro.velocidade) < 0.8 ? 0.25 : 0 });
    const eixo = doComeco([0, meia]);
    andou += Math.hypot(eixo[0] - antes[0], eixo[1] - antes[1]);
    antes = eixo;
    em3m = Math.max(...([1, -1] as const).map((lado) => {
      const [x, z] = doComeco(guias.ponto(lado, 0));
      const [gx, gz] = guias.ponto(lado, andou);
      return Math.hypot(x - gx, z - gz);
    }));
    maior = Math.max(maior, em3m);
  }
  e.fim();
  expect(andou, 'andou de ré').toBeGreaterThan(2.9);
  return { maior, em3m };
}

describe('guias da câmera de ré', () => {
  it('tira dos ângulos das rodas a mesma curva que o volante mandou', () => {
    for (const f of fichas) {
      const g = geometriaDirecao(f);
      for (const v of [1, 0.4, -0.7]) {
        const { de, dd } = esterco(f, g, v);
        expect(1 / curvatura(f, de, dd)).toBeCloseTo(f.entreEixos / Math.tan(v * g.estercoMaximo), 6);
      }
    }
  });

  it('reta, tem a largura do carro; virada, entorta para o lado do volante e a de fora abre mais', () => {
    const [f] = fichas as [FichaCarro];
    const guias = new GuiasRe(f);
    expect(guias.ponto(1, 3)[0]).toBeCloseTo(f.largura / 2, 6);
    const { de, dd } = esterco(f, geometriaDirecao(f), 1);
    expect(guias.virar(de, dd)).toBe(true);
    expect(guias.virar(de, dd)).toBe(false);
    const [e, d] = [guias.ponto(1, 3), guias.ponto(-1, 3)];
    expect(e[0]).toBeGreaterThan(f.largura / 2 + 0.5);
    expect(d[0]).toBeGreaterThan(-f.largura / 2 + 0.5);
    expect(e[0] - d[0]).toBeGreaterThan(0);
  });

  it.each(fichas.map((f) => [f.id, f] as const))('batem com por onde passa a traseira: %s', (id, f) => {
    const medidos = [0, 1, -1, 0.5].map((v) => ({ v, ...desvio(f, v) }));
    console.log(`${id}: ${medidos.map(({ v, em3m }) => `volante ${v}, ${(em3m * 100).toFixed(1)} cm a 3 m`).join('; ')}`);
    for (const { v, maior } of medidos) expect(maior, `volante ${v}`).toBeLessThan(0.1);
  }, 60_000);
});

describe('lente da câmera de ré', () => {
  it('o meio fica no meio, a esquerda do carro à esquerda, e o desenho cobre até os cantos', () => {
    expect(naImagem([0, 0, 2])[0]).toBeCloseTo(0, 9);
    // a câmera olha para trás: a direita dela é a esquerda do carro
    expect(naImagem([1, 0, 2])[0]).toBeLessThan(0);
    expect(noDesenho(0, 0)).toEqual([0.5, 0.5]);
    const canto = noDesenho(-1, 1);
    expect(canto[0]).toBeCloseTo(1, 9);
    expect(canto[1]).toBeCloseTo(1, 9);
    const y = -0.8;
    const a = -anguloEm(y);
    expect(naImagem([0, -Math.sin(a), Math.cos(a)])[1]).toBeCloseTo(y, 9);
  });
});
