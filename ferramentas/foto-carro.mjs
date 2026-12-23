/**
 * Tira fotos de um carro para conferência.
 * Uso: node ferramentas/foto-carro.mjs <id> [--cor=#hex] [--acabamento=x] [--roda=id] [--so=nome,nome] [--sufixo=x] [--parado=criarX]
 * Carro ainda fora da garagem: basta existir src/carros/<id>/index.ts com `ficha`, `criar` e `criarEstacionado`; --parado usa o último.
 * Sai em ferramentas/saida/<id>-<foto>.jpg. Abre servidor e navegador próprios e fecha os dois no fim.
 * Várias fotos podem ser pedidas ao mesmo tempo: no máximo VAGAS rodam juntas, as outras esperam a vez.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'ferramentas/saida');
mkdirSync(saida, { recursive: true });
const id = process.argv[2] ?? 'hatch91';
const op = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));

const VAGAS = 3;
/** Espera uma das vagas e devolve o número dela. Vaga de processo que já morreu é retomada. */
async function pegarVaga() {
  for (;;) {
    for (let i = 0; i < VAGAS; i++) {
      const arq = join(tmpdir(), `foto-carro-${i}.pid`);
      try {
        writeFileSync(arq, String(process.pid), { flag: 'wx' });
        process.on('exit', () => rmSync(arq, { force: true }));
        for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
        return i;
      } catch {
        try {
          process.kill(Number(readFileSync(arq, 'utf8')), 0);
        } catch (e) {
          if (e.code === 'ESRCH') rmSync(arq, { force: true });
        }
      }
    }
    await new Promise((r) => setTimeout(r, 700 + Math.random() * 600));
  }
}
const vaga = await pegarVaga();
const porta = Number(op.porta ?? 5191 + vaga);

