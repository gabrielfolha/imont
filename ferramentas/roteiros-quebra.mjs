// Fotos em sequência do cenário que quebra. Mesmo formato de roteiros-jogo.mjs.

/** Para o relógio do jogo: daqui em diante só anda quando o roteiro manda. */
const congelar = (pagina) => pagina.evaluate(() => {
  const { jogo } = window.__imont;
  window.__imont.comandar({});
  jogo.jogar(0, false);
  jogo.video.r.setAnimationLoop(null);
  jogo.video.automatica = false;
  jogo.hud.raiz.style.visibility = 'hidden';
  jogo.opcoes.espelhosNaTela = false;
});

/** Câmera parada. As alturas são medidas do chão que há embaixo do ponto olhado. */
const olhar = (pagina, de, para, fov = 45) => pagina.evaluate(([a, b, f]) => {
  const { cameras, partida } = window.__imont.jogo;
  const chao = partida.frota.mundo.alturaAbaixo(b[0], 30, b[2]) ?? 0;
  for (const p of [a, b]) p[1] += chao;
  cameras.atualizar = () => {
    cameras.camera.fov = f;
    cameras.camera.position.set(...a);
    cameras.camera.lookAt(...b);
  };
}, [de, para, fov]);

/** Recomeça e põe o carro andando a `kmh` num ponto da rua ou, em outra `missao`, do lugar dela. */
const lancar = (pagina, { x, z, rumo = 0, kmh, carro, missao = 0 }) => pagina.evaluate(async (o) => {
  const t = window.__imont;
  if (o.carro && t.jogo.opcoes.carro !== o.carro) await t.carro(o.carro);
  t.missao(o.missao);
  if (o.missao > 2) t.sentar();
  const p = t.jogo.partida;
  const { carro } = p;
  const [s, c] = [Math.sin(o.rumo / 2), Math.cos(o.rumo / 2)];
  const [dx, dz] = [Math.sin(o.rumo), Math.cos(o.rumo)];
  const chao = (k) => p.frota.mundo.alturaAbaixo(o.x + dx * k, 30, o.z + dz * k) ?? 0;
  const sobe = Math.atan2(chao(1.1) - chao(-1.1), 2.2);
  const [si, co] = [Math.sin(-sobe / 2), Math.cos(-sobe / 2)];
  carro.colocar([o.x, (chao(1.1) + chao(-1.1)) / 2 + 0.01, o.z], [c * si, s * co, -s * si, c * co]);
  const { J } = t.jogo;
  const v = new J.Vec3((dx * o.kmh) / 3.6, (Math.tan(sobe) * o.kmh) / 3.6, (dz * o.kmh) / 3.6);
  carro.corpo.SetLinearVelocity(v);
  J.destroy(v);
  for (const r of carro.rodas) r.omega = o.kmh / 3.6 / carro.ficha.raioRoda;
  p.cambio.marcha = 'N';
  t.comandar(() => {
    p.cambio.marcha = 'N';
    return {};
  });
}, { x, z, rumo, kmh, carro, missao });

/** Anda até cada hora da lista, em segundos, e tira uma foto. */
async function sequencia({ pagina, foto }, nome, horas) {
  let agora = 0;
  for (const h of horas) {
    const estado = await pagina.evaluate((dt) => {
      const t = window.__imont;
      if (dt > 0) t.simular(dt);
      t.jogo.quadro(0);
      const p = t.jogo.partida;
      return { v: +(p.carro.velocidade * 3.6).toFixed(1), toques: p.toques, mexidos: [...p.quebra.mexidos.values()].map((m) => `${m.objeto.nome}${m.solto ? ' solto' : ''} ${m.cedido.toFixed(2)}`) };
    }, h - agora);
    agora = h;
    await pagina.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await foto(`quebra-${nome}-${h.toFixed(2)}`);
    console.log(nome, h, JSON.stringify(estado));
  }
}

