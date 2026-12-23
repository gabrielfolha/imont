// Joga pelo menu, do começo ao fim, só com cliques e teclas de verdade. A porta de teste serve para ler, nunca para mexer.
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/** Leva para a página quem decide que teclas apertar. */
async function sentarJogador(pagina) {
  const entry = fileURLToPath(new URL('../testes/jogador.ts', import.meta.url));
  const saida = await build({ configFile: false, logLevel: 'silent', build: { write: false, minify: false, lib: { entry, formats: ['es'], fileName: 'jogador' } } });
  const { code } = [saida].flat()[0].output[0];
  await pagina.evaluate(async (texto) => {
    const { Jogador } = await import(URL.createObjectURL(new Blob([texto], { type: 'text/javascript' })));
    const quem = new Jogador(window.__imont.jogo);
    window.__jogador = { comecar: () => (window.__jogador.vontades = quem.turno()), agora: () => window.__jogador.vontades.next() };
  }, code);
}

const lendo = (pagina) => pagina.evaluate(() => {
  const { jogo, estado } = window.__imont;
  const { turno, plantao } = jogo.expediente ?? {};
  const texto = (s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim();
  return JSON.stringify({
    tela: estado.tela, modo: jogo.aPe.quem.modo, tempo: Math.round(turno?.tempo ?? 0), toques: turno?.toques, presos: plantao?.presos.map((c) => plantao.rotulo(c).carro),
    painel: texto('.missao.turno'), dica: texto('.dicaTecla.visivel'), aviso: texto('.aviso.visivel'), x: +estado.x.toFixed(1), z: +estado.z.toFixed(1),
  });
});

/** Aperta e solta no teclado o que ele quer, instante a instante, até ele terminar. */
async function jogar(pagina, foto) {
  const apertadas = new Set();
  const deixar = async (quer) => {
    for (const t of [...apertadas]) if (!quer.includes(t)) { apertadas.delete(t); await pagina.keyboard.up(t); }
    for (const t of quer) if (!apertadas.has(t)) { apertadas.add(t); await pagina.keyboard.down(t); }
  };
  await pagina.evaluate(() => void window.__jogador.comecar());
  try {
    for (;;) {
      const { value, done } = await pagina.evaluate(() => window.__jogador.agora());
      await deixar(done ? [] : value.teclas);
      if (done) return;
      if (value.foto) await foto(value.foto);
    }
  } finally {
    await deixar([]);
  }
}

/** Joga o turno de IMONT_TURNO (nome do menu), a pé e de carro. No começo, abre e fecha o quadro de chaves, só para olhar. */
export async function jogador({ pagina, foto: tirar }) {
  await sentarJogador(pagina);
  const nome = process.env.IMONT_TURNO ?? 'Vaga dupla';
  const id = nome.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '');
  let n = 0;
  const foto = async (que) => { await tirar(`jogador-${id}-${String(n++).padStart(2, '0')}-${que}`); console.log(que, await lendo(pagina)); };
  await pagina.getByRole('button', { name: nome }).click();
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  await pagina.waitForFunction(() => window.__imont.jogo.tela === 'jogando' && window.__imont.jogo.expediente, null, { timeout: 30_000 });
  await pagina.waitForTimeout(1500);
  await foto('comeco');
  await pagina.keyboard.press('KeyB', { delay: 60 });
  await pagina.waitForTimeout(400);
  await foto('quadro');
  await pagina.keyboard.press('KeyB', { delay: 60 });
  await pagina.waitForTimeout(400);
  try {
    await jogar(pagina, foto);
  } catch (e) {
    await foto('travou');
    throw e;
  }
  await pagina.waitForTimeout(900);
  await foto('fim');
}
