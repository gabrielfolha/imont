import { expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { ChaoDosPneus } from '../src/fisica/chao-pneu';
import { CAMADA } from '../src/fisica/jolt';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { SEM_GIRO } from '../src/mapa/objetos';
import { Passeio } from '../src/real/passeio';
import { NADA, jolt, planoInclinado } from './apoio';

it('na cidade, bater num carro parado na guia empurra ele, e o motor de quem dirige continua ligado', async () => {
  const p = new Passeio(await jolt(), lumiar4, { ...AJUSTES_PADRAO }, 'automatico');
  const chao = planoInclinado(0, 200);
  p.mundo.chao = new ChaoDosPneus(chao);
  p.mundo.porMalha(new Float32Array(chao[0]!.posicoes), new Uint32Array(chao[0]!.indices), [0, 0, 0], CAMADA.chao, 0.6);
  expect(p.colocar(0, 0, 0)).toBe(true);
  p.estacionados.por('quadra', [{ id: 12_345, pos: [0, 0, 26], rot: SEM_GIRO, ficha: hatch91, cor: '#e9e8e4' }, { id: 12_346, pos: [0, 0, 150], rot: SEM_GIRO, ficha: hatch91, cor: '#e9e8e4' }]);
  let forte = 0;
  const andar = (segundos: number, frente: number) => {
    for (let t = 0; t < segundos; t += 1 / 60) {
      p.estacionados.seguir(p.dele.objeto.pos[0], p.dele.objeto.pos[2]);
      p.avancar(1 / 60, () => ({ ...NADA, frente }));
      for (const i of p.mundo.impactos) forte = Math.max(forte, i.velocidade);
    }
  };
  andar(1.5, 0);
  expect([p.estacionados.fisicos, p.estacionados.de(12_346) === null]).toEqual([1, true]);
  const alvo = p.estacionados.de(12_345)!;
  expect(alvo.carro.dormindo).toBe(true);
  andar(9, 0.6);
  console.log(`bateu a ${(forte * 3.6).toFixed(0)} km/h: o parado andou ${p.andou(alvo).toFixed(2)} m`);
  expect(p.andou(alvo)).toBeGreaterThan(0.5);
  expect(alvo.batidas.length).toBeGreaterThan(0);
  expect(p.dirigindo && p.carro.trem.rpm > 600).toBe(true);
  p.destruir();
});
