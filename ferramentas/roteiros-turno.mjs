// O turno do manobrista jogado do começo ao fim: as escolhas pelo teclado de verdade, o caminho pelo planejador.
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/** Leva o planejador e o motorista de prova para dentro da página. */
export async function levarGuia(pagina) {
  const entry = fileURLToPath(new URL('../testes/rota-turno.ts', import.meta.url));
  const saida = await build({ configFile: false, logLevel: 'silent', build: { write: false, minify: false, lib: { entry, formats: ['es'], fileName: 'rota' } } });
  const { code } = [saida].flat()[0].output[0];
  await pagina.evaluate(async (texto) => { window.__rota = await import(URL.createObjectURL(new Blob([texto], { type: 'text/javascript' }))); }, code);
}

const lendo = (pagina) => pagina.evaluate(() => {
  const { jogo, estado } = window.__imont;
  const { frota } = jogo.partida ?? jogo.passeio;
  const e = jogo.expediente;
  const { turno: t, plantao } = e ?? {};
  return {
    tela: estado.tela, modo: jogo.aPe.quem.modo, pedido: t?.pedido.tipo, cliente: t?.cliente.id, cena: e?.recepcao.vez?.estado, presos: plantao?.presos.map((c) => plantao.de(c)?.id), destino: plantao?.destino?.que,
    ganho: t?.ganho, tempo: Math.round(t?.tempo ?? 0), carros: frota.carros.length, x: +estado.x.toFixed(1), z: +estado.z.toFixed(1), fps: Math.round(estado.fps), gpu: +(estado.gpuMs ?? 0).toFixed(1),
    aviso: document.querySelector('.aviso.visivel')?.textContent, dica: document.querySelector('.dicaTecla.visivel span')?.textContent,
  };
});

/** Espera uma condição do turno, escrita como função de (expediente, jogo). */
const ate = (pagina, f, segundos = 25) => pagina.waitForFunction(`(() => { const { jogo } = window.__imont; const e = jogo.expediente; return (${f})(e, jogo); })()`, null, { timeout: segundos * 1000 });
const cena = (pagina, ...quais) => ate(pagina, `(e) => ${JSON.stringify(quais)}.includes(e.recepcao.vez?.estado ?? 'ninguem')`, 40);
const modo = (pagina, x) => ate(pagina, `(e, j) => j.aPe.quem.modo === '${x}'`, 20);
const tecla = (pagina, t) => pagina.keyboard.press(t, { delay: 90 });

/** Dirige o carro em que está até onde o pedido quer (ou até uma vaga livre, se `tirar`), mais rápido que o relógio. */
async function dirigir(pagina, tirar, meio) {
  await pagina.evaluate((fora) => {
    const { jogo } = window.__imont;
    const { turno, plantao } = jogo.expediente;
    // na cidade quem roda é o passeio
    const p = jogo.partida ?? jogo.passeio;
    const c = plantao.de(p.dele);
    const R = window.__rota;
    R.verEstranhos(turno, p.frota.carros);
    const trechos = fora || turno.pedido.tipo === 'guardar' ? R.guardar(turno, c) : R.trazer(turno);
    const m = (window.__motorista = R.motorista(turno, c, trechos, 1 / 240));
    window.__imont.comandar(() => (m.pronto ? {} : m.comando(p)));
  }, tirar);
  let pronto = false;
  for (let i = 0; i < 60 && !pronto; i++) {
    pronto = await pagina.evaluate(() => { window.__imont.simular(4); return window.__motorista.pronto; });
    if (i === 2 && meio) await meio();
  }
  await pagina.evaluate(() => window.__imont.comandar(null));
  if (!pronto) throw new Error('o carro não chegou ao fim do caminho');
}

