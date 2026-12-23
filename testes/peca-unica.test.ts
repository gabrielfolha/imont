import { expect, it } from 'vitest';

// o roteiro do navegador cola estes arquivos numa página: se um deles sair em mais de uma peça, só se descobriria lá, depois da fila
const { umaPeca } = await import(new URL('../ferramentas/peca-unica.mjs', import.meta.url).href);

it.each(['quem-joga.ts', 'quem-trabalha.ts', 'jogador.ts'])('%s sai numa peça só, sem depender de outro arquivo', async (arquivo) => {
  expect(await umaPeca(arquivo)).toContain('export {');
}, 60_000);
