// A gente e o manobrista no mundo único, de perto: elenco na calçada ao sol e na sombra, cliente do turno, entrar no carro e quanto isso custa.
// Abrir com IMONT_CONSULTA='?mundo'. Nada aqui imprime coordenada.

const recusarPonteiro = () => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('sem ponteiro')); };
const ate = (pagina, f, segundos = 25) => pagina.waitForFunction(`(${f})(window.__imont.jogo)`, null, { timeout: segundos * 1000, polling: 60 });
const tecla = (pagina, t) => pagina.keyboard.press(t, { delay: 90 });

/** O que os passos usam dentro da página. */
const ferramentas = () => {
  const { jogo } = window.__imont;
  const { consulta, vida, aPe } = jogo;
  const doJogo = aPe.enquadrar;
  const chao = (x, z) => jogo.passeio.mundo.alturaAbaixo(x, 600, z, 800) ?? consulta.altura(x, z);
  const dentro = (x, z, l) => l.reduce((sim, [ax, az], i) => { const [bx, bz] = l[(i + 1) % l.length]; return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !sim : sim; }, false);
  /** Bate sol no peito de quem está aqui? Só os prédios contam. */
  const emSol = (x, z) => {
    const { luz } = jogo.sol;
    const d = luz.position.clone().sub(luz.target.position).normalize();
    const deitado = Math.hypot(d.x, d.z);
    const y = consulta.altura(x, z) + 1;
    for (let t = 1; t < 60; t++) {
      const [px, pz] = [x + (d.x / deitado) * t, z + (d.z / deitado) * t];
      for (const p of consulta.prediosPerto(px, pz, 4)) if (p.uso !== 'terreno' && p.yFrente + p.andares * 3 + 0.6 > y + (d.y / deitado) * t && dentro(px, pz, p.contorno)) return false;
    }
    return true;
  };
  window.__cal = {
    chao,
    /** Câmera parada, com a altura contada do chão. Sem nada, volta a do jogo. */
    olhar(de, para, fov = 40) {
      if (!de) return void (aPe.enquadrar = doJogo);
      const [a, b] = [de, para].map(([x, y, z]) => [x, chao(x, z) + y, z]);
      aPe.suavizar = () => undefined;
      aPe.enquadrar = (camera) => { camera.fov = fov; camera.position.set(...a); camera.lookAt(...b); return true; };
    },
    /** Um pedaço reto de calçada, perto de quem joga, todo ao sol ou todo na sombra. */
    calcada(sol, tamanho = 13) {
      const { x, z } = aPe.quem;
      const l = [];
      for (const p of vida.rede.aPe.passeios) for (let i = 1; i < p.pontos.length; i++) {
        const [a, b] = [p.pontos[i - 1], p.pontos[i]];
        const t = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const longe = Math.hypot((a[0] + b[0]) / 2 - x, (a[2] + b[2]) / 2 - z);
        if (t < tamanho || longe > 70 || p.largura < 1.4) continue;
        const [ux, uz] = [(b[0] - a[0]) / t, (b[2] - a[2]) / t];
        for (let s = 0; s + tamanho <= t; s += 4) {
          const c = [a[0] + ux * s, a[2] + uz * s];
          const pontos = [0.1, 0.35, 0.6, 0.9].map((q) => emSol(c[0] + ux * tamanho * q, c[1] + uz * tamanho * q));
          if (pontos.every((q) => q === sol)) l.push({ c, ux, uz, largura: p.largura, longe: longe + Math.abs(s - t / 2) * 0.1 });
        }
      }
      return l.sort((p, q) => p.longe - q.longe)[0] ?? null;
    },
    /** Põe pessoas numa calçada, de frente para quem olha do começo dela. */
    formar(q, quais, { de = 3, passo = 0.8, costas = false } = {}) {
      const { multidao } = vida.gente;
      quais.forEach((i, n) => {
        const p = multidao.pessoas[i];
        if (!p) return;
        const s = de + n * passo;
        const lado = [-0.75, 0.55, -0.1, 0.95, -0.45, 0.25][n % 6] * Math.min(1, q.largura / 2.2);
        const rumo = Math.atan2(-q.ux, -q.uz) + (costas ? Math.PI : 0) + [0.3, -0.35, 0.1, -0.15, 0.4, -0.1][n % 6];
        p.largar(q.c[0] + q.ux * s - q.uz * lado, q.c[1] + q.uz * s + q.ux * lado, rumo);
        multidao.passantes?.delete(p);
        p.ficar(240, [null, null, 'celular', null, 'conversar', null, null][n % 7], rumo);
        vida.gente.plantar(p);
      });
    },
  };
};

