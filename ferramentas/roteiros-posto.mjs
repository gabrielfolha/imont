// Tanque, pneus e posto, na cidade. Abrir com IMONT_CONSULTA='?mundo'.

const espera = (pagina, ms) => pagina.waitForTimeout(ms);
const recorte = (pagina, nome, clip) => pagina.screenshot({ path: `ferramentas/saida/jogo-${nome}.png`, clip });
const clicar = (pagina, nome) => pagina.locator('.posto').getByRole('button', { name: nome, exact: true }).click();

/** O que interessa daqui: nada do lugar onde o jogador ficou. */
const ler = (pagina) => pagina.evaluate(() => {
  const { jogo } = window.__imont;
  const { carro } = jogo.passeio;
  const visivel = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; };
  return {
    tela: jogo.tela, aPe: jogo.aPe.fora, nivel: +carro.nivel.toFixed(3), litros: +carro.tanque.toFixed(2), rpm: Math.round(carro.trem.rpm), kmh: +(carro.velocidade * 3.6).toFixed(1),
    pressao: carro.pressao.map((p) => +p.toFixed(1)), bolso: +jogo.cuidado.posses.dinheiro.toFixed(2), painel: visivel('.posto') ? document.querySelector('.posto h2').textContent : null,
    fala: visivel('.falaPosto') ? document.querySelector('.falaPosto').textContent : null, dica: visivel('.dicaTecla') ? document.querySelector('.dicaTecla').textContent : null,
    acesas: [...document.querySelectorAll('.espia.acesa')].map((e) => e.title), frentista: !!jogo.atendimento.quem,
  };
});
const dizer = async (pagina, nome) => console.log(nome.padEnd(22), JSON.stringify(await ler(pagina)));

/** Leva o carro para a parada deste tipo, no posto inventado. */
const pararEm = (pagina, tipo) => pagina.evaluate(async (t) => {
  const { jogo } = window.__imont;
  window.__imont.comandar({ freioMao: 1 });
  await window.__imont.ir(-102, 232, 0);
  const p = [...jogo.cidade.paradas()].find((q) => q.tipo === t);
  if (!p) throw new Error(`não há parada de ${t}`);
  await window.__imont.ir(p.x, p.z, p.rumo);
}, tipo);

/** Prende a câmera num ponto do carro: olho e alvo nas medidas dele, +X à esquerda e +Z à frente. Sem pontos, solta. */
const deLado = (pagina, olho, alvo, fov = 38) => pagina.evaluate(([o, a, f]) => {
  const { jogo } = window.__imont;
  const { cameras } = jogo;
  delete cameras.atualizar;
  if (!o) return;
  const V = cameras.camera.position.constructor;
  cameras.atualizar = () => {
    const { grupo } = jogo.modelo;
    const { camera } = cameras;
    camera.position.copy(grupo.localToWorld(new V(...o)));
    camera.lookAt(grupo.localToWorld(new V(...a)));
    camera.fov = f;
  };
}, [olho, alvo, fov]);

