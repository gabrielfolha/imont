// Roteiro do "Ir agora": cinco viagens seguidas pelo mapa ao volante e duas a pé. Nada aqui imprime coordenada.

const jogo = (pagina, conta, dado) => pagina.evaluate(conta, dado);

/** O estado logo depois de clarear e um segundo e meio depois: carro no chão, em pé, parado, sem bater. */
const conferir = async (pagina) => {
  const ver = () => jogo(pagina, () => {
    const t = window.__imont;
    const { jogo: j } = t;
    const p = j.passeio;
    const { pos, rot } = p.foto();
    const h = j.historia;
    const [x, , z] = pos;
    const fora = j.aPe.fora;
    const q = j.aPe.quem;
    const em = fora ? { x: q.x, z: q.z } : { x, z };
    const r = j.consulta.ruaPerto(em.x, em.z);
    return {
      y: fora ? q.pe[1] : pos[1], chao: p.mundo.alturaAbaixo(em.x, (fora ? q.pe[1] : pos[1]) + 1.5, em.z, 10), onde: r?.onde ?? 'sem rua',
      emPe: 1 - 2 * (rot[0] ** 2 + rot[2] ** 2), v: Math.abs(p.carro.velocidade), toques: h.mundo.toques, aPe: fora, tela: j.tela,
      blocos: j.cidade.carregados, minuto: h.motor.caderno.dia.minuto, tanque: p.carro.tanque, rua: r?.nome ?? '',
    };
  });
  const antes = await ver();
  await pagina.waitForTimeout(1500);
  const depois = await ver();
  return { antes, depois };
};

/** Faz a viagem já escolhida (`ir` clica ou aperta Enter) e mede até a tela estar limpa. */
async function viajar(pagina, foto, nome, ir) {
  const antes = await jogo(pagina, () => ({ minuto: window.__imont.jogo.historia.motor.caderno.dia.minuto, tanque: window.__imont.jogo.passeio.carro.tanque, toques: window.__imont.jogo.historia.mundo.toques }));
  await jogo(pagina, () => {
    const c = [...document.querySelectorAll('.cortina')].at(-1);
    window.__ida = { de: 0, escura: 0, ate: 0 };
    new MutationObserver((_, o) => {
      if (c.classList.contains('fechada')) window.__ida.escura = performance.now();
      else if (window.__ida.escura) { window.__ida.ate = performance.now(); o.disconnect(); }
    }).observe(c, { attributes: true, attributeFilter: ['class'] });
    window.__ida.de = performance.now();
  });
  await ir();
  const aviso = pagina.locator('.idaMapa p');
  await pagina.waitForTimeout(60);
  if (await aviso.isVisible()) {
    console.log('aviso antes de ir:', await aviso.innerText());
    await foto(`ir-${nome}-aviso`);
    await jogo(pagina, () => (window.__ida.de = performance.now()));
    await ir();
  }
  await pagina.waitForFunction(() => window.__ida.ate, null, { timeout: 15_000, polling: 20 }).catch(async (erro) => {
    console.log('PRESO:', await jogo(pagina, () => {
      const { jogo: j } = window.__imont;
      const c = j.cidade;
      const perto = [...c.blocos.values()].filter((b) => Math.abs(b.i - Math.floor(c.foco.x / c.indice.lado)) <= 1 && Math.abs(b.j - Math.floor(c.foco.z / c.indice.lado)) <= 1);
      return JSON.stringify({ cortina: [...document.querySelectorAll('.cortina')].at(-1).className, tela: j.tela, indo: !!j.indoPara, tarefas: c.tarefas.length, falta: c.soltas?.falta, blocos: perto.map((b) => [b.firme, b.montado, b.detalhe, !!b.grupo, !!b.longe]) });
    }));
    throw erro;
  });
  const ms = await jogo(pagina, () => window.__ida.ate - window.__ida.de + 220);
  await pagina.waitForTimeout(230);
  await foto(`ir-${nome}`);
  const e = await conferir(pagina);
  const d = e.depois;
  const certo = d.chao !== null && Math.abs(d.y - d.chao) < 1.2 && d.emPe > 0.97 && d.v < 0.3 && d.toques === antes.toques && d.tela === 'jogando' && d.onde === (d.aPe ? 'calcada' : 'pista') && Math.abs(d.tanque - antes.tanque) < 0.02;
  console.log(certo ? 'certo ' : 'ERRADO', `${nome}: ${(ms / 1000).toFixed(2)} s; ${d.aPe ? 'a pé' : 'de carro'}, ${d.onde}, ${d.rua}; altura sobre o chão ${(d.y - d.chao).toFixed(2)} m, v ${d.v.toFixed(2)}, toques ${d.toques - antes.toques}, blocos ${d.blocos}, relógio +${(d.minuto - antes.minuto).toFixed(1)} min`);
}

const abrirMapa = async (pagina) => {
  await pagina.keyboard.press('KeyM');
  await pagina.locator('.atalhosMapa .atalho').first().waitFor();
  await pagina.waitForTimeout(300);
};
const atalho = (pagina, texto) => pagina.locator('.atalhosMapa .atalho', { hasText: texto }).first().click();
const irAgora = (pagina) => () => pagina.locator('.irAgora').click();

