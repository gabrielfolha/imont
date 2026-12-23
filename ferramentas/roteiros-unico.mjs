// Roteiros do mundo único. Abrir com IMONT_CONSULTA='?mundo'. O que fica guardado no navegador nunca é impresso: diz onde o jogador está e mora.

const clicar = (pagina, nome) => pagina.locator('.menu:visible, .garagem:visible').getByRole('button', { name: nome, exact: true }).click();
const menu = (pagina) => pagina.evaluate(() => {
  const m = document.querySelector('.menu.unico');
  const visivel = m && !m.parentElement.hidden;
  return { aberto: visivel, botoes: visivel ? [...m.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.textContent) : [], carro: m?.querySelector('.carroDaVez b').textContent };
});

/** O caminho todo: menu, ajustes, créditos, garagem com troca de carro, dirigir, pausar e voltar depois de fechar a página. */
export async function mundoUnico({ pagina, foto }) {
  console.log('menu       ', JSON.stringify(await menu(pagina)));
  await foto('unico-menu');
  await clicar(pagina, 'Ajustes');
  await foto('unico-ajustes');
  console.log('ajustes    ', await pagina.evaluate(() => { const c = document.querySelector('.menu.unico'), t = c.querySelector('.pagina:not([hidden]) h2').getBoundingClientRect(); return `título em ${Math.round(t.top)}, painel de ${c.offsetHeight} numa janela de ${innerHeight}, rolagem ${c.parentElement.scrollTop}`; }));
  await pagina.keyboard.press('Escape');
  await clicar(pagina, 'Créditos');
  await foto('unico-creditos');
  await pagina.keyboard.press('Escape');
  await clicar(pagina, 'Teclas');
  await foto('unico-teclas');
  await pagina.keyboard.press('Escape');
  await clicar(pagina, 'Garagem');
  await pagina.waitForTimeout(1500);
  await clicar(pagina, process.env.CARRO ?? 'Trilha Norte');
  await pagina.waitForTimeout(2500);
  await foto('unico-garagem');
  // o prato gira sozinho: confere pela altura da câmera e pela distância, que só o ponteiro muda
  const prato = () => pagina.evaluate(() => { const { altura, zoom } = window.__imont.jogo.porCima.garagem.estudio; return { altura, zoom }; });
  const parado = await prato();
  await pagina.mouse.move(900, 350);
  await pagina.mouse.down();
  await pagina.mouse.move(700, 450, { steps: 5 });
  await pagina.mouse.up();
  await pagina.mouse.wheel(0, -200);
  await pagina.waitForTimeout(300);
  const mexido = await prato();
  console.log('ponteiro   ', mexido.altura === parado.altura ? 'NÃO GIRA' : 'gira o carro', mexido.zoom === parado.zoom ? 'NÃO APROXIMA' : 'e aproxima');
  await clicar(pagina, 'Pronto');
  await pagina.waitForTimeout(1200);
  console.log('garagem    ', JSON.stringify(await menu(pagina)));
  await pagina.keyboard.press('Enter');
  await pagina.waitForTimeout(600);
  await pagina.keyboard.down('KeyW');
  await pagina.waitForTimeout(3500);
  await pagina.keyboard.up('KeyW');
  await foto('unico-dirigindo');
  await pagina.keyboard.down('KeyS');
  await pagina.waitForTimeout(2500);
  await pagina.keyboard.up('KeyS');
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(300);
  await foto('unico-tecla-t');
  await pagina.keyboard.press('Escape');
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(400);
  await foto('unico-pausa');
  const onde = () => pagina.evaluate(() => { const { x, y, z, rumo } = window.__imont.estado; return { x, y, z, rumo, carro: window.__imont.jogo.passeio.ficha.id }; });
  const [antes, chaves] = [await onde(), await pagina.evaluate(() => ({ chaves: Object.keys(localStorage), partes: Object.keys(JSON.parse(localStorage.getItem('imont'))).sort() }))];
  console.log('pausa      ', JSON.stringify(await menu(pagina)), JSON.stringify(chaves));
  await pagina.reload();
  await pagina.waitForFunction(() => window.__imont, null, { timeout: 60_000 });
  await pagina.waitForTimeout(800);
  const depois = await onde();
  console.log('reabriu    ', JSON.stringify(await menu(pagina)), 'a', Math.hypot(antes.x - depois.x, antes.y - depois.y, antes.z - depois.z).toFixed(2), 'm de onde parou, rumo com', Math.abs(antes.rumo - depois.rumo).toFixed(3), 'rad de diferença,', antes.carro === depois.carro ? 'mesmo carro' : 'OUTRO CARRO');
  await clicar(pagina, 'Ajustes');
  await clicar(pagina, 'Começar a vida do zero');
  await clicar(pagina, 'Apagar dias e dinheiro? Clique de novo');
  await pagina.waitForTimeout(500);
  await pagina.waitForFunction(() => window.__imont, null, { timeout: 60_000 });
  console.log('do zero    ', JSON.stringify(await menu(pagina)), JSON.stringify(await pagina.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('imont'))).sort())));
}

