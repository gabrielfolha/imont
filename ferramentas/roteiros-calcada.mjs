// A gente e o manobrista no mundo único, de perto: elenco na calçada ao sol e na sombra, cliente do turno, entrar no carro e quanto isso custa.
// Abrir com IMONT_CONSULTA='?mundo'. Nada aqui imprime coordenada.

const recusarPonteiro = () => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('sem ponteiro')); };
const ate = (pagina, f, segundos = 60) => pagina.waitForFunction(`(${f})(window.__imont.jogo)`, null, { timeout: segundos * 1000, polling: 60 });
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
  const quadro = jogo.quadro.bind(jogo);
  let falta = null;
  jogo.quadro = (dt, desenhar) => {
    if (falta === null) return quadro(dt, desenhar);
    const d = Math.min(1 / 30, falta);
    falta -= d;
    quadro(d, desenhar);
  };
  const desenhado = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__cal = {
    chao,
    /** O jogo passa a andar só o que se pede, e fica parado e desenhado para a foto: o instante é o mesmo em qualquer máquina. */
    async andar(s) {
      falta = s;
      while (falta > 1e-6) await desenhado();
      falta = 0;
      await desenhado();
    },
    soltar() { falta = null; },
    /** Câmera parada, com a altura contada do chão e sem o painel na frente. Sem nada, volta a do jogo. */
    olhar(de, para, fov = 40, piso = null) {
      jogo.hud.raiz.style.visibility = de ? 'hidden' : '';
      if (!de) return void (aPe.enquadrar = doJogo);
      const [a, b] = [de, para].map(([x, y, z]) => [x, (piso ?? chao(x, z)) + y, z]);
      aPe.suavizar = () => undefined;
      aPe.enquadrar = (camera) => { camera.fov = fov; camera.position.set(...a); camera.lookAt(...b); return true; };
    },
    /** Dos lugares para a câmera, o primeiro de onde se vê o alvo sem parede nem carro na frente; sem nenhum, o que vê mais longe. */
    comVista(lugares, para, piso = null) {
      const [x, y, z] = [para[0], (piso ?? chao(para[0], para[2])) + para[1], para[2]];
      const vistos = lugares.map((de) => {
        const d = [de[0] - x, (piso ?? chao(de[0], de[2])) + de[1] - y, de[2] - z];
        const t = Math.hypot(...d);
        return { de, falta: t - jogo.passeio.mundo.livre([x, y, z], d.map((q) => q / t), t) };
      });
      return (vistos.find((v) => v.falta < 0.05) ?? vistos.sort((a, b) => a.falta - b.falta)[0]).de;
    },
    /** Leva o manobrista para trás da câmera de quem olha a calçada do começo. */
    recuar(q) {
      const [x, z] = [q.c[0] - q.ux * 2.5, q.c[1] - q.uz * 2.5];
      aPe.comecar({ x, z, rumo: Math.atan2(q.ux, q.uz) }, chao(x, z));
    },
    /** O melhor pedaço de calçada que houver: comprido e ao sol, se der; senão mais curto, e por fim com sol e sombra misturados. */
    trecho(tamanho = 13, luz = [true, false, null]) {
      for (const sol of luz) for (const t of [tamanho, tamanho * 0.75, tamanho * 0.5]) {
        const q = this.calcada(sol, t);
        if (q) return q;
      }
      throw new Error('não há calçada reta por perto');
    },
    /** Um pedaço reto de calçada, perto de quem joga, todo ao sol ou todo na sombra. Sem `sol`, tanto faz. */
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
          if (sol === null || pontos.every((q) => q === sol)) l.push({ c, ux, uz, largura: p.largura, longe: longe + Math.abs(s - t / 2) * 0.1 });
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
        // quem ainda não tinha saído de casa vem para a calçada
        if (p.guia === 'fora') p.guia = 'mente';
        p.largar(q.c[0] + q.ux * s - q.uz * lado, q.c[1] + q.uz * s + q.ux * lado, rumo);
        multidao.passantes?.delete(p);
        p.ficar(240, [null, null, 'celular', null, 'conversar', null, null][n % 7], rumo);
        vida.gente.plantar(p);
      });
    },
  };
};

export async function comecarNaCalcada(pagina) {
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
  await pagina.evaluate(() => {
    const { video } = window.__imont.jogo;
    video.automatica = false;
    video.fixarEscala(devicePixelRatio);
  });
  await pagina.waitForTimeout(3000);
}

/** Anda tantos segundos de jogo, desenhando cada quadro, e para. */
export const andarParado = (pagina, s) => pagina.evaluate((t) => window.__cal.andar(t), s);

