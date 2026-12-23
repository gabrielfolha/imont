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

/** Aperta a tecla E do jogo. */
const porta = (pagina) => pagina.evaluate(() => window.__imont.jogo.aPe.porta(window.__imont.jogo.cameras.camera, window.__imont.jogo.cameras.nome === 'motorista'));
/** Teclas de quem está a pé, no lugar do teclado; nulo solta. */
const teclas = (pagina, c) => pagina.evaluate((v) => {
  const { entrada } = window.__imont.jogo;
  if (v) entrada.andar = () => ({ frente: 0, lado: 0, correr: false, ...v });
  else delete entrada.andar;
}, c);

/** Descer do carro, andar e correr. */
export async function aPe({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(600);
  await foto('ape-dica');
  await porta(pagina);
  for (const i of [0, 1, 2, 3, 4]) {
    await pagina.waitForTimeout(i ? 330 : 500);
    await foto(`ape-descer-${i}`);
  }
  await pagina.waitForTimeout(900);
  await foto('ape-parado');
  await teclas(pagina, { frente: 1 });
  await pagina.waitForTimeout(1300);
  await foto('ape-andando');
  await teclas(pagina, { frente: 1, lado: 0.4, correr: true });
  await pagina.waitForTimeout(1200);
  await foto('ape-correndo');
  await teclas(pagina, null);
  const { fps, cpuMs, gpuMs } = await pagina.evaluate(() => window.__imont.estado);
  console.log({ fps, cpuMs, gpuMs });
}

/** Voltar para o carro, ver os braços no volante, e a câmera dentro da garagem e contra o muro. */
export async function aPeVolta({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(400);
  const por = (x, z, rumo) => pagina.evaluate(([a, b, r]) => {
    const { aPe } = window.__imont.jogo;
    aPe.quem.porEm(a, b, r);
    aPe.camera.comecar(r);
  }, [x, z, rumo]);
  await por(-7.05, 12, Math.PI / 2);
  await pagina.waitForTimeout(500);
  await foto('volta-muro');
  await por(-9.4, -14, 0.2);
  await pagina.waitForTimeout(500);
  await foto('volta-garagem');
  await por(-2.9, 1.2, 0.6);
  await pagina.waitForTimeout(300);
  await porta(pagina);
  for (const i of [0, 1, 2, 3, 4, 5, 6]) {
    await pagina.waitForTimeout(480);
    await foto(`volta-entrar-${i}`);
  }
  await pagina.waitForTimeout(900);
  await foto('volta-dentro');
  await pagina.evaluate(() => { window.__imont.camera('motorista'); window.__imont.comandar({ frente: 0.3, volante: 0.5 }); });
  await pagina.waitForTimeout(900);
  await foto('volta-volante');
}

/** Os braços do motorista em vários ângulos do volante. */
export async function volante({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.missao(0); window.__imont.camera('motorista'); });
  for (const [i, v] of [0, 0.12, 0.25, 0.4, 0.6, -0.12, -0.25, -0.5, -0.9].entries()) {
    await pagina.evaluate((w) => window.__imont.comandar({ freioMao: 1, volante: w }), v);
    await pagina.waitForTimeout(450);
    await foto(`volante-${i}`);
  }
}
