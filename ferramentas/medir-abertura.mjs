// Quanto demora a primeira abertura com internet lenta: navegador vazio, com a compressão e a validade de cache do GitHub Pages.
// TUDO=1 mostra a hora de cada passo e de cada arquivo.
// Uso: node ferramentas/medir-abertura.mjs [megabytes por segundo] [consulta]; sem consulta, como quem entra no site. ?fases mede as antigas
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const [rede = '1.5', consulta = ''] = process.argv.slice(2);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };
const COMPRIME = new Set(['.html', '.js', '.css', '.wasm', '.json', '.txt']);
/** Ida e volta até o servidor, em ms. */
const LATENCIA = 60;

let bytes = 0;
const chegadas = [];
const servidor = createServer(async (req, res) => {
  const arquivo = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/imont\//, '')) || 'index.html';
  try {
    if (arquivo.startsWith('..')) throw new Error('fora da pasta');
    const nome = arquivo === '.' || arquivo === '/' ? 'index.html' : arquivo;
    const cru = await readFile(join(raiz, 'dist', nome));
    const corpo = COMPRIME.has(extname(nome)) ? gzipSync(cru) : cru;
    bytes += corpo.length;
    res.writeHead(200, { 'cache-control': 'max-age=600', 'content-type': TIPOS[extname(nome)] ?? 'text/html', ...(corpo !== cru && { 'content-encoding': 'gzip' }) }).end(corpo);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
let navegador;
let codigo = 0;
const erros = [];
let pagina;
try {
  navegador = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  pagina = await navegador.newPage({ viewport: { width: 1440, height: 900 } });
  // a mesa de som montada antes do clique espera calada: o aviso disso não é erro
  pagina.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/AudioContext was not allowed to start/.test(m.text()) && erros.push(m.text()));
  pagina.on('pageerror', (e) => erros.push(e.message));
  const cdp = await pagina.context().newCDPSession(pagina);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LATENCIA, downloadThroughput: Number(rede) * 1e6, uploadThroughput: 1e6 });
  const inicio = performance.now();
  const s = () => ((performance.now() - inicio) / 1000).toFixed(1).padStart(5);
  pagina.on('requestfinished', (r) => chegadas.push([s(), new URL(r.url()).pathname]));
  await mkdir(join(raiz, 'ferramentas/saida'), { recursive: true });
  const foto = (n) => pagina.screenshot({ path: join(raiz, `ferramentas/saida/abertura-${n}.png`) });
  await pagina.addInitScript(() => {
    window.__passos = [];
    let antes = '';
    new MutationObserver(() => {
      const t = document.querySelector('.carregando p')?.textContent ?? '';
      if (t && t !== antes) window.__passos.push([(performance.now() / 1000).toFixed(1), (antes = t)]);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/imont/${consulta}`, { waitUntil: 'commit' });
  await pagina.waitForSelector('.carregando');
  console.log(s(), 's  tela de abertura');
  await pagina.waitForFunction(() => window.__imont && document.querySelector('.carregando')?.classList.contains('sumindo') !== false, null, { timeout: 40_000, polling: 50 });
  console.log(s(), 's  menu pronto,', (bytes / 1e6).toFixed(1), 'MB pedidos');
  await foto('menu');
  if (process.env.TUDO) console.log(JSON.stringify(await pagina.evaluate(() => [window.__passos, window.__imont.estado.carregamento])));
  const fases = consulta.includes('fases');
  if (!consulta || fases || consulta.includes('mundo')) {
    await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
    // a apresentação da missão se pula; no mundo único ele já está na rua
    if (fases) await pagina.keyboard.press('Enter');
    await pagina.waitForFunction(() => window.__imont.estado.tela === 'jogando', null, { timeout: 12_000, polling: 50 });
    console.log(s(), fases ? 's  dirigindo' : 's  na rua');
    await foto('dirigindo');
  }
  // maior espera entre dois quadros enquanto as texturas ainda chegam
  const pior = pagina.evaluate(() => new Promise((ok) => {
    let [antes, m, n] = [performance.now(), 0, 0];
    const fim = antes + 8000;
    const f = (t) => { m = Math.max(m, t - antes); n += t - antes > 34; antes = t; t < fim ? requestAnimationFrame(f) : ok([m, n]); };
    requestAnimationFrame(f);
  }));
  await pagina.waitForLoadState('networkidle', { timeout: 120_000 });
  const texturas = chegadas.filter(([, u]) => u.includes('/texturas/'));
  console.log(texturas.at(-1)?.[0], 's  última textura,', (bytes / 1e6).toFixed(1), 'MB ao todo');
  const [maior, tropecos] = await pior;
  console.log('pior quadro nos 8 s depois de começar:', maior.toFixed(0), 'ms;', tropecos, 'acima de 34 ms');
  await foto('completa');
  if (process.env.TUDO) for (const c of chegadas) console.log(...c);
  console.log(erros.length ? `CONSOLE:\n${[...new Set(erros)].join('\n')}` : 'console limpo');
  codigo = erros.length ? 1 : 0;
} catch (e) {
  console.error(e);
  await pagina?.screenshot({ path: join(raiz, 'ferramentas/saida/abertura-erro.png') }).catch(() => undefined);
  console.error('tela:', await pagina?.evaluate(() => window.__imont?.estado.tela).catch(() => 'sem resposta'));
  if (erros.length) console.error(`CONSOLE:\n${[...new Set(erros)].join('\n')}`);
  codigo = 1;
} finally {
  await navegador?.close();
  servidor.close();
}
process.exit(codigo);