/** Põe o manobrista de pé aqui, em coordenadas do mundo, para não ter que atravessar o mapa. */
const andarAte = (pagina, onde) => pagina.evaluate((p) => { const { aPe } = window.__imont.jogo; aPe.quem.porEm(p.x, p.z, p.rumo, p.y + 1); aPe.camera.comecar(p.rumo); }, onde);
/** Na calçada, onde se recebe quem chega, esteja o restaurante onde estiver. */
const voltarParaAPorta = async (pagina) => andarAte(pagina, await pagina.evaluate(() => window.__imont.jogo.expediente.turno.sitio.levar({ x: 0.35, y: 0.3, z: -1.45, rumo: -Math.PI / 2 - 0.35 })));
/** O mesmo, a uns passos da frente deste carro. */
const chegarPerto = async (pagina, id) => {
  const p = await pagina.evaluate((quem) => {
    const { plantao, turno } = window.__imont.jogo.expediente;
    const { objeto: { pos: [x, y, z], rot } } = plantao.carro(turno.carro(quem));
    const rumo = 2 * Math.atan2(rot[1], rot[3]);
    return { x: x + 3.6 * Math.sin(rumo), y, z: z + 3.6 * Math.cos(rumo), rumo: rumo + Math.PI };
  }, id);
  await andarAte(pagina, p);
};

/** Joga o turno que já começou, a pé e de carro, até ele acabar, e fotografa cada momento em que se decide alguma coisa. Precisa do `levarGuia`. */
export async function umTurno({ pagina, foto, nome, id = nome.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '') }) {
  let n = 0;
  const tirar = async (que) => { await foto(`novato-${id}-${String(n++).padStart(2, '0')}-${que}`); console.log(nome, que, JSON.stringify(await lendo(pagina))); };
  /** Anda até o carro, entra, dirige e desce. */
  const levar = async (quem, outro, meio) => {
    await chegarPerto(pagina, quem);
    await pagina.waitForTimeout(700);
    await tirar(`ao-lado-${quem}`);
    await tecla(pagina, 'KeyF');
    await modo(pagina, 'dentro');
    await pagina.waitForTimeout(1200);
    await tirar(`ao-volante-${quem}`);
    await dirigir(pagina, outro, meio && (async () => { await pagina.waitForTimeout(900); await tirar('meio'); }));
    await pagina.waitForTimeout(900);
    await tirar('parou');
    await tecla(pagina, 'KeyF');
    await modo(pagina, 'aPe');
  };
  const total = await pagina.evaluate(() => window.__imont.jogo.expediente.turno.escala.pedidos.length);
  try {
    for (let vez = 0; vez < total; vez++) {
      await ate(pagina, `(e) => e.turno.vez === ${vez}`, 60);
      const { pedido, cliente } = await lendo(pagina);
      if (pedido === 'guardar') {
        await cena(pagina, 'vindo');
        await pagina.waitForTimeout(vez ? 2500 : 4200);
        await tirar('vem-vindo');
        await cena(pagina, 'chegando');
        await pagina.waitForTimeout(2200);
        await tirar('desce');
        await cena(pagina, 'comAChave');
        await tirar('com-a-chave');
        await cena(pagina, 'entregando');
        await pagina.waitForTimeout(500);
        await tirar('deu-a-chave');
        await levar(cliente, false, vez === 0);
        await pagina.waitForTimeout(400);
        await tirar('guardou');
        await voltarParaAPorta(pagina);
        continue;
      }
      await cena(pagina, 'esperando');
      await pagina.waitForTimeout(700);
      await tirar('pedido');
      const [preso] = await pagina.evaluate(() => window.__rota.naFrente(window.__imont.jogo.expediente.turno));
      await tecla(pagina, 'KeyB');
      await ate(pagina, '(e) => e.quadro.aberto');
      await pagina.waitForTimeout(250);
      await tirar('quadro');
      await tecla(pagina, 'KeyB');
      await ate(pagina, "(e, j) => j.tela === 'jogando'");
      if (preso) await levar(preso, true, false);
      await levar(cliente, false, false);
      await pagina.waitForTimeout(1500);
      await tirar('acertando');
      await cena(pagina, 'indo');
      await pagina.waitForTimeout(250);
      await tirar('pagou');
      await cena(pagina, 'ninguem');
      await pagina.waitForTimeout(1600);
      await tirar('vai-embora');
      await voltarParaAPorta(pagina);
    }
    // no mapa próprio, o cartão do fim; na cidade, o turno sai de cena
    await ate(pagina, "(e, j) => !e || j.tela === 'resultado'");
  } catch (e) {
    // de cima, para ver em que ele parou
    await pagina.evaluate(() => window.__imont.camera('cima'));
    await pagina.waitForTimeout(600);
    await tirar('travou-de-cima');
    throw e;
  }
  await pagina.waitForTimeout(400);
  await tirar('fim');
}