/** O caminho inteiro numa ida só: bomba sentado e de pé, calibrador, pneu murcho, ponteiros, reserva e pane seca. */
export async function posto({ pagina, foto }) {
  await pagina.waitForFunction(() => window.__imont.jogo.historia, null, { timeout: 30_000 });
  // com o comando imposto o jogo não pede o ponteiro, que o navegador sem janela não segura
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  await pagina.keyboard.press('Enter', { delay: 90 });
  await pagina.waitForFunction(() => window.__imont.jogo.tela === 'jogando', null, { timeout: 10_000 });
  // o dia começa a pé, em casa: aqui ele já está ao volante
  await pagina.evaluate(() => window.__imont.jogo.aPe.zerar());
  const tanque = (parte) => pagina.evaluate((k) => { const { carro } = window.__imont.jogo.passeio; carro.tanque = (carro.tanque / carro.nivel) * k; }, parte);

  await pararEm(pagina, 'abastecer');
  await tanque(0.2);
  await espera(pagina, 5000);
  await dizer(pagina, 'parou na bomba');
  await foto('posto-1-bomba');
  await pagina.keyboard.press('KeyF');
  await espera(pagina, 500);
  await dizer(pagina, 'F sentado');
  await pagina.keyboard.press('Escape');
  await espera(pagina, 300);
  await pagina.keyboard.press('KeyF');
  await espera(pagina, 2800);
  await dizer(pagina, 'desceu');
  await foto('posto-2-a-pe');
  await pagina.keyboard.press('KeyF');
  await espera(pagina, 700);
  await foto('posto-3-valores');
  await clicar(pagina, 'R$ 100');
  await espera(pagina, 1500);
  await dizer(pagina, 'enchendo');
  await foto('posto-4-enchendo');
  await espera(pagina, 4500);
  await dizer(pagina, 'encheu');
  await pagina.keyboard.press('Escape');
  await espera(pagina, 400);
  await dizer(pagina, 'fechou, de pé');
  await pagina.keyboard.press('KeyF');
  await espera(pagina, 4000);
  await dizer(pagina, 'entrou de novo');

  await pararEm(pagina, 'calibrar');
  await pagina.evaluate(() => { window.__imont.jogo.passeio.carro.pressao = [27, 12, 30, 24]; });
  await espera(pagina, 1500);
  await dizer(pagina, 'no calibrador');
  // o pneu murcho é o dianteiro direito
  await deLado(pagina, [-2.7, 0.75, 2.9], [-0.7, 0.32, 1.25]);
  await espera(pagina, 500);
  await foto('posto-5-pneu-murcho');
  await deLado(pagina);
  await pagina.keyboard.press('KeyF');
  await espera(pagina, 500);
  await foto('posto-6-calibrador');
  await clicar(pagina, 'Calibrar');
  await espera(pagina, 6000);
  await dizer(pagina, 'calibrou');
  await foto('posto-7-calibrado');
  await pagina.keyboard.press('Escape');
  await deLado(pagina, [-2.7, 0.75, 2.9], [-0.7, 0.32, 1.25]);
  await espera(pagina, 500);
  await foto('posto-8-pneu-cheio');
  await deLado(pagina);

  for (const id of (process.env.CARROS ?? 'hatch91,quadradinho,tufao').split(',')) {
    await pagina.evaluate(async (c) => {
      const { jogo } = window.__imont;
      jogo.pausar(true);
      if (jogo.passeio.ficha.id !== c) await jogo.porCima.trocarCarro(c);
      jogo.pausar(false);
      window.__imont.camera('motorista');
    }, id);
    for (const parte of [0.9, 0.08]) {
      await tanque(parte);
      await espera(pagina, 1300);
      const { width, height } = pagina.viewportSize();
      await recorte(pagina, `posto-ponteiro-${id}-${Math.round(parte * 100)}`, { x: width * 0.12, y: height * 0.4, width: width * 0.76, height: height * 0.6 });
    }
    await dizer(pagina, `reserva ${id}`);
  }
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await pagina.evaluate(() => { const { x, z, rumo } = window.__imont.jogo.indice.partida; return window.__imont.ir(x, z, rumo); });
  await tanque(0.08);
  await espera(pagina, 1500);
  await foto('posto-9-reserva');

  // anda, seca e vai no embalo
  await pagina.evaluate(() => window.__imont.comandar({ frente: 0.6 }));
  await espera(pagina, 3500);
  await tanque(1e-5);
  await espera(pagina, 1200);
  await dizer(pagina, 'secou andando');
  await pagina.evaluate(() => window.__imont.comandar({ tras: 0.7 }));
  await espera(pagina, 4000);
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  await espera(pagina, 500);
  await dizer(pagina, 'parou seco');
  await pagina.keyboard.press('KeyF');
  await espera(pagina, 500);
  await foto('posto-10-pane');
  await pagina.locator('.posto .saida').filter({ hasText: 'Empurrar' }).click();
  await pagina.evaluate(() => window.__imont.comandar({ frente: 1 }));
  await espera(pagina, 5000);
  await dizer(pagina, 'empurrando');
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  await espera(pagina, 1500);
  await pagina.keyboard.press('KeyF');
  await espera(pagina, 400);
  await pagina.locator('.posto .saida').filter({ hasText: 'motoboy' }).click();
  await espera(pagina, 1500);
  await foto('posto-11-motoboy');
  await espera(pagina, 5000);
  await dizer(pagina, 'depois do motoboy');
}
