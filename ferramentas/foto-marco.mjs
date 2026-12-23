/**
 * Fotografa comércios e pontos conhecidos num estúdio com a luz do jogo.
 * Uso: node ferramentas/foto-marco.mjs <receita,receita ou arquivo.json> [--so=nome,nome] [--sufixo=x] [--relevo=pasta] [--cidade=pasta] [--longe]
 * --relevo aponta a pasta dos dados da cidade (indice.json e relevo.bin), para os pontos conhecidos pisarem no morro certo.
 * --cidade troca os blocos da cidade pelos de outra pasta.
 * A receita diz o que erguer e de onde olhar. Sai em ferramentas/saida/marco-<foto>.jpg.
 * IMONT_TRAVA aponta a pasta que serve de trava entre quem usa navegador ao mesmo tempo.
 */
import { mkdirSync, readFileSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { RECEITAS } from './receitas-marco.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'ferramentas/saida');
mkdirSync(saida, { recursive: true });
const op = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const qual = process.argv[2];
const receita = qual.split(',').flatMap((q) => RECEITAS[q] ?? JSON.parse(readFileSync(q, 'utf8')));
const porta = 5197;

/** Quadrado do relevo em volta de um ponto, em metros. */
function relevo([cx, cz], alcance = 230) {
  if (!op.relevo) return null;
  const { relevo: r } = JSON.parse(readFileSync(join(op.relevo, 'indice.json'), 'utf8'));
  const b = readFileSync(join(op.relevo, 'relevo.bin'));
  const v = new Uint16Array(b.buffer, b.byteOffset, r.nx * r.nz);
  const [i0, j0, n] = [Math.floor((cx - alcance - r.x0) / r.passo), Math.floor((cz - alcance - r.z0) / r.passo), Math.ceil((2 * alcance) / r.passo) + 1];
  return { x0: r.x0 + i0 * r.passo, z0: r.z0 + j0 * r.passo, passo: r.passo, nx: n, nz: n, v: Array.from({ length: n * n }, (_, k) => v[(j0 + Math.floor(k / n)) * r.nx + i0 + (k % n)] / 100) };
}

const trava = process.env.IMONT_TRAVA;
const espera = Date.now();
while (trava) {
  try { mkdirSync(trava); break; } catch { /* outro está usando */ }
  if (Date.now() - espera > 110000) { console.log('trava ocupada'); process.exit(3); }
  await new Promise((ok) => setTimeout(ok, 250));
}
let vite;
let nav;
// página travada não pode segurar a trava dos outros
const vigia = setTimeout(() => {
  console.log('passou do tempo: página travada');
  nav?.close().catch(() => undefined);
  if (trava) try { rmdirSync(trava); } catch { /* já solta */ }
  setTimeout(() => process.exit(4), 1500);
}, 85000);
try {
  vite = await createServer({ root: raiz, configFile: false, logLevel: 'error', cacheDir: join(saida, '.vite-marco'), server: { port: porta, strictPort: true, hmr: false, watch: null } });
  await vite.listen();
  nav = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const pag = await nav.newPage({ viewport: { width: Number(op.l ?? 1280), height: Number(op.a ?? 720) } });
  pag.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[pagina]', m.text().slice(0, 900)));
  pag.on('pageerror', (e) => console.log('[erro]', String(e.stack ?? e).slice(0, 1500)));
  if (op.cidade) await pag.route('**/cidade/*', (r) => r.fulfill({ path: join(op.cidade, new URL(r.request().url()).pathname.split('/').pop()) }));
  await pag.goto(`http://localhost:${porta}/ferramentas/foto-marco.html`);
  await pag.waitForFunction('window.pronto', undefined, { timeout: 45000 });
  for (const cena of receita) {
    const nomes = Object.keys(cena.fotos).filter((n) => !op.so || op.so.split(',').includes(n));
    if (!nomes.length) continue;
    if (cena.marcos) cena.relevo = relevo(cena.centro);
    if ('longe' in op) cena.longe = true;
    const info = await pag.evaluate(([c]) => window[c.blocos ? 'blocos' : c.marcos ? 'marco' : 'erguer'](c), [cena]);
    console.log(info.map?.((i) => JSON.stringify(i)).join('\n') ?? JSON.stringify(info));
    for (const nome of nomes) {
      await pag.evaluate((f) => window.foto(f), cena.fotos[nome]);
      await pag.screenshot({ path: join(saida, `marco-${nome}${op.sufixo ?? ''}.jpg`), type: 'jpeg', quality: 88 });
    }
  }
} finally {
  clearTimeout(vigia);
  await nav?.close();
  await vite?.close();
  if (trava) try { rmdirSync(trava); } catch { /* já solta pelo vigia */ }
}
process.exit(0);
