// A busca do mapa grande: rua com número e lugar do jogo, só com o teclado. Abrir com IMONT_CONSULTA='?mundo'.
// As ruas escritas aqui são exemplos. Nada imprime coordenada.

const na = (pagina, f, dado) => pagina.evaluate(f, dado);
const estado = (pagina) => na(pagina, () => {
  const campo = document.querySelector('.buscaMapa input');
  const m = document.querySelector('.mapaCheio');
  return {
    aberto: !!m && !m.hidden, noCampo: document.activeElement === campo, texto: campo?.value ?? '', nada: document.querySelector('.buscaMapa p')?.textContent ?? '',
    achados: [...document.querySelectorAll('.buscaMapa li')].map((l) => `${l.getAttribute('aria-selected') === 'true' ? '> ' : ''}${[...l.querySelectorAll('b, small, em')].map((e) => e.textContent).join(' | ')}`),
    marcado: window.__imont.jogo.historia.guia.marcado?.nome ?? null, tela: window.__imont.jogo.tela,
  };
});

export async function mapaBusca({ pagina, foto }) {
  const saiu = (ok, frase) => console.log(ok ? 'certo ' : 'ERRADO', frase);
  const escrever = async (texto) => {
    await pagina.keyboard.press('ControlOrMeta+A');
    await pagina.keyboard.type(texto, { delay: 35 });
    await pagina.waitForTimeout(150);
    const e = await estado(pagina);
    console.log(`"${texto}":\n   ${e.achados.join('\n   ') || e.nada || '(nada na lista)'}`);
    return e;
  };
  const tecla = async (t) => {
    await pagina.keyboard.press(t, { delay: 60 });
    await pagina.waitForTimeout(350);
    return estado(pagina);
  };
  if (await na(pagina, () => window.__imont.jogo.tela !== 'jogando')) await pagina.keyboard.press('Enter');
  await pagina.waitForFunction(() => window.__imont.jogo.mapa && window.__imont.jogo.tela === 'jogando', null, { timeout: 40_000, polling: 100 });
  // ao volante, na frente do trabalho: a casa do personagem não aparece em foto nenhuma
  await na(pagina, async () => {
    const t = window.__imont;
    if (t.jogo.aPe.fora) t.jogo.aPe.zerar();
    t.comandar({ freioMao: 1 });
    const l = t.jogo.historia.cidade.marco('restaurante');
    await t.ir(l.x, l.z, l.rumo);
  });
  await pagina.waitForTimeout(2500);
  await foto('busca-1-rua-com-numero');

  await pagina.keyboard.press('KeyM', { delay: 60 });
  await pagina.waitForTimeout(900);
  let e = await estado(pagina);
  saiu(e.aberto && e.noCampo && e.texto === '', `M abre com o cursor no campo, e o campo vazio ("${e.texto}")`);
  await foto('busca-2-aberto');

  e = await escrever('wsmf');
  saiu(e.aberto && e.texto === 'wsmf' && e.tela !== 'jogando', 'W, S, M e F só escrevem');
  await foto('busca-3-nada');
  e = await escrever('tupi');
  saiu(/Tupi/.test(e.achados[0] ?? '') && e.achados.length <= 6, 'tupi: a avenida vem primeiro');
  await foto('busca-4-tupi');
  e = await tecla('ArrowDown');
  saiu(e.noCampo && (e.achados.length < 2 || e.achados[1].startsWith('> ')), 'a seta desce na lista');
  await escrever('tupy, 1200');
  await foto('busca-5-letra-trocada-e-numero');
  e = await tecla('Enter');
  saiu(e.aberto && /Tupi, \d+$/.test(e.marcado ?? '') && !e.noCampo, `Enter marca: ${e.marcado}`);
  await pagina.waitForTimeout(900);
  await foto('busca-6-marcado');
  e = await tecla('Enter');
  saiu(!e.aberto && e.tela === 'jogando', 'outro Enter fecha o mapa');
  await pagina.waitForTimeout(700);
  await foto('busca-7-dirigindo');

  await pagina.keyboard.press('KeyM', { delay: 60 });
  await pagina.waitForTimeout(500);
  await escrever('rua parana');
  await foto('busca-8-mesmo-nome');
  await escrever('sete de setembro');
  await escrever('br 158');
  await escrever('avenida');
  e = await escrever('gasolina');
  saiu(/^> Posto/.test(e.achados[0] ?? ''), 'gasolina acha o posto');
  await foto('busca-9-lugar');
  e = await tecla('Escape');
  saiu(e.aberto && !e.noCampo && e.texto === '', 'Esc sai do campo');
  e = await tecla('Escape');
  saiu(!e.aberto && e.tela === 'jogando', 'outro Esc fecha o mapa, sem pausar');

  // as setas das ruas de mão única, de perto
  await pagina.keyboard.press('KeyM', { delay: 60 });
  await pagina.waitForTimeout(400);
  await tecla('Escape');
  for (let k = 0; k < 3; k++) await tecla('+');
  await pagina.waitForTimeout(500);
  await foto('busca-10-mao-unica');
  await tecla('Escape');
  await pagina.waitForTimeout(400);
  await foto('busca-11-mao-no-mapa-pequeno');

  // o que foi escrito não ficou em lugar nenhum
  const guardado = await na(pagina, () => [localStorage, sessionStorage].some((g) => Object.keys(g).some((k) => /tupy|wsmf|gasolina/i.test(k + g.getItem(k)))));
  saiu(!guardado, 'nada do que se escreveu foi gravado');
}
