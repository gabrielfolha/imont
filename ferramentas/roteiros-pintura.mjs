// A pintura e as placas das ruas, de dia: bairro, avenida, mão única no centro, rodovia e esquinas, da câmera do jogo e do alto.
// Uso: IMONT_CONSULTA='?cidade' IMONT_LIMITE=420 node ferramentas/foto-jogo.mjs pintura 1440 900 1

/** Cada lugar: o fim de um quarteirão reto e o rumo de quem chega a ele. `antes` e `lado` dizem de onde se olha: metros antes do fim e metros à direita do meio da rua. */
const LUGARES = [
  { nome: 'bairro-pare', x: 737.8, z: -283, rumo: 3.0238, antes: 19, lado: 1.4 },
  { nome: 'bairro-sem-tinta', x: -544.5, z: -528.1, rumo: 2.3019, antes: 21, lado: 1.4 },
  { nome: 'bairro-no-meio', x: -96.3, z: -843.8, rumo: -1.1771, antes: 40, lado: 1.4 },
  { nome: 'avenida-velha', x: -421, z: -1930.6, rumo: 0.7292, antes: 34, lado: 4.4 },
  { nome: 'avenida-nova', x: -377.7, z: -1881.9, rumo: 0.7208, antes: 34, lado: 4.4 },
  { nome: 'coletora-esquina', x: 514.5, z: -319.9, rumo: 1.4462, antes: 24, lado: 1.2 },
  { nome: 'centro-mao-unica', x: 3.6, z: 118.7, rumo: 0.4692, antes: 25, lado: 0 },
  { nome: 'centro-semaforo', x: -1.7, z: -116.3, rumo: -2.6502, antes: 25, lado: 0.5 },
  { nome: 'bairro-mao-unica', x: -302.4, z: 36.7, rumo: -1.0763, antes: 24, lado: 0 },
  { nome: 'rodovia', x: -1103.5, z: -678.3, rumo: -0.8906, antes: 34, lado: 1.7 },
  // do cruzamento, olhando para dentro de uma mão única pela ponta errada
  { nome: 'boca-de-contramao', x: 3.6, z: 118.7, rumo: 0.4692, antes: -9, lado: 0, volta: true },
];

const ir = (pagina, l) => pagina.evaluate(async ({ x, z, rumo, antes, lado, volta }) => {
  window.__imont.comandar({});
  const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
  await window.__imont.ir(x - dx * antes - dz * lado, z - dz * antes + dx * lado, volta ? rumo + Math.PI : rumo);
}, l);

/** Câmera parada atrás do carro, `alto` metros acima dele; sem nada, volta a do jogo. */
const doAlto = (pagina, alto) => pagina.evaluate((h) => {
  const { jogo, estado } = window.__imont;
  const { aPe } = jogo;
  window.__camera ??= { enquadrar: aPe.enquadrar, suavizar: aPe.suavizar };
  jogo.hud.raiz.style.visibility = h ? 'hidden' : '';
  Object.assign(aPe, window.__camera);
  if (!h) return;
  const { x, y, z, rumo } = estado;
  const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
  aPe.suavizar = () => undefined;
  aPe.enquadrar = (camera) => {
    camera.fov = 48;
    camera.position.set(x - dx * 7, y + h, z - dz * 7);
    camera.lookAt(x + dx * 15, y, z + dz * 15);
    return true;
  };
}, alto);

export async function pintura({ pagina, foto }) {
  for (const l of LUGARES) {
    await ir(pagina, l);
    await pagina.evaluate(() => window.__imont.camera('atras'));
    await pagina.waitForTimeout(3000);
    await foto(`pintura-${l.nome}`);
    await doAlto(pagina, 9);
    await pagina.waitForTimeout(500);
    await foto(`pintura-${l.nome}-alto`);
    await doAlto(pagina, 0);
    const { gpuMs, cpuMs, desenhos } = await pagina.evaluate(() => window.__imont.estado);
    console.log(l.nome, JSON.stringify({ gpuMs, cpuMs, desenhos }));
  }
  // entra na contramão devagar: a luz do painel acende, e apaga quando ele para
  const boca = LUGARES.at(-1);
  await ir(pagina, { ...boca, antes: 6 });
  const luz = () => pagina.evaluate(() => document.querySelector('.contramao').classList.contains('acesa'));
  const parado = await luz();
  await pagina.evaluate(() => window.__imont.comandar({ frente: 0.45 }));
  await pagina.waitForFunction(() => document.querySelector('.contramao').classList.contains('acesa'), null, { timeout: 15_000 }).catch(() => undefined);
  await pagina.waitForTimeout(300);
  const andando = await luz();
  await foto('pintura-contramao');
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1, tras: 0 }));
  await pagina.waitForFunction(() => Math.abs(window.__imont.estado.velocidade) < 0.5, null, { timeout: 15_000 }).catch(() => undefined);
  await pagina.waitForTimeout(500);
  console.log('luz de contramão:', JSON.stringify({ parado, andando, depois: await luz() }));
}
