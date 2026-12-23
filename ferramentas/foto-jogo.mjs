// Abre o jogo compilado (dist/) numa subpasta, como no GitHub Pages, dirige por script e tira fotos.
// Uso: node ferramentas/foto-jogo.mjs <roteiro> [largura] [altura] [proporcao]
//   IMONT_SEM_LIMITE=1 solta o limite de 60 quadros, para medir a folga real
//   roteiros em ferramentas/roteiros-jogo.mjs; fotos em ferramentas/saida/jogo-*.png
import { createServer } from 'node:http';
import { mkdir, readFile, rmdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { transformWithOxc } from 'vite';
import * as roteiros from './roteiros-jogo.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const [nome = 'geral', largura = '1440', altura = '900', proporcao = '1'] = process.argv.slice(2);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };

/** Trava combinada entre as ferramentas: um navegador por vez neste Mac. */
const trava = process.env.IMONT_TRAVA;
async function travar() {
  if (!trava) return;
  for (;;) {
    try {
      return await mkdir(trava);
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

await travar();
const servidor = createServer(async (req, res) => {
  const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (caminho === '/imont') return void res.writeHead(301, { location: '/imont/' }).end();
  const arquivo = normalize(caminho.replace(/^\/imont\//, '')) || 'index.html';
  try {
    if (!caminho.startsWith('/imont/') || arquivo.startsWith('..')) throw new Error('fora da pasta');
    const corpo = await readFile(join(raiz, 'dist', arquivo === '.' ? 'index.html' : arquivo));
    res.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'text/html' }).end(corpo);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
let navegador;
let codigo = 0;
try {
  navegador = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.IMONT_SEM_LIMITE ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
  const pagina = await navegador.newPage({ viewport: { width: Number(largura), height: Number(altura) }, deviceScaleFactor: Number(proporcao) });
  const erros = [];
  pagina.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(`${m.type()}: ${m.text()}`));
  pagina.on('pageerror', (e) => erros.push(`exceção: ${e.message}`));
  pagina.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && erros.push(`${r.status()} ${r.url()}`));
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/imont/`);
  await pagina.waitForFunction(() => window.__imont, null, { timeout: 60_000 });
  const piloto = await transformWithOxc(await readFile(join(raiz, 'testes/piloto.ts'), 'utf8'), 'piloto.ts');
  await pagina.evaluate(async (codigoPiloto) => {
    window.__piloto = await import(URL.createObjectURL(new Blob([codigoPiloto], { type: 'text/javascript' })));
  }, piloto.code);
  await pagina.waitForTimeout(1200);
  console.log('gpu:', await pagina.evaluate(() => window.__imont.estado.gpu));
  const foto = (n) => pagina.screenshot({ path: join(raiz, `ferramentas/saida/jogo-${n}.png`) });
  await roteiros[nome]({ pagina, foto });
  console.log(erros.length ? `CONSOLE:\n${[...new Set(erros)].join('\n')}` : 'console limpo');
  if (erros.length) codigo = 1;
} catch (e) {
  console.error(e);
  codigo = 1;
} finally {
  await navegador?.close();
  servidor.close();
  if (trava) await rmdir(trava).catch(() => undefined);
}
process.exit(codigo);
