import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cidadeInteira } from '../src/historia/malha';
import { tipoDoPredio } from '../src/marcos/bloco';
import { ConsultaCidade } from '../src/real/consulta';
import { carrosParados } from '../src/real/parados';
import { lerRuas } from '../src/real/ruas';
import { emVolta, lerCidade } from './apoio-real';

const { indice, relevo, blocos } = lerCidade();
const grafo = lerRuas(JSON.parse(readFileSync(new URL('../public/cidade/ruas.json', import.meta.url), 'utf8')));
const vazia = () => new ConsultaCidade(indice, relevo);

describe('a cidade inteira, das ruas do grafo', () => {
  const cidade = cidadeInteira(grafo, vazia());
  const { ruas } = cidade;

  it('quase toda rua se liga às outras, e dá para ir de casa ao trabalho', () => {
    expect(ruas.pecas.length).toBe(grafo.vias.length);
    expect(ruas.pecas.every(({ via }) => via.estacoes.length > 1)).toBe(true);
    expect(ruas.ligadas.size / ruas.pecas.length).toBeGreaterThan(0.85);
    const [casa, trabalho] = [cidade.casa(), cidade.marco('restaurante')];
    const [ida, volta] = [cidade.metros(casa, trabalho), cidade.metros(trabalho, casa)];
    console.log(`${ruas.ligadas.size} de ${ruas.pecas.length} ruas ligadas; de casa ao trabalho ${ida.toFixed(0)} m, volta ${volta.toFixed(0)} m`);
    for (const m of [ida, volta]) expect(m).toBeLessThan(6000);
  });

  it.each(['posto', 'mercado'] as const)('o %s da história fica no lote reservado para ele, e o carro para na frente', (uso) => {
    const lote = indice.lotes![uso]!;
    const { x, z, porta } = cidade.marco(uso);
    expect(Math.hypot(lote.x - porta.x, lote.z - porta.z)).toBeLessThan(1);
    // fora das entradas de carro, que ficam livres
    expect(Math.hypot(lote.x - x, lote.z - z)).toBeLessThan(20);
    const la = [...lerCidade(emVolta(lote)).blocos.values()].flatMap((b) => b.predios).filter((p) => p.uso === uso && p.porRegra);
    expect(la.map(tipoDoPredio)).toEqual([uso]);
    const [{ contorno: c, frente: f }] = la as [(typeof la)[number]];
    const [a, b] = [c[f]!, c[(f + 1) % c.length]!];
    // o posto ocupa o lote todo; o mercado guarda a frente para as vagas
    expect(Math.hypot((a[0] + b[0]) / 2 - lote.x, (a[1] + b[1]) / 2 - lote.z)).toBeLessThan(6.1);
  });

  it('o caminho nunca pula de uma rua para outra', () => {
    const r = ruas.rota(cidade.naRua(cidade.casa()), cidade.naRua(cidade.marco('restaurante')))!;
    const p = ruas.pontos(r, 1);
    for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.z - p[i - 1]!.z)).toBeLessThan(2.6);
  });

  it('a forma do grafo é a medida, a menos de um metro', () => {
    let maior = 0;
    for (const v of [...blocos.values()].flatMap((b) => b.vias)) {
      for (const e of v.estacoes) {
        const r = ruas.perto(e.x, e.z, (i) => i === v.trecho);
        maior = Math.max(maior, r ? Math.abs(r.fora) : Infinity);
      }
    }
    console.log(`o eixo do grafo fica a no máximo ${maior.toFixed(2)} m do medido`);
    expect(maior).toBeLessThan(1.2);
  });
});

describe('quando os blocos chegam', () => {
  it('a rua passa a ter a forma medida e os mesmos carros parados que a cidade mostra', () => {
    const consulta = vazia();
    const { ruas } = cidadeInteira(grafo, consulta);
    let avisou = 0;
    const antes = ruas.pecas.filter((p) => p.medida).length;
    consulta.aoTrocarBlocos = ((outro) => (a, b) => (avisou++, outro(a, b)))(consulta.aoTrocarBlocos);
    // um de cada vez, como vêm pela rede
    for (const b of blocos.values()) consulta.trocar([b], []);
    const medidas = ruas.pecas.filter((p) => p.medida);
    expect([antes, avisou]).toEqual([0, blocos.size]);
    expect(medidas.length).toBeGreaterThan(60);
    const daCidade = new Set([...blocos.values()].flatMap((b) => b.vias).flatMap((v) => carrosParados(v)).map((c) => c.id));
    const daHistoria = medidas.flatMap((p) => p.medida!).flatMap((v) => carrosParados(v));
    expect(daHistoria.length).toBeGreaterThan(50);
    expect(daHistoria.every((c) => daCidade.has(c.id))).toBe(true);
    for (const { via, s0, tamanho } of medidas) expect(via.estacoes.at(-1)!.s - s0).toBeCloseTo(tamanho, 6);
  });
});