/** O rosto de quem tem o cabelo assim, bem de perto: a linha do cabelo é o que mais denuncia. */
const rosto = async (pagina, foto, nome, silhueta, cabelos) => {
  const achou = await pagina.evaluate(([sil, l]) => {
    const { formar, olhar } = window.__cal;
    const q = window.__trecho;
    const { pessoas } = window.__imont.jogo.vida.gente.multidao;
    const assim = pessoas.map((p, n) => n).filter((n) => pessoas[n].aparencia.silhueta === sil && l.includes(pessoas[n].aparencia.cabelo) && pessoas[n].guia !== 'carro');
    const i = assim.find((n) => pessoas[n].guia === 'mente') ?? assim[0] ?? -1;
    if (i < 0 || !q) return null;
    const p = pessoas[i];
    // o resto do elenco vai para o fundo, e o manobrista para trás
    window.__cal.recuar(q);
    formar(q, pessoas.map((o, n) => n).filter((n) => n !== i && Math.hypot(pessoas[n].x - q.c[0], pessoas[n].z - q.c[1]) < 14), { de: 9, passo: 0.5 });
    formar(q, [i], { de: 2.4 });
    const y = p.aparencia.altura * 0.93;
    const [s, c] = [Math.sin(p.rumo - 0.4), Math.cos(p.rumo - 0.4)];
    olhar([p.x + s * 0.95, y + 0.06, p.z + c * 0.95], [p.x, y, p.z], 26);
    return p.aparencia.cabelo;
  }, [silhueta, cabelos]);
  if (!achou) return console.log(`rosto ${nome}: ninguém assim`);
  await andarParado(pagina, 0.9);
  await foto(`calcada-rosto-${nome}`);
};

const grupo = async (pagina, foto, sol, quais, nome) => {
  await pagina.evaluate(([s, l]) => {
    const { formar, olhar } = window.__cal;
    const q = (window.__trecho = window.__cal.trecho(13, [s, null]));
    window.__cal.recuar(q);
    formar(q, l);
    olhar([q.c[0], 1.6, q.c[1]], [q.c[0] + q.ux * 6, 1.05, q.c[1] + q.uz * 6], 42);
  }, [sol, quais]);
  await andarParado(pagina, 1.5);
  await foto(`calcada-${nome}`);
  await pagina.evaluate((l) => { window.__cal.formar(window.__trecho, l, { costas: true }); }, quais);
  await andarParado(pagina, 0.7);
  await foto(`calcada-${nome}-costas`);
};

