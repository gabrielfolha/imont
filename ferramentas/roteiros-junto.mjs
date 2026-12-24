// Jogar junto: duas janelas ligadas na mesma sala, cada uma com o seu jogo.
// Uso: IMONT_CONSULTA='?local' node ferramentas/foto-jogo.mjs junto 1100 700 1
//   com ?local as duas são abas do mesmo navegador, sem internet (&rede=ruim imita 150 ms de ida e volta com perda);
//   sem nada, são dois navegadores separados, ligados pela internet como dois jogadores de verdade

export const local = () => /[?&]local/.test(process.env.IMONT_CONSULTA ?? '');
export const n = (v, casas = 2) => +Number(v).toFixed(casas);
/** Uma rua do centro, de comércio dos dois lados: um ponto dela e para que lado ela vai. */
export const RUA = { x: -10.7, z: 134, dx: 0.891, dz: -0.454 };
export const naRua = (ao, lado = 0) => [RUA.x + RUA.dx * ao + RUA.dz * lado, RUA.z + RUA.dz * ao - RUA.dx * lado, Math.atan2(RUA.dx, RUA.dz)];

/** Abre outra janela no link da sala; `tela` é o tamanho dela, se não for o da primeira. */
export async function segunda(pagina, link, tela = null) {
  const contexto = local() ? pagina.context() : await pagina.context().browser().newContext({ viewport: tela ?? pagina.viewportSize() });
  const outra = await contexto.newPage();
  if (tela) await outra.setViewportSize(tela);
  const erros = [];
  outra.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/AudioContext was not allowed/.test(m.text()) && erros.push(m.text()));
  outra.on('pageerror', (e) => erros.push(`exceção: ${e.message}`));
  await outra.addInitScript(() => localStorage.getItem('imont') === null && localStorage.setItem('imont', JSON.stringify({ opcoes: { caixa: 'automatico' } })));
  await outra.goto(link);
  await outra.waitForFunction(() => window.__imont && window.__imont.jogo.vida !== null, null, { timeout: 120_000 });
  return { outra, erros };
}

export const botao = (p, nome) => p.getByRole('button', { name: nome }).first().click({ timeout: 8000 });
export const esperar = (p, f, arg, timeout = 30_000) => p.waitForFunction(f, arg, { timeout });
export const naSala = (p) => p.evaluate(() => {
  const { junto } = window.__imont.jogo;
  return junto && { ordem: junto.sala.ordem, amigos: junto.sala.amigos.map((m) => `${m.nome}#${m.ordem}`), minuto: +junto.sala.minuto.toFixed(2), certa: junto.sala.certa };
});

/** Cria a sala numa janela, entra pela outra e devolve as duas jogando. */
export async function juntar(pagina, foto, tela = null) {
  if (local()) await pagina.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  await botao(pagina, /^Jogar junto/);
  await pagina.locator('.jogarJunto .apelido input').fill('Ana');
  if (foto) await foto('junto-0-criar');
  await botao(pagina, /^Criar a sala/);
  await esperar(pagina, () => window.__imont.jogo.junto);
  const link = await pagina.locator('.linkDaSala').inputValue();
  if (foto) await foto('junto-1-criada');
  const { outra, erros } = await segunda(pagina, link, tela);
  const fotoB = (nome) => outra.screenshot({ path: new URL(`./saida/jogo-${nome}.png`, import.meta.url).pathname });
  await outra.locator('.jogarJunto .apelido input').fill('Beto');
  if (foto) await fotoB('junto-2-convite');
  const antes = Date.now();
  await botao(outra, /^Entrar na sala/);
  try {
    for (const p of [outra, pagina]) await esperar(p, () => window.__imont.jogo.junto?.sala.amigos.length, null, 60_000);
  } catch (e) {
    console.log('não se acharam:', JSON.stringify([await naSala(pagina), await naSala(outra)]));
    await fotoB('junto-falhou');
    fim(erros);
    throw e;
  }
  console.log(`ligados em ${Date.now() - antes} ms`, JSON.stringify([await naSala(pagina), await naSala(outra)]));
  // com um comando de teste, a aba que fica atrás não pausa
  for (const p of [pagina, outra]) await p.evaluate(() => window.__imont.comandar({ freioMao: 1, tras: 1 }));
  await pagina.bringToFront();
  await botao(pagina, /^Voltar/);
  await botao(pagina, /^(Continuar|Jogar)$/);
  await outra.evaluate(() => window.__imont.jogo.pausar(false));
  return { outra, erros, link, fotoB, fotos: (nome) => Promise.all([pagina.screenshot({ path: new URL(`./saida/jogo-${nome}-ana.png`, import.meta.url).pathname }), fotoB(`${nome}-beto`)]) };
}

