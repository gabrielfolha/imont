// O turno do manobrista jogado do começo ao fim: as escolhas pelo teclado de verdade, o caminho pelo planejador.
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/** Leva o planejador e o motorista de prova para dentro da página. */
async function levarGuia(pagina) {
  const entry = fileURLToPath(new URL('../testes/rota-turno.ts', import.meta.url));
  const saida = await build({ configFile: false, logLevel: 'silent', build: { write: false, minify: false, lib: { entry, formats: ['es'], fileName: 'rota' } } });
  const { code } = [saida].flat()[0].output[0];
  await pagina.evaluate(async (texto) => { window.__rota = await import(URL.createObjectURL(new Blob([texto], { type: 'text/javascript' }))); }, code);
}

const lendo = (pagina) => pagina.evaluate(() => {
  const { jogo, estado } = window.__imont;
  const { turno: t, plantao } = jogo.expediente ?? {};
  return {
    tela: estado.tela, modo: jogo.aPe.quem.modo, pedido: t?.pedido.tipo, cliente: t?.cliente.id, atual: t?.atual?.id, chaves: [...(plantao?.naMao ?? [])].map((c) => c.id), destino: plantao?.destino?.que,
    ganho: t?.ganho, tempo: Math.round(t?.tempo ?? 0), carros: jogo.partida.frota.carros.length, x: +estado.x.toFixed(1), z: +estado.z.toFixed(1), aviso: document.querySelector('.aviso.visivel')?.textContent, dica: document.querySelector('.dicaTecla.visivel span')?.textContent,
  };
});

const modo = (pagina, x) => pagina.waitForFunction((m) => window.__imont.jogo.aPe.quem.modo === m, x, { timeout: 20_000 });
const tecla = (pagina, t) => pagina.keyboard.press(t, { delay: 90 });

/** Dirige o carro em que está até onde o pedido quer (ou até uma vaga livre, se `tirar`), mais rápido que o relógio. */
async function dirigir(pagina, tirar, meio) {
  await pagina.evaluate((fora) => {
    const { jogo } = window.__imont;
    const { turno, plantao } = jogo.expediente;
    const c = plantao.de(jogo.partida.dele);
    const R = window.__rota;
    const trechos = fora || turno.pedido.tipo === 'guardar' ? R.guardar(turno, c) : R.trazer(turno);
    const m = (window.__motorista = R.motorista(c, trechos, 1 / 240));
    window.__imont.comandar(() => (m.pronto ? {} : m.comando(jogo.partida)));
  }, tirar);
  for (let i = 0; i < 90; i++) {
    const pronto = await pagina.evaluate(() => { window.__imont.simular(4); return window.__motorista.pronto; });
    if (i === 2 && meio) await meio();
    if (pronto) break;
  }
  await pagina.evaluate(() => window.__imont.comandar(null));
}

/** Põe o manobrista a uns passos deste carro, para não ter que atravessar o mapa a pé. Devolve se a porta tem espaço. */
const chegarPerto = (pagina, id) => pagina.evaluate((quem) => {
  const { jogo } = window.__imont;
  const { plantao, turno } = jogo.expediente;
  const c = plantao.carro(turno.carro(quem));
  const [x, y, z] = c.objeto.pos;
  const rumo = 2 * Math.atan2(c.objeto.rot[1], c.objeto.rot[3]);
  const f = 3.6;
  jogo.aPe.quem.porEm(x + f * Math.sin(rumo), z + f * Math.cos(rumo), rumo + Math.PI, y + 1);
  jogo.aPe.camera.comecar(rumo + Math.PI);
}, id);

/** Joga os turnos pedidos em IMONT_TURNOS (nomes do menu, com |), a pé e de carro, e fotografa cada momento em que se decide alguma coisa. */
export async function novato({ pagina, foto }) {
  await levarGuia(pagina);
  for (const nome of (process.env.IMONT_TURNOS ?? 'Primeiro cliente').split('|')) {
    const id = nome.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '');
    let n = 0;
    const tirar = async (que) => { await foto(`novato-${id}-${String(n++).padStart(2, '0')}-${que}`); console.log(nome, que, JSON.stringify(await lendo(pagina))); };
    await pagina.evaluate(() => { document.querySelector('.cartao')?.parentElement.remove(); window.__imont.jogo.menu.mostrar(false); window.__imont.jogo.tela = 'menu'; });
    await pagina.getByRole('button', { name: nome }).click();
    await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
    await pagina.waitForTimeout(2600);
    await tirar('comeco');
    for (let vez = 0; vez < 12; vez++) {
      let l = await lendo(pagina);
      if (l.tela === 'resultado') break;
      // o que falta tirar da frente, se é para buscar
      const mexer = l.pedido === 'buscar' ? await pagina.evaluate(() => { const { turno } = window.__imont.jogo.expediente; const de = turno.atual; const r = window.__rota.naFrente(turno); turno.atual = de; return r; }) : [];
      const outro = mexer.length > 0;
      const quem = outro ? mexer[0] : l.cliente;
      if (!l.chaves.includes(quem)) {
        if (l.tela !== 'chaves') {
          await pagina.evaluate(() => { const { quem: q, camera } = window.__imont.jogo.aPe; q.porEm(1.9, -1.3, 0, 1.3); camera.comecar(0); });
          await pagina.waitForTimeout(500);
          await tirar('no-quadro');
          await tecla(pagina, 'KeyF');
          await pagina.waitForTimeout(300);
        }
        await tirar('chaves');
        await pagina.locator(`[data-carro='${quem}']`).focus();
        await tecla(pagina, 'Enter');
        await pagina.waitForTimeout(500);
        await tirar('com-a-chave');
      }
      await chegarPerto(pagina, quem);
      await pagina.waitForTimeout(700);
      await tirar('ao-lado');
      await tecla(pagina, 'KeyF');
      await modo(pagina, 'dentro');
      await pagina.waitForTimeout(1200);
      await tirar('sentou');
      await dirigir(pagina, outro, vez === 0 ? async () => { await pagina.waitForTimeout(900); await tirar('meio'); } : null);
      await pagina.waitForTimeout(900);
      await tirar('parou');
      await tecla(pagina, 'KeyF');
      await modo(pagina, 'aPe');
      await tirar('desceu');
      if (outro) continue;
      await pagina.waitForFunction(() => window.__imont.jogo.expediente.turno.resolvido === false || window.__imont.jogo.tela === 'resultado', null, { timeout: 20_000 });
      await pagina.waitForTimeout(700);
      await tirar('depois');
    }
    await tirar('fim');
  }
}
