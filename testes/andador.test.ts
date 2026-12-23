import { describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { Andador } from './andador';
import type { Vivo } from './motorista';

/* Quem anda no lugar da pessoa nas provas do dia: contorna o que está parado, seja carro da guia ou da fila do trânsito. */

const PASSO = 1 / 60;
/** Uma picape parada na fila, atravessada na reta de quem anda. */
const picape = (x: number, z: number): Vivo[] => [-1.8, 0, 1.8].map((k) => ({ x, z: z + k, vx: 0, vz: 0, raio: 1.05, rumo: 0 }));

/** Anda até o ponto num pátio aberto, sem atravessar ninguém. Devolve os segundos que levou e quanto faltou. */
function andar(alvo: { x: number; z: number }, vivos: Vivo[]): { levou: number; falta: number } {
  const aqui = { x: 0, z: 0, rapidez: 0 };
  const a = new Andador({ aqui, parados: () => [], vivos: () => vivos, pisavel: () => true, altura: () => 0, ficha: hatch91 }, alvo);
  for (let t = 0; t < 90; t += PASSO) {
    if (a.falta < 0.6) return { levou: t, falta: a.falta };
    const { frente, lado } = a.comando(PASSO);
    const [s, c] = [Math.sin(a.rumo), Math.cos(a.rumo)];
    const [dx, dz] = [(s * frente - c * lado) * 1.5 * PASSO, (c * frente + s * lado) * 1.5 * PASSO];
    const livre = vivos.every((v) => Math.hypot(aqui.x + dx - v.x, aqui.z + dz - v.z) > v.raio + 0.25);
    if (livre) [aqui.x, aqui.z] = [aqui.x + dx, aqui.z + dz];
    aqui.rapidez = livre ? Math.hypot(dx, dz) / PASSO : 0;
  }
  return { levou: Infinity, falta: a.falta };
}

describe('quem anda pela rua nas provas', () => {
  it('dá a volta na picape parada na fila, que não é carro da guia', () => {
    expect(andar({ x: 0, z: 20 }, picape(0, 7)).levou).toBeLessThan(20);
  });

  it('com a fila em cima de onde vai, chega até onde dá e espera ali', () => {
    const { levou, falta } = andar({ x: 0.4, z: 20 }, picape(0, 20));
    expect(levou).toBe(Infinity);
    expect(falta).toBeLessThan(3.5);
  });
});
