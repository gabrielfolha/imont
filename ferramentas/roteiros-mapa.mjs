// Roteiro do mapa grande com destino. Abrir com IMONT_CONSULTA='?mundo' ou '?cidade'. Nada aqui imprime coordenada: a casa que o jogador escolhe fica só no navegador dele.

import { reNaCidade } from './roteiros-re.mjs';

export { vistas } from './roteiros-vistas.mjs';

const jogo = (pagina, conta, dado) => pagina.evaluate(conta, dado);
const esperarMapa = (pagina) => pagina.waitForFunction(() => window.__imont.jogo.mapa, null, { timeout: 30_000, polling: 100 });

const painel = (pagina) => jogo(pagina, () => {
  const m = document.querySelector('.mapaCheio');
  if (!m || m.hidden) return 'fechado';
  const d = m.querySelector('.destinoMapa');
  return `${m.querySelectorAll('.painelMapa li').length} lugares; destino: ${d.hidden ? 'nenhum' : d.querySelector('div').innerText.replace('\n', ', ')}${m.querySelector('.notaMapa').textContent ? `; nota: ${m.querySelector('.notaMapa').textContent}` : ''}`;
});

/** Os quadros de um pedaço do roteiro: o pior intervalo, o de 95 em 100 e a CPU. */
async function medir(pagina, nome, fazer) {
  const de = await jogo(pagina, () => window.__quadros.length);
  await fazer();
  console.log(`${nome.padEnd(34)}`, await jogo(pagina, (i) => {
    const q = window.__quadros.slice(i);
    const passos = q.slice(1).map((v, k) => v[0] - q[k][0]).sort((a, b) => a - b);
    const cpu = q.map((v) => v[1]).sort((a, b) => a - b);
    const em = (l, f) => l[Math.min(l.length - 1, Math.floor(l.length * f))]?.toFixed(1);
    return `${q.length} quadros; intervalo ${em(passos, 0.5)} / 95%: ${em(passos, 0.95)} / pior ${passos.at(-1)?.toFixed(1)} ms; cpu ${em(cpu, 0.5)} / pior ${cpu.at(-1)?.toFixed(1)} ms`;
  }, de));
}

const arrastar = async (pagina, vezes = 3) => {
  for (let i = 0; i < vezes; i++) {
    const [a, b] = i % 2 ? [600, 1200] : [1200, 600];
    await pagina.mouse.move(a, 450);
    await pagina.mouse.down();
    await pagina.mouse.move(b, 380 + i * 40, { steps: 24 });
    await pagina.mouse.up();
  }
};
const rolar = async (pagina, y, vezes) => {
  await pagina.mouse.move(890, 450);
  for (let i = 0; i < vezes; i++) await pagina.mouse.wheel(0, y);
  await pagina.waitForTimeout(500);
};