/** Peças de mentira nos lugares de verdade: o que o turno, o dia, as mensagens e o celular vão ocupar juntos. */
const porPecas = (pagina) => pagina.evaluate(() => {
  const { jogo } = window.__imont;
  const peca = (classe, html, estilo = '') => {
    const e = document.createElement('div');
    e.className = classe;
    e.style.cssText = estilo;
    e.innerHTML = html;
    return e;
  };
  jogo.dia = { numero: 3, semana: 'sexta', minutos: 19 * 60 + 40, dinheiro: 240 };
  jogo.hud.porTurno({ raiz: peca('missao turno', `<h2>Guardar no estacionamento</h2><p>Hatch prata da cliente com pressa, placa no chaveiro.</p>
    <div class="paciencia"><i data-humor="medio" style="--resta:0.6"></i></div><small>Cliente olhando o relógio</small>
    <div class="numeros"><span>Gorjetas <b>R$ 34</b></span><span><kbd>B</kbd> chaves</span></div><p class="depois">Depois: trazer o sedã azul</p>`) });
  const papel = 'background: rgba(17,20,22,0.92); border-radius: 13px; padding: 11px 13px; font-size: 14px;';
  jogo.hud.raiz.append(
    peca('bilhetes', `<div style="${papel}"><b>Irmã</b><br>Acabei as compras. Consegue passar aqui no mercado?</div>`),
    peca('legenda', `<div style="${papel} text-align: center; translate: -50%"><b>Cliente</b><br>Moço, cuidado com a roda, que eu ralei ontem.</div>`),
    peca('celular', '<b>19:40</b><div style="height: 214px; margin: 8px 0; border-radius: 18px; background: #39423c"></div><b>Agora</b><br>Guardar o carro da cliente<br>Mercado, 640 m', 'display: none; background: #14181a; border-radius: 30px; padding: 11px; border: 1px solid #444'));
});