export async function irDireto({ pagina, foto }) {
  if (await jogo(pagina, () => window.__imont.jogo.tela !== 'jogando')) await pagina.keyboard.press('Enter');
  await jogo(pagina, () => { const { aPe } = window.__imont.jogo; if (aPe.fora) aPe.zerar(); });
  await pagina.waitForFunction(() => window.__imont.jogo.mapa, null, { timeout: 30_000, polling: 100 });
  await pagina.waitForTimeout(4000);

  for (const [n, nome] of [['1-trabalho', 'Trabalho'], ['2-posto', 'Posto'], ['3-praca', 'Praça'], ['4-casa', 'Casa']]) {
    await abrirMapa(pagina);
    await atalho(pagina, nome);
    await pagina.waitForTimeout(300);
    if (n === '1-trabalho') await foto('ir-0-mapa');
    await viajar(pagina, foto, n, irAgora(pagina));
  }

  // uma rua com número, marcada com Enter e ido com outro Enter
  const endereco = await jogo(pagina, () => {
    const { cidade: { ruas, enderecos }, aqui } = window.__imont.jogo.historia;
    const longe = [...ruas.ligadas].map((p) => ({ p, q: ruas.eixo(p, ruas.pecas[p].s0 + ruas.pecas[p].tamanho / 2) }))
      .filter(({ p, q }) => ruas.nome(p).startsWith('Rua') && Math.hypot(q.x - aqui.x, q.z - aqui.z) > 900);
    const { p, q } = longe[Math.floor(longe.length / 3)];
    return `${ruas.nome(p)} ${enderecos.altura(ruas.nome(p), q.x, q.z) ?? ''}`.trim();
  });
  await abrirMapa(pagina);
  await pagina.locator('.buscaMapa input').fill(endereco);
  await pagina.keyboard.press('Enter');
  await pagina.waitForTimeout(400);
  console.log('busca:', endereco, '| botão:', await pagina.locator('.irAgora').innerText());
  await foto('ir-5-mapa-rua');
  await viajar(pagina, foto, '5-rua', () => pagina.keyboard.press('Enter'));

  // a pé: desce, vai sem o carro, e depois pede o carro junto
  await pagina.keyboard.press('KeyF');
  await pagina.waitForFunction(() => window.__imont.jogo.aPe.quem.modo === 'aPe', null, { timeout: 10_000, polling: 100 });
  const carro = () => jogo(pagina, () => ({ ...window.__imont.jogo.historia.parados.meu }));
  const largado = await carro();
  await abrirMapa(pagina);
  await atalho(pagina, 'Praça');
  await pagina.waitForTimeout(300);
  await viajar(pagina, foto, '6-a-pe', irAgora(pagina));
  await pagina.waitForTimeout(2000);
  const ficou = await carro();
  console.log(Math.hypot(ficou.x - largado.x, ficou.z - largado.z) < 1 ? 'certo ' : 'ERRADO', 'o carro deixado para trás continua onde estava');

  await abrirMapa(pagina);
  await atalho(pagina, 'Mercado');
  await pagina.locator('.idaMapa input').check();
  await foto('ir-7-mapa-a-pe');
  await viajar(pagina, foto, '7-com-carro', irAgora(pagina));
  const perto = await jogo(pagina, () => {
    const { jogo: j } = window.__imont;
    const { meu } = j.historia.parados;
    return { d: Math.hypot(meu.x - j.aPe.quem.x, meu.z - j.aPe.quem.z), y: j.passeio.foto().pos[1], chao: j.aPe.quem.pe[1], onde: j.consulta.ruaPerto(meu.x, meu.z)?.onde };
  });
  console.log(perto.d < 60 && perto.onde === 'pista' ? 'certo ' : 'ERRADO', `o carro veio junto: a ${perto.d.toFixed(0)} m dele, na ${perto.onde}`);

  // com passageiro no banco do lado, ele vai junto
  await pagina.keyboard.press('KeyF');
  await pagina.waitForFunction(() => window.__imont.jogo.aPe.quem.modo === 'dentro', null, { timeout: 12_000, polling: 100 });
  await jogo(pagina, () => {
    const { historia: h } = window.__imont.jogo;
    const { x, z } = h.aqui;
    h.motor.ativa.pessoas.nanda = { onde: 'abordo', x, z, lugar: '', com: [], andou: 0, esperando: 0, para: null, animo: { humor: 0.8, enjoo: 0, acordado: false, tempo: 0, metros: 0, maisPerto: 1e9, calado: {} } };
  });
  await pagina.waitForTimeout(800);
  await abrirMapa(pagina);
  await atalho(pagina, 'Posto');
  await viajar(pagina, foto, '8-passageiro', irAgora(pagina));
  const junto = await jogo(pagina, () => {
    const { historia: h } = window.__imont.jogo;
    const f = h.gente.todos.get('nanda');
    return { onde: h.motor.ativa?.pessoas.nanda?.onde, modo: f?.modo, d: f ? Math.hypot(f.x - h.aqui.x, f.z - h.aqui.z) : -1 };
  });
  console.log(junto.onde === 'abordo' && junto.modo === 'dentro' && junto.d < 2 ? 'certo ' : 'ERRADO', `passageiro foi junto: ${junto.onde}, ${junto.modo}, a ${junto.d.toFixed(1)} m`);

  // no meio do turno não vai, e diz por quê
  await jogo(pagina, () => (window.__imont.jogo.historia.motor.caderno.dia.turno = 'dentro'));
  const antes = await jogo(pagina, () => ({ ...window.__imont.jogo.historia.aqui }));
  await abrirMapa(pagina);
  await atalho(pagina, 'Casa');
  await pagina.locator('.irAgora').click();
  await pagina.waitForTimeout(400);
  const frase = await pagina.locator('.idaMapa p').innerText();
  const depois = await jogo(pagina, () => ({ ...window.__imont.jogo.historia.aqui }));
  console.log(Math.hypot(depois.x - antes.x, depois.z - antes.z) < 0.5 ? 'certo ' : 'ERRADO', `no turno não vai: "${frase}"`);
  await foto('ir-9-turno');
}
