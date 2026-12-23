import { describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { escola } from '../src/jogo/palco';
import { RUA } from '../src/mapa/rua';
import { PASSO_GENTE } from '../src/pessoas/mente/multidao';
import { distancia, formaDoCarro, vistoDeCima } from '../src/pessoas/mente/plano';
import { Caminhos } from '../src/pessoas/mente/rede';
import { type CarroVisto, areaDaFaixa, emCima } from '../src/pessoas/mente/transito-perto';
import { REDE_DA_RUA, povoarRua } from '../src/pessoas/rua';

const { mapa, soltos } = escola(hatch91);
const objetos = [...soltos, ...mapa.fixos];
const formas = objetos.filter((o) => o.nome !== 'laje').map(vistoDeCima);
const faixa = REDE_DA_RUA.travessias[0]!;
const area = areaDaFaixa(faixa, 0);

const carro = (x: number, z: number, rumo: number, v: number): CarroVisto => ({ forma: formaDoCarro(hatch91, x, z, rumo), vx: Math.sin(rumo) * v, vz: Math.cos(rumo) * v });

describe('caminhos a pé', () => {
  const c = new Caminhos(REDE_DA_RUA);
  it('atravessa só pela faixa', () => {
    const t = c.ir({ passeio: 'direita-1', metros: 10 }, { passeio: 'esquerda-1', metros: 50 })!;
    expect(t.trechos.map((q) => q.travessia?.id ?? null)).toEqual([null, 'faixa', null]);
    expect(t.total).toBeGreaterThan(80);
    const meio = t.em(t.trechos[1]!.s0 + t.trechos[1]!.s1 - t.trechos[1]!.s0 - 4);
    expect(Math.abs(meio.dx)).toBeCloseTo(1, 3);
  });
  it('na mesma calçada vai reto, nos dois sentidos', () => {
    const t = c.ir({ passeio: 'direita-2', metros: 40 }, { passeio: 'direita-1', metros: 30 })!;
    expect(t.trechos).toHaveLength(2);
    expect(t.em(1).dz).toBeCloseTo(-1, 5);
    expect(t.andado(t.em(12).x, t.em(12).z, 11)).toBeCloseTo(12, 5);
  });
});

/** Anda `segundos` com o carro do jogador dado por `onde` e confere cada passo. */
function simular(segundos: number, onde: (t: number) => CarroVisto[], semente = 11) {
  const m = povoarRua(objetos, semente);
  const r = { parado: 0, dentro: 0, naPista: 0, passeou: m.pessoas.map(() => 0), atravessou: 0, emCimaDoCarro: 0, eventos: new Map<string, number>(), pior: Infinity, rapido: 0 };
  const quieto = m.pessoas.map(() => 0);
  for (let t = 0; t < segundos; t += PASSO_GENTE) {
    const antes = m.pessoas.map((p) => [p.x, p.z] as const);
    m.avancar(PASSO_GENTE + 1e-9, onde(t));
    m.pessoas.forEach((p, i) => {
      const [x, z] = antes[i]!;
      const andou = Math.hypot(p.x - x, p.z - z);
      r.passeou[i]! += andou;
      r.rapido = Math.max(r.rapido, andou / PASSO_GENTE);
      const folga = Math.min(...formas.map((f) => distancia(f, p.x, p.z).d));
      r.pior = Math.min(r.pior, folga);
      if (folga < 0.15 || Math.abs(p.x) > RUA.linhaMuro) r.dentro++;
      if (Math.abs(p.x) < RUA.meiaLargura - 0.6 && distancia(area, p.x, p.z).d > 0.6) r.naPista++;
      if (Math.abs(p.x) < 0.4 && Math.abs(x) >= 0.4) r.atravessou++;
      quieto[i] = p.trajeto && !p.parada && !p.esperando && andou < 0.004 ? quieto[i]! + PASSO_GENTE : 0;
      r.parado = Math.max(r.parado, quieto[i]!);
      for (const c of m.carros) if (distancia(c.forma, p.x, p.z).d < 0.1) r.emCimaDoCarro++;
    });
    for (const e of m.eventos.splice(0)) r.eventos.set(e.tipo, (r.eventos.get(e.tipo) ?? 0) + 1);
  }
  return r;
}

describe('gente na rua', () => {
  it('dez minutos: ninguém atravessa parede, empaca ou sai da calçada fora da faixa', () => {
    for (const semente of [11, 5]) {
      const r = simular(600, () => [carro(-1.35, 3.2, 0, 0)], semente);
      expect(r.dentro).toBe(0);
      expect(r.naPista).toBe(0);
      expect(r.parado).toBeLessThan(10);
      expect(r.atravessou).toBeGreaterThan(2);
      expect(Math.min(...r.passeou)).toBeGreaterThan(120);
      expect(r.rapido).toBeLessThan(2.2);
    }
  }, 20_000);

  it('com carro passando sem parar, ninguém é pego na faixa', () => {
    // vai e volta a 30 km/h, pela mão certa
    const v = 8.3;
    const r = simular(600, (t) => {
      const u = (t * v) % 240;
      return u < 120 ? [carro(-2.2, -40 + u, 0, v)] : [carro(2.2, 80 - (u - 120), Math.PI, v)];
    });
    expect(r.dentro).toBe(0);
    expect(r.emCimaDoCarro).toBe(0);
    expect(r.atravessou).toBeGreaterThan(1);
    expect(r.eventos.get('encostou') ?? 0).toBe(0);
  });

  it('espera o carro que vem, atravessa quando ele para e agradece', () => {
    const m = povoarRua(objetos);
    const p = m.pessoas[4]!;
    m.pessoas.splice(0, m.pessoas.length, p);
    p.x = -6.1;
    p.z = 27.5;
    p.seguir(m.caminhos.ir(m.caminhos.achar(p.x, p.z), { passeio: 'esquerda-1', metros: 60 })!);
    let z = 27.5 - 26;
    let v = 9;
    let atravessouCom = Infinity;
    for (let t = 0; t < 25; t += PASSO_GENTE) {
      const falta = 25 - z;
      v = Math.max(0, Math.min(v, Math.sqrt(Math.max(0, falta) * 5)));
      z += v * PASSO_GENTE;
      const c = carro(-2.2, z, 0, v < 0.05 ? 0 : v);
      m.avancar(PASSO_GENTE + 1e-9, [c]);
      if (p.x > -4.2 && atravessouCom === Infinity) atravessouCom = v;
      expect(emCima(c, area)).toBe(false);
    }
    expect(atravessouCom).toBeLessThan(2.3);
    expect(p.x).toBeGreaterThan(4);
    expect(m.eventos.map((e) => e.tipo)).toContain('agradeceu');
  });

  it('pula para fora quando o carro invade a calçada e depois reclama', () => {
    const m = povoarRua(objetos);
    const p = m.pessoas[4]!;
    m.pessoas.splice(0, m.pessoas.length, p);
    [p.x, p.z] = [-6.1, 20];
    p.ficar(60);
    // o atento: os que demoram a reagir estão no teste do atropelamento
    p.reflexo = 0;
    let z = 14.5;
    for (let t = 0; t < 8; t += PASSO_GENTE) {
      const v = z < 24 ? 5 : 0;
      z += v * PASSO_GENTE;
      const c = carro(-5.7, z, 0, v);
      m.avancar(PASSO_GENTE + 1e-9, [c]);
      expect(distancia(c.forma, p.x, p.z).d).toBeGreaterThan(-0.02);
    }
    const tipos = m.eventos.map((e) => e.tipo);
    expect(tipos).toContain('susto');
    expect(tipos).toContain('reclamou');
  });
});