/** Joga os turnos pedidos em IMONT_TURNOS (nomes do menu, com |), cada um no mapa próprio. */
export async function novato({ pagina, foto }) {
  await levarGuia(pagina);
  for (const nome of (process.env.IMONT_TURNOS ?? 'Primeiro cliente').split('|')) {
    await pagina.evaluate(() => { document.querySelector('.cartao')?.parentElement.remove(); window.__imont.jogo.menu.mostrar(false); window.__imont.jogo.tela = 'menu'; });
    await pagina.getByRole('button', { name: nome }).click();
    await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
    await ate(pagina, "(e, j) => j.tela === 'jogando' && e.plantao.partida");
    await umTurno({ pagina, foto, nome });
  }
}

/** O turno dentro da cidade: do menu para a rua, a pé até o quadro de chaves, F, e o turno de IMONT_DIA (de 1 a 5) até o cartão do fim. */
export async function naCidade({ pagina, foto }) {
  await levarGuia(pagina);
  await pagina.waitForFunction(() => window.__imont.jogo.historia, null, { timeout: 30_000 });
  await pagina.keyboard.press('Enter');
  await pagina.waitForFunction(() => window.__imont.jogo.tela === 'jogando');
  const n = Number(process.env.IMONT_DIA ?? 1);
  // com os turnos anteriores feitos, de pé diante do quadro de chaves e com o carro dele parado mais atrás na rua
  await pagina.evaluate(async (dia) => {
    const { jogo } = window.__imont;
    const { dia: d } = jogo.historia.rotina;
    Object.assign(d, { n: dia === 5 ? 5 : Math.min(dia, 4), turno: 'antes', feitos: [1, 2, 3, 4].filter((v) => v < dia) });
    const { x, y, z, rumo } = jogo.indice.lotes.restaurante;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const em = (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, y: y + 0.3 });
    const [carro, quadro] = [em(-27, -4.9), em(1.9, -1.3)];
    const { passeio, aPe, historia } = jogo;
    jogo.indoPara = { x, z };
    await jogo.cidade.esperar(x, z);
    historia.parados.levarMeu({ x: carro.x, z: carro.z, rumo: rumo + Math.PI / 2 });
    passeio.cambio.estacionar();
    jogo.entrada.puxarFreio();
    aPe.comecar({ x: quadro.x, z: quadro.z, rumo: rumo - Math.PI / 2 }, passeio.mundo.alturaAbaixo(quadro.x, y + 2, quadro.z, 6));
    jogo.indoPara = null;
  }, n);
  await pagina.waitForTimeout(2500);
  await foto(`cidade-${n}-no-quadro`);
  const antes = await pagina.evaluate(() => { const { jogo } = window.__imont; return { dica: document.querySelector('.dicaTecla.visivel span')?.textContent, dinheiro: jogo.historia.motor.caderno.dinheiro, meu: jogo.historia.parados.meu, carros: jogo.passeio.frota.carros.length }; });
  console.log('antes', JSON.stringify(antes));
  await tecla(pagina, 'KeyF');
  await ate(pagina, "(e, j) => j.tela === 'jogando' && e?.plantao.partida");
  await pagina.waitForTimeout(600);
  await umTurno({ pagina, foto, nome: `dia ${n}`, id: `cidade${n}` });
  await pagina.waitForFunction(() => window.__imont.jogo.tela === 'jogando');
  await pagina.waitForTimeout(500);
  await foto(`cidade-${n}-cartao`);
  console.log('depois', await pagina.evaluate(() => { const { jogo } = window.__imont; const { rotina, motor, parados } = jogo.historia; const { x, z } = jogo.aPe.quem; return JSON.stringify({ turno: rotina.dia.turno, feitos: rotina.dia.feitos, dinheiro: motor.caderno.dinheiro, meu: parados.meu, carros: jogo.passeio.frota.carros.length, modo: jogo.aPe.quem.modo, x, z }); }));
}
