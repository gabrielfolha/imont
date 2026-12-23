// O manobrista a pé indica com o braço: chama quem vem na rua, aponta uma vaga e o cliente estaciona sozinho.
import { comecarNaCidade, passar, receber } from './roteiros-turno.mjs';

const dica = (pagina) => pagina.evaluate(() => { const { jogo } = window.__imont; return jogo.expediente?.tecla(null)?.dica ?? ''; });

/** Espera a dica do F começar assim, com o jogo correndo: `segundos` são os do jogo, e tela parada não conta. */
async function esperar(pagina, comeco, segundos) {
  const vistas = new Set();
  for (let [t, vez] = [0, 0]; t < segundos && vez < segundos * 6; vez++) {
    const agora = await dica(pagina);
    if (agora.startsWith(comeco)) return;
    vistas.add(agora);
    t += await passar(pagina, 0.25);
  }
  const onde = await pagina.evaluate(() => { const { jogo } = window.__imont; const { turno: t, plantao } = jogo.expediente; return JSON.stringify({ tela: jogo.tela, segura: plantao.segura, tempo: t.tempo, ocupado: jogo.aPe.quem.ocupado, modo: jogo.aPe.quem.modo, rumo: jogo.aPe.camera.rumo - t.sitio.lugar.rumo, visitas: t.visitas.map((v) => { const c = plantao.carro(v.carro); return [v.id, v.fase, c && t.sitio.poseDe(c)]; }) }); });
  throw new Error(`o F nunca disse "${comeco}": disse ${JSON.stringify([...vistas])}; ${onde}`);
}

export async function indicar({ pagina, foto }) {
  await comecarNaCidade({ pagina, foto });
  await receber(pagina);
  await esperar(pagina, 'chamar', 60);
  await pagina.waitForTimeout(300);
  await foto('indicar-0-vem-vindo');
  await pagina.keyboard.press('KeyF', { delay: 90 });
  await pagina.waitForTimeout(700);
  await foto('indicar-1-vem-vem');
  await esperar(pagina, 'pode largar', 40);
  await pagina.waitForTimeout(300);
  await foto('indicar-2-largo-aqui');
  // vira o olhar até achar uma vaga livre, como quem mexe o mouse
  const achou = await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const de = jogo.aPe.camera.rumo;
    for (let g = 0; g < 360; g += 3) {
      jogo.aPe.camera.comecar(de + (g * Math.PI) / 180);
      const d = jogo.expediente.tecla(null)?.dica ?? '';
      if (d.startsWith('indicar')) return d;
    }
    return null;
  });
  if (!achou) throw new Error('nenhuma vaga livre à vista');
  await pagina.waitForTimeout(500);
  await foto('indicar-3-na-mira');
  await pagina.keyboard.press('KeyF', { delay: 90 });
  await pagina.waitForTimeout(450);
  await foto('indicar-4-ali');
  // sai do caminho dele, para trás do pilar do salão, e olha
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { turno: { sitio } } = jogo.expediente;
    const p = sitio.levar({ x: 7.1, z: 2.4, rumo: 0.75, y: 0 });
    jogo.aPe.quem.porEm(p.x, p.z, p.rumo, p.y + 1);
    jogo.aPe.camera.comecar(p.rumo);
    window.__quadros = [];
    let antes = performance.now();
    const olhar = (agora) => { window.__quadros.push(agora - antes); antes = agora; requestAnimationFrame(olhar); };
    requestAnimationFrame(olhar);
  });
  const lendo = () => pagina.evaluate(() => {
    const e = window.__imont.jogo.expediente;
    const v = e.turno.visitas.find((q) => q.fase === 'chegando' || q.sozinho);
    const c = v && e.plantao.carro(v.carro);
    const { x, z, rumo } = c ? e.turno.sitio.poseDe(c) : {};
    return { quem: v?.id, fase: v?.fase, cena: v && e.recepcao.estado(v), sozinho: v?.sozinho, x, z, graus: (rumo * 180) / Math.PI };
  });
  for (let i = 0, fotos = 0; i < 90; i++) {
    await pagina.waitForTimeout(1000);
    const agora = await lendo();
    if (i % 6 === 3 && fotos < 6) (await foto(`indicar-5-manobrando-${fotos++}`), console.log(JSON.stringify(agora)));
    if (agora.sozinho) break;
  }
  await foto('indicar-6-parou');
  console.log(achou, JSON.stringify(await lendo()), 'quadros', await pagina.evaluate(() => { const q = window.__quadros.slice(5).sort((a, b) => a - b); return JSON.stringify({ meio: q[q.length >> 1], p99: q[Math.floor(q.length * 0.99)], pior: q.at(-1), de: q.length }); }));
  await pagina.waitForTimeout(6000);
  await foto('indicar-7-a-pe');
  await passar(pagina, 25);
  await foto('indicar-8-entrou');
  console.log(JSON.stringify(await lendo()), await pagina.evaluate(() => window.__imont.jogo.passeio.toques));
}
