// O turno do manobrista jogado do começo ao fim: as escolhas pelo teclado de verdade, o caminho pelo planejador.
import { umaPeca } from './peca-unica.mjs';

/** Multiplica o que cada espera aguenta, para máquina lenta. */
const PACIENCIA = Number(process.env.IMONT_PACIENCIA ?? 1);

/** Leva o planejador e o motorista de prova para dentro da página. */
export async function levarGuia(pagina) {
  await pagina.evaluate(async (texto) => { window.__rota = await import(URL.createObjectURL(new Blob([texto], { type: 'text/javascript' }))); }, await umaPeca('quem-trabalha.ts'));
}

const lendo = (pagina) => pagina.evaluate(() => {
  const { jogo, estado } = window.__imont;
  const { frota } = jogo.partida ?? jogo.passeio;
  const e = jogo.expediente;
  const { turno: t, plantao } = e ?? {};
  const { quem } = jogo.aPe;
  return {
    tela: estado.tela, modo: quem.modo, pedidos: t?.pedidos.map((p) => `${p.tipo} ${p.visita.id}`), clientes: t && Object.fromEntries(t.visitas.map((v) => [v.id, `${v.fase} ${e.recepcao.estado(v) ?? ''}`.trim()])),
    presos: plantao?.presos.map((c) => plantao.de(c)?.id), fila: t?.temFila, ganho: t?.ganho, toques: t?.toques, tempo: Math.round(t?.tempo ?? 0), carros: frota.carros.length,
    pe: [quem.x, quem.z].map((v) => +v.toFixed(1)), carro: [estado.x, estado.z].map((v) => +v.toFixed(1)), fps: Math.round(estado.fps), gpu: +(estado.gpuMs ?? 0).toFixed(1),
    aviso: document.querySelector('.aviso.visivel')?.textContent, dica: document.querySelector('.dicaTecla.visivel span')?.textContent,
  };
});

/** Espera uma condição do turno, escrita como função de (expediente, jogo). */
const ate = (pagina, f, segundos = 25) => pagina.waitForFunction(`(() => { const { jogo } = window.__imont; const e = jogo.expediente; return (${f})(e, jogo); })()`, null, { timeout: segundos * 1000 * PACIENCIA });
const modo = (pagina, x) => ate(pagina, `(e, j) => j.aPe.quem.modo === '${x}'`, 20);
const tecla = (pagina, t) => pagina.keyboard.press(t, { delay: 90 });

/** Passa segundos do jogo mais depressa que o relógio, sem desenhar. Com a tela parada, não passa nada. Devolve quantos passaram. */
export const passar = async (pagina, segundos) => {
  const foi = await pagina.evaluate((s) => {
    const { jogo } = window.__imont;
    let t = 0;
    for (; t < s && jogo.tela === 'jogando'; t += 1 / 60) jogo.quadro(1 / 60, false);
    return t;
  }, segundos);
  // o quadro desenhado busca a rua nova e mostra a história
  await pagina.waitForTimeout(foi ? 16 : 150);
  return foi;
};

/** Parado tantos segundos atrás de quem apareceu no caminho, ele pensa outro; parado por qualquer outra coisa, dá mais tempo. */
const [CANSA, TRAVADO] = [6, 12];

/**
 * Leva o carro em que está até onde o serviço pede, de olho em quem aparece no caminho depois de pensado. Preso, refaz a conta de
 * onde está; com o bico na rua, antes dá ré um pouco para a fila passar.
 */
