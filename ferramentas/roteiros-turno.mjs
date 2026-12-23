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
  const t = jogo.expediente?.turno;
  return { tela: estado.tela, pedido: t?.pedido.tipo, cliente: t?.cliente.id, atual: t?.atual?.id, ganho: t?.ganho, acabou: t?.acabou, x: +estado.x.toFixed(1), z: +estado.z.toFixed(1) };
});

const espere = (pagina, tela) => pagina.waitForFunction((x) => window.__imont.jogo.tela === x, tela, { timeout: 20_000 });

/** Dirige o carro atual até onde o pedido quer (ou até uma vaga livre, se `tirar`), mais rápido que o relógio. `fotos` são metros já andados em que se para e olha. */
async function dirigir(pagina, tirar, meio) {
  await pagina.evaluate((fora) => {
    const { jogo } = window.__imont;
    const { turno } = jogo.expediente;
    const c = turno.atual;
    const R = window.__rota;
    const trechos = fora || turno.pedido.tipo === 'guardar' ? R.guardar(turno, c) : R.trazer(turno);
    turno.atual = c;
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

const tecla = (pagina, t) => pagina.keyboard.press(t, { delay: 90 });

/** Joga os turnos pedidos em IMONT_TURNOS (nomes do menu, com |) e fotografa cada momento em que se decide alguma coisa. */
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
    for (let vez = 0; vez < 12; vez++) {
      let l = await lendo(pagina);
      if (l.tela === 'resultado') break;
      let outro = false;
      if (l.tela === 'chaves') {
        await tirar('chaves');
        const mexer = await pagina.evaluate(() => { const { turno } = window.__imont.jogo.expediente; const de = turno.atual; const r = window.__rota.naFrente(turno); turno.atual = de; return r; });
        outro = mexer.length > 0;
        const quem = outro ? mexer[0] : l.cliente;
        await pagina.locator(`[data-carro='${quem}']`).focus();
        await tecla(pagina, 'Enter');
        await espere(pagina, 'jogando');
        await pagina.waitForTimeout(1500);
      }
      await tirar(outro ? 'outro' : 'comeco');
      await pagina.evaluate(() => window.__imont.camera('motorista'));
      await pagina.waitForTimeout(700);
      await tirar('dentro');
      await pagina.evaluate(() => window.__imont.camera('atras'));
      await dirigir(pagina, outro, vez === 0 ? async () => { await pagina.waitForTimeout(900); await tirar('meio'); } : null);
      await pagina.waitForTimeout(900);
      await tirar('parou');
      await tecla(pagina, 'Space');
      await pagina.waitForTimeout(1300);
      await tirar('largou');
      if (outro) {
        await tecla(pagina, 'KeyE');
        await espere(pagina, 'chaves');
        await pagina.waitForTimeout(300);
      } else {
        await pagina.waitForFunction(() => window.__imont.jogo.expediente.turno.resolvido === false || window.__imont.jogo.tela === 'resultado', null, { timeout: 15_000 });
        await pagina.waitForTimeout(2600);
      }
    }
    await tirar('fim');
  }
}
