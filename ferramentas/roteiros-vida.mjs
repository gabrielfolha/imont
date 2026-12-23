// Trânsito, ônibus, faróis e gente nas ruas da cidade. Abrir com IMONT_CONSULTA='?cidade'.

const contar = (pagina) => pagina.evaluate(() => {
  const { vida } = window.__imont.jogo;
  const { fps, cpuMs, gpuMs, escala, desenhos, triangulos, rua, x, z } = window.__imont.estado;
  const naRua = vida.transito.motoristas.filter((m) => vida.transito.naRua(m));
  const perto = (p, r) => Math.hypot(p.x - x, p.z - z) < r;
  return {
    rua, fps: Math.round(fps), cpu: +cpuMs.toFixed(1), gpu: +gpuMs.toFixed(1), escala, desenhos, triangulos,
    carros: naRua.length, carrosPerto: naRua.filter((m) => perto(m.pose, 60)).length, gentePerto: vida.gente.multidao.pessoas.filter((p) => p.guia !== 'fora' && perto(p, 40)).length,
  };
});

/** Põe a câmera onde se pedir, solta do carro: `de` e `para` em metros da cidade, com a altura contada do chão. */
export const soltarCamera = (pagina, de, para, fov = 50) => pagina.evaluate(([a, b, f]) => {
  const { jogo } = window.__imont;
  const { cameras, passeio } = jogo;
  const chao = (x, z) => passeio.mundo.alturaAbaixo(x, 600, z, 800) ?? 0;
  cameras.__atualizar ??= cameras.atualizar;
  cameras.atualizar = a ? () => {
    const { camera } = cameras;
    camera.position.set(a[0], chao(a[0], a[2]) + a[1], a[2]);
    camera.fov = f;
    camera.lookAt(b[0], chao(b[0], b[2]) + b[1], b[2]);
    camera.updateMatrixWorld();
  } : cameras.__atualizar;
}, [de, para, fov]);

/** Fotos do carro do jogador andando pela cidade cheia, e as medidas. */
export async function vida({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({}));
  await pagina.waitForTimeout(2500);
  await foto('vida-1');
  console.log(JSON.stringify(await contar(pagina)));
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(3000);
  await foto('vida-2');
  console.log(JSON.stringify(await contar(pagina)));
  await pagina.evaluate(() => { window.__imont.camera('atras'); window.__imont.comandar({ frente: 0.45 }); });
  for (const n of [3, 4]) {
    await pagina.waitForTimeout(4000);
    await foto(`vida-${n}`);
    console.log(JSON.stringify(await contar(pagina)));
  }
}

/** Um cruzamento com farol visto da esquina, por alguns ciclos: carros, gente atravessando, luzes. */
export async function vidaEsquina({ pagina, foto }) {
  const c = await pagina.evaluate(async () => {
    const { vida, passeio } = window.__imont.jogo;
    const { x, z } = passeio.foto().pos.reduce((o, v, i) => ({ ...o, [['x', 'y', 'z'][i]]: v }), {});
    const perto = [...vida.rede.farois.keys()].map((no) => {
      const l = vida.rede.postes.filter((p) => p.cruzamento === no).map((p) => p.direita);
      return { x: l.reduce((s, p) => s + p[0], 0) / l.length, z: l.reduce((s, p) => s + p[1], 0) / l.length, bracos: l.length };
    }).filter((q) => q.bracos > 3).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    window.__imont.comandar({ freioMao: 1 });
    return perto;
  });
  for (const [n, [dx, dz]] of [[1, [-15, 14]], [2, [16, -13]], [3, [13, 15]]]) {
    await soltarCamera(pagina, [c.x + dx, 5, c.z + dz], [c.x, 0.6, c.z], 60);
    await pagina.waitForTimeout(6000);
    await foto(`vida-esquina-${n}`);
    console.log(JSON.stringify(await contar(pagina)));
  }
}

/** Atrás do ônibus, no ponto e andando. */
export async function vidaOnibus({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  const seguir = (de, para) => pagina.evaluate(([a, b]) => {
    const { vida, cameras, passeio } = window.__imont.jogo;
    const m = vida.transito.motoristas.find((q) => q.linha);
    const chao = (x, z) => passeio.mundo.alturaAbaixo(x, 600, z, 800) ?? 0;
    cameras.atualizar = () => {
      const p = m.pose;
      const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
      const ir = ([x, y, z]) => [p.x + c * x + s * z, chao(p.x, p.z) + y, p.z - s * x + c * z];
      cameras.camera.position.set(...ir(a));
      cameras.camera.fov = 55;
      cameras.camera.lookAt(...ir(b));
      cameras.camera.updateMatrixWorld();
    };
  }, [de, para]);
  const espera = (f, s) => pagina.waitForFunction(f, null, { timeout: s * 1000 }).catch(() => console.log('não aconteceu'));
  await seguir([-7, 3.2, 12], [0, 1.2, 0]);
  await espera(() => { const { vida } = window.__imont.jogo; return vida.transito.naRua(vida.transito.motoristas.find((q) => q.linha)); }, 25);
  await pagina.waitForTimeout(1500);
  await foto('vida-onibus-1');
  await espera(() => window.__imont.jogo.vida.transito.motoristas.find((q) => q.linha).linha.portas > 0.9, 35);
  await seguir([-8, 2.6, 9], [-1.5, 1.2, 1]);
  await pagina.waitForTimeout(1800);
  await foto('vida-onibus-2');
  console.log(JSON.stringify(await contar(pagina)));
}
