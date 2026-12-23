import { describe, expect, it } from 'vitest';
import { Caminhos } from '../src/pessoas/mente/rede';
import { ConsultaCidade } from '../src/real/consulta';
import { type BairroReal, bairroReal } from '../src/transito/cidade';
import { type EventoTransito, PASSO_RUA, Transito } from '../src/transito/transito';
import { lerCidade } from './apoio-real';
import { caixa, encostam } from './apoio-transito';

const { indice, relevo, blocos } = lerCidade();
const cidade = new ConsultaCidade(indice, relevo, blocos.values());
const b: BairroReal = bairroReal(cidade);
const ONIBUS = { comprimento: 12.8, largura: 2.54, balanco: 2.9, entreEixos: 6, arranca: 0.95, freia: 1.5 };

describe('ruas da cidade', () => {
  it('as faixas de carro ficam no asfalto, emendam umas nas outras e seguem a mão da rua', () => {
    for (const v of b.vias.values()) {
      expect(v.depois.length, v.id).toBeGreaterThan(0);
      for (const d of v.depois) {
        const [a, c] = [v.linha.em(v.linha.total), b.vias.get(d)!.linha.em(0)];
        expect(Math.hypot(a.x - c.x, a.z - c.z), `${v.id} > ${d}`).toBeLessThan(0.05);
      }
      if (v.passa) continue;
      const m = v.linha.em(v.linha.total / 2);
      const r = cidade.ruaPerto(m.x, m.z, (q) => q.tipo !== 'servico')!;
      expect(r.onde, v.id).toBe('pista');
      expect(r.distancia + 1, v.id).toBeLessThan(r.via.g);
      if (v.linha.total > 12) expect(Math.cos(m.rumo - cidade.sentidoEm(m.x, m.z)!), v.id).toBeGreaterThan(0.95);
    }
  });

  it('quem anda a pé fica na calçada e chega de uma esquina a outra pelas faixas', () => {
    for (const p of b.aPe.passeios) {
      for (const [x, , z] of p.pontos) expect(cidade.ruaPerto(x, z, (q) => q.tipo !== 'servico')!.onde, p.id).not.toBe('pista');
    }
    const c = new Caminhos(b.aPe);
    const de = c.achar(indice.partida.x, indice.partida.z);
    const alcanca = b.aPe.passeios.filter((p) => c.ir(de, { passeio: p.id, metros: 0.01 })).length;
    expect(alcanca / b.aPe.passeios.length).toBeGreaterThan(0.6);
    expect(b.aPe.passeios.length).toBeGreaterThan(b.vias.size / 4);
  });
});

describe('trânsito na cidade', () => {
  it('dez minutos com carros e ônibus: ninguém bate, ninguém encalha e os ônibus param nos pontos', () => {
    const t = new Transito(b, 5);
    for (let i = 0; i < 40; i++) t.por();
    const onibus = b.linhas.slice(0, 3).map((l) => t.porOnibus(ONIBUS, [l]));
    t.espalhar();
    const eventos: EventoTransito[] = [];
    t.ouvintes.add((e) => eventos.push(e));
    const andou = t.motoristas.map(() => 0);
    const parado = t.motoristas.map(() => 0);
    const pontos = onibus.map(() => new Set<string>());
    let [batidas, maior] = [0, 0];
    for (let i = 0; i < 600 / PASSO_RUA; i++) {
      const antes = t.motoristas.map((m) => m.s);
      t.avancar(PASSO_RUA + 1e-9);
      t.motoristas.forEach((m, k) => {
        if (!t.naRua(m)) return;
        andou[k]! += Math.max(0, m.s - antes[k]!);
        parado[k] = m.v < 0.05 ? parado[k]! + PASSO_RUA : 0;
        maior = Math.max(maior, parado[k]!);
      });
      onibus.forEach((o, k) => o.linha!.aberto && pontos[k]!.add(o.trecho(o.s).via.id));
      if (i % 5) continue;
      const formas = t.motoristas.filter((m) => t.naRua(m)).map(caixa);
      formas.forEach((f, x) => formas.slice(x + 1).forEach((g) => encostam(f, g) && batidas++));
    }
    expect(batidas).toBe(0);
    expect(maior).toBeLessThan(100);
    expect(Math.min(...andou)).toBeGreaterThan(600);
    for (const p of pontos) expect(p.size).toBeGreaterThan(0);
  });
});
