// Deixa o Node ler o TypeScript do jogo direto, sem Vite: `node --import ./ferramentas/vida/ts.mjs arquivo.ts`.
import { existsSync, globSync } from 'node:fs';
import { createRequire, registerHooks, stripTypeScriptTypes } from 'node:module';
import { dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** O `import.meta.glob` do Vite: pastas de carro achadas pelo nome do arquivo. */
globalThis.globDoVite = (url, padroes, { eager = false } = {}) => {
  const pasta = dirname(fileURLToPath(url));
  const pedir = createRequire(url);
  const lista = [padroes].flat();
  const achar = (p) => globSync(p, { cwd: pasta }).map((c) => { const r = relative(pasta, `${pasta}/${c}`); return r.startsWith('.') ? r : `./${r}`; });
  const fora = new Set(lista.filter((p) => p.startsWith('!')).flatMap((p) => achar(p.slice(1))));
  const nomes = lista.filter((p) => !p.startsWith('!')).flatMap(achar).filter((c) => !fora.has(c));
  return Object.fromEntries(nomes.map((c) => [c, eager ? pedir(c) : async () => pedir(c)]));
};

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
    const js = stripTypeScriptTypes(String(r.source), { mode: 'transform' }).replaceAll('import.meta.glob(', 'globalThis.globDoVite(import.meta.url, ');
    return { format: 'module', source: js, shortCircuit: true };
  },
});
