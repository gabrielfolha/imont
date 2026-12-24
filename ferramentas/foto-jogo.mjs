// Abre o jogo compilado (dist/) numa subpasta, como no GitHub Pages, dirige por script e tira fotos.
// Uso: node ferramentas/foto-jogo.mjs <roteiro> [largura] [altura] [proporcao]
//   IMONT_SEM_LIMITE=1 solta o limite de 60 quadros, para medir a folga real
//   IMONT_FRIO=1 muda um número em cada shader: a placa de vídeo compila tudo de novo, como na primeira visita
//   IMONT_REDE=1.5 entrega os arquivos a 1,5 MB por segundo, somando todos, com o código comprimido como no GitHub Pages
//   IMONT_CONSULTA='?cidade' abre o jogo com essa consulta no endereço; sem ela, os roteiros das fases antigas abrem com ?fases
//   e os outros como quem entra no site
//   roteiros em ferramentas/roteiros-jogo.mjs; fotos em ferramentas/saida/jogo-*.png
import { rmdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { mkdir, readFile, rmdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { transformWithOxc } from 'vite';
import * as daCalcada from './roteiros-calcada.mjs';
import * as doCenario from './roteiros-cenario.mjs';
import * as daCidade from './roteiros-cidade.mjs';
import * as doDia from './roteiros-dia.mjs';
import * as daHistoria from './roteiros-historia.mjs';
import * as dasMissoes from './roteiros-jogo.mjs';
import * as deIndicar from './roteiros-indicar.mjs';
import * as doRitmo from './roteiros-ritmo.mjs';
import * as doJogador from './roteiros-jogador.mjs';
import * as doMapa from './roteiros-mapa.mjs';
import * as daPintura from './roteiros-pintura.mjs';
import * as dosPassos from './roteiros-passos.mjs';
import * as doPosto from './roteiros-posto.mjs';
import * as daRe from './roteiros-re.mjs';
import * as doTranco from './roteiros-tranco.mjs';
import * as doMundoUnico from './roteiros-unico.mjs';
import * as daVida from './roteiros-vida.mjs';
import * as doCentro from './roteiros-centro.mjs';
import * as daCasa from './roteiros-casa.mjs';
import * as daNoite from './roteiros-noite.mjs';
import * as dasTexturas from './roteiros-texturas.mjs';
import * as doComercio from './roteiros-comercio.mjs';
import * as doDestino from './roteiros-destino.mjs';
import * as deJuntos from './roteiros-junto.mjs';
import * as daRuaJunta from './roteiros-rua-junta.mjs';
import * as daReplica from './roteiros-replica.mjs';
import * as dosInteriores from './roteiros-interiores.mjs';
import * as doPersonagem from './roteiros-personagem.mjs';

// um por linha, para dois ramos não brigarem pela mesma
const roteiros = {
  ...dasMissoes,
  ...daCasa,
  ...doCenario,
  ...daCidade,
  ...doDia,
  ...daHistoria,
  ...doMundoUnico,
  ...doPosto,
  ...deIndicar,
  ...doRitmo,
  ...doJogador,
  ...daRe,
  ...daVida,
  ...doMapa,
  ...daCalcada,
  ...daPintura,
  ...doTranco,
  ...dosPassos,
  ...doCentro,
  ...daNoite,
  ...dasTexturas,
  ...doComercio,
  ...doDestino,
  ...deJuntos,
  ...daRuaJunta,
  ...daReplica,
  ...dosInteriores,
  ...doPersonagem,
};

/** Jogam as fases antigas, que não estão mais no menu. */
const dasFases = { ...dasMissoes, ...deIndicar, ...doJogador, ...daRe };

const raiz = fileURLToPath(new URL('..', import.meta.url));
const [nome = 'geral', largura = '1440', altura = '900', proporcao = '1'] = process.argv.slice(2);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };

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

/** Fila de uma linha só: cada pedaço espera a vez dele, de qualquer arquivo. */
const porMs = Number(process.env.IMONT_REDE ?? 0) * 1000;
let livre = 0;
async function entregar(res, corpo, tipo) {
  if (!porMs) return res.writeHead(200, { 'content-type': tipo }).end(corpo);
  const cabe = /javascript|css|wasm|html/.test(tipo);
  const dados = cabe ? gzipSync(corpo) : corpo;
  res.writeHead(200, { 'content-type': tipo, 'content-length': dados.length, ...(cabe && { 'content-encoding': 'gzip' }) });
  for (let i = 0; i < dados.length; i += 16384) {
    const agora = performance.now();
    livre = Math.max(livre, agora) + 16384 / porMs;
    await new Promise((r) => setTimeout(r, livre - agora));
    res.write(dados.subarray(i, i + 16384));
  }
  res.end();
}

await travar();
const servidor = createServer(async (req, res) => {
  const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (caminho === '/imont') return void res.writeHead(301, { location: '/imont/' }).end();
  const arquivo = normalize(caminho.replace(/^\/imont\//, '')) || 'index.html';
  try {
    if (!caminho.startsWith('/imont/') || arquivo.startsWith('..')) throw new Error('fora da pasta');
    const corpo = await readFile(join(raiz, 'dist', arquivo === '.' ? 'index.html' : arquivo));
    await entregar(res, corpo, TIPOS[extname(arquivo)] ?? 'text/html');
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
let navegador;
let codigo = 0;
const erros = [];
// um roteiro preso não segura o navegador, nem a trava dos outros
const LIMITE = Number(process.env.IMONT_LIMITE ?? 180);
setTimeout(() => {
  console.error(`o roteiro ${nome} passou de ${LIMITE} segundos: desisti`);
  if (trava) rmdirSync(trava);
  process.exit(2);
}, LIMITE * 1000).unref();
try {
  navegador = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.IMONT_SEM_LIMITE ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
  // um roteiro pode abrir outra aba do mesmo navegador
  const pagina = await (await navegador.newContext({ viewport: { width: Number(largura), height: Number(altura) }, deviceScaleFactor: Number(proporcao) })).newPage();
  // a mesa de som montada antes do clique espera calada: o aviso disso não é erro
  pagina.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/AudioContext was not allowed to start/.test(m.text()) && erros.push(`${m.type()}: ${m.text()}`));
  pagina.on('pageerror', (e) => erros.push(`exceção: ${e.message}`));
  pagina.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && erros.push(`${r.status()} ${r.url()}`));
  // anota o relógio e a CPU de cada quadro desde a abertura, por fora do jogo
  await pagina.addInitScript(() => {
    const quadros = (window.__quadros = []);
    const pedir = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => pedir((t) => {
      const a = performance.now();
      f(t);
      const cpu = performance.now() - a;
      // o Playwright também usa este relógio: um registro por quadro, com a CPU somada
      const u = quadros.at(-1);
      if (u?.[0] === t) u[1] += cpu;
      else quadros.push([t, cpu, window.__imont?.jogo.video.escala]);
    });
  });
  // os roteiros dirigem só com os pedais, e o carro deles é manual; IMONT_CAIXA=carro deixa como quem abre o jogo pela primeira vez
  await pagina.addInitScript((caixa) => {
    if (localStorage.getItem('imont') === null) localStorage.setItem('imont', JSON.stringify({ opcoes: { caixa } }));
  }, process.env.IMONT_CAIXA ?? 'automatico');
  if (process.env.IMONT_FRIO) {
    await pagina.addInitScript((semente) => {
      const P = WebGL2RenderingContext.prototype;
      const original = P.shaderSource;
      P.shaderSource = function (shader, texto) {
        const novo = `if (${this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER ? 'gl_FragCoord.x < -' : 'float(gl_VertexID) < -'}${semente}) return;`;
        original.call(this, shader, texto.replace(/void main\(\)\s*\{/, (m) => `${m} ${novo}`));
      };
    }, (1000 + Math.random() * 9000).toFixed(4));
  }
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/imont/${process.env.IMONT_CONSULTA || (dasFases[nome] === roteiros[nome] ? '?fases' : '')}`);
  await pagina.waitForFunction(() => window.__imont && window.__imont.jogo.vida !== null, null, { timeout: 60_000 });
  const piloto = await transformWithOxc(await readFile(join(raiz, 'testes/piloto.ts'), 'utf8'), 'piloto.ts');
  await pagina.evaluate(async (codigoPiloto) => {
    window.__piloto = await import(URL.createObjectURL(new Blob([codigoPiloto], { type: 'text/javascript' })));
  }, piloto.code);
  if (nome !== 'fluidez' && nome !== 'rede') await pagina.waitForTimeout(1200);
  console.log('gpu:', await pagina.evaluate(() => window.__imont.estado.gpu));
  const foto = (n) => pagina.screenshot({ path: join(raiz, `ferramentas/saida/jogo-${n}.png`) });
  await roteiros[nome]({ pagina, foto });
  console.log(erros.length ? `CONSOLE:\n${[...new Set(erros)].join('\n')}` : 'console limpo');
  if (erros.length) codigo = 1;
} catch (e) {
  console.error(e);
  if (erros.length) console.error(`CONSOLE:\n${[...new Set(erros)].join('\n')}`);
  codigo = 1;
} finally {
  await navegador?.close();
  servidor.close();
  if (trava) await rmdir(trava).catch(() => undefined);
}
process.exit(codigo);