const CENAS = {
  nova: { carro: { x: -5.4, z: 50.9, kmh: 40, rumo: 3.1416 }, de: [0.9, 2, 46], para: [-5.35, 1.6, 45.8], fov: 52, horas: [0, 0.15, 0.24, 0.34, 0.46, 0.62, 0.9, 2.5], depois: { de: [-4.2, 0.9, 48.3], para: [-5.35, 0.1, 47] } },
  grande: { carro: { x: 5.5, z: -26.5, kmh: 78, carro: 'pesado' }, de: [-3.6, 2.2, -21], para: [5, 2.4, -18.5], fov: 55, horas: [0, 0.2, 0.3, 0.6, 1, 1.4, 1.8, 2.4, 4], depois: { de: [3.7, 1.3, -21.6], para: [5.4, 0.4, -19.9] } },
  balanca: { carro: { x: 5.5, z: -24.5, kmh: 32 }, de: [-3.6, 2.2, -21], para: [5, 2.4, -19.5], fov: 55, horas: [0.25, 0.4, 0.6, 1, 1.6] },
  placa: { carro: { x: -5.35, z: 8.2, kmh: 35 }, de: [-0.9, 4.4, 14.4], para: [-5.3, 0.9, 13.4], horas: [0, 0.2, 0.26, 0.34, 0.45, 0.65, 1, 2.2] },
  torta: { carro: { x: -5.35, z: 9.6, kmh: 9 }, de: [-0.9, 4.4, 13], para: [-5.2, 1, 12.4], horas: [0, 0.4, 0.7, 1.2], depois: { de: [-3.9, 2.6, 10.6], para: [-5, 0.9, 12.9] } },
  poste: { carro: { x: 5.2, z: -16.5, kmh: 46 }, de: [-2.5, 2, -13.2], para: [4.6, 2.9, -9.5], fov: 62, horas: [0, 0.32, 0.4, 0.55, 0.9, 1.6, 3] },
  postePe: { carro: { x: 5.2, z: -16.5, kmh: 46 }, de: [2.6, 1.3, -8.6], para: [5.1, 0.6, -10.2], fov: 40, horas: [0.4], depois: { de: [4.1, 1.1, -12.1], para: [5.05, 0.6, -10] } },
  posteCai: { carro: { x: 5.2, z: -18.4, kmh: 95 }, de: [2.2, 2.2, 1.6], para: [5, 2.5, -8.5], fov: 62, horas: [0.15, 0.3, 0.6, 1, 1.5, 2, 2.6, 4.5], depois: { de: [3.1, 1.3, -8.2], para: [5, 0.3, -9.9] } },
  lixeira: { carro: { x: -5.4, z: -9.6, kmh: 25 }, de: [-1, 1.6, -7], para: [-5.2, 0.6, -4], horas: [0, 0.2, 0.35, 0.6, 1, 2.2] },
  cones: { carro: { x: 2.9, z: -29.7, kmh: 30 }, de: [-1.5, 1.8, -27], para: [3.2, 0.5, -23.1], horas: [0, 0.2, 0.4, 0.8, 1.3, 2.5] },
  muro: { carro: { x: 2.4, z: -15.4, kmh: 32, rumo: 1.35 }, de: [2.6, 1.6, -11.2], para: [7.4, 0.7, -14.4], horas: [0.4], depois: { de: [4.4, 1.3, -13.2], para: [7.3, 0.6, -14.6] } },
  portao: { carro: { x: 2.4, z: 20.8, kmh: 26, rumo: 1.57 }, de: [2.4, 1.6, 24.2], para: [7.4, 0.9, 20.8], horas: [0.5], depois: { de: [4, 1.5, 22.6], para: [7.4, 0.9, 20.8] } },
  cancela: { carro: { missao: 3, x: 8.4, z: 5.4, kmh: 24, rumo: 3.1416 }, de: [11.4, 1.9, 4.2], para: [7.8, 0.9, 0.4], horas: [0, 0.4, 0.7, 1.2, 2.4] },
  orelhao: { carro: { x: -1.2, z: 4.1, kmh: 24, rumo: -1.5708 }, de: [-2.4, 1.8, 8.5], para: [-5.6, 1, 3.9], horas: [0, 0.35, 0.5, 0.8, 1.3, 2.4] },
  grade: { carro: { x: 3.4, z: -28.3, kmh: 28 }, de: [-0.6, 1.7, -26.3], para: [3.4, 0.6, -23.9], horas: [0, 0.24, 0.4, 0.7, 1.4] },
};

/** Uma ou mais cenas: `CENA=nova,placa`. Sem dizer, todas. */
export async function quebra({ pagina, foto }) {
  await congelar(pagina);
  const nomes = process.env.CENA?.split(',') ?? Object.keys(CENAS);
  for (const n of nomes) {
    const { carro, de, para, fov, horas, depois } = CENAS[n];
    const id = carro.carro === 'pesado' ? process.env.PESADO ?? 'lumiar4' : 'hatch91';
    await lancar(pagina, { ...carro, carro: id });
    await olhar(pagina, de, para, fov);
    await sequencia({ pagina, foto }, n, horas);
    if (!depois) continue;
    // o carro sai da frente para se ver de perto o que ficou
    await pagina.evaluate(() => {
      const { carro } = window.__imont.jogo.partida;
      carro.colocar([0, carro.foto().pos[1] + 0.2, -40], [0, 0, 0, 1]);
    });
    await olhar(pagina, depois.de, depois.para, 45);
    await sequencia({ pagina, foto }, `${n}-depois`, [1.5]);
  }
}

/** O que cada quadro custa na batida mais cheia, com o relógio correndo. */
export async function custoQuebra({ pagina }) {
  await pagina.evaluate(() => { window.__imont.comandar({}); window.__imont.missao(0); });
  await pagina.waitForTimeout(2500);
  const medir = async (nome) => {
    const { fps, cpuMs, gpuMs, desenhos, triangulos } = await pagina.evaluate(() => window.__imont.estado);
    const pior = await pagina.evaluate(() => { const q = window.__quadros.splice(0); return Math.max(...q.map((x) => x[1])); });
    console.log(nome.padEnd(22), { fps: Math.round(fps), cpuMs: +cpuMs.toFixed(2), gpuMs: +gpuMs?.toFixed(2), desenhos, triangulos, piorCpuMs: +pior.toFixed(1) });
  };
  await medir('ninguém tocou');
  for (const [nome, c] of [['árvore nova', CENAS.nova.carro], ['cones', CENAS.cones.carro], ['poste', CENAS.poste.carro], ['árvore grande', { ...CENAS.grande.carro, carro: 'hatch91', kmh: 85 }], ['poste no chão', { ...CENAS.posteCai.carro }]]) {
    await lancar(pagina, { ...c, carro: 'hatch91' });
    await pagina.evaluate(() => window.__quadros.splice(0));
    await pagina.waitForTimeout(2600);
    await medir(nome);
  }
}
