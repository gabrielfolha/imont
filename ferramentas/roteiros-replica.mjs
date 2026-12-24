// A cidade do jogo contra a de verdade: câmeras paradas, sempre nos mesmos pontos, para comparar uma gravação da cidade com outra.
// Uso: IMONT_CONSULTA='?cidade' IMONT_LIMITE=600 node ferramentas/foto-jogo.mjs replica 1440 900 1

/** Onde o carro espera, de onde a câmera olha (altura acima da rua em que o carro está) e para onde. */
const VISTAS = [
  { nome: 'centro-alto', carro: [-60, 150], de: [-330, 130, 430], para: [70, 22, 40], fov: 50 },
  { nome: 'centro-norte', carro: [60, -120], de: [330, 110, -480], para: [40, 15, -40], fov: 50 },
  { nome: 'praca', carro: [128, 60], de: [150, 6, 0], para: [40, 24, 62], fov: 62 },
  { nome: 'praca-alto', carro: [128, 60], de: [230, 70, -60], para: [30, 22, 70], fov: 55 },
  { nome: 'avenida-tupi', carro: [140, 300], de: [141, 5, 345], para: [138, 14, 160], fov: 60 },
  { nome: 'avenida-tupi-norte', carro: [40, -330], de: [36, 6, -400], para: [80, 14, -160], fov: 60 },
  { nome: 'bairro-norte', carro: [620, -1500], de: [520, 60, -1380], para: [660, 0, -1530], fov: 55 },
  { nome: 'bairro-sul', carro: [500, 1300], de: [400, 60, 1420], para: [540, 0, 1270], fov: 55 },
  { nome: 'bairro-oeste', carro: [-900, 500], de: [-1000, 60, 620], para: [-860, 0, 470], fov: 55 },
  { nome: 'geminadas', carro: [-2387, -2262], de: [-2399, 9, -2272], para: [-2386, 1, -2244], fov: 60 },
];

export async function replica({ pagina, foto }) {
  const so = process.env.IMONT_SO?.split(',');
  for (const v of VISTAS) {
    if (so && !so.includes(v.nome)) continue;
    await pagina.evaluate(async (l) => {
      const { jogo } = window.__imont;
      window.__imont.comandar({});
      await window.__imont.ir(l.carro[0], l.carro[1], 0);
      jogo.hud.raiz.style.visibility = 'hidden';
      const y = window.__imont.estado.y;
      jogo.aPe.suavizar = () => undefined;
      jogo.aPe.enquadrar = (camera) => {
        camera.fov = l.fov;
        camera.position.set(l.de[0], y + l.de[1], l.de[2]);
        camera.lookAt(l.para[0], y + l.para[1], l.para[2]);
        return true;
      };
    }, v);
    await pagina.waitForTimeout(6000);
    await foto(`replica-${v.nome}`);
    const { gpuMs, cpuMs, desenhos, triangulos } = await pagina.evaluate(() => window.__imont.estado);
    console.log(v.nome, JSON.stringify({ gpuMs, cpuMs, desenhos, triangulos }));
  }
}