async function comecar(pagina) {
  await pagina.addInitScript(recusarPonteiro);
  await pagina.evaluate(recusarPonteiro);
  await ate(pagina, '(j) => j.historia && j.vida', 60);
  await tecla(pagina, 'Enter');
  await ate(pagina, "(j) => j.tela === 'jogando'");
  await pagina.evaluate(async () => {
    const { jogo } = window.__imont;
    window.__imont.comandar({});
    // na calçada em frente ao trabalho
    const p = jogo.historia.cidade.marco('restaurante').porta;
    jogo.indoPara = p;
    await jogo.cidade.esperar(p.x, p.z);
    jogo.aPe.comecar({ x: p.x, z: p.z, rumo: 0 }, jogo.passeio.mundo.alturaAbaixo(p.x, 600, p.z, 800));
    jogo.indoPara = null;
  });
  await pagina.evaluate(ferramentas);
  await pagina.waitForTimeout(2500);
}

const grupo = async (pagina, foto, sol, quais, nome) => {
  const achou = await pagina.evaluate(([s, l]) => {
    const { calcada, formar, olhar } = window.__cal;
    const q = (window.__trecho = calcada(s));
    if (!q) return false;
    formar(q, l);
    olhar([q.c[0], 1.6, q.c[1]], [q.c[0] + q.ux * 6, 1.05, q.c[1] + q.uz * 6], 42);
    return true;
  }, [sol, quais]);
  if (!achou) return console.log(`${nome}: não achei calçada`);
  await pagina.waitForTimeout(1500);
  await foto(`calcada-${nome}`);
  await pagina.evaluate((l) => { window.__cal.formar(window.__trecho, l, { costas: true }); }, quais);
  await pagina.waitForTimeout(700);
  await foto(`calcada-${nome}-costas`);
};

/** O manobrista de costas e de rosto, o elenco na calçada e a entrada no carro. */
export async function calcada({ pagina, foto }) {
  await comecar(pagina);
  await pagina.evaluate(() => {
    const { aPe, vida } = window.__imont.jogo;
    const q = window.__cal.calcada(true) ?? window.__cal.calcada(false);
    const rumo = Math.atan2(q.ux, q.uz);
    window.__q = { ...q, rumo };
    aPe.comecar({ x: q.c[0], z: q.c[1], rumo }, window.__cal.chao(q.c[0], q.c[1]));
    aPe.camera.comecar(rumo);
    window.__cal.formar(q, [6, 7, 8], { de: 8, passo: 1.4 });
    vida.gente.multidao.conversas.length = 0;
  });
  await pagina.waitForTimeout(1300);
  await foto('calcada-manobrista-costas');
  await pagina.evaluate(() => { window.__imont.jogo.entrada.andar = () => ({ frente: 1, lado: 0, correr: false }); });
  await pagina.waitForTimeout(1100);
  await foto('calcada-manobrista-andando');
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    delete jogo.entrada.andar;
    const { x, z } = jogo.aPe.quem;
    const { rumo } = jogo.aPe.quem.andante ?? window.__q;
    const [s, c] = [Math.sin(rumo + 0.45), Math.cos(rumo + 0.45)];
    window.__cal.olhar([x + s * 1.35, 1.62, z + c * 1.35], [x, 1.5, z], 34);
  });
  await pagina.waitForTimeout(900);
  await foto('calcada-manobrista-rosto');
  await grupo(pagina, foto, true, [0, 1, 2, 3, 4, 6, 7, 8, 9], 'sol');
  await grupo(pagina, foto, false, [10, 12, 13, 14, 15, 16, 17, 18, 5], 'sombra');
  // entrando num carro, visto de lado
  await pagina.evaluate(() => window.__cal.olhar(null));
  console.log('carro', await pagina.evaluate(() => window.__imont.pertoDeUmParado()));
  await pagina.waitForTimeout(1200);
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { x, z } = jogo.aPe.quem;
    const alvo = jogo.aPe.alvo;
    const [cx, , cz] = alvo.objeto.pos;
    const [dx, dz] = [x - cx, z - cz];
    const { rot } = alvo.objeto;
    const r = 2 * Math.atan2(rot[1], rot[3]);
    // do lado da porta, um pouco para a frente do carro
    const [lx, lz] = [Math.cos(r), -Math.sin(r)];
    const lado = Math.sign(dx * lx + dz * lz) || 1;
    window.__cal.olhar([cx + lx * lado * 4.1 + Math.sin(r) * 1.6, 1.55, cz + lz * lado * 4.1 + Math.cos(r) * 1.6], [cx + lx * lado * 0.7, 0.85, cz + lz * lado * 0.7], 36);
  });
  await tecla(pagina, 'KeyF');
  for (let i = 0; i < 9; i++) {
    await pagina.waitForTimeout(190);
    await foto(`calcada-entrando-${i}`);
  }
  console.log('modo', await pagina.evaluate(() => window.__imont.jogo.aPe.quem.modo));
  await pagina.evaluate(() => window.__cal.olhar(null));
}