/** Põe o carro parado num lugar, e confere que ele chegou e tem chão. */
export const por = async (p, lugar) => {
  const onde = await p.evaluate(async ([x, z, r]) => {
    const { jogo } = window.__imont;
    const { passeio, cidade } = jogo;
    // a vida nova começa a pé, ao lado do carro: o chão que fica pronto é o de onde ele está
    if (jogo.aPe.fora) jogo.aPe.zerar();
    await window.__imont.ir(x, z, r);
    jogo.historia?.saltou();
    const chao = passeio.mundo.alturaAbaixo(x, 600, z, 800);
    const { pos } = passeio.foto();
    return { falta: Math.hypot(pos[0] - x, pos[2] - z), y: pos[1], chao, conta: jogo.consulta.altura(x, z), tela: jogo.tela, indo: jogo.indoPara, blocos: cidade.carregados };
  }, lugar);
  await p.waitForTimeout(700);
  const sumiu = await p.evaluate(() => window.__imont.jogo.passeio.foto().pos[1]) - onde.y;
  if (onde.falta > 1 || onde.chao === null || Math.abs(sumiu) > 1) console.log('não chegou ao lugar:', JSON.stringify({ ...onde, sumiu }));
};

/** Anota a cada quadro onde o carro de cada um está e onde o outro o vê, no relógio da sala. */
const gravar = (p) => p.evaluate(() => {
  const { jogo } = window.__imont;
  const g = (window.__visto = { eu: [], ele: [], fim: false });
  const laco = () => {
    if (g.fim) return;
    const t = jogo.junto.sala.relogio;
    const [d] = jogo.junto.todos.values();
    const { pos } = jogo.passeio.foto();
    g.eu.push([t, ...pos]);
    if (d?.foto) g.ele.push([t, ...d.foto.pos]);
    requestAnimationFrame(laco);
  };
  requestAnimationFrame(laco);
});
const parar = (p) => p.evaluate(() => ((window.__visto.fim = true), window.__visto));

/** Quanto o que um vê do outro se afasta do que o outro viveu, no mesmo instante da sala, e quanto pula de um quadro ao seguinte. */
function comparar(vivido, visto) {
  const erros = [];
  let k = 0;
  for (const [t, x, , z] of visto) {
    while (k < vivido.length - 2 && vivido[k + 1][0] < t) k++;
    const [a, b] = [vivido[k], vivido[k + 1]];
    if (!b || t < a[0] || t > b[0]) continue;
    const u = (t - a[0]) / (b[0] - a[0] || 1);
    erros.push(Math.hypot(x - a[1] - (b[1] - a[1]) * u, z - a[3] - (b[3] - a[3]) * u));
  }
  erros.sort((a, b) => a - b);
  return { quadros: erros.length, metadeAte: n(erros[erros.length >> 1] ?? NaN), quaseTodosAte: n(erros[Math.floor(erros.length * 0.95)] ?? NaN), pior: n(erros.at(-1) ?? NaN) };
}

