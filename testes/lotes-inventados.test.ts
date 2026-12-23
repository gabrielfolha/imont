import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { INVENTADOS, type Inventado } from '../src/real/lotes-inventados';
import { defeitos, escolher } from './apoio-lotes';

/*
 * A cada gravação nova da cidade os lotes vagos mudam. Se um destes testes cair, é só escolher de novo:
 *   IMONT_ESCOLHER=1 npx vitest run testes/lotes-inventados.test.ts
 * Quem ainda serve fica onde está.
 */
describe('o posto e o mercado da história', () => {
  if (process.env.IMONT_ESCOLHER) {
    it('escolhe um lote plano para cada um e grava', () => {
      const saida: Inventado[] = [];
      for (const hoje of INVENTADOS) saida.push(escolher(hoje, [...saida, ...INVENTADOS.filter((o) => o.uso !== hoje.uso)]));
      const linhas = saida.map(({ uso, i, j, x, z }) => `  { uso: '${uso}', i: ${i}, j: ${j}, x: ${x}, z: ${z} },`).join('\n');
      writeFileSync(fileURLToPath(new URL('../src/real/lotes-escolhidos.ts', import.meta.url)), `import type { Inventado } from './lotes-inventados';

/** Escrito por testes/lotes-inventados.test.ts com IMONT_ESCOLHER=1, depois de cada gravação da cidade. (x, z) é o meio da frente do lote. */
export const ESCOLHIDOS: readonly Inventado[] = [
${linhas}
];
`);
      console.log(linhas);
      for (const v of saida) expect(defeitos(v)).toEqual([]);
    }, 180_000);
    return;
  }

  it.each(INVENTADOS)('o $uso cabe no lote: plano, com a guia rebaixada e uma rua boa na frente', (v) => {
    expect(defeitos(v)).toEqual([]);
  }, 30_000);
});
