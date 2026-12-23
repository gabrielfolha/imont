// Fotos do atropelamento, quadro a quadro. Mesmo formato de roteiros-jogo.mjs.

/**
 * Lança o carro contra alguém parado e fotografa nos instantes pedidos, contados da batida.
 * O laço do jogo fica desligado: quem anda o tempo é o roteiro, e as fotos saem sempre iguais.
 */
async function lancar(pagina, foto, nome, { v, rumo = 0, lado = 0, quem = 0, freia = true, de = [4.6, 1.5, 1.2], instantes }) {
  await pagina.evaluate(([v0, r, l, q, c]) => {
    const { jogo, missao, comandar } = window.__imont;
    missao(0);
    comandar({ frente: 0.15, tras: 0, freioMao: 0 });
    jogo.video.r.setAnimationLoop(null);
    const { partida, gente } = jogo;
    const { carro, mundo } = partida;
    const [x, , z] = carro.foto().pos;
    // só quem cai em cena: os outros vão para o fim da rua
    gente.multidao.pessoas.forEach((o, i) => i !== q && Object.assign(o, { trajeto: null, destino: null, z: z - 25 - i }));
    const p = gente.multidao.pessoas[q];
    Object.assign(p, { reflexo: Infinity, trajeto: null, destino: null, parada: null, vx: 0, vz: 0, x: x + l, z: z + 3.2 + v0 * 0.55, rumo: r, distraida: false });
    gente.multidao.conversas.length = 0;
    gente.multidao.passantes.delete(p);
    p.ficar(999);
    const v3 = new mundo.J.Vec3(0, 0, v0);
    const empurrar = () => {
      mundo.corpos.SetLinearVelocity(carro.corpo.GetID(), v3);
      for (const o of carro.rodas) o.omega = v0 / carro.ficha.raioRoda;
    };
    const cena = (window.__cena = { p, quadros: 0, bateu: -1, empurrar });
    jogo.cameras.atualizar = () => {
      const { camera } = jogo.cameras;
      const t = gente.quedas.tomboDe(p);
      const alvo = t ? t.cabeca : [p.x, 1.3, p.z];
      cena.olho ??= [p.x, 0, p.z];
      cena.olho = cena.olho.map((a, i) => a + ((i === 1 ? 0 : alvo[i]) - a) * (cena.bateu < 0 ? 1 : 0.12));
      camera.fov = 48;
      camera.position.set(cena.olho[0] + c[0], c[1], cena.olho[2] + c[2]);
      camera.lookAt(cena.olho[0], 0.75, cena.olho[2]);
    };
  }, [v, rumo, lado, quem, de]);
  for (const [i, t] of instantes.entries()) {
    await pagina.evaluate(([ate, f]) => {
      const { jogo, comandar } = window.__imont;
      const c = window.__cena;
      for (let n = 0; n < 600; n++) {
        if (c.p.caida && c.bateu < 0) {
          c.bateu = c.quadros;
          if (f) comandar({ frente: 0, tras: 1, freioMao: 0 });
        }
        if (c.bateu >= 0 && c.quadros - c.bateu >= ate * 60) break;
        if (c.bateu < 0) c.empurrar();
        c.quadros++;
        jogo.quadro(1 / 60);
      }
    }, [t, freia]);
    await foto(`${nome}-${i}`);
  }
}

const INSTANTES = [0.05, 0.2, 0.4, 0.65, 0.95, 1.3, 1.8, 2.4, 3.1, 3.8, 4.6, 5.6];

export const cairDevagar = ({ pagina, foto }) => lancar(pagina, foto, 'queda-devagar', { v: 2.4, rumo: Math.PI, instantes: [0.08, 0.25, 0.45, 0.65, 1.1, 1.8, 2.6, 3.4, 4.1, 5, 6.2, 8] });
export const cairMedio = ({ pagina, foto }) => lancar(pagina, foto, 'queda-medio', { v: 6, rumo: 1.4, instantes: INSTANTES });
export const cairRapido = ({ pagina, foto }) => lancar(pagina, foto, 'queda-rapido', { v: 12, rumo: 0.4, instantes: INSTANTES });
/** Os três de uma vez, no mesmo navegador. */
export async function quedas(x) {
  for (const f of [cairDevagar, cairMedio, cairRapido]) await f(x);
}

