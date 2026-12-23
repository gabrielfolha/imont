// Deixa as ferramentas usarem os módulos do jogo (src/**.ts) direto no Node, sem montar nada: basta importar este arquivo
// antes e chamar `await import('../../src/historia/busca.ts')`. Só serve a módulos que não dependem de tela.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(nome, contexto, seguir) {
    if (/^\.\.?\//.test(nome) && !/\.\w+$/.test(nome)) {
      const base = new URL(nome, contexto.parentURL).href;
      for (const fim of ['.ts', '/index.ts']) if (existsSync(fileURLToPath(base + fim))) return { url: base + fim, shortCircuit: true };
    }
    return seguir(nome, contexto);
  },
  load(url, contexto, seguir) {
    if (!url.endsWith('.ts')) return seguir(url, contexto);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }) };
  },
});
