// Roteiros de foto e medição do modo cidade. Abrir com IMONT_CONSULTA='?cidade'.

const medidas = (pagina) => pagina.evaluate(() => {
  const { x, y, z, rumo, velocidade, fps, cpuMs, gpuMs, escala, desenhos, triangulos, geometrias, texturas, blocos, carregamento, abertura, memoria, rua } = window.__imont.estado;
  return { x, y, z, rumo, velocidade, fps, cpuMs, gpuMs, escala, desenhos, triangulos, geometrias, texturas, blocos, carregamento, abertura, memoria, rua };
});

/** Fotos do nível da rua, de cima e do banco do motorista, e as medidas parado e andando. */
export async function cidade({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({}));
  await pagina.waitForTimeout(2500);
  await foto('cidade-rua');
  console.log(JSON.stringify(await medidas(pagina)));
  for (const c of ['motorista', 'cima']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(700);
    await foto(`cidade-${c}`);
  }
  await pagina.evaluate(() => window.__imont.camera('atras'));
  // anda um pouco para a frente, em tempo real, e fotografa de novo
  await pagina.evaluate(() => window.__imont.comandar({ frente: 0.6 }));
  await pagina.waitForTimeout(7000);
  await foto('cidade-andando');
  console.log(JSON.stringify(await medidas(pagina)));
}

/** Vai a um ponto (IMONT_PONTO="x,z,rumo") e fotografa de fora e de dentro: para olhar um lugar com crítica. */
export async function cidadeEm({ pagina, foto }) {
  const [x, z, rumo] = (process.env.IMONT_PONTO ?? '0,0,0').split(',').map(Number);
  await pagina.evaluate(async ([a, b, c]) => {
    window.__imont.comandar({});
    await window.__imont.ir(a, b, c);
  }, [x, z, rumo]);
  await pagina.waitForTimeout(2500);
  const nome = process.env.IMONT_NOME ?? 'ponto';
  for (const c of ['atras', 'motorista', 'cima']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(600);
    await foto(`cidade-${nome}-${c}`);
  }
  console.log(JSON.stringify(await medidas(pagina)));
}

/**
 * Entrega de uma ida só (rodar em 1440x900 com proporção 2): três fotos do nível do motorista, a placa de vídeo com os
 * carros parados, descer do carro, entrar num estacionado e o centro onde o terreno era vazio.
 */
export async function entrega({ pagina, foto }) {
  const ir = (x, z, rumo) => pagina.evaluate(async ([a, b, c]) => {
    window.__imont.comandar({});
    await window.__imont.ir(a, b, c);
  }, [x, z, rumo]);
  const linha = async (nome) => {
    const m = await medidas(pagina);
    const mais = await pagina.evaluate(() => {
      const { aPe, carro, placa, naFisica, parados } = window.__imont.estado;
      return { aPe, carro, placa, naFisica, parados };
    });
    console.log(nome, JSON.stringify({ fps: m.fps, cpuMs: m.cpuMs, gpuMs: m.gpuMs, escala: m.escala, desenhos: m.desenhos, triangulos: m.triangulos, memoria: m.memoria, abertura: m.abertura, rua: m.rua, ...mais, falhas: m.carregamento.falhas, msPorMaior: m.carregamento.msPorMaior }));
  };
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  for (const [nome, x, z, rumo] of [['coletora', -218.9, -27.3, -2.63], ['bairro', -243, 49.4, -2.643], ['centro', -45.9, 191.9, 1.466]]) {
    await ir(x, z, rumo);
    await pagina.waitForTimeout(2600);
    await foto(`entrega-${nome}-motorista`);
    await linha(nome);
  }
  // o centro onde havia terreno vazio, de fora do carro
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await pagina.waitForTimeout(700);
  await foto('entrega-centro-testada');
  // desce (freio de mão puxado e F) e fotografa a pé
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  await pagina.waitForTimeout(600);
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(2200);
  await foto('entrega-a-pe');
  await linha('a pé');
  // vai para a porta de um carro parado e entra nele
  const modelo = await pagina.evaluate(() => window.__imont.pertoDeUmParado());
  await pagina.waitForTimeout(500);
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(3500);
  await foto('entrega-no-estacionado');
  console.log('carro parado escolhido:', modelo);
  await linha('no estacionado');
}
