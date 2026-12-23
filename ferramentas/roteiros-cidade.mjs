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
