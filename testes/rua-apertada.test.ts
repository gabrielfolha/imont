import { describe, expect, it } from 'vitest';
import { sorteio } from '../src/cenario/ruido';
import type { Forma2 } from '../src/pessoas/mente/plano';
import { montarBairro } from '../src/transito/bairro';
import type { Motorista, Veiculo } from '../src/transito/motorista';
import { type EventoTransito, PASSO_RUA, Transito } from '../src/transito/transito';
import { caixa, encostam } from './apoio-transito';

type Caixa = Forma2 & { tipo: 'caixa' };
const carro = (largura: number, comprimento: number): Veiculo => ({ comprimento, largura, balanco: comprimento * 0.19, entreEixos: comprimento * 0.6, arranca: 1.7, freia: 2.2 });
const FROTA = [carro(1.66, 3.9), carro(1.72, 4.2), carro(1.78, 4.4), carro(1.7, 4.1)];

/** Uma rua reta de mão dupla ao longo de Z, com o meio em x = 0. A `ida` anda para +Z e vai do lado de -X. */
function rua(pista: number, total: number, parados: readonly Caixa[] = [], semente = 1) {
  const rede = montarBairro([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: total }], [{ id: 'r', de: 'a', ate: 'b', pista, calcada: 2 }]);
  const t = new Transito(rede, semente);
  t.parados = (x, z, raio) => parados.filter((f) => Math.hypot(f.x - x, f.z - z) < raio);
  // quem entra, e quando, é o teste que diz
  t.entradas.escondido = () => false;
  const eventos: EventoTransito[] = [];
  t.ouvintes.add((e) => eventos.push(e));
  const entrar = (m: Motorista, via: 'r:ida' | 'r:volta', s = m.veiculo.comprimento, v = 4) => {
    t.entradas.fora.delete(m);
    m.largar(via, s, v);
  };
  return { t, eventos, entrar };
}

const parado = (lado: 1 | -1, z: number, pista: number, longe: number, torto = 0): Caixa => ({ tipo: 'caixa', x: lado * (pista / 2 - longe - 0.86), z, rumo: (lado > 0 ? Math.PI : 0) + torto, hx: 0.86, hz: 2.1 });

/** Carro parado dos dois lados, de dois em dois ou de três em três, com um vão entre um punhado e outro, a cada 25 metros ou pouco mais. */
function doisLados(total: number, pista: number, semente: number): Caixa[] {
  const r = sorteio(semente);
  return ([1, -1] as const).flatMap((lado) => {
    const saida: Caixa[] = [];
    for (let z = lado > 0 ? 17 : 21; z < total - 17; z += 19 + r() * 2) for (let n = 2 + Math.floor(r() * 2); n > 0 && z < total - 17; n--, z += 4.7 + r() * 0.9) saida.push(parado(lado, z, pista, 0.08 + r() * 0.17, (r() - 0.5) * 0.04));
    return saida;
  });
}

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
    const [total, pista] = [170, 6];
    const parados = doisLados(total, pista, semente);
    const { t, eventos, entrar } = rua(pista, total, parados, semente);
    const r = sorteio(semente * 31);
    const todos = Array.from({ length: 12 }, (_, i) => ({ m: t.por(FROTA[i % 4]!), via: (i % 2 ? 'r:ida' : 'r:volta') as 'r:ida' | 'r:volta', volta: i * 4 + r() * 6, feitas: 0 }));
    const fiscal = new Fiscal(t, parados);
    const passaram = { 'r:ida': 0, 'r:volta': 0 };
    for (let k = 0; k < 300 / PASSO_RUA; k++) {
      for (const q of todos) {
        if (t.naRua(q.m)) continue;
        if (q.feitas) {
          passaram[q.via] += 1;
          q.volta = t.tempo + 20 + r() * 20;
          q.feitas = 0;
        }
        const livre = !t.motoristas.some((o) => t.naRua(o) && o.rota[0]!.via.id === q.via && o.s - o.veiculo.comprimento < 14);
        if (t.tempo > q.volta && livre) {
          entrar(q.m, q.via);
          q.feitas = 1;
        }
      }
      t.avancar(PASSO_RUA + 1e-9);
      fiscal.olhar();
    }
    console.log(`passaram ${passaram['r:ida']} e ${passaram['r:volta']}, ${fiscal.desvios} desvios, o mais parado ${fiscal.pior.toFixed(0)} s, ${eventos.filter((e) => e.tipo === 'obrigado').length} agradeceram`);
    expect(fiscal.problemas.slice(0, 12)).toEqual([]);
    expect(Math.min(...Object.values(passaram))).toBeGreaterThan(8);
    expect(fiscal.desvios).toBeGreaterThan(20);
  }, 120_000);
});
