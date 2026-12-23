// Deixa o Node ler o TypeScript do jogo direto, sem Vite: `node --import ./ferramentas/vida/ts.mjs arquivo.ts`.
import { existsSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(nome, contexto, seguir) {
    if (nome.startsWith('.') && contexto.parentURL && !/\.(m?js|json|css|ts)$/.test(nome)) {
      const base = new URL(nome, contexto.parentURL);
      for (const fim of ['.ts', '/index.ts']) if (existsSync(fileURLToPath(base.href + fim))) return { url: base.href + fim, shortCircuit: true, format: 'module' };
    }
    return seguir(nome, contexto);
  },
  load(url, contexto, seguir) {
    if (url.endsWith('.css')) return { format: 'module', source: 'export default ""', shortCircuit: true };
    if (!url.endsWith('.ts') || url.includes('node_modules')) return seguir(url, contexto);
    const r = seguir(url, { ...contexto, format: 'module-typescript' });
    return { format: 'module', source: stripTypeScriptTypes(String(r.source), { mode: 'transform' }), shortCircuit: true };
  },
});
