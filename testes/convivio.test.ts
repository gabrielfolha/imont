import { describe, expect, it } from 'vitest';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Multidao } from '../src/pessoas/mente/multidao';
import type { Pessoa, TipoEvento } from '../src/pessoas/mente/pessoa';
import { Estorvos } from '../src/pessoas/mente/plano';
import { areaDaFaixa } from '../src/pessoas/mente/transito-perto';
import { bairroDeTeste } from '../src/transito/bairro-teste';
import { Convivio } from '../src/transito/convivio';
import { PASSO_RUA, Transito } from '../src/transito/transito';

/** Gente e carros no mesmo bairro. */
function viver(pessoas: number, carros: number, minutos: number, semente: number) {
  const b = bairroDeTeste();
  const t = new Transito(b, semente);
  for (let i = 0; i < carros; i++) t.por();
  t.espalhar();
  const m = new Multidao(b.aPe, new Estorvos([]), semente);
  for (let i = 0; i < pessoas; i++) {
    const p = b.aPe.passeios[(i * 7) % b.aPe.passeios.length]!.pontos;
    const q = p[Math.floor(p.length / 2)]!;
    m.por(sortearAparencia(i), q[0], q[2], i);
  }
  const c = new Convivio(t, m, b.aPe.travessias);
  const s = { atropelados: [] as string[], sustos: 0, atravessou: 0, noVermelho: 0, empacou: 0, carroParado: 0, metros: 0 };
  m.ouvintes.add(({ tipo, quem, carro }) => {
    const contar: Partial<Record<TipoEvento, () => void>> = {
      atropelado: () => s.atropelados.push(`${t.tempo.toFixed(1)}s ${quem.id} em ${quem.x.toFixed(1)},${quem.z.toFixed(1)} v ${Math.hypot(carro?.vx ?? 0, carro?.vz ?? 0).toFixed(1)}`),
      susto: () => s.sustos++,
    };
    contar[tipo]?.();
  });
  const antes = new Map<Pessoa, string | null>();
  const parado = new Map<number, number>();
  for (let k = 0; k < (minutos * 60) / PASSO_RUA; k++) {
    c.avancar(PASSO_RUA, [], null);
    for (const p of m.pessoas) {
      const aqui = p.trajeto?.trecho(p.s);
      const f = aqui?.travessia && p.s > aqui.s0 + 1 ? aqui.travessia.id : null;
      if (f && antes.get(p) !== f) {
        s.atravessou++;
        if (m.farolDePe(f)?.cor === 'vermelho') s.noVermelho++;
      }
      antes.set(p, f);
      s.empacou = Math.max(s.empacou, p.empacada);
      if (p.caida) p.levantar(m, 'atropelada');
    }
    for (const q of t.motoristas) {
      parado.set(q.id, t.naRua(q) && q.v < 0.2 ? (parado.get(q.id) ?? 0) + PASSO_RUA : 0);
      s.carroParado = Math.max(s.carroParado, parado.get(q.id)!);
      s.metros += q.v * PASSO_RUA;
    }
  }
  return s;
}

describe('gente e carros na mesma rua', () => {
  it('seis minutos: todo mundo atravessa, quase sempre no verde, e ninguém é atropelado por quem dirige direito', () => {
    for (const semente of [1, 2]) {
      const s = viver(25, 12, 6, semente);
      expect(s.atropelados, `semente ${semente}`).toEqual([]);
      expect(s.atravessou).toBeGreaterThan(35);
      expect(s.noVermelho).toBeLessThan(s.atravessou * 0.15);
      expect(s.empacou).toBeLessThan(12);
      expect(s.carroParado).toBeLessThan(120);
      expect((s.metros / 360 / 12) * 3.6).toBeGreaterThan(8);
    }
  }, 60_000);
});

describe('faixa sem farol com gente que não acaba', () => {
  /** Alguém parado em cima da faixa enquanto `tem(t)`; devolve em que segundos o boneco manda quem chega esperar. */
  function vez(tem: (t: number) => boolean, ate: number): number[] {
    const b = bairroDeTeste();
    const t = new Transito(b, 1);
    const faixa = b.aPe.travessias.find((f) => ![...t.rede.farois.values()].some((q) => q.fases.some((w) => w.pes.includes(f.id))))!;
    const { x, z } = areaDaFaixa(faixa, 0);
    const gente = { pessoas: [] as unknown[], avancar: () => undefined, farolDePe: (_: string): { cor: string } | null => null };
    const c = new Convivio(t, gente as unknown as Multidao, b.aPe.travessias);
    const fechado: number[] = [];
    for (let s = 0; s < ate; s += 0.1) {
      gente.pessoas = tem(s) ? [{ x, z, vx: 0, vz: 0, guia: 'mente', trajeto: null, caida: false, manca: 0, naPista: false }] : [];
      c.avancar(0.1, [], null);
      if (gente.farolDePe(faixa.id)?.cor === 'vermelho') fechado.push(s);
    }
    return fechado;
  }

  it('um respiro de um segundo não zera a conta: os carros ganham a vez', () => {
    const fechado = vez((t) => t < 13 && Math.floor(t) % 6 !== 5, 30);
    expect(fechado[0]).toBeGreaterThan(11.5);
    expect(fechado[0]).toBeLessThan(13);
  });

  it('a vez dos carros não se gasta com quem ainda está no meio, mas também não espera por ele para sempre', () => {
    const devagar = vez((t) => t < 20, 40);
    expect(devagar.at(-1)! - 20).toBeGreaterThan(6);
    // com alguém parado ali o tempo todo, ela acaba e quem chega volta a passar
    const parada = vez(() => true, 60);
    const abriu = parada.findIndex((t, i) => i > 0 && t - parada[i - 1]! > 1);
    expect(abriu).toBeGreaterThan(0);
    expect(parada[abriu - 1]).toBeLessThan(36);
  });
});
