// O que se poupa em cada vista não pode aparecer: nada some, pisca ou troca de cor na rua, de dia e ao anoitecer.
// Abrir com IMONT_CONSULTA='?mundo'. Nada aqui imprime coordenada.

const DIA = 15 * 60;
const [ANOITECE, NOITE] = [18 * 60 + 35, 19 * 60 + 40];

/** O que os passos usam dentro da página: parar o jogo no meio de um quadro e desenhar o mesmo instante quantas vezes for preciso. */
const ferramentas = () => {
  const t = window.__imont;
  const { jogo } = t;
  const { r } = jogo.video;
  const gl = r.getContext();
  const quadro = jogo.quadro.bind(jogo);
  const enquadrar = jogo.aPe.enquadrar;
  const suavizar = jogo.aPe.suavizar;
  const vez = jogo.rodizio.vez.bind(jogo.rodizio);
  const blocos = () => [...jogo.cidade.blocos.values()].filter((b) => b.grupo);
  const { ruas } = jogo.historia.cidade;
  let parado = false;
  let tudo = false;
  jogo.quadro = (...a) => parado || quadro(...a);
  jogo.video.automatica = false;
  /** Força todos os blocos a ficarem na lista, que é como era antes de saírem inteiros. */
  const vigiar = () => {
    for (const { grupo } of blocos()) {
      if (Object.getOwnPropertyDescriptor(grupo, 'visible').get) continue;
      let v = grupo.visible;
      Object.defineProperty(grupo, 'visible', { configurable: true, get: () => tudo || v, set: (x) => (v = x) });
    }
  };
  const ler = () => {
    r.setRenderTarget(null);
    const { drawingBufferWidth: l, drawingBufferHeight: a } = gl;
    const p = new Uint8Array(l * a * 4);
    gl.readPixels(0, 0, l, a, gl.RGBA, gl.UNSIGNED_BYTE, p);
    return p;
  };
  const diferentes = (a, b, folga) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > folga || Math.abs(a[i + 1] - b[i + 1]) > folga || Math.abs(a[i + 2] - b[i + 2]) > folga) n++;
    return n;
  };
  const chao = (x, z) => jogo.passeio.mundo.alturaAbaixo(x, 600, z, 800) ?? jogo.consulta.altura(x, z);
  const v = (window.__vistas = {
    parar() {
      const agora = performance.now();
      performance.now = () => agora;
      parado = true;
      vigiar();
    },
    andar() {
      delete performance.now;
      parado = false;
      jogo.aPe.enquadrar = enquadrar;
      jogo.aPe.suavizar = suavizar;
    },
    hora(m) {
      jogo.historia.rotina.dia.minuto = m;
      jogo.luz.mostrar(m);
    },
    /** Câmera parada; as alturas contam do chão. */
    olhar(de, para, fov = 55) {
      const [a, b] = [de, para].map(([x, y, z]) => [x, chao(x, z) + y, z]);
      jogo.aPe.suavizar = () => undefined;
      jogo.aPe.enquadrar = (camera) => { camera.fov = fov; camera.position.set(...a); camera.lookAt(...b); return true; };
    },
    /** Em volta do carro, olhando para longe nesta direção. */
    emVolta(giro, alem = 0) {
      const { pos } = jogo.passeio.foto();
      const [s, c] = [Math.sin(giro), Math.cos(giro)];
      v.olhar([pos[0] - s * (6 - alem), 2.6, pos[2] - c * (6 - alem)], [pos[0] + s * 20, 1, pos[2] + c * 20]);
    },
    desenhar: (n = 1) => { for (let k = 0; k < n; k++) quadro(0); },
    tudo: (sim) => (tudo = sim),
    /** O mesmo instante com os blocos cortados e com todos: quantos pontos da tela mudam, e quantos mudam sem mexer em nada. */
    some() {
      jogo.rodizio.vez = () => ({ sombra: true, espelhos: 2, re: true });
      const tirar = (t) => { tudo = t; quadro(0); quadro(0); const p = ler(); tudo = false; return p; };
      tirar(false);
      const [a, b, c] = [tirar(false), tirar(true), tirar(false)];
      jogo.rodizio.vez = vez;
      return [diferentes(a, b, 6), diferentes(a, c, 6), blocos().filter((x) => !x.grupo.visible).length];
    },
    /** Quantos pontos mudam de um quadro para o outro: parado e com a câmera andando 1 cm por quadro. */
    pisca(giro) {
      v.emVolta(giro);
      quadro(0); quadro(0);
      const quieto = [];
      let antes = ler();
      for (let k = 0; k < 4; k++) { quadro(0); const p = ler(); quieto.push(diferentes(antes, p, 24)); antes = p; }
      const andando = [];
      for (let k = 1; k <= 6; k++) { v.emVolta(giro, k * 0.01); quadro(0); const p = ler(); andando.push(diferentes(antes, p, 60)); antes = p; }
      return `parado ${Math.max(...quieto)}, andando 1 cm por quadro ${Math.round(andando.reduce((s, x) => s + x, 0) / andando.length)}`;
    },
    /** Pontos da rua para conferir: a frente do trabalho e mais três longe dela. */
    lugares() {
      const l = jogo.historia.cidade.marco('restaurante');
      const eixo = (x, z) => { const q = ruas.perto(x, z, (i) => ruas.ligadas.has(i)); return q && ruas.eixo(q.peca, q.s); };
      const l0 = eixo(l.x, l.z);
      const outros = [[420, 60], [-60, 520], [-640, -240]].map(([dx, dz]) => { for (let k = 0; k < 40; k++) { const e = eixo(l.x + dx + (k % 7) * 18, l.z + dz + Math.floor(k / 7) * 18); if (e) return e; } return null; });
      return [l0, ...outros].filter(Boolean).map(({ x, z, rumo }) => ({ x, z, rumo }));
    },
    /** Onde há mais carro parado junto, perto do trabalho: o meio deles e a direção da rua. */
    parados() {
      const l = jogo.historia.cidade.marco('restaurante');
      const todos = blocos().flatMap((b) => b.parados.map((c) => c.pos)).filter((p) => Math.hypot(p[0] - l.x, p[2] - l.z) < 260);
      const conta = (p) => todos.filter((q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 14).length;
      const p = todos.map((q) => [q, conta(q) - Math.hypot(q[0] - l.x, q[2] - l.z) / 1000]).sort((a, b) => b[1] - a[1])[0]?.[0];
      const q = p && ruas.perto(p[0], p[2]);
      if (!q) return null;
      const e = ruas.eixo(q.peca, q.s);
      return { p, x: e.x, z: e.z, rumo: e.rumo };
    },
    pronto: () => jogo.cidade.tarefas.length === 0 && [...jogo.cidade.blocos.values()].every((b) => b.resposta),
  });
};

