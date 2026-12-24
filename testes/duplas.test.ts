import { describe, expect, it } from 'vitest';
import { PASSO_RUA } from '../src/transito/transito';
import { cidadeViva } from './apoio-vida';

describe('quem anda acompanhado', () => {
  it('no centro há duplas de conversa, lado a lado, na mesma velocidade, e ninguém é largado no meio da rua', () => {
    const c = cidadeViva({ x: 5.5, z: 11, semente: 4 });
    const { multidao, missoes } = c;
    const juntos: number[] = [];
    let [com, sem] = [0, 0];
    for (let k = 0; k < 150 / PASSO_RUA; k++) {
      c.passo();
      if (k % 15) continue;
      const naRua = multidao.pessoas.filter((p) => p.guia !== 'fora' && p.guia !== 'carro');
      const duplas = naRua.filter((p) => p.par);
      expect(duplas.length * 2).toBeLessThanOrEqual(naRua.length * 0.4 + 2);
      for (const p of duplas) {
        expect(p.par!.par).toBeNull();
        if (p.par!.trajeto) juntos.push(Math.hypot(p.x - p.par!.x, p.z - p.par!.z));
      }
      if (duplas.length) com++;
      else sem++;
    }
    console.log('duplas', com, sem, missoes.contas, 'distância', juntos.reduce((a, x) => a + x, 0) / juntos.length);
    expect(com).toBeGreaterThan(sem);
    expect(missoes.contas.prosas).toBeGreaterThan(4);
    juntos.sort((a, b) => a - b);
    expect(juntos[Math.floor(juntos.length / 2)]).toBeLessThan(1.05);
    expect(juntos[Math.floor(juntos.length * 0.05)]).toBeGreaterThan(0.45);
  }, 60_000);
});
