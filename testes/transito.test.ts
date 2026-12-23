import { describe, expect, it } from 'vitest';
import { Caminhos } from '../src/pessoas/mente/rede';
import { type Forma2, distancia } from '../src/pessoas/mente/plano';
import { bairroDeTeste } from '../src/transito/bairro-teste';
import type { Motorista } from '../src/transito/motorista';
import { Semaforo } from '../src/transito/semaforo';
import { type EventoTransito, PASSO_RUA, Transito } from '../src/transito/transito';

const caixa = (m: Motorista): Forma2 & { tipo: 'caixa' } => {
  const p = m.pose;
  return { tipo: 'caixa', ...p, hx: m.veiculo.largura / 2, hz: m.veiculo.comprimento / 2 };
};

/** Os dois carros se encostam? */
function encostam(a: Forma2 & { tipo: 'caixa' }, b: Forma2 & { tipo: 'caixa' }): boolean {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.hz + b.hz + 0.5) return false;
  const borda = (f: Forma2 & { tipo: 'caixa' }) => {
    const [s, c] = [Math.sin(f.rumo), Math.cos(f.rumo)];
    const pontos: [number, number][] = [];
    for (let q = -1; q <= 1; q += 0.25) for (const l of [-1, 0, 1]) pontos.push([f.x + s * f.hz * q + c * f.hx * l, f.z + c * f.hz * q - s * f.hx * l]);
    return pontos;
  };
  return borda(a).some(([x, z]) => distancia(b, x, z).d < 0) || borda(b).some(([x, z]) => distancia(a, x, z).d < 0);
}

describe('semáforo', () => {
  it('nunca abre para dois lados que se cruzam, nem para carro e pedestre juntos', () => {
    const b = bairroDeTeste();
    expect(b.farois.size).toBe(2);
    for (const [no, f] of b.farois) {
      const vias = [...b.vias.values()].filter((v) => v.passa?.cruzamento === no);
      const pes = f.fases.flatMap((x) => x.pes);
      for (let t = 0; t < f.ciclo * 2; t += 0.25) {
        const abertas = vias.filter((v) => f.cor(v.passa!.grupo!, t) !== 'vermelho');
        for (const v of abertas) {
          for (const q of v.passa!.cruza) {
            const o = b.vias.get(q.via)!;
            if (!abertas.includes(o)) continue;
            // abertos juntos, só quem vira à esquerda cruzando quem vem de frente
            expect(v.passa!.vira === 1 || o.passa!.vira === 1, `${v.id} e ${o.id}`).toBe(true);
          }
        }
        if (abertas.length) for (const p of pes) expect(f.pe(p, t).cor).toBe('vermelho');
      }
    }
  });

  it('dá o amarelo, limpa o cruzamento e conta os segundos do pedestre', () => {
    const f = new Semaforo([{ verdes: ['x'], pes: [], verde: 10 }, { verdes: ['y'], pes: ['p'], verde: 12 }]);
    expect([5, 11, 13.5].map((t) => f.cor('x', t))).toEqual(['verde', 'amarelo', 'vermelho']);
    expect(f.cor('y', 13.5)).toBe('vermelho');
    expect(f.pe('p', 0)).toEqual({ cor: 'vermelho', resta: 14.8 });
    expect(f.pe('p', 15).cor).toBe('verde');
    expect(f.pe('p', 14.8 + 9).cor).toBe('pisca');
    expect(f.pe('p', 14.8 + 9).resta).toBeCloseTo(5);
  });
});

describe('ruas', () => {
  it('toda via leva a algum lugar e as calçadas se ligam pelo bairro inteiro', () => {
    const b = bairroDeTeste();
    for (const v of b.vias.values()) for (const d of v.depois) {
      const [a, c] = [v.linha.em(v.linha.total), b.vias.get(d)!.linha.em(0)];
      expect(Math.hypot(a.x - c.x, a.z - c.z), `${v.id} > ${d}`).toBeLessThan(0.05);
    }
    const caminhos = new Caminhos(b.aPe);
    const de = { passeio: b.aPe.passeios.find((p) => p.id === 'calcada:a-sul-a:1')!.id, metros: 2 };
    for (const p of b.aPe.passeios) expect(caminhos.ir(de, { passeio: p.id, metros: 0.5 }), p.id).not.toBeNull();
    // ninguém anda na pista fora da faixa
    for (const p of b.aPe.passeios) for (const [x, , z] of p.pontos) for (const v of b.vias.values()) if (!v.passa) {
      const q = v.linha.achar(x, z);
      if (q.s > 0.5 && q.s < v.linha.total - 0.5) expect(q.longe, `${p.id} em cima de ${v.id}`).toBeGreaterThan(v.largura / 2 + 0.6);
    }
  });
});