const na = (pagina, f, dado) => pagina.evaluate(f, dado);

/** Espera a cidade em volta ficar inteira e para o jogo ali. */
async function parar(pagina) {
  await pagina.waitForTimeout(1500);
  await pagina.waitForFunction(() => window.__vistas.pronto(), null, { timeout: 30_000, polling: 200 });
  await pagina.waitForTimeout(700);
  await na(pagina, () => window.__vistas.parar());
}

const ir = (pagina, onde) => na(pagina, ({ x, z, rumo }) => window.__imont.ir(x, z, rumo), onde);

/** O mapa com os ícones juntos, e a tecla T devolvendo o ponteiro. */
async function mapaEPonteiro(pagina, foto) {
  await pagina.keyboard.press('KeyM');
  await pagina.waitForTimeout(900);
  await foto('vistas-0-mapa');
  // o primeiro Esc sai do campo de busca, o segundo fecha
  await pagina.keyboard.press('Escape');
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(400);
  await pagina.mouse.click(720, 330);
  await pagina.waitForTimeout(600);
  const preso = () => na(pagina, () => !!document.pointerLockElement);
  const antes = await preso();
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(500);
  console.log(`ponteiro preso com o clique: ${antes}; depois do T: ${await preso()}`);
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(300);
}

/** Tudo de uma vez: fotos de dia, ao anoitecer e à noite, carros parados de longe a perto, e o mesmo instante com e sem o que se poupa. */
export async function vistas({ pagina, foto }) {
  if (await na(pagina, () => window.__imont.jogo.tela !== 'jogando')) await pagina.keyboard.press('Enter');
  await pagina.waitForFunction(() => window.__imont.jogo.mapa && window.__imont.jogo.tela === 'jogando', null, { timeout: 40_000, polling: 100 });
  await na(pagina, () => { const { aPe } = window.__imont.jogo; if (aPe.fora) aPe.zerar(); window.__imont.comandar({ freioMao: 1 }); });
  await na(pagina, ferramentas);
  const lugares = await na(pagina, () => window.__vistas.lugares());

  let pior = { n: 0 };
  for (const [i, onde] of lugares.entries()) {
    await ir(pagina, onde);
    if (i === 0) {
      await pagina.waitForTimeout(1500);
      await mapaEPonteiro(pagina, foto);
    }
    await na(pagina, (m) => window.__vistas.hora(m), DIA);
    await parar(pagina);
    for (const m of [DIA, ANOITECE]) {
      const saida = await na(pagina, ({ m, rumo }) => {
        const v = window.__vistas;
        v.hora(m);
        const l = [];
        for (let k = 0; k < 8; k++) {
          const giro = rumo + (k * Math.PI) / 4;
          v.emVolta(giro);
          l.push([...v.some(), giro]);
        }
        return { l, pisca: [v.pisca(rumo), v.pisca(rumo + Math.PI / 2)] };
      }, { m, rumo: onde.rumo });
      for (const [n, , , giro] of saida.l) if (n > pior.n) pior = { n, giro, m, onde };
      console.log(`lugar ${i + 1}, ${m === DIA ? 'dia   ' : 'escuro'}: pontos que mudam sem o corte, por direção: ${saida.l.map(([n, base]) => (base ? `${n} (${base} sozinhos)` : n)).join(', ')}; blocos fora: ${saida.l.map((x) => x[2]).join(' ')}`);
      console.log(`   de um quadro ao outro, pontos que mudam: ao longo da rua: ${saida.pisca[0]}; de lado: ${saida.pisca[1]}`);
    }
    if (i === 0) {
      for (const [nome, m] of [['dia', DIA], ['anoitecer', ANOITECE], ['noite', NOITE]]) {
        await na(pagina, ({ m, onde }) => {
          const v = window.__vistas;
          const [s, c] = [Math.sin(onde.rumo), Math.cos(onde.rumo)];
          v.hora(m);
          // baixo, rente ao meio-fio, com a pintura do chão na frente
          v.olhar([onde.x + c * 1.5 - s * 9, 1.5, onde.z - s * 1.5 - c * 9], [onde.x + c * 4 + s * 5, 0, onde.z - s * 4 + c * 5], 50);
          v.desenhar(4);
        }, { m, onde });
        await foto(`vistas-1-guia-${nome}`);
        await na(pagina, (g) => { window.__vistas.emVolta(g); window.__vistas.desenhar(4); }, onde.rumo);
        await foto(`vistas-2-frente-${nome}`);
      }
      // a ré, com a câmera dela e os espelhos, na hora em que os letreiros acendem
      await na(pagina, () => { window.__vistas.andar(); window.__imont.jogo.passeio.cambio.alternarRe(0); });
      await pagina.waitForTimeout(900);
      await foto('vistas-3-re-noite');
      await na(pagina, (m) => window.__vistas.hora(m), DIA);
      await pagina.waitForTimeout(500);
      await foto('vistas-3-re-dia');
      await na(pagina, () => window.__imont.jogo.passeio.cambio.alternarRe(0));
    }
    await na(pagina, () => window.__vistas.andar());
  }
  if (pior.n > 40) {
    await ir(pagina, pior.onde);
    await parar(pagina);
    for (const sim of [false, true]) {
      await na(pagina, ({ m, giro, sim }) => { const v = window.__vistas; v.hora(m); v.emVolta(giro); v.tudo(sim); v.desenhar(4); }, { ...pior, sim });
      await foto(`vistas-5-pior-${sim ? 'com-todos' : 'cortado'}`);
    }
    await na(pagina, () => { window.__vistas.tudo(false); window.__vistas.andar(); });
  }

  // os mesmos carros parados com o jogador a 75, 54 e 30 m: malha de longe, do meio e carro de verdade
  await ir(pagina, lugares[0]);
  await pagina.waitForTimeout(1500);
  const grupo = await na(pagina, () => window.__vistas.parados());
  if (!grupo) return console.log('ERRADO nenhum carro parado perto do trabalho');
  for (const longe of [75, 54, 30]) {
    await ir(pagina, { x: grupo.x - Math.sin(grupo.rumo) * longe, z: grupo.z - Math.cos(grupo.rumo) * longe, rumo: grupo.rumo });
    await na(pagina, (m) => window.__vistas.hora(m), DIA);
    await parar(pagina);
    for (const [nome, m] of [['dia', DIA], ['anoitecer', ANOITECE]]) {
      await na(pagina, ({ m, g }) => {
        const v = window.__vistas;
        v.hora(m);
        v.olhar([g.x - Math.sin(g.rumo) * 10, 2.2, g.z - Math.cos(g.rumo) * 10], [g.p[0], 0.7, g.p[2]], 50);
        v.desenhar(4);
      }, { m, g: grupo });
      await foto(`vistas-4-parados-${longe}m-${nome}`);
    }
    await na(pagina, () => window.__vistas.andar());
  }
}