/** O pedido inteiro: abrir, olhar a cidade, marcar o trabalho, errar o caminho, chegar, marcar uma rua e abrir pelo mapa pequeno e pelo celular. */
export async function mapaDestino({ pagina, foto }) {
  const saiu = (ok, frase) => console.log(ok ? 'certo ' : 'ERRADO', frase);
  const menu = await jogo(pagina, () => window.__imont.jogo.tela !== 'jogando');
  if (menu) await pagina.keyboard.press('Enter');
  await jogo(pagina, () => window.__imont.comandar({ freioMao: 1 }));
  // desde que ele pode andar, segundo a segundo
  const comecou = await jogo(pagina, (m) => (m ? window.__quadros.length : window.__quadros.findIndex((q) => q[2] !== undefined)), menu);
  await pagina.waitForFunction((i) => window.__quadros[i] && performance.now() - window.__quadros[i][0] > 5200, comecou, { timeout: 15_000 });
  console.log('primeiros 5 s, pior intervalo de cada:', await jogo(pagina, (i) => {
    const q = window.__quadros.slice(i);
    return [0, 1, 2, 3, 4].map((s) => {
      const l = q.flatMap(([t], k) => (k && t - q[0][0] >= s * 1000 && t - q[0][0] < (s + 1) * 1000 ? [t - q[k - 1][0]] : []));
      return `${Math.max(0, ...l).toFixed(0)} ms (${l.length} quadros)`;
    }).join(', ');
  }, comecou));
  // no mundo único ele acorda de pé: o roteiro começa ao volante
  await jogo(pagina, () => { const { aPe } = window.__imont.jogo; if (aPe.fora) aPe.zerar(); });
  await esperarMapa(pagina);
  await medir(pagina, 'abrir pela primeira vez', async () => {
    await pagina.keyboard.press('KeyM');
    await pagina.waitForTimeout(700);
  });
  console.log(await painel(pagina));
  await foto('mapa-1-aberto');
  await medir(pagina, 'arrastar de perto', () => arrastar(pagina));
  await rolar(pagina, 140, 7);
  await foto('mapa-2-cidade-inteira');
  await medir(pagina, 'arrastar com a cidade inteira', () => arrastar(pagina));
  await rolar(pagina, -140, 4);
  await medir(pagina, 'arrastar no meio do caminho', () => arrastar(pagina));

  await pagina.locator('[data-ponto="restaurante"]').click();
  await pagina.waitForTimeout(500);
  console.log(await painel(pagina));
  await foto('mapa-3-trabalho');
  await pagina.keyboard.press('KeyM');
  await pagina.waitForTimeout(900);
  saiu(await jogo(pagina, () => window.__imont.jogo.tela === 'jogando' && window.__imont.jogo.minimapa.rota.length > 1), 'fechou com M, e o caminho está no mapa pequeno');
  await foto('mapa-4-pequeno');

  // fora do caminho: o carro vai para uma rua longe dele
  const desvio = await jogo(pagina, async () => {
    const t = window.__imont;
    const { guia, cidade: { ruas } } = t.jogo.historia;
    const antes = guia.rota[0];
    const i = ruas.pecas.findIndex((p, k) => ruas.ligadas.has(k) && p.via.tipo === 'rua' && p.tamanho > 60 && guia.rota.every((q) => Math.hypot(q.x - p.via.estacoes[0].x, q.z - p.via.estacoes[0].z) > 120) && Math.hypot(p.via.estacoes[0].x - antes.x, p.via.estacoes[0].z - antes.z) < 700);
    const e = ruas.eixo(i, ruas.pecas[i].tamanho / 2);
    await t.ir(e.x, e.z, e.rumo);
    await new Promise((r) => setTimeout(r, 900));
    return { longe: Math.hypot(guia.rota[0].x - e.x, guia.rota[0].z - e.z), marcado: guia.marcado?.id };
  });
  saiu(desvio.longe < 15 && desvio.marcado === 'restaurante', `errou, e o caminho novo começa a ${desvio.longe.toFixed(0)} m dele`);
  await foto('mapa-5-errou');

  // chega ao trabalho e para na porta
  await jogo(pagina, async () => {
    const t = window.__imont;
    const l = t.jogo.historia.cidade.marco('restaurante');
    await t.ir(l.x, l.z, l.rumo);
  });
  await pagina.waitForTimeout(900);
  console.log('aviso:', await jogo(pagina, () => document.querySelector('.hud .aviso').textContent));
  saiu(await jogo(pagina, () => !window.__imont.jogo.historia.guia.marcado && !window.__imont.jogo.minimapa.rota.length), 'chegou, e a marca sumiu');
  await foto('mapa-6-chegou');

  // pelo mapa pequeno, e marcar uma rua qualquer
  await pagina.locator('.minimapa').click();
  await pagina.waitForTimeout(400);
  await rolar(pagina, -140, 4);
  await pagina.mouse.click(1100, 300);
  await pagina.waitForTimeout(300);
  console.log(await painel(pagina));
  saiu(await jogo(pagina, () => window.__imont.jogo.historia.guia.marcado?.id === 'ponto'), 'o mapa pequeno abriu o grande, e o clique marcou uma rua');
  await foto('mapa-7-rua');
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(300);
  saiu(await jogo(pagina, () => window.__imont.jogo.tela === 'jogando' && !document.querySelector('.mapaCheio').offsetParent), 'Esc fechou o mapa e não abriu a pausa');

  // pelo celular, a pé: o caminho é outro, e o carro aparece no mapa
  await jogo(pagina, () => window.__imont.pertoDeUmParado());
  await pagina.keyboard.press('Tab');
  await pagina.waitForTimeout(700);
  await foto('mapa-8-celular');
  await pagina.locator('.mapaCelular canvas').click();
  await pagina.waitForTimeout(500);
  console.log(await painel(pagina));
  saiu(await jogo(pagina, () => !!document.querySelector('.mapaCheio [data-ponto="carro"]')), 'o celular abriu o mapa grande, e a pé o carro dele está na lista');
  await foto('mapa-9-a-pe');
  // o primeiro Esc sai do campo de busca, o segundo fecha
  await pagina.keyboard.press('Escape');
  await pagina.keyboard.press('Escape');
}

/** O mapa e, na mesma página, a câmera de ré e o espelho. */
export async function mapaERe(tudo) {
  await mapaDestino(tudo);
  await reNaCidade(tudo);
}

export { mapaBusca } from './roteiros-busca.mjs';
