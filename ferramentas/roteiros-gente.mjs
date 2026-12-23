// Fotos e medidas da gente na rua. Mesmo formato de roteiros-jogo.mjs.

/** Câmera parada num ponto da rua, olhando para outro. Sem `de`, devolve a câmera ao jogo. */
const olharDe = (pagina, de, para, fov = 40) => pagina.evaluate(([a, b, f]) => {
  const { cameras } = window.__imont.jogo;
  if (!a) return void delete cameras.atualizar;
  cameras.atualizar = () => {
    cameras.camera.fov = f;
    cameras.camera.position.set(...a);
    cameras.camera.lookAt(...b);
  };
}, [de, para, fov]);

/** A gente da rua: conversa na calçada, travessia e o que o jogador vê do carro. */
export async function gente({ pagina, foto }) {
  await foto('gente-menu');
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(900);
  await foto('gente-atras');
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(500);
  await foto('gente-motorista');
  await olharDe(pagina, [-3.2, 1.65, 9.6], [-6.2, 1.05, 14]);
  await pagina.waitForTimeout(300);
  await foto('gente-conversa');
  for (const i of [0, 1, 2]) {
    await olharDe(pagina, [-1.5, 1.6, 22.5], [1.5, 0.9, 30], 50);
    await pagina.evaluate(() => window.__imont.simular(5));
    await pagina.waitForTimeout(250);
    await foto(`gente-faixa-${i}`);
  }
  await olharDe(pagina, [0.5, 5.5, -4], [0, 0.5, 22], 55);
  await pagina.waitForTimeout(300);
  await foto('gente-rua');
  await olharDe(pagina, null);
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await pagina.waitForTimeout(3000);
  const { fps, cpuMs, gpuMs, desenhos, triangulos } = await pagina.evaluate(() => window.__imont.estado);
  console.log({ fps, cpuMs, gpuMs, desenhos, triangulos });
}

/** Quanto a gente custa por quadro: mede com e sem ela, alternando. */
export async function custoGente({ pagina }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(1500);
  for (const sim of [true, false, true, false]) {
    await pagina.evaluate((v) => { window.__imont.jogo.gente.grupo.visible = v; }, sim);
    await pagina.waitForTimeout(3500);
    const { fps, cpuMs, gpuMs, triangulos } = await pagina.evaluate(() => window.__imont.estado);
    console.log(sim ? 'com' : 'sem', { fps: Math.round(fps), cpuMs: +cpuMs.toFixed(2), gpuMs: +gpuMs.toFixed(2), triangulos });
  }
}