/** Quanto a placa trabalha com três pessoas caindo de uma vez, em escala cheia: antes da batida e nos cinco segundos depois dela. */
export async function placaQuedas({ pagina, foto }) {
  await pagina.evaluate(() => {
    const { video } = window.__imont.jogo;
    video.automatica = false;
    video.fixarEscala(devicePixelRatio);
  });
  for (const camera of ['atras', 'motorista']) {
    for (let vez = 0; vez < 2; vez++) {
      await pagina.evaluate((c) => {
        const t = window.__imont;
        t.missao(0);
        t.camera(c);
        t.comandar({ freioMao: 1 });
        const { partida, gente } = t.jogo;
        const [x, , z] = partida.carro.foto().pos;
        gente.multidao.conversas.length = 0;
        gente.multidao.pessoas.forEach((p, i) => {
          if (i > 2) return;
          Object.assign(p, { reflexo: Infinity, trajeto: null, destino: null, parada: null, vx: 0, vz: 0, x: x + (i - 1) * 0.55, z: z + 7 + i * 0.5, rumo: 1.4 * i, distraida: false });
          gente.multidao.passantes.delete(p);
          p.ficar(999);
        });
      }, camera);
      const ler = async (s) => {
        const l = [];
        for (let t = 0; t < s; t += 0.1) {
          await pagina.waitForTimeout(100);
          l.push(await pagina.evaluate(() => [window.__imont.estado.gpuMs, window.__imont.jogo.gente.multidao.pessoas.filter((p) => p.caida).length]));
        }
        const g = l.map((v) => v[0]).sort((a, b) => a - b);
        return `meio ${g[g.length >> 1].toFixed(1)} ms, pior ${g.at(-1).toFixed(1)} ms, até ${Math.max(...l.map((v) => v[1]))} no chão`;
      };
      await pagina.waitForTimeout(1200);
      const antes = await ler(1.5);
      await pagina.evaluate(() => {
        const t = window.__imont;
        const { carro, mundo } = t.jogo.partida;
        t.comandar({ frente: 0.15, freioMao: 0 });
        t.simular(0.02);
        mundo.corpos.SetLinearVelocity(carro.corpo.GetID(), new mundo.J.Vec3(0, 0, 9));
        for (const o of carro.rodas) o.omega = 9 / carro.ficha.raioRoda;
        setTimeout(() => t.comandar({ tras: 1 }), 700);
      });
      await pagina.waitForTimeout(500);
      const caindo = ler(5);
      await pagina.waitForTimeout(900);
      await foto(`queda-placa-${camera}-${vez}`);
      console.log(camera.padEnd(10), '| de pé:', antes, '| caindo:', await caindo);
    }
  }
}

/** Quanto custa por quadro ter três pessoas caindo ao mesmo tempo, perto da câmera. */
export async function custoQueda({ pagina }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(2500);
  for (const sim of [false, true, false, true]) {
    await pagina.evaluate((v) => {
      clearInterval(window.__cair);
      if (!v) return;
      const { gente, cameras } = window.__imont.jogo;
      const cair = () => {
        const { x, z } = cameras.camera.position;
        const perto = [...gente.multidao.pessoas].filter((p) => p.guia !== 'fora').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 3);
        for (const p of perto) p.derrubar({ vx: 0, vz: 9, nx: 0, nz: 1, forca: 9 }, gente.multidao);
      };
      cair();
      window.__cair = setInterval(cair, 2500);
    }, sim);
    await pagina.waitForTimeout(3800);
    const { fps, cpuMs, gpuMs } = await pagina.evaluate(() => window.__imont.estado);
    console.log(sim ? 'caindo ' : 'andando', { fps: Math.round(fps), cpuMs: +cpuMs.toFixed(2), gpuMs: +gpuMs.toFixed(2) });
  }
  await pagina.evaluate(() => clearInterval(window.__cair));
}
