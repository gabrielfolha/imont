import { describe, expect, it } from 'vitest';
import { LINHA, bairroDeTeste } from '../src/transito/bairro-teste';
import { Transito } from '../src/transito/transito';
import { type Forma2, distancia } from '../src/pessoas/mente/plano';
import type { Motorista } from '../src/transito/motorista';

const ONIBUS = { comprimento: 12.8, largura: 2.55, entreEixos: 6, balanco: 2.7, arranca: 1, freia: 1.6 };

describe('ônibus de linha', () => {
  it('faz sempre as suas ruas, encosta no ponto, abre e fecha as portas e segue, com carros em volta', () => {
    const b = bairroDeTeste();
    const t = new Transito(b, 3);
    const o = t.porOnibus(ONIBUS, LINHA);
    for (let i = 0; i < 11; i++) t.por();
    t.espalhar();
    const paradas: { via: string; s: number; segundos: number; lado: number }[] = [];
    let aberto = false;
    let bateu = '';
    for (let s = 0; s < 600; s += 0.05) {
      t.avancar(0.05);
      if (!t.naRua(o)) continue;
      const via = b.vias.get(o.rota.find((r) => o.s <= r.ini + r.via.linha.total)!.via.id)!;
      if (!via.passa) expect(LINHA).toContain(via.id);
      if (o.linha!.portas > 0) expect(o.v).toBeLessThan(0.05);
      if (o.linha!.aberto && !aberto) paradas.push({ via: via.id, s: o.s - o.rota.find((r) => r.via === via)!.ini, segundos: 0, lado: o.lado });
      aberto = o.linha!.aberto;
      if (aberto) paradas.at(-1)!.segundos += 0.05;
      const meu = caixa(o);
      for (const m of t.motoristas) {
        if (m === o || !t.naRua(m)) continue;
        const f = caixa(m);
        for (let q = -1; q <= 1; q += 0.25) {
          for (const l of [-1, 0, 1]) {
            const [x, z] = [f.x + Math.sin(f.rumo) * f.hz * q + Math.cos(f.rumo) * f.hx * l, f.z + Math.cos(f.rumo) * f.hz * q - Math.sin(f.rumo) * f.hx * l];
            if (distancia(meu, x, z).d < 0) bateu ||= `${m.id} aos ${s.toFixed(1)} s em ${via.id}`;
          }
        }
      }
    }
    // a última pode ter ficado pela metade
    if (aberto) paradas.pop();
    expect(bateu).toBe('');
    expect(paradas.length).toBeGreaterThan(6);
    for (const p of paradas) {
      expect(Math.abs(p.s - b.pontos!.get(p.via)!), JSON.stringify(p)).toBeLessThan(1.5);
      expect(p.segundos).toBeGreaterThan(4.5);
      expect(p.lado).toBeLessThan(-0.3);
    }
    expect(new Set(paradas.map((p) => p.via)).size).toBe(2);
  });
});

function caixa(m: Motorista): Forma2 & { tipo: 'caixa' } {
  const p = m.pose;
  return { tipo: 'caixa', ...p, hx: m.veiculo.largura / 2, hz: m.veiculo.comprimento / 2 };
}