const FOTOS = {
  frente34: { de: [3.3, 1.45, 5.2], para: [0.05, 0.62, 0.35], fov: 32 },
  tras34: { de: [3.5, 1.6, -5.0], para: [0.05, 0.62, -0.3], fov: 32 },
  lateral: { de: [12, 0.72, 0.1], para: [0, 0.72, 0.1], orto: 1.3 },
  frente: { de: [0, 0.95, 9.5], para: [0, 0.68, 0], fov: 14 },
  traseira: { de: [0, 0.95, -9.5], para: [0, 0.68, 0], fov: 14 },
  cima: { de: [0, 12, 0.1], para: [0, 0, 0.1], orto: 1.3, cima: true },
  ortoFrente: { de: [0, 0.72, 12], para: [0, 0.72, 0], orto: 0.9 },
  ortoTras: { de: [0, 0.72, -12], para: [0, 0.72, 0], orto: 0.9 },
  motorista: { motorista: true, para: [0, -0.13, 1], fov: 70, espelhos: true },
  motoristaEsq: { motorista: true, para: [0.75, -0.2, 1], fov: 50, espelhos: true },
  motoristaDir: { motorista: true, para: [-1.1, -0.12, 0.75], fov: 60, espelhos: true },
  interno: { motorista: true, para: [-0.68, 0.1, 1], fov: 24, espelhos: true },
  motoristaTras: { motorista: true, para: [-0.55, -0.12, -1], fov: 75 },
  roda: { de: [2.2, 0.62, 2.0], para: [0.75, 0.32, 1.18], fov: 26 },
  rodaReta: { de: [6, 0.334, 1.3635], para: [0.8, 0.334, 1.3635], fov: 8.5 },
  rodaT: { de: [2.3, 0.62, -0.6], para: [0.75, 0.34, -1.25], fov: 28 },
  farol: { de: [1.25, 0.95, 3.1], para: [0.5, 0.62, 1.8], fov: 24 },
  lanterna: { de: [1.35, 1.0, -3.1], para: [0.55, 0.68, -1.7], fov: 26 },
  baixa: { de: [2.6, 0.5, 4.2], para: [0.1, 0.55, 0.5], fov: 34 },
  esterco: { de: [2.6, 0.75, 3.6], para: [0.5, 0.42, 1.0], fov: 26, esterco: 0.698 },
  estercoFrente: { de: [0.9, 0.35, 5], para: [0.3, 0.42, 1.0], fov: 20, esterco: 0.698 },
  janela: { de: [2.1, 1.45, 0.9], para: [0.1, 0.85, -0.1], fov: 34 },
  painel: { de: [0.0, 1.17, -0.62], para: [0.14, 0.78, 0.5], fov: 62 },
  vidroTras: { de: [0.9, 1.9, -3.4], para: [0, 0.95, -1.4], fov: 28 },
  teto: { de: [2.6, 2.6, 1.8], para: [0.1, 1.0, 0], fov: 30 },
  aerofolio: { de: [2.1, 1.95, -2.9], para: [0.48, 1.3, -1.35], fov: 13 },
  retrovisor: { de: [2.2, 1.45, 2.2], para: [0.8, 0.98, 0.72], fov: 18 },
  fresta: { de: [2.2, 1.4, 2.2], para: [0.85, 0.82, 0.9], fov: 6 },
  ombro: { de: [3.2, 1.35, 2.6], para: [0.85, 0.9, 1.05], fov: 14 },
  cantoVidro: { motorista: true, para: [0.62, 0.16, 0.42], fov: 22 },
  olharCima: { motorista: true, para: [-0.55, 0.62, 0.8], fov: 62, espelhos: true },
  passageiro: { de: [-0.36, 1.2, -0.25], para: [0.06, 1.0, 0.75], fov: 70, espelhos: true },
  entreBancos: { de: [0, 1.16, -0.75], para: [0, 1.04, 0.25], fov: 72, espelhos: true },
  console: { de: [0.05, 1.1, -0.22], para: [0.01, 0.48, 0.4], fov: 58 },
  consoleTeto: { de: [0, 1.0, -0.12], para: [0, 1.43, 0.22], fov: 60 },
  porta: { de: [0.05, 1.08, -0.15], para: [0.85, 0.76, 0.23], fov: 55 },
  bancos: { de: [0.35, 1.15, 0.35], para: [-0.4, 0.73, -0.2], fov: 58 },
  bancoTras: { de: [-0.1, 1.2, -0.45], para: [0.25, 0.72, -1.1], fov: 62 },
  coluna: { motorista: true, para: [-0.285, -0.315, 0.62], fov: 24 },
  quadro: { de: [0.385, 1.2, 0.05], para: [0.385, 0.92, 0.65], fov: 48 },
  luzes: { de: [2.6, 1.2, -4.4], para: [0.2, 0.7, -1.4], fov: 26, acesas: ['freio', 're', 'setaEsquerda', 'setaDireita', 'farol'], ambiente: 'estudio', intensidade: 0.35 },
  luzesFrente: { de: [2.2, 1.0, 4.6], para: [0.2, 0.62, 1.5], fov: 26, acesas: ['farol', 'setaEsquerda', 'setaDireita'], ambiente: 'estudio', intensidade: 0.35 },
};

const vite = await createServer({ root: raiz, configFile: false, logLevel: 'error', cacheDir: join(saida, `.vite-${vaga}`), server: { port: porta, strictPort: true, hmr: false, watch: null } });
let nav;
try {
  await vite.listen();
  nav = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const pag = await nav.newPage({ viewport: { width: Number(op.l ?? 1280), height: Number(op.a ?? 720) } });
  pag.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[pagina]', m.text().slice(0, 600)));
  pag.on('pageerror', (e) => console.log('[erro]', String(e.stack ?? e).slice(0, 1500)));
  await pag.goto(`http://localhost:${porta}/ferramentas/foto-carro.html`);
  await pag.waitForFunction('window.pronto', undefined, { timeout: 45000 });
  const info = await pag.evaluate(([i, o]) => window.trocar(i, o), [id, { cor: op.cor, acabamento: op.acabamento, roda: op.roda, parado: op.parado }]);
  console.log(JSON.stringify(info));
  const quais = op.so ? op.so.split(',') : Object.keys(FOTOS);
  for (const nome of quais) {
    const f = { ...FOTOS[nome] };
    if (op.ambiente) f.ambiente ??= op.ambiente;
    await pag.evaluate((g) => (g.espelhos ? window.espelhos(g) : window.foto(g)), f);
    await pag.screenshot({ path: join(saida, `${id}-${nome}${op.sufixo ?? ''}.jpg`), type: 'jpeg', quality: 88 });
  }
} finally {
  await nav?.close();
  await vite.close();
}
process.exit(0);