export const medidas = (p) => p.evaluate(async () => {
  const { jogo } = window.__imont;
  const { sala } = jogo.junto;
  const antes = { e: sala.enviados, r: sala.amigos.reduce((s, m) => s + m.bytes, 0), t: performance.now() };
  await new Promise((r) => setTimeout(r, 3000));
  const s = (performance.now() - antes.t) / 1000;
  return {
    enviaPorSegundo: Math.round((sala.enviados - antes.e) / s), recebePorSegundo: Math.round((sala.amigos.reduce((x, m) => x + m.bytes, 0) - antes.r) / s), idaEVoltaMs: Math.round(sala.amigos[0].demora * 1000),
    custoMsPorQuadro: +jogo.junto.custo.toFixed(2), daRuaMs: +jogo.junto.custoDaRua.toFixed(2), rua: jogo.junto.rua && { ...jogo.junto.rua.naTela, ...jogo.junto.rua.contas, ...jogo.junto.rua.espelho.medidas }, fps: Math.round(jogo.medidor.fps), cpuMs: +jogo.medidor.cpuMs.toFixed(1),
  };
});

export const fim = (erros) => console.log(erros.length ? `CONSOLE DA SEGUNDA:\n${[...new Set(erros)].join('\n')}` : 'console da segunda limpo');

/** Um vê o outro dirigir, a hora e os sinais são os mesmos, e um desce do carro na frente do outro. */
export async function junto({ pagina, foto }) {
  const { outra, erros, fotos } = await juntar(pagina, foto);
  await Promise.all([por(pagina, naRua(0)), por(outra, naRua(-11))]);
  await pagina.waitForTimeout(2500);
  await fotos('junto-3-parados');
  await Promise.all([gravar(pagina), gravar(outra)]);
  await pagina.evaluate(() => window.__imont.comandar(() => ({ frente: window.__imont.estado.velocidade < 8 ? 0.6 : 0.1 })));
  await outra.evaluate(() => window.__imont.comandar(() => ({ frente: window.__imont.estado.velocidade < 7 ? 0.5 : 0 })));
  await pagina.waitForTimeout(2600);
  await fotos('junto-4-andando');
  await pagina.waitForTimeout(900);
  for (const p of [pagina, outra]) await p.evaluate(() => window.__imont.comandar({ tras: 0.7 }));
  await pagina.waitForTimeout(2500);
  const [a, b] = [await parar(pagina), await parar(outra)];
  console.log('Beto vê Ana:', JSON.stringify(comparar(a.eu, b.ele)), 'Ana vê Beto:', JSON.stringify(comparar(b.eu, a.ele)));
  const sinais = (p) => p.evaluate(() => {
    const { jogo } = window.__imont;
    const { transito } = jogo.vida;
    return { relogio: transito.tempo + transito.sinal, minutos: jogo.dia.minutos };
  });
  const [sa, sb] = await Promise.all([sinais(pagina), sinais(outra)]);
  console.log('relógio dos sinais:', n(sa.relogio), n(sb.relogio), 'hora do dia:', n(sa.minutos), n(sb.minutos));
  // desce, dá uns passos e volta
  await pagina.evaluate(() => window.__imont.comandar(null));
  await pagina.keyboard.press('f');
  await pagina.waitForTimeout(900);
  await fotos('junto-5-descendo');
  await esperar(pagina, () => window.__imont.jogo.aPe.quem.modo === 'aPe', null, 12_000);
  await pagina.keyboard.down('w');
  await pagina.waitForTimeout(700);
  await fotos('junto-6-a-pe');
  await pagina.keyboard.up('w');
  console.log('como Beto vê Ana:', JSON.stringify(await outra.evaluate(() => {
    const [d] = window.__imont.jogo.junto.todos.values();
    return { modo: d.boneco.modo, visivel: d.boneco.visivel };
  })));
  console.log('Ana:', JSON.stringify(await medidas(pagina)), 'Beto:', JSON.stringify(await medidas(outra)));
  fim(erros);
}

