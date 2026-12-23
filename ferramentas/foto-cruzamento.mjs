/**
 * Tira fotos do cruzamento de teste, com trânsito, ônibus, faróis e gente.
 * Uso: node ferramentas/foto-cruzamento.mjs <roteiro> [largura] [altura] [proporcao]
 * Roteiros em ferramentas/roteiros-cruzamento.mjs; sai em ferramentas/saida/rua-*.jpg. Fecha servidor e navegador no fim.
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import * as roteiros from './roteiros-cruzamento.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'ferramentas/saida');
mkdirSync(saida, { recursive: true });
const [nomes = 'geral', l = '1200', a = '750', p = '1'] = process.argv.slice(2);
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
  const pagina = await nav.newPage({ viewport: { width: Number(l), height: Number(a) }, deviceScaleFactor: Number(p) });
  pagina.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[pagina]', m.text().slice(0, 900)));
  pagina.on('pageerror', (e) => console.log('[erro]', String(e.stack ?? e).slice(0, 1500)));
  const abrir = async (busca = 'foto') => {
    await pagina.goto(`http://localhost:${porta}/ferramentas/cruzamento.html?${busca}`);
    await pagina.waitForFunction('window.cruzamento', undefined, { timeout: 40000 });
  };
  const foto = (n) => pagina.screenshot({ path: join(saida, `rua-${n}.jpg`), type: 'jpeg', quality: 88 });
  for (const nome of nomes.split(',')) await roteiros[nome]({ pagina, foto, abrir });
} catch (e) {
  console.error(e);
  codigo = 1;
} finally {
  await fechar();
}
process.exit(codigo);