async function dirigir(pagina, meio) {
  let porque = '';
  for (let vez = 0; vez < 8; vez++) {
    const semCaminho = await pagina.evaluate(() => {
      const { jogo } = window.__imont;
      const { plantao } = jogo.expediente;
      const R = window.__rota;
      // na cidade quem roda é o passeio
      const p = jogo.partida ?? jogo.passeio;
      const s = window.__servico;
      window.__imont.comandar({ frente: 0, tras: 0, freioMao: 1 });
      window.__motorista = { pronto: false };
      try {
        window.__motorista = R.motorista(plantao.turno, s.carro, R.caminhoDo(plantao, s), 1 / 240);
      } catch (e) {
        return String(e?.message ?? e);
      }
      const m = window.__motorista;
      const olhos = new R.Olhos(p.dele, p.frota);
      let sentido = 0;
      window.__barrado = false;
      window.__imont.comandar(() => {
        if (m.pronto) return {};
        window.__barrado = sentido !== 0 && !!olhos.barrado(sentido);
        if (window.__barrado) return { frente: 0, tras: 0, freioMao: 1 };
        const c = m.comando(p);
        const v = p.carro.velocidade;
        if (c.frente > 0.05 && v > -0.05) sentido = 1;
        else if (c.tras > 0.05 && v < 0.05) sentido = -1;
        return c;
      });
      return '';
    });
    // alguém ainda manobra ali em volta: espera um pouco e olha de novo
    if (semCaminho) {
      porque = semCaminho;
      await passar(pagina, 5);
      continue;
    }
    const onde = () => pagina.evaluate(() => { const { x, z } = window.__imont.estado; return { x, z, pronto: window.__motorista.pronto, barrado: window.__barrado }; });
    let [antes, preso] = [await onde(), 0];
    for (let s = 0; s < 240 && preso < (antes.barrado ? CANSA : TRAVADO); s += 2) {
      await passar(pagina, 2);
      const agora = await onde();
      if (agora.pronto) return void (await pagina.evaluate(() => window.__imont.comandar(null)));
      preso = Math.hypot(agora.x - antes.x, agora.z - antes.z) < 0.05 ? preso + 2 : 0;
      antes = agora;
      if (s === 8 && !vez) await meio?.();
    }
    porque = antes.barrado ? 'alguém no caminho' : 'parado sem motivo à vista';
    if (antes.barrado) continue;
    // com o bico na rua a fila não anda: volta dois metros, se dá, puxa o freio de mão e deixa passar
    const volta = await pagina.evaluate(() => {
      const { jogo } = window.__imont;
      const { cambio, carro } = jogo.partida ?? jogo.passeio;
      const ia = cambio.marcha;
      const da = ia === 'D' && window.__rota.podeVoltar(jogo.expediente.plantao, window.__servico, 2.5);
      window.__imont.comandar(() => {
        if (!da) return { frente: 0, tras: 0.5, freioMao: 1 };
        if (cambio.marcha === 'R') return { frente: Math.min(0.5, Math.max(0, 0.3 + (1 + carro.velocidade) * 0.3)), tras: 0, freioMao: 0, volante: 0 };
        if (!cambio.esperando) cambio.alternarRe(carro.velocidade);
        return { frente: 0, tras: 0.4, freioMao: 0 };
      });
      return da;
    });
    if (volta) await passar(pagina, 4);
    await pagina.evaluate(() => window.__imont.comandar({ frente: 0, tras: 0.5, freioMao: 1 }));
    await passar(pagina, volta ? 8 : 4);
  }
  await pagina.evaluate(() => window.__imont.comandar(null));
  throw new Error(`o carro não chegou ao fim do caminho: ${await pagina.evaluate(() => `${window.__servico.tipo} ${window.__servico.carro.id}`)}; ${porque}`);
}

/** Põe o manobrista de pé aqui, em coordenadas do mundo, para não ter que atravessar o mapa. */
const POR_DE_PE = '(j, p) => { const { quem, camera } = j.aPe; quem.porEm(p.x, p.z, p.rumo, (p.y ?? j.expediente.turno.sitio.lugar.y) + 1); camera.comecar(p.rumo); }';

/** O próximo serviço, já com ele de pé ao lado do carro. `nada`: todos jantam. `fim`: não há mais turno. */
const servico = (pagina) => pagina.evaluate(`(() => {
  const { jogo } = window.__imont;
  const e = jogo.expediente;
  if (!e || jogo.tela === 'resultado' || e.turno.acabou) return { fim: true };
  const s = (window.__servico = window.__rota.servico(e.plantao));
  if (!s) return { nada: true };
  e.plantao.procurar(s.carro.id);
  (${POR_DE_PE})(jogo, window.__rota.aPeDo(e.plantao, s.carro));
  return { tipo: s.tipo, quem: s.carro.id, de: s.de.id };
})()`);
/** Onde se recebe quem chega, enquanto ainda falta gente. */
export const receber = (pagina) => pagina.evaluate(`(() => {
  const { jogo } = window.__imont;
  const { turno } = jogo.expediente;
  if (turno.visitas.some((v) => v.fase === 'porVir' || v.fase === 'chegando')) (${POR_DE_PE})(jogo, turno.sitio.levar(turno.posto));
})()`);
/** O que cada cliente está fazendo, para fotografar a primeira vez de cada cena. */
const cenas = (pagina) => pagina.evaluate(() => { const e = window.__imont.jogo.expediente; return e ? e.turno.visitas.flatMap((v) => { const s = e.recepcao.estado(v); return s ? [[v.id, s]] : []; }) : []; });