/** Dez minutos de rua. */
function andar(n: number, minutos: number, semente: number, mexer: (t: Transito, tempo: number) => void = () => undefined) {
  const b = bairroDeTeste();
  const t = new Transito(b, semente);
  for (let i = 0; i < n; i++) t.por();
  t.espalhar();
  const eventos: EventoTransito['tipo'][] = [];
  t.ouvintes.add((e) => eventos.push(e.tipo));
  const batidas: string[] = [];
  const parado = new Map<Motorista, number>();
  const s = { furou: 0, metros: 0, encalhou: 0, freada: 0, batidas, eventos, t };
  for (let k = 0; k < (minutos * 60) / PASSO_RUA; k++) {
    mexer(t, t.tempo);
    const antes = new Map(t.motoristas.map((m) => [m, m.s]));
    t.avancar(PASSO_RUA);
    const rua = t.motoristas.filter((m) => t.naRua(m));
    for (const m of rua) {
      s.metros += m.v * PASSO_RUA;
      s.freada = Math.max(s.freada, -m.a);
      parado.set(m, m.v < 0.2 ? (parado.get(m) ?? 0) + PASSO_RUA : 0);
      s.encalhou = Math.max(s.encalhou, parado.get(m)!);
      // a linha de retenção fica 4,6 m antes do cruzamento
      const w = m.rota.find((x) => x.via.passa && x.ini - 4.6 > antes.get(m)! && x.ini - 4.6 <= m.s);
      if (w && t.cor(w.via) === 'vermelho') s.furou++;
    }
    if (k % 3) continue;
    const formas = rua.map(caixa);
    for (let i = 0; i < rua.length; i++) for (let j = 0; j < i; j++) if (encostam(formas[i]!, formas[j]!)) batidas.push(`${t.tempo.toFixed(1)}s ${rua[i]!.trecho(rua[i]!.s).via.id} x ${rua[j]!.trecho(rua[j]!.s).via.id}`);
  }
  return s;
}

describe('trânsito', () => {
  it('dez minutos sem bater, sem furar farol e sem encalhar', () => {
    for (const semente of [1, 2, 3]) {
      const r = andar(12, 10, semente);
      expect(r.batidas.slice(0, 5), `semente ${semente}`).toEqual([]);
      expect(r.furou).toBe(0);
      expect(r.encalhou).toBeLessThan(90);
      expect(r.freada).toBeLessThan(5);
      // andam de verdade: uns quinze por hora na média, contando os faróis
      expect((r.metros / 600 / 12) * 3.6).toBeGreaterThan(10);
    }
  }, 40_000);

  it('aguenta o dobro de carros sem travar', () => {
    const r = andar(26, 6, 9);
    expect(r.batidas.slice(0, 5)).toEqual([]);
    expect(r.encalhou).toBeLessThan(150);
  }, 40_000);

  const parado = (x: number, z: number, rumo: number) => ({ forma: { tipo: 'caixa', x, z, rumo, hx: 0.9, hz: 2.1 } as const, vx: 0, vz: 0, jogador: true });

  it('o jogador para no meio da rua: buzinam e dão a volta sem encostar nele nem em ninguém', () => {
    const t = new Transito(bairroDeTeste(), 4);
    const via = t.rede.vias.get('c-d:ida')!;
    const p = via.linha.em(34);
    const estorvo = parado(p.x, p.z, p.rumo);
    t.estorvos = [estorvo];
    const buzinas: number[] = [];
    t.ouvintes.add((e) => e.tipo === 'buzina' && buzinas.push(e.quem.id));
    const m = [0, 1].map(() => t.por());
    m.forEach((q, i) => (q.largar('c-d:ida', 12 - i * 7, 5), (t as unknown as { fora: Set<Motorista> }).fora.delete(q)));
    let passou = -1;
    for (let k = 0; k < 60 / PASSO_RUA && passou < 0; k++) {
      t.avancar(PASSO_RUA);
      for (const q of m) expect(encostam(caixa(q), estorvo.forma), `${t.tempo.toFixed(1)} s`).toBe(false);
      expect(encostam(caixa(m[0]!), caixa(m[1]!))).toBe(false);
      if (m.every((q) => q.s - q.rota[0]!.ini > 50 || q.trecho(q.s).via !== via)) passou = t.tempo;
    }
    expect(buzinas.length).toBeGreaterThan(0);
    expect(passou).toBeGreaterThan(5);
    expect(Math.abs(m[0]!.lado)).toBeLessThan(0.1);
  });

  it('o jogador fura o farol: freiam, buzinam de susto e seguem', () => {
    let [sustos, batidas] = [0, 0];
    for (let semente = 1; semente <= 12; semente++) {
      const t = new Transito(bairroDeTeste(), semente);
      t.ouvintes.add((e) => (sustos += e.tipo === 'susto' ? 1 : 0));
      for (let i = 0; i < 14; i++) t.por();
      t.espalhar();
      // atravessa os dois cruzamentos da esquerda a 36 km/h, sem olhar
      const [x0, z0, x1, z1] = [4.8, -58, -2, 60];
      const rumo = Math.atan2(x1 - x0, z1 - z0);
      const [vx, vz] = [Math.sin(rumo) * 10, Math.cos(rumo) * 10];
      for (let s = 0; s < 40 / PASSO_RUA; s++) {
        const u = (s * PASSO_RUA) % 20;
        const forma = { tipo: 'caixa', x: x0 + vx * u, z: z0 + vz * u, rumo, hx: 0.9, hz: 2.1 } as const;
        const eu = forma.z < z1 ? [{ forma, vx, vz, jogador: true }] : [];
        t.estorvos = eu;
        t.avancar(PASSO_RUA);
        // quem o jogador pega por trás ou de frente na mesma faixa não tinha o que fazer
        for (const m of t.motoristas) if (eu.length && t.naRua(m) && m.v > 2 && Math.abs(Math.sin(m.pose.rumo - rumo)) > 0.7 && encostam(caixa(m), forma)) batidas++;
      }
    }
    expect(sustos).toBeGreaterThan(2);
    expect(batidas).toBeLessThan(6);
  });
});
