/**
 * Tira fotos das pessoas para conferência.
 * Uso: node ferramentas/foto-pessoa.mjs <roteiro> [largura] [altura]
 * Roteiros em ferramentas/roteiros-pessoa.mjs; sai em ferramentas/saida/pessoa-*.jpg. Fecha servidor e navegador no fim.
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import * as roteiros from './roteiros-pessoa.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'ferramentas/saida');
mkdirSync(saida, { recursive: true });
const [nome = 'corpos', l = '1400', a = '800'] = process.argv.slice(2);
const porta = Number(process.env.IMONT_PORTA ?? 5196);
const vite = await createServer({ root: raiz, configFile: false, logLevel: 'error', cacheDir: join(saida, '.vite'), server: { port: porta, strictPort: true, hmr: false, watch: null } });
let nav;
let codigo = 0;
const fechar = async () => {
  await nav?.close().catch(() => undefined);
  await vite.close().catch(() => undefined);
};
process.on('SIGTERM', () => void fechar().then(() => process.exit(1)));
try {
  await vite.listen();
  nav = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const pagina = await nav.newPage({ viewport: { width: Number(l), height: Number(a) } });
  pagina.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[pagina]', m.text().slice(0, 900)));
  pagina.on('pageerror', (e) => console.log('[erro]', String(e.stack ?? e).slice(0, 1500)));
  await pagina.goto(`http://localhost:${porta}/ferramentas/foto-pessoa.html`);
  await pagina.waitForFunction('window.estudio', undefined, { timeout: 40000 });
  const foto = (n) => pagina.screenshot({ path: join(saida, `pessoa-${n}.jpg`), type: 'jpeg', quality: 88 });
  await roteiros[nome]({ pagina, foto });
} catch (e) {
  console.error(e);
  codigo = 1;
} finally {
  await fechar();
}
process.exit(codigo);