/** O manobrista de costas e de rosto, o elenco na calçada e a entrada no carro. */
export async function calcada({ pagina, foto }) {
  await comecarNaCalcada(pagina);
  await pagina.evaluate(() => {
    const { aPe, vida } = window.__imont.jogo;
    const q = window.__cal.trecho();
    const rumo = Math.atan2(q.ux, q.uz);
    window.__q = { ...q, rumo };
    aPe.comecar({ x: q.c[0], z: q.c[1], rumo }, window.__cal.chao(q.c[0], q.c[1]));
    aPe.camera.comecar(rumo);
    window.__cal.formar(q, [6, 7, 8], { de: 8, passo: 1.4 });
    vida.gente.multidao.conversas.length = 0;
  });
  await andarParado(pagina, 1.3);
  await foto('calcada-manobrista-costas');
  await pagina.evaluate(() => { window.__imont.jogo.entrada.andar = () => ({ frente: 1, lado: 0, correr: false }); });
  await andarParado(pagina, 1.1);
  await foto('calcada-manobrista-andando');
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    delete jogo.entrada.andar;
    const { x, z } = jogo.aPe.quem;
    const { rumo } = jogo.aPe.quem.andante ?? window.__q;
    const [s, c] = [Math.sin(rumo + 0.45), Math.cos(rumo + 0.45)];
    window.__cal.olhar([x + s * 1.35, 1.62, z + c * 1.35], [x, 1.5, z], 34);
  });
  await andarParado(pagina, 0.9);
  await foto('calcada-manobrista-rosto');
  await grupo(pagina, foto, true, [0, 1, 2, 3, 4, 6, 7, 8, 9], 'sol');
  await rosto(pagina, foto, 'preso', 'f', ['rabo', 'coque']);
  await rosto(pagina, foto, 'solto', 'f', ['longo', 'chanel', 'cacheado']);
  await rosto(pagina, foto, 'curto', 'm', ['curto']);
  await grupo(pagina, foto, false, [10, 12, 13, 14, 15, 16, 17, 18, 5], 'sombra');
  // entrando num carro, visto de lado
  await pagina.evaluate(() => window.__cal.olhar(null));
  // o carro mais perto em que dá para entrar; o piso é o do carro, que pode estar debaixo de um teto
  const carros = await pagina.evaluate(() => {
    const { passeio, aPe } = window.__imont.jogo;
    const { x, z } = aPe.quem;
    const longe = (c) => { const { pos } = passeio.foto(c); return Math.hypot(pos[0] - x, pos[2] - z); };
    window.__carros = [...passeio.frota.carros].sort((a, b) => longe(a) - longe(b)).slice(0, 12);
    return window.__carros.length;
  });
  let entra = false;
  for (let i = 0; i < carros && !entra; i++) {
    await pagina.evaluate(async (n) => {
      const { jogo } = window.__imont;
      const { pos, rot } = jogo.passeio.foto(window.__carros[n]);
      const r = 2 * Math.atan2(rot[1], rot[3]);
      const [x, z] = [pos[0] + Math.cos(r) * 1.5, pos[2] - Math.sin(r) * 1.5];
      jogo.indoPara = { x, z };
      await jogo.cidade.esperar(x, z);
      jogo.aPe.comecar({ x, z, rumo: r - Math.PI / 2 }, jogo.passeio.mundo.alturaAbaixo(x, pos[1] + 1.2, z, 10) ?? pos[1]);
      jogo.indoPara = null;
    }, i);
    await andarParado(pagina, 1.2);
    entra = await pagina.evaluate((n) => window.__imont.jogo.aPe.alvo === window.__carros[n], i);
  }
  if (!entra) throw new Error(`de ${carros} carros, nenhum deixou entrar`);
  await pagina.evaluate(() => {
    const { aPe } = window.__imont.jogo;
    const { pos: [cx, , cz], rot } = aPe.alvo.objeto;
    const r = 2 * Math.atan2(rot[1], rot[3]);
    const [s, c] = [Math.sin(r), Math.cos(r)];
    const piso = aPe.quem.andante.corpo.y;
    // da porta do motorista, de lado ou da frente, onde houver espaço
    const em = (lado, frente, y) => [cx + c * lado + s * frente, y, cz - s * lado + c * frente];
    window.__cal.olhar(window.__cal.comVista([em(4.1, 1.6, 1.55), em(3.2, 3.2, 1.6), em(1.7, 4.4, 1.6), em(3.2, -2.6, 1.6), em(1.5, -4.4, 1.7)], em(1.3, 0, 1.2), piso), em(0.9, 0, 1), 38, piso);
  });
  await tecla(pagina, 'KeyF');
  const modos = [];
  for (let i = 0; i < 9; i++) {
    await andarParado(pagina, 0.36);
    await foto(`calcada-entrando-${i}`);
    modos.push(await pagina.evaluate(() => window.__imont.jogo.aPe.quem.modo));
  }
  // indo até a porta, passando por ela e sentado; direto para dentro é porta que não abriu
  console.log('modos', modos.join(' '), modos[0] === 'dentro' ? 'NÃO ABRIU A PORTA' : '');
  await pagina.evaluate(() => window.__cal.olhar(null));
}

/** O cliente do turno, da rua até a mesa: para na faixa, desce, dá a chave a quem o espera e entra. */
export async function calcadaCliente({ pagina, foto }) {
  await comecarNaCalcada(pagina);
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { x, z, rumo } = jogo.indice.lotes.restaurante;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const p = { x: x + 1.9 * c - 1.3 * s, z: z - 1.9 * s - 1.3 * c };
    jogo.aPe.comecar({ ...p, rumo: 0 }, window.__cal.chao(p.x, p.z));
  });
  await ate(pagina, "(j) => j.historia.rotina.dica === 'começar o turno'");
  await tecla(pagina, 'KeyF');
  await ate(pagina, "(j) => j.tela === 'jogando' && j.expediente?.plantao.partida");
  // ele espera onde se recebe quem chega
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { turno } = jogo.expediente;
    const { x, z, rumo } = turno.sitio.levar(turno.posto);
    jogo.aPe.comecar({ x, z, rumo }, window.__cal.chao(x, z));
  });
  /** O primeiro que apareceu, e o que está fazendo. */
  const agora = () => pagina.evaluate(() => {
    const { emCena } = window.__imont.jogo.expediente.recepcao;
    window.__cliente ??= emCena.entries().next().value;
    return window.__cliente?.[1].cliente.estado ?? 'ninguem';
  });
  // da rua até a faixa, o relógio corre sem desenhar
  for (let t = 0; (await agora()) !== 'chegando'; t += 0.5) {
    if (t > 180) throw new Error(`três minutos de turno, e o cliente ficou em ${await agora()}`);
    await pagina.evaluate(() => {
      window.__cal.soltar();
      for (let i = 0; i < 30 && window.__cliente?.[1].cliente.estado !== 'chegando'; i++) window.__imont.jogo.quadro(1 / 60, false);
    });
    await pagina.waitForTimeout(16);
  }
  /** De lado, com os dois na foto. */
  const deLado = () => pagina.evaluate(() => {
    const { p } = window.__cliente[1].cliente.quem;
    const { x, z } = window.__imont.jogo.aPe.quem;
    const [dx, dz] = [p.x - x, p.z - z];
    const d = Math.hypot(dx, dz) || 1;
    const [mx, mz] = [(p.x + x) / 2, (p.z + z) / 2];
    const r = Math.max(2.6, d * 0.9);
    const para = [mx, 1.05, mz];
    window.__cal.olhar(window.__cal.comVista([1, -1].map((q) => [mx + (dz / d) * r * q, 1.55, mz - (dx / d) * r * q]), para), para, 44);
  });
  for (const [estado, espera] of [['chegando', 1.9], ['comAChave', 1.2], ['entregando', 0.3]]) {
    for (let t = 0; (await agora()) !== estado; t += 0.1) {
      if (t > 60) throw new Error(`o cliente ficou em ${await agora()}, e não chegou a ${estado}`);
      await andarParado(pagina, 0.1);
    }
    await andarParado(pagina, espera);
    await foto(`calcada-cliente-${estado}`);
    await deLado();
    await andarParado(pagina, 0.05);
    await foto(`calcada-cliente-${estado}-lado`);
    await pagina.evaluate(() => window.__cal.olhar(null));
  }
}

