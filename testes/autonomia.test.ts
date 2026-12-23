import { describe, expect, it } from 'vitest';
import type { FichaCarro } from '../src/carros';
import { RESERVA, capacidadeDe } from '../src/fisica/tanque';
import { catalogo } from '../src/garagem/catalogo';
import { DT, Ensaio, jolt } from './apoio';

/** Um minuto de cidade no passo de quem atravessa ela de casa ao trabalho (uns 30 km/h de média): três quadras, duas esquinas e um sinal. */
const PERCURSO: readonly (readonly [ate: number, kmh: number])[] = [[14, 44], [17, 22], [32, 44], [35, 22], [48, 44], [54, 0], [62, 0]];
/** Metade no plano, um quarto subindo e um quarto descendo. */
const RUAS = [[0, 0.5], [0.06, 0.25], [-0.06, 0.25]] as const;

/** Litros por minuto de quem dirige normal. */
async function sede(ficha: FichaCarro): Promise<number> {
  let litros = 0;
  for (const [rampa, parte] of RUAS) {
    const e = Ensaio.naLadeira(await jolt(), rampa, ficha, 900);
    e.carro.tanque = capacidadeDe(ficha);
    e.rodar(62, { marcha: 'D', freioMao: 0 }, () => {
      const alvo = PERCURSO.find(([ate]) => e.tempo <= ate + DT)?.[1] ?? 0;
      const falta = alvo / 3.6 - e.carro.velocidade;
      const { pedais } = e.carro;
      pedais.acelerador = alvo === 0 ? 0 : Math.min(0.85, Math.max(0, 0.14 + falta * 0.45));
      pedais.freio = alvo === 0 ? Math.min(0.6, 0.25 + e.carro.velocidade * 0.03) : Math.min(0.5, Math.max(0, -falta * 0.12 - 0.05));
    });
    litros += parte * (capacidadeDe(ficha) - e.carro.tanque);
    e.fim();
  }
  return (litros * 60) / 62;
}

describe('quanto dura o tanque', () => {
  // com IMONT_MEDIR mede todos e escreve a tabela
  const medidos = process.env.IMONT_MEDIR ? catalogo : catalogo.filter((c) => ['quadradinho', 'lumiar4', 'tufao'].includes(c.id));
  for (const { ficha } of medidos) {
    it(`${ficha.id}: de 60 a 80 minutos dirigindo normal, uns três dias de jogo, com uns 8 de reserva`, async () => {
      const minutos = capacidadeDe(ficha) / (await sede(ficha));
      if (process.env.IMONT_MEDIR) console.log(ficha.id.padEnd(12), `${capacidadeDe(ficha)} L`, `${minutos.toFixed(1)} min cheio`, `${(minutos * RESERVA).toFixed(1)} min de reserva`);
      expect(minutos).toBeGreaterThanOrEqual(60);
      expect(minutos).toBeLessThanOrEqual(80);
      expect(minutos * RESERVA).toBeGreaterThan(7);
      expect(minutos * RESERVA).toBeLessThan(10);
    }, 30_000);
  }
});