/** Batida, conversa, carona e "Ir até ele". */
export async function juntoCarona({ pagina, foto }) {
  const { outra, erros, fotos } = await juntar(pagina, foto);
  await Promise.all([por(pagina, naRua(0)), por(outra, naRua(-9))]);
  await pagina.waitForTimeout(2000);
  // Beto bate na traseira de Ana, devagar
  const onde = (p) => p.evaluate(() => {
    const { jogo } = window.__imont;
    const [d] = jogo.junto.todos.values();
    const v = (q) => [+q[0].toFixed(2), +q[2].toFixed(2)];
    return { eu: v(jogo.passeio.foto().pos), ele: v(d.foto.pos) };
  });
  const antes = await onde(pagina);
  await pagina.evaluate(() => window.__imont.comandar({}));
  await outra.evaluate(() => window.__imont.comandar(() => ({ frente: window.__imont.estado.velocidade < 4 ? 0.7 : 0 })));
  await pagina.waitForTimeout(2600);
  await fotos('junto-7-batida');
  for (const p of [pagina, outra]) await p.evaluate(() => window.__imont.comandar({ tras: 1, freioMao: 1 }));
  await pagina.waitForTimeout(2500);
  const [a, b] = await Promise.all([onde(pagina), onde(outra)]);
  const longe = (p, q) => n(Math.hypot(p[0] - q[0], p[1] - q[1]));
  console.log('batida: Ana foi empurrada', longe(antes.eu, a.eu), 'm; os dois lados discordam em', longe(a.eu, b.ele), 'e', longe(b.eu, a.ele), 'm; distância entre eles', longe(a.eu, a.ele));

  // a frase pronta e o texto
  await outra.evaluate(() => window.__imont.comandar(null));
  await outra.keyboard.press('y');
  await outra.waitForTimeout(150);
  await outra.screenshot({ path: new URL('./saida/jogo-junto-8-falar.png', import.meta.url).pathname });
  await outra.keyboard.press('2');
  await outra.waitForTimeout(150);
  await outra.keyboard.press('y');
  await outra.waitForTimeout(150);
  await outra.keyboard.type('<b>oi</b> wasd');
  await outra.keyboard.press('Enter');
  await pagina.waitForTimeout(500);
  console.log('Ana leu:', JSON.stringify(await pagina.locator('.ditas li').allTextContents()), 'carro do Beto parado:', n(await outra.evaluate(() => window.__imont.estado.velocidade)));

  // Beto desce e pega carona com Ana
  await outra.keyboard.press('f');
  await esperar(outra, () => window.__imont.jogo.aPe.quem.modo === 'aPe', null, 12_000);
  await outra.evaluate(() => {
    const { jogo } = window.__imont;
    const [d] = jogo.junto.todos.values();
    const { pos } = d.foto;
    // do lado direito do carro dela, como quem veio pela calçada
    const r = Math.atan2(0.891, -0.454);
    jogo.aPe.comecar({ x: pos[0] - Math.cos(r) * 1.9, z: pos[2] + Math.sin(r) * 1.9, rumo: r + Math.PI / 2 }, pos[1]);
  });
  await outra.waitForTimeout(700);
  console.log('a dica:', JSON.stringify(await outra.evaluate(() => window.__imont.jogo.junto.dica)));
  await outra.keyboard.press('f');
  await outra.waitForTimeout(1500);
  await fotos('junto-9-entrando');
  await esperar(outra, () => window.__imont.jogo.junto.sentado, null, 12_000);
  await outra.waitForTimeout(900);
  await pagina.evaluate(() => window.__imont.comandar(() => ({ frente: window.__imont.estado.velocidade < 9 ? 0.6 : 0.1 })));
  await pagina.waitForTimeout(3000);
  await fotos('junto-10-carona');
  await outra.keyboard.press('c');
  await outra.waitForTimeout(500);
  await fotos('junto-11-carona-camera');
  await pagina.evaluate(() => window.__imont.comandar({ tras: 0.8 }));
  await pagina.waitForTimeout(2500);
  const lado = await Promise.all([pagina, outra].map((p) => p.evaluate(() => {
    const { jogo } = window.__imont;
    return [jogo.aPe.fora ? jogo.aPe.quem.x : jogo.passeio.foto().pos[0], jogo.aPe.fora ? jogo.aPe.quem.z : jogo.passeio.foto().pos[2]];
  })));
  console.log('Beto foi junto: a', longe(lado[0], lado[1]), 'm de Ana');
  await outra.keyboard.press('f');
  await esperar(outra, () => window.__imont.jogo.aPe.quem.modo === 'aPe' && !window.__imont.jogo.junto.sentado, null, 12_000);
  await fotos('junto-12-desceu');
  fim(erros);
}