/** Onde cada peça está, quais se tapam e quanto do meio da tela, que é da rua, elas cobrem. */
const medirLugares = (pagina) => pagina.evaluate(() => {
  const { jogo } = window.__imont;
  const [w, h] = [innerWidth, innerHeight];
  const nomes = ['.missao.turno', '.cantoDireito', '.minimapa', '.relogioDia', '.ruaAtual', '.quadro', '.maos', '.sensor', '.cameraRe.ligada', '.aviso', '.dicaTecla', '.legenda > div', '.bilhetes > div', '.celular'];
  const pecas = [];
  for (const n of nomes) {
    const e = document.querySelector(`.hud ${n}`);
    const r = e?.getBoundingClientRect();
    if (!r?.width || Number(getComputedStyle(e).opacity) < 0.5) continue;
    pecas.push([n.replace(' > div', ''), r.left, r.top, r.right, r.bottom]);
  }
  if (!jogo.hud.raiz.classList.contains('semEspelhos')) for (const [i, p] of jogo.espelhos.paineis.entries()) {
    if (!p.visible) continue;
    p.geometry.computeBoundingBox();
    const [l, a] = [p.geometry.boundingBox.max.x * p.scale.x, p.geometry.boundingBox.max.y * p.scale.y];
    pecas.push([`espelho ${['esquerdo', 'de dentro', 'direito'][i]}`, w / 2 + p.position.x - l, h / 2 - p.position.y - a, w / 2 + p.position.x + l, h / 2 - p.position.y + a]);
  }
  const tapam = [];
  pecas.forEach(([a, x0, y0, x1, y1], i) => pecas.slice(i + 1).forEach(([b, u0, v0, u1, v1]) => {
    const [l, k] = [Math.min(x1, u1) - Math.max(x0, u0), Math.min(y1, v1) - Math.max(y0, v0)];
    if (l > 1 && k > 1) tapam.push(`${a} com ${b} (${Math.round(l)}x${Math.round(k)})`);
  }));
  const fora = pecas.filter(([, x0, y0, x1, y1]) => x0 < 0 || y0 < 0 || x1 > w || y1 > h).map(([n]) => n);
  let [cobertos, todos] = [0, 0];
  for (let x = w * 0.25; x < w * 0.72; x += 8) for (let y = h * 0.24; y < h * 0.7; y += 8) {
    todos++;
    if (pecas.some(([, x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1)) cobertos++;
  }
  return { tapam, fora, rua: `${Math.round((cobertos / todos) * 100)}%`, pecas: pecas.map(([n, ...r]) => `${n} ${r.map(Math.round).join(',')}`).join(' | ') };
});

/** O turno, o dia, as mensagens e o celular na tela ao mesmo tempo, de fora e ao volante, com o celular guardado e na mão. RE=1 engata a ré. */
export async function lugares({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({}));
  await pagina.keyboard.press('Enter');
  await porPecas(pagina);
  if (process.env.RE) await pagina.evaluate(() => window.__imont.jogo.passeio.cambio.alternarRe(0));
  const { width, height } = pagina.viewportSize();
  for (const camera of ['atras', 'motorista']) {
    for (const celular of [false, true]) {
      await pagina.evaluate(([c, s]) => {
        const { jogo } = window.__imont;
        window.__imont.camera(c);
        jogo.hud.raiz.classList.toggle('comCelular', s);
        document.querySelector('.celular').style.display = s ? 'block' : 'none';
      }, [camera, celular]);
      await pagina.waitForTimeout(700);
      await pagina.evaluate(() => {
        const { hud } = window.__imont.jogo;
        hud.avisar('Encostou: meio-fio', 'ruim', 3);
        // o quadro seguinte tira a dica e o sensor: as classes entram logo antes de medir
        hud.dica.mostrar('entregar a chave');
        hud.sensor.raiz.classList.add('ligado');
      });
      await pagina.waitForTimeout(300);
      const { tapam, fora, rua, pecas } = await medirLugares(pagina);
      console.log(`${width}x${height} ${camera}${celular ? ' com o celular' : ''}: do meio da tela, ${rua} coberto; ${tapam.length ? `TAPAM: ${tapam.join('; ')}` : 'nada tapa nada'}${fora.length ? `; FORA DA TELA: ${fora}` : ''}`);
      if (process.env.DETALHE) console.log(pecas);
      await foto(`lugares-${process.env.RE ? 're-' : ''}${width}x${height}-${camera}${celular ? '-celular' : ''}`);
    }
  }
}

/** A luz do ABS: acesa por um segundo ao ligar, piscando na freada forte, e ausente no carro que não tem ABS. */
export async function luzAbs({ pagina, foto }) {
  const luz = () => pagina.evaluate(() => { const e = document.querySelector('.abs'); return e.hidden ? 'não tem' : `${e.classList.contains('acesa') ? 'acesa' : 'apagada'}${e.classList.contains('agindo') ? ' e piscando' : ''}`; });
  for (const id of ['lumiar4', 'hatch91']) {
    await pagina.evaluate(async (c) => {
      const { jogo } = window.__imont;
      window.__imont.comandar({});
      if (jogo.tela === 'jogando') jogo.pausar(true);
      if (jogo.passeio.ficha.id !== c) await jogo.porCima.trocarCarro(c);
      jogo.pausar(false);
      jogo.hud.painel.ligar();
    }, id);
    await pagina.waitForTimeout(300);
    const ligou = await luz();
    await foto(`abs-${id}-ligou`);
    await pagina.waitForTimeout(1000);
    const depois = await luz();
    await pagina.evaluate(() => { window.__imont.comandar({ frente: 1 }); window.__imont.simular(6); window.__imont.comandar({ tras: 1 }); });
    const freando = [];
    for (let i = 0; i < 6; i++) {
      await pagina.waitForTimeout(150);
      freando.push(await luz());
      if (i === 2) await foto(`abs-${id}-freando`);
    }
    await pagina.waitForTimeout(3000);
    console.log(id, '| ligou:', ligou, '| 1,3 s depois:', depois, '| freando:', [...new Set(freando)].join(', '), '| parado:', await luz());
  }
}
