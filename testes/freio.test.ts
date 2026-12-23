import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import { ficha as major } from '../src/carros/major/ficha';
import { ficha as sterna } from '../src/carros/sterna/ficha';
import type { Jolt } from '../src/fisica/jolt';
import { Pedais } from '../src/jogo/pedais';
import { DT, Ensaio, jolt, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

interface Parada { metros: number; travadas: number; lado: number; abs: boolean }

/** Embala até `kmh`, pisa fundo como no teclado e mede até quase parar. */
function parar(ficha: FichaCarro, kmh: number, { volante = 0, molhado = false } = {}): Parada {
  const e = new Ensaio(J, planoInclinado(0, 700), [], [0, 0, -500], undefined, ficha);
  e.rodar(0.5, { marcha: 'D' });
  while (e.carro.velocidade < kmh / 3.6) e.rodar(0.05, { acelerador: 1 });
  if (molhado) e.carro.molhadoEm = () => 1;
  const [x, , z] = e.carro.foto().pos;
  const pe = new Pedais();
  let [passos, presas, abs] = [0, 0, false];
  while (e.carro.velocidade > 0.3 && passos < 15 / DT) {
    const { freio } = pe.passo({ acelerador: 0, freio: 1 }, false, false, { tempoFreio: 1, meioPe: 0.5 }, DT, e.carro.velocidade, ficha.assistenteFreio);
    e.rodar(DT, { acelerador: 0, freio, volante });
    passos++;
    abs ||= e.carro.absAgindo;
    if (e.carro.velocidade > 3) presas += e.carro.rodas.some((r) => Math.abs(r.omega) * ficha.raioRoda < 0.5 * e.carro.velocidade) ? 1 : 0;
  }
  const fim = e.carro.foto().pos;
  e.fim();
  return { metros: Math.hypot(fim[0] - x, fim[2] - z), travadas: presas / passos, lado: Math.abs(fim[0] - x), abs };
}

describe('freio', () => {
  // cada carro tem o seu pneu: o esportivo para uns 10% antes
  it.each([['lumiar4', lumiar4, 37, 44], ['major', major, 37, 44], ['sterna', sterna, 33, 38]] as const)('%s para de 100 km/h como na ficha de revista, sem travar roda', (nome, ficha, de, ate) => {
    const p = parar(ficha, 100);
    console.log(`${nome}: 100 a 0 em ${p.metros.toFixed(1)} m`);
    expect(p.metros).toBeGreaterThan(de);
    expect(p.metros).toBeLessThan(ate);
    expect(p.travadas).toBeLessThan(0.02);
    expect(p.abs).toBe(true);
  });

  it('para de 50 km/h em até 13 metros', () => {
    expect(parar(lumiar4, 50).metros).toBeLessThan(13);
  });

  it('carro antigo trava a roda e vai mais longe', () => {
    const [velho, novo] = [parar(hatch91, 100), parar(lumiar4, 100)];
    console.log(`100 a 0: antigo ${velho.metros.toFixed(1)} m, com ABS ${novo.metros.toFixed(1)} m`);
    expect(velho.abs).toBe(false);
    expect(velho.travadas).toBeGreaterThan(0.4);
    expect(velho.metros).toBeGreaterThan(novo.metros + 2);
  });

  it('com ABS dá para desviar pisando fundo; sem ele o carro segue reto', () => {
    const [velho, novo] = [parar(hatch91, 60, { volante: 0.3 }), parar(lumiar4, 60, { volante: 0.3 })];
    console.log(`desvio freando a 60: antigo ${velho.lado.toFixed(2)} m em ${velho.metros.toFixed(1)}, com ABS ${novo.lado.toFixed(2)} m em ${novo.metros.toFixed(1)}`);
    expect(novo.lado).toBeGreaterThan(1.5);
    expect(novo.lado).toBeGreaterThan(velho.lado * 2);
  });

  it('no molhado para mais longe, e o ABS continua sem travar', () => {
    const p = parar(lumiar4, 60, { molhado: true });
    expect(p.travadas).toBeLessThan(0.05);
    expect(p.metros).toBeGreaterThan(parar(lumiar4, 60).metros * 1.3);
  });

  it('o pé é calmo na manobra e ligeiro na rua', () => {
    const curso = (velocidade: number) => {
      const pe = new Pedais();
      let v = 0;
      for (let t = 0; t < 0.24; t += DT) v = pe.passo({ acelerador: 0, freio: 1 }, false, false, { tempoFreio: 1, meioPe: 0.5 }, DT, velocidade).freio;
      return v;
    };
    expect(curso(1)).toBeLessThan(0.4);
    expect(curso(14)).toBe(1);
  });
});
