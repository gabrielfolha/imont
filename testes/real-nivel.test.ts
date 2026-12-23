/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type Bloco, type Indice, type PecaVia, lerBloco } from '../src/real/formato';
import { lerRuas } from '../src/real/ruas';

/*
 * Degrau e barreira entre pisos, na cidade inteira gravada (o mesmo que ferramentas/cidade/degraus.mjs varre):
 * nenhuma ladeira impossível dentro do asfalto, nenhuma boca de cruzamento fora do nível do nó, e nenhuma rua passando
 * por cima de outra ou colada nela em altura diferente. Lê só os dados, sem gerar malha.
 */
const pasta = fileURLToPath(new URL('../public/cidade/', import.meta.url));
const indice = JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8')) as Indice;
const ruas = lerRuas(JSON.parse(readFileSync(`${pasta}ruas.json`, 'utf8')));
const blocos: Bloco[] = indice.blocos.map((k) => lerBloco(JSON.parse(readFileSync(`${pasta}b_${k}.json`, 'utf8')), indice.lado));
const pecas = blocos.flatMap((b) => b.vias).filter((v) => v.tipo !== 'servico');

describe('o chão da cidade não tem degrau nem barreira', () => {
  it('dentro do asfalto, nenhuma ladeira passa de 22%', () => {
    let pior = { rampa: 0, onde: '' };
    for (const v of pecas) {
      for (let k = 1; k < v.estacoes.length; k++) {
        const [a, b] = [v.estacoes[k - 1]!, v.estacoes[k]!];
        const rampa = Math.abs(b.y - a.y) / (Math.hypot(b.x - a.x, b.z - a.z) || 1);
        if (rampa > pior.rampa) pior = { rampa, onde: `${v.nome || 'sem nome'} em (${a.x.toFixed(0)}, ${a.z.toFixed(0)})` };
      }
    }
    console.log(`ladeira mais forte da cidade: ${(pior.rampa * 100).toFixed(1)}%, ${pior.onde}`);
    expect(pior.rampa, pior.onde).toBeLessThan(0.22);
  });

  it('no cruzamento, nenhuma boca de rua fica a mais de 22% do meio do nó', () => {
    let pior = { rampa: 0, onde: '' };
    for (const b of blocos) {
      for (const c of b.cruzamentos) {
        for (const q of c.bracos) {
          const longe = Math.max(3, Math.hypot(q.estacao.x - c.x, q.estacao.z - c.z));
          const rampa = Math.abs(q.estacao.y - c.y) / longe;
          if (rampa > pior.rampa) pior = { rampa, onde: `${q.nome || 'sem nome'} em (${q.estacao.x.toFixed(0)}, ${q.estacao.z.toFixed(0)})` };
        }
      }
    }
    console.log(`boca de cruzamento mais inclinada: ${(pior.rampa * 100).toFixed(1)}%, ${pior.onde}`);
    expect(pior.rampa, pior.onde).toBeLessThan(0.22);
  });

  it('duas ruas que passam coladas sem se encontrar ali ficam na mesma altura', () => {
    // por cima da outra (asfaltos encostados): até 40 cm, que a guia e a sarjeta escondem; vizinhas a poucos metros:
    // além do que um talude de 50% vence, não sobra mais de 60 cm
    const CELULA = 16;
    const grade = new Map<string, { v: PecaVia; k: number }[]>();
    for (const v of pecas) {
      for (let k = 1; k < v.estacoes.length; k++) {
        const [a, b] = [v.estacoes[k - 1]!, v.estacoes[k]!];
        const chave = `${Math.floor((a.x + b.x) / 2 / CELULA)},${Math.floor((a.z + b.z) / 2 / CELULA)}`;
        const l = grade.get(chave);
        if (l) l.push({ v, k });
        else grade.set(chave, [{ v, k }]);
      }
    }
    const nosDe = (t: number) => [ruas.vias[t]!.a, ruas.vias[t]!.b];
    let pior = { sobra: 0, onde: '' };
    for (const v of pecas) {
      for (const e of v.estacoes) {
        const [ci, cj] = [Math.floor(e.x / CELULA), Math.floor(e.z / CELULA)];
        for (let j = cj - 1; j <= cj + 1; j++) {
          for (let i = ci - 1; i <= ci + 1; i++) {
            for (const { v: o, k } of grade.get(`${i},${j}`) ?? []) {
              if (o.trecho === v.trecho) continue;
              const [a, b] = [o.estacoes[k - 1]!, o.estacoes[k]!];
              const [dx, dz] = [b.x - a.x, b.z - a.z];
              const f = Math.min(1, Math.max(0, ((e.x - a.x) * dx + (e.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
              const vao = Math.hypot(e.x - a.x - dx * f, e.z - a.z - dz * f) - v.g - o.g;
              if (vao > 6) continue;
              const dh = Math.abs(e.y - (a.y + (b.y - a.y) * f));
              // na mesma régua: encostadas, o que passa de 40 cm vale como se passasse de 60 nas vizinhas
              const sobra = vao < 0.3 ? dh + 0.2 : dh - 0.2 - 0.5 * vao;
              if (sobra <= pior.sobra) continue;
              // perto do nó em que as duas se encontram a esquina já as une
              const comum = nosDe(v.trecho).filter((n) => nosDe(o.trecho).includes(n));
              if (comum.some((n) => Math.hypot(e.x - ruas.nos[n]!.x, e.z - ruas.nos[n]!.z) < 36)) continue;
              pior = { sobra, onde: `${v.nome || 'sem nome'} / ${o.nome || 'sem nome'} em (${e.x.toFixed(0)}, ${e.z.toFixed(0)}): ${dh.toFixed(2)} m de diferença a ${vao.toFixed(1)} m` };
            }
          }
        }
      }
    }
    console.log(`pior encontro de ruas vizinhas: ${pior.onde || 'nenhum'}`);
    expect(pior.sobra, pior.onde).toBeLessThan(0.6);
  });
});
