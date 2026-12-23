// O bairro e o horizonte vistos de pontos fixos, com câmera solta. Abrir com IMONT_CONSULTA='?cidade'.

/** Olho e alvo em metros do mapa. O carro espera por perto, fora do quadro: é em volta dele que a cidade carrega e o sol faz sombra. */
const VISTAS = [
  { nome: 'calcada', olho: [533.4, 89.3, 16.4], alvo: [489.7, 86.4, 10.8], fov: 62, carro: [544.8, 14.1, 1.44] },
  { nome: 'rua', olho: [574.3, 96.5, 18.4], alvo: [536.1, 87.7, 17.4], fov: 62, carro: [588, 16.8, 1.44] },
  { nome: 'bairro', olho: [867.8, 98.8, 1228.8], alvo: [905.7, 101.5, 1231.1], fov: 62, carro: [857.8, 1229.9, -0.06] },
  { nome: 'pilotis', olho: [431.6, 95.3, -417.6], alvo: [418.7, 100, -419.3], fov: 58, carro: [429.5, -456, -0.125] },
  { nome: 'torre', olho: [-110.5, 68.5, 677.4], alvo: [-121.9, 80, 683.6], fov: 58, carro: [-92.8, 688.6, -1.081] },
  { nome: 'silo', olho: [-2379.5, 156.3, 1684.3], alvo: [-2419.7, 150, 1669.8], fov: 62, carro: [-2371.4, 1688.3, -0.493] },
  { nome: 'centro', olho: [-400, 129.3, 900], alvo: [300, 153.4, -600], fov: 60, carro: [-354.9, 928.2, 0.48] },
  { nome: 'saida', olho: [-1500, 96, -2600], alvo: [-600, 85.8, -1500], fov: 60, carro: [-1506.8, -2643.7, 1.622] },
  // a câmera de sempre, atrás do carro, na frente do restaurante: só para medir
  { nome: 'restaurante', carro: [136, 250, -0.078], medir: true },
];

/** Põe a câmera onde o roteiro mandar, só no desenho da tela: espelhos, física e som seguem com o carro. */
const soltarCamera = (pagina) => pagina.evaluate(() => {
  const { jogo } = window.__imont;
  const { r } = jogo.video;
  const desenhar = r.render;
  r.render = (cena, camera) => {
    const v = window.__vista;
    if (v?.olho && camera === jogo.cameras.camera) {
      camera.position.set(...v.olho);
      camera.up.set(0, 1, 0);
      camera.lookAt(...v.alvo);
      camera.fov = v.fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    desenhar.call(r, cena, camera);
  };
});

/** Leva o carro, espera os blocos em volta e o horizonte, e solta a câmera na vista. */
async function irPara(pagina, vista) {
  return pagina.evaluate(async (v) => {
    window.__imont.comandar({});
    await window.__imont.ir(...v.carro);
    window.__vista = v;
    const { jogo } = window.__imont;
    const inicio = performance.now();
    let [antes, desde] = [-1, inicio];
    // pronto quando a conta de blocos para de crescer e o horizonte não tem mais nada na fila
    while (performance.now() - inicio < 9000 && performance.now() - desde < 900) {
      const n = `${jogo.cidade.carregados} ${jogo.paisagem?.fila.length ?? 'sem'}`;
      if (n !== antes) [antes, desde] = [n, performance.now()];
      await new Promise((ok) => setTimeout(ok, 60));
    }
    return `${antes} em ${Math.round(performance.now() - inicio)} ms`;
  }, vista);
}

const escolhidas = () => {
  const quais = process.env.VISTAS?.split(',');
  return VISTAS.filter((v) => (quais ? quais.includes(v.nome) : !v.medir));
};

/** As oito fotos, sem nada por cima. */
export async function cenario({ pagina, foto }) {
  await soltarCamera(pagina);
  await pagina.addStyleTag({ content: '#app > :not(canvas) { opacity: 0 !important }' });
  await pagina.evaluate(() => { window.__imont.jogo.espelhos.desenharNaTela = () => undefined; });
  for (const v of escolhidas()) {
    const como = await irPara(pagina, v);
    await foto(`cenario-${v.nome}`);
    const e = await pagina.evaluate(() => { const { desenhos, triangulos, blocos, rua } = window.__imont.estado; return { desenhos, triangulos, blocos, rua }; });
    console.log(v.nome.padEnd(8), como, JSON.stringify(e));
  }
}

/** A placa de vídeo nas vistas, com e sem o horizonte. Rodar em proporção 2, com IMONT_SEM_LIMITE=1. */
export async function cenarioPlaca({ pagina }) {
  await soltarCamera(pagina);
  await pagina.evaluate(() => { const { video } = window.__imont.jogo; video.automatica = false; video.fixarEscala(devicePixelRatio); });
  const medir = async () => {
    await pagina.evaluate(() => { window.__imont.jogo.medidor.gpuMs = null; });
    await pagina.waitForTimeout(3000);
    return pagina.evaluate(() => { const { gpuMs, cpuMs, fps, desenhos, triangulos, escala } = window.__imont.estado; return { gpu: +(gpuMs ?? 0).toFixed(2), cpu: +cpuMs.toFixed(2), fps: Math.round(fps), desenhos, triangulos, escala }; });
  };
  const horizonte = (sim) => pagina.evaluate((s) => window.__imont.jogo.paisagem?.grupo.children.forEach((o) => { o.visible = s; }), sim);
  for (const v of escolhidas()) {
    await irPara(pagina, v);
    console.log(v.nome.padEnd(8), 'com o horizonte', JSON.stringify(await medir()));
    if (!(await pagina.evaluate(() => !!window.__imont.jogo.paisagem))) continue;
    await horizonte(false);
    console.log(v.nome.padEnd(8), 'sem o horizonte', JSON.stringify(await medir()));
    await horizonte(true);
  }
}
