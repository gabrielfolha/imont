// As superfícies da cidade, de perto e de longe: asfalto, sarjeta, calçada, gramado, terra, muro, telhado, tronco e horizonte, e o preço delas.
// Uso: IMONT_CONSULTA='?cidade' IMONT_LIMITE=420 node ferramentas/foto-jogo.mjs texturas 1440 900 1

/** De onde se olha, em metros a partir do carro: para trás, para cima e para a direita; e para onde: adiante, para cima e para a direita. */
const DO_CARRO = { de: [6.2, 2.35, 0], para: [6, 0.95, 0], fov: 58 };
const ALTO = { de: [7, 9, 0], para: [15, 0, 0], fov: 48 };
const A_PE = { de: [0, 1.6, 0], para: [4.5, 0, 0], fov: 60 };
const BAIRRO = { x: -96.3, z: -843.8, rumo: -1.1771, antes: 40, lado: 1.4 };
const RODOVIA = { x: -1103.5, z: -678.3, rumo: -0.8906, antes: 34, lado: 1.7 };
const CENTRO = { x: 3.6, z: 118.7, rumo: 0.4692, antes: 25, lado: 0 };

/** Cada lugar é o fim de um quarteirão reto e o rumo de quem chega a ele; `antes` e `lado` dizem onde o carro para. */
const LUGARES = [
  { nome: 'bairro', ...BAIRRO, ...DO_CARRO },
  { nome: 'bairro-alto', ...BAIRRO, ...ALTO },
  { nome: 'asfalto-de-perto', ...BAIRRO, ...A_PE, de: [-4, 1.5, 0], para: [7, 0, 0.6] },
  { nome: 'calcada', ...BAIRRO, ...A_PE, de: [0, 1.6, 3.2], para: [4.5, 0, 3.4] },
  { nome: 'guia', ...BAIRRO, ...A_PE, de: [-4, 1.2, 1.4], para: [6.2, 0, 2.6] },
  { nome: 'telhados', ...BAIRRO, de: [0, 26, 0], para: [60, 0, 0], fov: 50 },
  { nome: 'avenida', x: -421, z: -1930.6, rumo: 0.7292, antes: 34, lado: 4.4, ...ALTO },
  { nome: 'centro', ...CENTRO, ...DO_CARRO },
  { nome: 'muro', ...CENTRO, antes: 40, ...A_PE, de: [0, 1.7, 0], para: [9, 1.8, 8] },
  { nome: 'rodovia', ...RODOVIA, ...DO_CARRO },
  { nome: 'gramado', ...RODOVIA, ...A_PE, de: [0, 1.6, 9], para: [4, 0, 10] },
  { nome: 'horizonte', ...RODOVIA, de: [30, 34, 0], para: [150, 0, 0], fov: 50 },
  { nome: 'fim-de-tarde', ...BAIRRO, ...DO_CARRO, minuto: 17.6 * 60 },
];

const ir = (pagina, l) => pagina.evaluate(async ({ x, z, rumo, antes, lado }) => {
  window.__imont.comandar({});
  const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
  await window.__imont.ir(x - dx * antes - dz * lado, z - dz * antes + dx * lado, rumo);
}, l);

/** Câmera parada em volta do carro, sem painel; sem nada, volta a do jogo. */
const olhar = (pagina, l) => pagina.evaluate((v) => {
  const { jogo, estado } = window.__imont;
  const { aPe } = jogo;
  window.__camera ??= { enquadrar: aPe.enquadrar, suavizar: aPe.suavizar };
  jogo.hud.raiz.style.visibility = v ? 'hidden' : '';
  Object.assign(aPe, window.__camera);
  if (!v) return;
  if (v.minuto) jogo.luz.mostrar(v.minuto);
  const { x, y, z, rumo } = estado;
  const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
  const em = (frente, alto, direita) => [x + dx * frente - dz * direita, y + alto, z + dz * frente + dx * direita];
  aPe.suavizar = () => undefined;
  aPe.enquadrar = (camera) => {
    camera.fov = v.fov;
    camera.position.set(...em(-v.de[0], v.de[1], v.de[2]));
    camera.lookAt(...em(...v.para));
    return true;
  };
}, l);

export async function texturas({ pagina, foto }) {
  const so = process.env.SO?.split(',');
  await pagina.evaluate(() => window.__imont.camera('atras'));
  for (const l of LUGARES) {
    if (so && !so.includes(l.nome)) continue;
    await ir(pagina, l);
    await olhar(pagina, l);
    await pagina.waitForTimeout(3000);
    await foto(`texturas-${l.nome}`);
    const { gpuMs, cpuMs, desenhos, escala } = await pagina.evaluate(() => window.__imont.estado);
    console.log(l.nome, JSON.stringify({ gpuMs: +gpuMs.toFixed(1), cpuMs: +cpuMs.toFixed(1), desenhos, escala }));
    await olhar(pagina, null);
  }
  const quadros = await pagina.evaluate(() => window.__quadros.slice(120).map(([t], k, l) => (k ? t - l[k - 1][0] : 0)));
  console.log('quadros acima de 34 ms, com os pulos de lugar:', quadros.filter((q) => q > 34).length, 'de', quadros.length);
}
