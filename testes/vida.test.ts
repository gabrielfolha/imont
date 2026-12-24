import { describe, expect, it } from 'vitest';
import type { PontoDeGente } from '../src/marcos/conhecidos/marco';
import type { Porta } from '../src/real/portas';
import { anguloEntre } from '../src/transito/linha';
import { bairroReal } from '../src/transito/cidade';
import { PASSO_RUA } from '../src/transito/transito';
import { TETO, lotacao, naHora } from '../src/vida/lotacao';
import { cidadeViva, noAsfalto, sobrepostos } from './apoio-vida';

/** Segundos parado, fora de vaga, a partir dos quais um carro está travado: mais do que dura o farol mais longo. */
const TRAVADO = 100;

const LUGARES = [
  { nome: 'centro', x: 5.5, z: 11, semente: 1 },
  { nome: 'praça', x: 150, z: 100, semente: 1 },
  { nome: 'bairro com lojas', x: -420, z: 380, semente: 2 },
  { nome: 'rua de casas', x: -1276, z: -1543, semente: 1 },
  { nome: 'rua de casas, outro dia', x: -1276, z: -1543, semente: 2 },
];

describe('dez minutos de vida', () => {
  it.each(LUGARES)('$nome: carros vêm, estacionam e vão, gente entra e sai das portas, e nada trava nem se atravessa', ({ nome, ...onde }) => {
    const c = cidadeViva(onde);
    const { transito, multidao, missoes, visitas } = c;
    const parado = new Map<number, number>();
    const problemas = new Set<string>();
    const foraDaCalcada = new Map<number, number>();
    multidao.ouvintes.add((e) => e.tipo === 'atropelado' && problemas.add(`pessoa ${e.quem.id} atropelada em ${e.quem.x.toFixed(0)},${e.quem.z.toFixed(0)}`));
    for (let k = 0; k < 600 / PASSO_RUA; k++) {
      c.passo();
      for (const m of transito.motoristas) {
        const t = transito.naRua(m) && !m.naVaga && m.v < 0.1 ? (parado.get(m.id) ?? 0) + PASSO_RUA : 0;
        parado.set(m.id, t);
        if (t > TRAVADO) problemas.add(`carro ${m.id} travado em ${m.trecho(m.s).via.id}, ${m.pose.x.toFixed(0)},${m.pose.z.toFixed(0)}${m.manobra ? ' na manobra' : ''}`);
      }
      if (k % 6) continue;
      for (const s of sobrepostos(c)) problemas.add(`sobrepostos: ${s}`);
      for (const p of multidao.pessoas) {
        const t = noAsfalto(c, p) ? (foraDaCalcada.get(p.id) ?? 0) + 6 * PASSO_RUA : 0;
        foraDaCalcada.set(p.id, t);
        // descer da guia para dar a volta em quem conversa na calçada leva uns três segundos
        if (t > 4) problemas.add(`pessoa ${p.id} no asfalto em ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
      }
    }
    console.log(nome, 'viagens', visitas.contas, 'a pé', missoes.contas, 'cabem', { carros: transito.entradas.limite, gente: missoes.limite });
    expect([...problemas]).toEqual([]);
    expect(visitas.contas.chegaram).toBeGreaterThan(1);
    expect(visitas.contas.sairam).toBeGreaterThan(1);
    expect(missoes.contas.portas).toBeGreaterThan(5);
    // ninguém fica com uma vaga que não usa
    for (const m of transito.motoristas) if (m.manobra?.acabou && !m.naVaga) expect([...visitas.todas].some((v) => v.m === m), `carro ${m.id} esquecido na vaga`).toBe(true);
  }, 120_000);

  it('na praça há gente sentada, cada um no seu lugar', () => {
    const c = cidadeViva({ x: 150, z: 100, semente: 3 });
    let mais = 0;
    for (let k = 0; k < 180 / PASSO_RUA; k++) {
      c.passo();
      const sentados = c.multidao.pessoas.filter((p) => p.assento);
      mais = Math.max(mais, sentados.length);
      expect(new Set(sentados.map((p) => `${p.assento!.x},${p.assento!.z}`)).size).toBe(sentados.length);
    }
    expect(mais).toBeGreaterThan(3);
  }, 60_000);
});

describe('o carro da vaga que saiu de vista', () => {
  it('entra de novo por outra rua no mesmo passo: a visita acaba ali, e o carro segue viagem', () => {
    const c = cidadeViva({ x: -420, z: 380, semente: 2 });
    const { transito, visitas } = c;
    const esperando = () => [...visitas.todas].find((v) => v.naVaga && v.m.manobra?.presa);
    for (let k = 0; k < 120 / PASSO_RUA && !esperando(); k++) c.passo();
    const v = esperando()!;
    expect(v).toBeDefined();
    const { m, vaga } = v;
    const via = [...transito.rede.vias.values()].find((q) => !q.passa && q.linha.total > 60 && Math.hypot(q.linha.em(30).x - m.pose.x, q.linha.em(30).z - m.pose.z) > 60)!;
    m.largar(via.id, 30, 3);
    visitas.passo(PASSO_RUA, -420, 380);
    expect(visitas.todas.has(v)).toBe(false);
    expect(transito.naRua(m)).toBe(true);
    expect(m.trecho(m.s).via).toBe(via);
    expect(c.vagas.ocupantes.get(vaga.id)).not.toBe(m);
    for (let k = 0; k < 20 / PASSO_RUA; k++) c.passo();
  }, 60_000);
});

describe('lotação', () => {
  const loja = (x: number): Porta => ({ x, z: 0, rumo: 0, tipo: 'loja' }) as unknown as Porta;
  const casa = (x: number): Porta => ({ x, z: 0, rumo: 0, tipo: 'casa' }) as unknown as Porta;
  const banco = (x: number): PontoDeGente => ({ x, y: 0, z: 0, rumo: 0, tipo: 'sentar' }) as unknown as PontoDeGente;
  const muitos = <T>(n: number, f: (x: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
  const [TARDE, MADRUGADA] = [17.5 * 60, 3 * 60];

  it('o centro enche, a rua de casas é calma, e a praça tem mais gente do que carro', () => {
    const centro = lotacao(muitos(60, loja), [], 0, 0, TARDE);
    const casas = lotacao(muitos(60, casa), [], 0, 0, TARDE);
    const praca = lotacao([], muitos(60, banco), 0, 0, TARDE);
    expect(centro.carros).toBe(TETO.carros);
    expect(casas.carros).toBeLessThan(centro.carros / 2);
    expect(casas.gente).toBeLessThan(centro.gente / 2);
    expect(praca.carros).toBe(casas.carros);
    expect(praca.gente).toBeGreaterThan(casas.gente);
  });

  it('nunca passa do teto, e de madrugada quase não há ninguém', () => {
    for (let m = 0; m < 24 * 60; m += 10) {
      const l = lotacao(muitos(200, loja), muitos(200, banco), 0, 0, m);
      expect(l.carros).toBeLessThanOrEqual(TETO.carros);
      expect(l.gente).toBeLessThanOrEqual(TETO.gente);
      expect(naHora(m)).toBeGreaterThan(0);
    }
    expect(naHora(24 * 60)).toBeCloseTo(naHora(0));
    expect(lotacao(muitos(60, loja), [], 0, 0, MADRUGADA).carros).toBeLessThan(5);
  });
});

describe('ruas em volta', () => {
  it('no cruzamento largo e na rotatória as faixas entram e saem sem quina, e o carro nunca dá um salto', () => {
    const { cidade } = cidadeViva({ x: 5.5, z: 11, carros: 0, gente: 0 });
    const b = bairroReal(cidade);
    const largos = new Set(cidade.cruzamentos.filter((c) => c.largo).map((c) => `c${c.no}`));
    expect(largos.size).toBeGreaterThan(0);
    for (const v of b.vias.values()) {
      if (!v.passa) continue;
      const antes = [...b.vias.values()].find((q) => q.depois.includes(v.id))!;
      const depois = b.vias.get(v.depois[0]!)!;
      const quinas = [anguloEntre(antes.linha.em(antes.linha.total).rumo, v.linha.em(0).rumo), anguloEntre(v.linha.em(v.linha.total).rumo, depois.linha.em(0).rumo)];
      expect(Math.max(...quinas.map(Math.abs)), v.id).toBeLessThan(0.35);
      expect(v.linha.total, v.id).toBeLessThan(largos.has(v.passa.cruzamento) ? 60 : 90);
    }
  });
});