/** O dono descendo de cada modelo da garagem, um por vez, parado na porta do restaurante. Começa por `calcadaCliente`. */
export async function calcadaModelos({ pagina, foto }) {
  await calcadaCliente({ pagina, foto });
  await pagina.setViewportSize({ width: 800, height: 500 });
  const modelos = await pagina.evaluate(() => {
    const { expediente: e, passeio } = window.__imont.jogo;
    const [visita, { cliente }] = window.__cliente;
    const c = e.plantao.carro(visita.carro);
    // daqui em diante o turno não chama mais ninguém
    e.plantao.avancar = () => undefined;
    const { pos, rot } = passeio.foto(c);
    window.__porta = { cliente, carro: c, pos, rot, forma: { ...c.objeto.forma } };
    return e.turno.garagem.map((f) => f.id);
  });
  console.log(`${modelos.length} modelos`);
  for (const [i, id] of modelos.entries()) {
    await pagina.evaluate((n) => {
      const { jogo } = window.__imont;
      const g = window.__porta;
      const ficha = jogo.expediente.turno.garagem[n];
      const rua = jogo.expediente.plantao.partida;
      const novo = rua.chegar({ nome: 'carro', forma: { ...g.forma, ficha, placa: `TST${1000 + n}` }, pos: [g.pos[0], g.pos[1] + 0.03, g.pos[2]], rot: g.rot });
      rua.escolher(novo);
      rua.tirar(g.carro);
      g.carro = novo;
      // quem ainda passava pela porta do carro de antes larga tudo
      g.cliente.quem.p.guia = 'mente';
      g.cliente.chegar({ ficha, modelo: jogo.modelo, foto: () => jogo.passeio.foto(novo) }, '');
      const r = 2 * Math.atan2(g.rot[1], g.rot[3]);
      const [s, c] = [Math.sin(r), Math.cos(r)];
      const [x, , z] = g.pos;
      const em = (lado, frente, y) => [x + c * lado + s * frente, y, z - s * lado + c * frente];
      // se houver carro parado ao lado, a câmera vai para a frente, no vão entre os dois
      const [px, , pz] = em(1.4, 0, 0);
      const piso = jogo.passeio.mundo.alturaAbaixo(px, g.pos[1] + 0.6, pz, 10) ?? window.__cal.chao(px, pz);
      window.__olho ??= window.__cal.comVista([em(3.7, 2.3, 1.6), em(2, 3.9, 1.65), em(1.5, 4.6, 1.7), em(2, -4.2, 1.7)], em(1.35, 0.1, 1.2), piso);
      window.__cal.olhar(window.__olho, em(1.1, 0.1, 1), 40, piso);
    }, i);
    await andarParado(pagina, 0.4);
    await foto(`modelo-${id}-0`);
    for (const k of [1, 2, 3, 4]) {
      await andarParado(pagina, 0.65);
      await foto(`modelo-${id}-${k}`);
    }
    console.log(id, await pagina.evaluate(() => window.__porta.cliente.quem.p.guia));
  }
}

/** A placa de vídeo em escala cheia com 26 pessoas na tela, com elas e sem elas. */
export async function calcadaCusto({ pagina, foto }) {
  await comecarNaCalcada(pagina);
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const q = window.__cal.trecho(22);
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