/** Joga o turno que já começou, a pé e de carro, até ele acabar, e fotografa cada momento em que se decide alguma coisa. Precisa do `levarGuia`. */
export async function umTurno({ pagina, foto, nome, id = nome.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '') }) {
  let n = 0;
  const tirar = async (que) => { await foto(`novato-${id}-${String(n++).padStart(2, '0')}-${que}`); console.log(nome, que, JSON.stringify(await lendo(pagina))); };
  const vistas = new Set();
  const olhar = async () => {
    for (const [quem, cena] of await cenas(pagina)) {
      if (vistas.has(cena) || cena === 'jantando' || cena === 'foi') continue;
      vistas.add(cena);
      await pagina.waitForTimeout(400);
      await tirar(`${cena}-${quem}`);
    }
  };
  const fez = [];
  /** Entra, dirige e desce. */
  const levar = async ({ tipo, quem }) => {
    const primeira = !fez.some((f) => f.startsWith(tipo));
    if (primeira && tipo !== 'guardar') {
      await tecla(pagina, 'KeyB');
      await ate(pagina, '(e) => e.quadro.aberto');
      await pagina.waitForTimeout(250);
      await tirar('quadro');
      await tecla(pagina, 'KeyB');
      await ate(pagina, "(e, j) => j.tela === 'jogando'");
    }
    // a mão dele tem de estar neste carro, e não no do lado
    await ate(pagina, `(e, j) => j.aPe.alvo && e.plantao.de(j.aPe.alvo)?.id === '${quem}'`, 8).catch(() => { throw new Error(`ao lado do carro ${quem}, o F não é dele`); });
    await pagina.waitForTimeout(400);
    if (primeira) await tirar(`ao-lado-${quem}`);
    await tecla(pagina, 'KeyF');
    await modo(pagina, 'dentro');
    await pagina.waitForTimeout(900);
    if (primeira) await tirar(`ao-volante-${quem}`);
    await dirigir(pagina, primeira ? async () => { await pagina.waitForTimeout(700); await tirar('meio'); } : null);
    await pagina.waitForTimeout(700);
    await tirar(`parou-${quem}`);
    await tecla(pagina, 'KeyF');
    await modo(pagina, 'aPe');
    await pagina.waitForTimeout(500);
    fez.push(`${tipo} ${quem}`);
  };
  const clientes = await pagina.evaluate(() => window.__imont.jogo.expediente.turno.visitas.length);
  try {
    await receber(pagina);
    // no relógio do turno: um jantar leva uns cinco minutos, e a noite inteira perto de quinze
    for (let espera = 0; ; ) {
      const s = await servico(pagina);
      if (s.fim) break;
      if (s.nada) {
        espera += await passar(pagina, 0.5);
        await olhar();
        if (espera > 900) throw new Error('quinze minutos do jogo sem nada para fazer: alguém não chega ou não pede');
        continue;
      }
      if (fez.length >= clientes * 4) throw new Error(`anda em círculos: ${fez.join(', ')}`);
      espera = 0;
      await levar(s);
      await receber(pagina);
      await olhar();
    }
    // no mapa próprio, o cartão do fim; na cidade, o turno sai de cena
    await ate(pagina, "(e, j) => !e || j.tela === 'resultado'");
  } catch (e) {
    // de cima, para ver em que ele parou
    await pagina.evaluate(() => { window.__imont.comandar(null); window.__imont.camera('cima'); });
    await pagina.waitForTimeout(600);
    await tirar('travou-de-cima');
    // quem continua o dia depois disto dirige com a câmera de sempre
    await pagina.evaluate(() => window.__imont.camera('atras'));
    throw e;
  }
  await pagina.waitForTimeout(400);
  await tirar('fim');
  console.log(nome, 'serviços:', fez.join(', '));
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

/** Do menu para a rua, a pé até o quadro de chaves, F, e o turno de IMONT_DIA (de 1 a 5) começa. Devolve o dia. */
export async function comecarNaCidade({ pagina, foto }) {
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
  return n;
}

/** O turno dentro da cidade, do quadro de chaves até o cartão do fim. */
export async function naCidade({ pagina, foto }) {
  const n = await comecarNaCidade({ pagina, foto });
  await umTurno({ pagina, foto, nome: `dia ${n}`, id: `cidade${n}` });
  await pagina.waitForFunction(() => window.__imont.jogo.tela === 'jogando');
  await pagina.waitForTimeout(500);
  await foto(`cidade-${n}-cartao`);
  console.log('depois', await pagina.evaluate(() => { const { jogo } = window.__imont; const { rotina, motor, parados } = jogo.historia; const { x, z } = jogo.aPe.quem; return JSON.stringify({ turno: rotina.dia.turno, feitos: rotina.dia.feitos, dinheiro: motor.caderno.dinheiro, meu: parados.meu, carros: jogo.passeio.frota.carros.length, modo: jogo.aPe.quem.modo, x, z }); }));
}
