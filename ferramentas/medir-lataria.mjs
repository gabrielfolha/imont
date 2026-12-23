// Mede a lataria dos modelos e grava a forma que a física usa, em src/carros/<carro>/lataria.ts.
// Rodar de novo sempre que a carroceria de um carro mudar: testes/lataria.test.ts acusa.
// Uso: node ferramentas/medir-lataria.mjs [carro…]
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const vite = await createServer({ root: raiz, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const [{ catalogo, carregarCarro }, onibus, { Vistas, lerMalha }, { esculpir }, { aparar }] = await Promise.all(
    ['/src/garagem/catalogo.ts', '/src/carros/onibus/index.ts', '/ferramentas/lataria/malha.ts', '/ferramentas/lataria/cascos.ts', '/ferramentas/lataria/aparar.ts'].map((m) => vite.ssrLoadModule(m)),
  );
  const pedidos = process.argv.slice(2);
  for (const id of [...catalogo.map((c) => c.id), 'onibus']) {
    if (pedidos.length && !pedidos.includes(id)) continue;
    const inicio = performance.now();
    const item = id === 'onibus' ? onibus : await carregarCarro(id);
    const placas = [];
    const vistas = new Vistas(lerMalha(item, placas), item.ficha);
    const l = aparar(vistas, item.ficha, esculpir(vistas, item.ficha, placas));
    const linha = (n) => `[${n.join(', ')}]`;
    await writeFile(
      `${raiz}src/carros/${id}/lataria.ts`,
      `// Gerado por ferramentas/medir-lataria.mjs: não editar à mão.\nimport type { Lataria } from '../tipos';\n\nexport const lataria: Lataria = {\n  cascos: [\n${l.cascos.map((c) => `    ${linha(c)},\n`).join('')}  ],\n  contorno: ${linha(l.contorno)},\n  baixo: ${linha(l.baixo)},\n};\n`,
    );
    console.log(`${id}: ${l.cascos.length} cascos, ${l.cascos.reduce((s, c) => s + c.length / 3, 0)} pontos de um lado, ${((performance.now() - inicio) / 1000).toFixed(1)} s`);
  }
} finally {
  await vite.close();
}
