import { describe, expect, it } from 'vitest';
import type { Motorista } from '../src/transito/motorista';
import { PASSO_RUA, type Transito } from '../src/transito/transito';
import { type Caixa, ruaCheia } from './apoio-apertada';
import { caixa, encostam } from './apoio-transito';

/** Confere, passo a passo, que ninguém encosta em ninguém, que ninguém mofa parado e que quem muda de lado deu seta. */
class Fiscal {
  readonly problemas: string[] = [];
  desvios = 0;
  pior = 0;
  private readonly quem = new Map<Motorista, { parado: number; antes: { t: number; lado: number }[]; vai: number; aceso: Record<1 | -1, number> }>();

  constructor(private readonly t: Transito, private readonly parados: readonly Caixa[], private readonly limite = 25) {}

  olhar(): void {
    const { t, parados } = this;
    const naRua = t.motoristas.filter((m) => t.naRua(m)).map((m) => ({ m, f: caixa(m) }));
    naRua.forEach(({ m, f }, i) => {
      const onde = `${m.id} em ${f.x.toFixed(1)},${f.z.toFixed(1)} aos ${t.tempo.toFixed(0)} s`;
      for (const o of naRua.slice(i + 1)) if (encostam(f, o.f)) this.problemas.push(`encostou em ${o.m.id}: ${onde}`);
      for (const p of parados) if (encostam(f, p)) this.problemas.push(`raspou num parado: ${onde}`);
      const q = this.quem.get(m) ?? this.quem.set(m, { parado: 0, antes: [], vai: 0, aceso: { 1: -9, [-1]: -9 } }).get(m)!;
      q.parado = m.v < 0.05 ? q.parado + PASSO_RUA : 0;
      this.pior = Math.max(this.pior, q.parado);
      if (q.parado > this.limite && q.parado - PASSO_RUA <= this.limite) this.problemas.push(`parado: ${onde}`);
      if (m.seta) q.aceso[m.seta] = t.tempo;
      if (m.manobra) q.antes = [];
      // um desvio: mais de meio metro para um lado em três segundos
      q.antes.push({ t: t.tempo, lado: m.lado });
      while (q.antes[0]!.t < t.tempo - 3) q.antes.shift();
      const andou = m.lado - q.antes[0]!.lado;
      if (Math.abs(andou) < 0.15) q.vai = 0;
      if (Math.abs(andou) < 0.5 || Math.sign(andou) === q.vai) return;
      q.vai = Math.sign(andou);
      this.desvios++;
      if (t.tempo - q.aceso[q.vai as 1 | -1] > 1.5) this.problemas.push(`desviou sem seta: ${onde}`);
    });
    for (const m of t.motoristas) if (!t.naRua(m)) this.quem.delete(m);
  }
}

describe('rua de 6 m com carro parado dos dois lados', () => {
  it.each([1, 2, 3])('seis carros de cada lado, por cinco minutos: ninguém encosta, ninguém mofa, todo desvio tem seta (%i)', (semente) => {
    const { t, eventos, parados, passaram, passo } = ruaCheia(semente);
    const fiscal = new Fiscal(t, parados);
    for (let k = 0; k < 300 / PASSO_RUA; k++) {
      passo();
      fiscal.olhar();
    }
    console.log(`passaram ${passaram['r:ida']} e ${passaram['r:volta']}, ${fiscal.desvios} desvios, o mais parado ${fiscal.pior.toFixed(0)} s, ${eventos.filter((e) => e.tipo === 'obrigado').length} agradeceram`);
    expect(fiscal.problemas.slice(0, 12)).toEqual([]);
    expect(Math.min(...Object.values(passaram))).toBeGreaterThan(8);
    expect(fiscal.desvios).toBeGreaterThan(20);
  }, 120_000);
});

describe('rua ainda mais apertada, com fila dos dois lados', () => {
  // sorteios em que, antes de esperarem no vão de um lado só, alguém ficava 37 e 47 s parado
  it.each([8, 15])('cinco minutos: ninguém encosta, e ninguém espera mais de meio minuto (%i)', (semente) => {
    const { t, parados, passo } = ruaCheia(semente);
    const fiscal = new Fiscal(t, parados, 32);
    for (let k = 0; k < 300 / PASSO_RUA; k++) {
      passo();
      fiscal.olhar();
    }
    expect(fiscal.problemas).toEqual([]);
  }, 120_000);
});
