import { describe, expect, it } from 'vitest';
import { FilaDaRua } from '../src/jogo/turno/fila-da-rua';
import { noDesenho } from '../src/jogo/turno/sitio';
import { PORTOES } from '../src/lugares/restaurante/medidas';
import type { Pose } from '../src/mapa/vaga';

const DT = 1 / 30;
const sitio = noDesenho();
const PISTA = -sitio.frente.guia - 1.6;

/** Uma fila de carros na avenida: anda enquanto não há risco nem para-choque na frente, e o sinal abre aos `abre` segundos. */
function avenida(carros: number, abre: number) {
  const fila = new FilaDaRua(sitio);
  const naRua: Pose[] = Array.from({ length: carros }, (_, i) => ({ x: 6 - i * 6.6, z: PISTA, rumo: Math.PI / 2 }));
  let t = 0;
  return {
    fila, naRua,
    passar(segundos: number, saindo: boolean): void {
      for (let s = 0; s < segundos; s += DT, t += DT) {
        naRua.forEach((c, i) => {
          const daFrente = i ? naRua[i - 1]!.x - 4.6 : Infinity;
          const sinal = t < abre && c.x < 6.5 ? 6 : Infinity;
          const risco = fila.risco && c.x < fila.risco.x ? fila.risco.x - 2.4 - 1.6 : Infinity;
          c.x = Math.max(c.x, Math.min(c.x + 5 * DT, daFrente - 2, sinal, risco));
        });
        fila.passo(DT, { naRua }, saindo);
      }
    },
  };
}

describe('a fila da avenida na frente do portão de saída', () => {
  it('sem trânsito não há o que segurar', () => {
    const fila = new FilaDaRua(sitio);
    fila.passo(DT, {}, true);
    expect([fila.risco, fila.fechada]).toEqual([null, false]);
  });

  it('com a fila parada em cima da guia rebaixada, ela anda, ninguém mais entra e o portão abre', () => {
    const { fila, naRua, passar } = avenida(9, 12);
    passar(2, false);
    expect(fila.risco).toBeNull();
    passar(1, true);
    expect(fila.fechada).toBe(true);
    // o risco cai no vão entre dois carros, antes do portão, e não em cima de nenhum
    const { x } = fila.risco!;
    expect(x).toBeLessThan(PORTOES.saida.x0);
    expect(naRua.every((c) => Math.abs(c.x - x) > 2.6)).toBe(true);
    passar(20, true);
    expect(fila.fechada).toBe(false);
    expect(naRua.some((c) => c.x > PORTOES.saida.x0 - 3 && c.x < PORTOES.saida.x1 + 3)).toBe(false);
    expect(naRua.some((c) => c.x < x)).toBe(true);
    // ele passou: a fila volta a andar
    passar(6, false);
    expect(fila.risco).toBeNull();
    expect(naRua.some((c) => c.x > x && c.x < PORTOES.saida.x1 + 8)).toBe(true);
  });
});