/** O cliente do turno na calçada do restaurante, da chegada à entrega da chave. */
export async function calcadaCliente({ pagina, foto }) {
  await comecar(pagina);
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { x, z, rumo } = jogo.indice.lotes.restaurante;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const p = { x: x + 1.9 * c - 1.3 * s, z: z - 1.9 * s - 1.3 * c };
    jogo.aPe.comecar({ ...p, rumo: 0 }, window.__cal.chao(p.x, p.z));
  });
  await ate(pagina, "(j) => j.historia.rotina.dica === 'começar o turno'", 10);
  await tecla(pagina, 'KeyF');
  await ate(pagina, "(j) => j.tela === 'jogando' && j.expediente?.plantao.partida", 30);
  const cena = (quais) => ate(pagina, `(j) => ${JSON.stringify(quais)}.includes(j.expediente.recepcao.vez?.estado ?? 'ninguem')`, 40);
  for (const [estado, espera] of [['chegando', 2200], ['comAChave', 300], ['entregando', 500]]) {
    await cena([estado]);
    await pagina.waitForTimeout(espera);
    await foto(`calcada-cliente-${estado}`);
  }
}

/** A placa de vídeo em escala cheia com 26 pessoas na tela, com elas e sem elas. */
export async function calcadaCusto({ pagina, foto }) {
  await comecar(pagina);
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    jogo.video.automatica = false;
    jogo.video.fixarEscala(devicePixelRatio);
    const q = window.__cal.calcada(true, 22) ?? window.__cal.calcada(false, 22) ?? window.__cal.calcada(true);
    window.__cal.formar(q, Array.from({ length: 26 }, (_, i) => i), { de: 2.6, passo: 0.75 });
    window.__cal.olhar([q.c[0], 1.7, q.c[1]], [q.c[0] + q.ux * 8, 1, q.c[1] + q.uz * 8], 50);
  });
  await pagina.waitForTimeout(2000);
  await foto('calcada-custo');
  for (const com of [true, false, true, false]) {
    await pagina.evaluate((v) => { window.__imont.jogo.vida.gente.grupo.visible = v; }, com);
    await pagina.waitForTimeout(2200);
    const l = [];
    for (let i = 0; i < 12; i++) {
      await pagina.waitForTimeout(120);
      l.push(await pagina.evaluate(() => { const { gpuMs, cpuMs, fps, triangulos, desenhos, escala } = window.__imont.estado; return { gpuMs, cpuMs, fps, triangulos, desenhos, escala }; }));
    }
    const meio = (k) => +l.map((v) => v[k]).sort((a, b) => a - b)[l.length >> 1].toFixed(1);
    console.log(com ? 'com 26 pessoas' : 'sem ninguém   ', JSON.stringify(Object.fromEntries(['gpuMs', 'cpuMs', 'fps', 'triangulos', 'desenhos', 'escala'].map((k) => [k, meio(k)]))));
  }
}
