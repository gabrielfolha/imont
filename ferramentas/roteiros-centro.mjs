// O centro de perto: loja no térreo, esquina, empena e prédio de apartamento, da rua e do alto.
// Uso: IMONT_CONSULTA='?cidade' IMONT_LIMITE=420 node ferramentas/foto-jogo.mjs centro 1440 900 1

/** Cada lugar: o meio da frente do prédio, o rumo de quem olha para ele da rua e para que lado da frente a câmera anda (1 é a direita de quem olha). */
const LUGARES = [
  { nome: 'loja-embaixo-largo', x: -134.9, z: -121.4, rumo: -1.084, lado: 1, andares: 16 },
  { nome: 'loja-embaixo-estreito', x: 191.3, z: -265.7, rumo: 1.579, lado: -1, andares: 15 },
  { nome: 'loja-embaixo-baixo', x: 124.2, z: 299.1, rumo: -1.65, lado: 1, andares: 4 },
  { nome: 'esquina-galeria', x: -119.9, z: -71.6, rumo: -2.63, lado: 1, andares: 7 },
  { nome: 'esquina-tres-andares', x: 340.7, z: 223.2, rumo: -1.697, lado: -1, andares: 3 },
  { nome: 'esquina-terrea', x: -288.6, z: -135.9, rumo: -1.173, lado: -1, andares: 1 },
  { nome: 'torre-garagem', x: 345.4, z: 186, rumo: -1.695, lado: 1, andares: 14 },
  { nome: 'dezoito-andares', x: -262, z: -84.8, rumo: -1.204, lado: 1, andares: 18 },
  { nome: 'escritorio-fino', x: 169.2, z: -262.4, rumo: -1.568, lado: 1, andares: 17 },
  { nome: 'galeria', x: -228, z: -56, rumo: 2.081, lado: -1, andares: 12 },
  { nome: 'rua-comercial', x: -13.7, z: 128.2, rumo: -2.671, lado: 1, andares: 3 },
  { nome: 'lojas-do-miolo', x: 160.7, z: -64.2, rumo: -1.693, lado: 1, andares: 2 },
  { nome: 'lojas-com-patio', x: -226.2, z: 183.8, rumo: 2.038, lado: 1, andares: 1 },
  { nome: 'muro-em-trechos', x: -367.7, z: -314.5, rumo: 2.105, lado: 1, andares: 1 },
];

/** Põe o carro no meio da rua em frente ao prédio, ao longo dela, e a câmera parada onde se pede. */
const ver = (pagina, l, ponto) => pagina.evaluate(async ({ l, ponto }) => {
  const { jogo } = window.__imont;
  const { aPe } = jogo;
  // para dentro do prédio e para a direita de quem olha
  const [dx, dz] = [Math.sin(l.rumo), Math.cos(l.rumo)];
  const [rx, rz] = [-dz * l.lado, dx * l.lado];
  const em = (tras, passo) => [l.x - dx * tras + rx * passo, l.z - dz * tras + rz * passo];
  if (ponto.chegar) {
    window.__imont.comandar({});
    const [x, z] = em(ponto.tras, ponto.passo - 7);
    await window.__imont.ir(x, z, Math.atan2(rx, rz));
  }
  window.__camera ??= { enquadrar: aPe.enquadrar, suavizar: aPe.suavizar };
  jogo.hud.raiz.style.visibility = 'hidden';
  const { y } = window.__imont.estado;
  aPe.suavizar = () => undefined;
  aPe.enquadrar = (camera) => {
    camera.fov = ponto.fov;
    const [x, z] = em(ponto.tras, ponto.passo);
    camera.position.set(x, y + ponto.alto, z);
    const [ax, az] = em(-1, ponto.mira ?? 0);
    camera.lookAt(ax, y + ponto.olhar, az);
    return true;
  };
}, { l, ponto });

export async function centro({ pagina, foto }) {
  for (const l of LUGARES) {
    await ver(pagina, l, { chegar: true, tras: 6.5, passo: 15, alto: 1.9, olhar: Math.min(7, 1.5 + l.andares * 0.7), fov: 62 });
    await pagina.waitForTimeout(3500);
    await foto(`centro-${l.nome}`);
    const { gpuMs, cpuMs, desenhos } = await pagina.evaluate(() => window.__imont.estado);
    console.log(l.nome, JSON.stringify({ gpuMs, cpuMs, desenhos }));
    await ver(pagina, l, { tras: 7, passo: 26, alto: 6 + l.andares * 1.6, olhar: l.andares * 1.6, fov: 58 });
    await pagina.waitForTimeout(600);
    await foto(`centro-${l.nome}-alto`);
    await ver(pagina, l, { tras: 4.6, passo: 7, alto: 1.7, olhar: -0.4, mira: -1, fov: 58 });
    await pagina.waitForTimeout(400);
    await foto(`centro-${l.nome}-calcada`);
  }
}