/** O mapa com o amigo, "Ir até ele", e o que acontece quando ele sai. */
export async function juntoMapa({ pagina, foto }) {
  const { outra, erros, fotos, fotoB } = await juntar(pagina, foto);
  await Promise.all([por(pagina, naRua(0)), por(outra, [340.7, 200, -1.697 + Math.PI / 2])]);
  await pagina.waitForTimeout(2500);
  await fotos('junto-13-longe');
  await outra.evaluate(() => window.__imont.comandar(null));
  await outra.keyboard.press('m');
  await outra.waitForTimeout(1500);
  await fotoB('junto-14-mapa-beto');
  // clica no nome dela, na lista do mapa: dali também dá para ir
  await outra.getByText('Ana', { exact: true }).locator('visible=true').first().click();
  await outra.waitForTimeout(900);
  await fotoB('junto-14b-mapa-ana');
  await botao(outra, /^Fechar/);
  await outra.waitForTimeout(500);
  await outra.keyboard.press('i');
  await outra.waitForTimeout(900);
  await fotoB('junto-15-lista-beto');
  await botao(outra, /^Ir até ele/);
  await outra.waitForTimeout(6000);
  await esperar(outra, () => window.__imont.estado.tela === 'jogando', null, 30_000);
  await outra.waitForTimeout(1500);
  await fotos('junto-16-chegou');
  console.log('depois de ir até ela, Beto está a', n(await outra.evaluate(() => {
    const { jogo } = window.__imont;
    const [d] = jogo.junto.todos.values();
    const { pos } = jogo.passeio.foto();
    return Math.hypot(pos[0] - d.foto.pos[0], pos[2] - d.foto.pos[2]);
  }), 1), 'm');
  console.log('Ana:', JSON.stringify(await medidas(pagina)), 'Beto:', JSON.stringify(await medidas(outra)));
  // Ana criou a sala e sai: Beto fica com a hora
  const hora = (p) => p.evaluate(() => window.__imont.jogo.junto.sala.minuto);
  const h = await hora(outra);
  await pagina.goto('about:blank');
  await outra.waitForTimeout(7000);
  console.log('Ana fechou a janela; na sala do Beto:', JSON.stringify(await naSala(outra)), 'a hora andou', n((await hora(outra)) - h), 'min em 7 s');
  fim(erros);
}

/** Ana troca de roupa no meio do jogo, desce do carro e anda: Beto vê a roupa nova. */
export async function juntoRoupa({ pagina, foto }) {
  const { outra, erros, fotos } = await juntar(pagina);
  await Promise.all([por(pagina, naRua(0)), por(outra, naRua(-9))]);
  const vista = () => outra.evaluate(() => {
    const [d] = window.__imont.jogo.junto.todos.values();
    const { cima, corCima, baixo, bone, colete } = d.boneco.corpo.aparencia;
    return { cima, corCima, baixo, bone, colete, modo: d.boneco.modo, visivel: d.boneco.visivel };
  });
  console.log('antes: Beto vê Ana', JSON.stringify(await vista()));
  await pagina.keyboard.press('Escape');
  await botao(pagina, /^Personagem/);
  await botao(pagina, 'Roupa de folga');
  for (const nome of ['Cor de cima: Mostarda', 'Embaixo: próxima', 'Embaixo: próxima', 'Cor de baixo: Marinho', 'Com boné', 'Cor do boné: Vinho', 'Pronto']) await botao(pagina, nome);
  await botao(pagina, /^(Continuar|Jogar)$/);
  await pagina.evaluate(() => window.__imont.comandar(null));
  await pagina.waitForTimeout(1500);
  console.log('depois: Beto vê Ana', JSON.stringify(await vista()));
  await pagina.keyboard.press('f');
  await esperar(pagina, () => window.__imont.jogo.aPe.quem.modo === 'aPe', null, 12_000);
  await pagina.keyboard.down('w');
  for (const k of [1, 2, 3]) {
    await pagina.waitForTimeout(650);
    await fotos(`junto-roupa-${k}`);
  }
  await pagina.keyboard.up('w');
  console.log('a pé: Beto vê Ana', JSON.stringify(await vista()));
  fim(erros);
}
