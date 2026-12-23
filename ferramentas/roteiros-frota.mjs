// Os carros da rua: placa, troca de um para o outro, batida e reclamação. Mesmo formato de roteiros-jogo.mjs.

/** Câmera presa a um carro da frota: `de` e `para` são medidos do meio dele, X para a esquerda e Z para a frente. */
const olharCarro = (pagina, n, de, para = [0, 0.7, 0], fov = 40) => pagina.evaluate(([i, a, b, f]) => {
  const { cameras, partida } = window.__imont.jogo;
  if (i === null) return void delete cameras.atualizar;
  const { pos, rot } = partida.frota.carros[i].objeto;
  const rumo = 2 * Math.atan2(rot[1], rot[3]);
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const por = ([x, y, z]) => [pos[0] + x * c + z * s, pos[1] + y, pos[2] - x * s + z * c];
  cameras.atualizar = () => {
    cameras.camera.fov = f;
    cameras.camera.position.set(...por(a));
    cameras.camera.lookAt(...por(b));
  };
}, [n, de, para, fov]);

const medir = async (pagina, nome) => {
  await pagina.waitForTimeout(400);
  await pagina.evaluate(() => (window.__quadros.length = 0));
  await pagina.waitForTimeout(2500);
  console.log(nome.padEnd(18), JSON.stringify(await pagina.evaluate(() => {
    const q = window.__quadros;
    const meio = (l) => +[...l].sort((a, b) => a - b)[l.length >> 1].toFixed(2);
    const { desenhos, triangulos, gpuMs } = window.__imont.estado;
    return { quadro: meio(q.slice(1).map((v, i) => v[0] - q[i][0])), cpu: meio(q.map((v) => v[1])), gpu: +gpuMs.toFixed(2), desenhos, triangulos };
  })));
};

/** Os mesmos carros nas duas versões, e quanto custa trocar de um para o outro. */
export async function duasVersoes({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(800);
  await foto('frota-rua');
  console.log(await pagina.evaluate(() => window.__imont.jogo.partida.frota.carros.map((c) => `${c.indice} ${c.identidade.placa} ${c.identidade.modelo} ${c.identidade.cor} ${c.identidade.dono.id}${c === window.__imont.jogo.partida.daMissao ? ' (missão)' : ''}`).join('\n')));
  await medir(pagina, 'todos dormindo');
  // o mesmo carro nas duas versões, visto do mesmo lugar
  for (const n of [0, 4]) {
    for (const [lado, de, para] of [['frente', [2.6, 1.3, 4.6], [0, 0.6, 0.6]], ['atras', [2.2, 1.25, -4.6], [0, 0.6, -0.8]], ['placa', [0.35, 0.95, -3.6], [0, 0.6, -1.5]]]) {
      await olharCarro(pagina, n, de, para);
      await pagina.waitForTimeout(250);
      await foto(`frota-${n}-${lado}-leve`);
    }
  }
  for (const n of [0, 4]) {
    await pagina.evaluate(() => (window.__quadros.length = 0));
    console.log(`assumir ${n}: ${await pagina.evaluate((i) => {
      const { jogo } = window.__imont;
      const antes = performance.now();
      jogo.assumir(jogo.partida.frota.carros[i]);
      const ms = performance.now() - antes;
      return `${ms.toFixed(1)} ms, missão ${jogo.partida.indice}, tempo ${jogo.partida.tempo.toFixed(1)}`;
    }, n)}`);
    await pagina.waitForTimeout(500);
    console.log('  pior quadro depois:', await pagina.evaluate(() => Math.max(...window.__quadros.slice(1).map((v, i) => v[0] - window.__quadros[i][0])).toFixed(1)), 'ms');
    for (const [lado, de, para] of [['frente', [2.6, 1.3, 4.6], [0, 0.6, 0.6]], ['atras', [2.2, 1.25, -4.6], [0, 0.6, -0.8]], ['placa', [0.35, 0.95, -3.6], [0, 0.6, -1.5]]]) {
      await olharCarro(pagina, n, de, para);
      await pagina.waitForTimeout(250);
      await foto(`frota-${n}-${lado}-inteiro`);
    }
  }
  await olharCarro(pagina, null);
  await pagina.waitForTimeout(500);
  await foto('frota-assumido');
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(500);
  await foto('frota-assumido-dentro');
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await medir(pagina, 'dirigindo o outro');
}

/** Uma pancada de 25 km/h na traseira do sedã parado. */
export async function pancada({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(500);
  const alvo = 4;
  await olharCarro(pagina, alvo, [6.5, 2.6, -5], [0, 0.4, -1.5], 55);
  await foto('pancada-antes');
  await pagina.evaluate((n) => {
    const { partida } = window.__imont.jogo;
    const { pos: [x, y, z], rot } = partida.frota.carros[n].objeto;
    const eu = partida.dele;
    eu.carro.colocar([x, y + 0.01, z + 6.8], rot);
    const e = eu.carro.guardar();
    eu.carro.repor({ ...e, vel: [0, 0, -25 / 3.6], rodas: e.rodas.map((r) => ({ ...r, omega: 25 / 3.6 / eu.carro.ficha.raioRoda })), dormindo: false });
    partida.frota.saltar(eu);
    window.__imont.comandar({});
  }, alvo);
  for (const i of [0, 1, 2, 3]) {
    await pagina.waitForTimeout(250);
    await foto(`pancada-${i}`);
  }
  await pagina.waitForTimeout(1500);
  await foto('pancada-fim');
  await medir(pagina, 'depois da batida');
  console.log(await pagina.evaluate(() => {
    const { frota } = window.__imont.jogo.partida;
    return frota.carros.filter((c) => c.batidas.length).map((c) => `${c.identidade.placa}: andou ${frota.andou(c).toFixed(2)} m, ${c.batidas.length} marcas, pior ${Math.round(Math.max(...c.batidas.map((b) => b.energia)))} J, freio ${c.carro.pedais.freioMao}, ${c.carro.dormindo ? 'dormindo' : 'acordado'}`).join('\n');
  }));
}

/** Um carro largado na frente de uma garagem, e quem reclama dele. */
export async function reclamacao({ pagina, foto }) {
  await pagina.evaluate(() => {
    window.__imont.comandar({ tras: 0.5 });
    window.__imont.missao(0);
    const { partida } = window.__imont.jogo;
    const c = partida.frota.carros[3];
    const { pos, rot } = c.objeto;
    c.carro.colocar([pos[0], pos[1], 21], rot);
    c.carro.acordar();
    window.__queixas = [];
    const { aoReclamar } = partida.incomodo;
    partida.incomodo.aoReclamar = (q) => { window.__queixas.push(`${q.ha.toFixed(0)} s ${q.motivo} ${q.reacao}: ${q.quem.id}`); aoReclamar(q); };
  });
  await pagina.evaluate(() => window.__imont.simular(26.5));
  await olharCarro(pagina, 3, [6, 2.4, 5], [0, 0.6, 0], 55);
  await pagina.waitForTimeout(200);
  await foto('reclamacao');
  await pagina.evaluate(() => window.__imont.simular(60));
  await pagina.waitForTimeout(200);
  await foto('reclamacao-alto');
  console.log((await pagina.evaluate(() => window.__queixas)).join('\n'));
  await medir(pagina, 'com queixa aberta');
}

/** O jogador desce, vai a pé até outro carro, entra e sai dirigindo. */
export async function trocaApe({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(500);
  const f = () => pagina.evaluate(() => { const { jogo } = window.__imont; jogo.aPe.porta(jogo.cameras.camera, false); });
  const dados = () => pagina.evaluate(() => {
    const { aPe, partida } = window.__imont.jogo;
    return `fora ${aPe.fora}, dirigindo ${partida.dirigindo}, carro ${partida.dele.identidade.placa} (${partida.dele.carro.ficha.id}), missão em ${partida.tempo.toFixed(1)} s`;
  });
  console.log(await dados());
  await f();
  await pagina.waitForTimeout(3000);
  console.log(await dados());
  // põe o personagem ao lado do sedã parado, do lado do motorista
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const c = jogo.partida.frota.carros[4];
    const [x, , z] = c.objeto.pos;
    const rumo = 2 * Math.atan2(c.objeto.rot[1], c.objeto.rot[3]);
    const lado = c.carro.ficha.largura / 2 + 0.7;
    jogo.aPe.quem.porEm(x + lado * Math.cos(rumo), z - lado * Math.sin(rumo), rumo);
    jogo.aPe.camera.comecar(rumo);
  });
  await pagina.waitForTimeout(500);
  await foto('troca-ao-lado');
  await f();
  await pagina.waitForTimeout(7000);
  console.log(await dados());
  await foto('troca-dentro');
}

/** A rua cheia de carro parado, vista de ponta a ponta, e quanto isso custa por quadro. */
export async function ruaCheia({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await pagina.waitForTimeout(800);
  await foto('cheia-jogo');
  await medir(pagina, 'atrás do carro');
  for (const [nome, de, para] of [['baixo', [0.6, 1.7, -46], [0, 1, -20]], ['ladeira', [0.5, 1.7, 27], [0, 5, 60]], ['alto', [0.6, 9.5, 101], [0, 8.6, 70]], ['cima', [0, 42, -20], [0, 0, 24]], ['calcada', [6.6, 1.7, -2], [2.6, 0.8, 18]]]) {
    await pagina.evaluate(([a, b]) => {
      const { cameras } = window.__imont.jogo;
      cameras.atualizar = () => {
        cameras.camera.fov = 60;
        cameras.camera.position.set(...a);
        cameras.camera.lookAt(...b);
      };
    }, [de, para]);
    await pagina.waitForTimeout(300);
    await foto(`cheia-${nome}`);
    await medir(pagina, nome);
  }
}

/** O instante do toque: chega devagar num carro parado e tudo congela no passo em que a física encosta. Uma foto de cima e duas rente ao chão. Vale numa missão e na cidade (?mundo). */
export async function toque({ pagina, foto }) {
  const cidade = await pagina.evaluate(() => 'passeio' in window.__imont.jogo);
  if (cidade) {
    await pagina.keyboard.press('Enter');
    await pagina.waitForTimeout(1500);
  }
  await pagina.evaluate(() => {
    const { jogo, comandar } = window.__imont;
    comandar({});
    if (jogo.passeio) jogo.aPe.zerar();
    const rua = jogo.passeio ?? jogo.partida;
    const pose = (c) => { const { pos, rot } = c.objeto; return { x: pos[0], y: pos[1], z: pos[2], rumo: 2 * Math.atan2(rot[1], rot[3]), plano: Math.hypot(rot[0], rot[2]) }; };
    // um parado em chão plano, com o lugar de trás e o lado da rua livres
    window.__alvo = () => {
      const eu = rua.dele.objeto.pos;
      const outros = rua.frota.carros.filter((c) => c !== rua.dele);
      const nota = (c) => {
        const p = pose(c);
        const [s0, c0] = [Math.sin(p.rumo), Math.cos(p.rumo)];
        const perto = Math.min(9, ...outros.filter((o) => o !== c).map((o) => Math.hypot(o.objeto.pos[0] - (p.x + 2 * c0 - 6 * s0), o.objeto.pos[2] - (p.z - 2 * s0 - 6 * c0))));
        return (perto < 5 ? 100 : 0) + p.plano * 300 + Math.hypot(p.x - eu[0], p.z - eu[2]) / 20;
      };
      return outros.sort((a, b) => nota(a) - nota(b))[0];
    };
    window.__pose = pose;
  });
  // de onde ele vem, medido do meio do carro parado (X para a esquerda, Z para a frente), e com que rumo em relação a ele
  for (const [nome, x, z, graus] of [['quina-30', 3.1, -6.2, -30], ['traseira-15', 1.9, -6.6, -15], ['quina-45', 4.4, -5.4, -45], ['traseira-0', 0.5, -6.4, 0]]) {
    const r = await pagina.evaluate(([dx, dz, g]) => {
      const { jogo, por } = window.__imont;
      const rua = jogo.passeio ?? jogo.partida;
      delete rua.frota.passo;
      delete jogo.cameras.atualizar;
      const alvo = (window.__fixo ??= window.__alvo());
      const base = window.__pose(alvo);
      const [s, c] = [Math.sin(base.rumo), Math.cos(base.rumo)];
      const rumo = base.rumo + (g * Math.PI) / 180;
      const [px, pz] = [base.x + dx * c + dz * s, base.z - dx * s + dz * c];
      if (jogo.passeio) rua.colocar(px, pz, rumo);
      else por(px, pz, rumo, base.y);
      const { carro } = rua.dele;
      for (let i = 0; i < 30; i++) jogo.quadro(1 / 60, false);
      const e = carro.guardar();
      const v = 5 / 3.6;
      carro.repor({ ...e, vel: [Math.sin(rumo) * v, 0, Math.cos(rumo) * v], rodas: e.rodas.map((q) => ({ ...q, omega: v / carro.ficha.raioRoda })), dormindo: false });
      const passo = rua.frota.passo.bind(rua.frota);
      let onde = null;
      rua.frota.passo = (dt) => {
        if (onde) return;
        // solto e em ponto morto, com ou sem alguém ao volante: chega só com o embalo
        carro.ocupado = true;
        carro.pedais = { marcha: 'N', acelerador: 0, freio: 0, freioMao: 0, volante: 0 };
        rua.mundo.dirigido = carro;
        passo(dt);
        const b = rua.mundo.encostos.find((q) => q.nome !== 'meio-fio');
        if (b) onde = { onde: b.onde, em: b.nome, alvo: b.objeto === alvo.objeto, kmh: b.velocidade * 3.6 };
      };
      for (let i = 0; i < 20 * 60 && !onde; i++) jogo.quadro(1 / 60, false);
      if (!onde) return { falhou: JSON.stringify({ tela: jogo.tela, alvo: base, eu: window.__pose(rua.dele), carros: rua.frota.carros.length, estado: window.__imont.estado.velocidade, marcha: window.__imont.estado.marcha, pe: carro.pedais }) };
      return { ...onde, rumo, base: base.rumo, chao: base.y, carros: [carro.ficha.id, alvo.carro.ficha.id] };
    }, [x, z, graus]);
    if (r.falhou) {
      console.log(`${nome}: não encostou`, r.falhou);
      continue;
    }
    const olhar = (de, para, fov) => pagina.evaluate(([a, b, f]) => {
      const { cameras, aPe, hud } = window.__imont.jogo;
      // na cidade ele chega a pé, e aí quem manda na câmera é a pessoa: aqui não
      if (aPe) Object.assign(aPe, { enquadrar: () => false, suavizar: () => {} });
      hud.raiz.style.visibility = 'hidden';
      cameras.atualizar = () => {
        cameras.camera.fov = f;
        cameras.camera.updateProjectionMatrix();
        cameras.camera.position.set(...a);
        cameras.camera.lookAt(...b);
      };
    }, [de, para, fov]);
    const [px, py, pz] = r.onde;
    const { chao } = r;
    console.log(`${nome}: ${r.carros.join(' em ')}, encostou em ${r.em}${r.alvo ? '' : ' (OUTRA COISA)'} a ${r.kmh.toFixed(1)} km/h, a ${(py - chao).toFixed(2)} m do chão`);
    await olhar([px - 0.02 * Math.sin(r.base), py + 4.2, pz - 0.02 * Math.cos(r.base)], [px, py, pz], 34);
    await pagina.waitForTimeout(400);
    await foto(`toque-${nome}-cima`);
    for (const [lado, a] of [['a', 1.25], ['b', -1.25]]) {
      const rumo = (r.rumo + r.base) / 2 + a;
      await olhar([px + Math.sin(rumo) * 2.1, chao + 0.35, pz + Math.cos(rumo) * 2.1], [px, chao + 0.5, pz], 38);
      await pagina.waitForTimeout(300);
      await foto(`toque-${nome}-chao-${lado}`);
    }
  }
}

/** Os retrovisores de fora abertos e dobrados, um para trás e o outro para a frente: de fora, ao volante e num carro parado em que alguém esbarrou. Vale numa missão e na cidade (?mundo). */
export async function dobrados({ pagina, foto }) {
  await pagina.evaluate(async () => {
    const { jogo, comandar, camera, ir } = window.__imont;
    if (jogo.passeio) {
      if (jogo.tela !== 'jogando') jogo.pausar(false);
      if (jogo.historia.celular.aberto) jogo.historia.celular.alternar(false);
      jogo.aPe.zerar();
      const { ruas } = jogo.historia.cidade;
      const l = jogo.historia.cidade.marco('restaurante');
      const r = ruas.perto(l.x, l.z);
      const e = ruas.eixo(r.peca, r.s);
      await ir(e.x, e.z, e.rumo);
    }
    comandar({ freioMao: 1 });
    camera('atras');
    window.__rua = jogo.passeio ?? jogo.partida;
  });
  await pagina.waitForTimeout(1500);
  /** Olha um carro de um lugar dado no espaço dele. */
  const olhar = (qual, de, para) => pagina.evaluate(([q, a, b]) => {
    const { cameras, hud } = window.__imont.jogo;
    const c = q === 'dele' ? window.__rua.dele : window.__parado;
    const { pos, rot } = c.objeto;
    const rumo = 2 * Math.atan2(rot[1], rot[3]);
    const [s, k] = [Math.sin(rumo), Math.cos(rumo)];
    const mundo = ([x, y, z]) => [pos[0] + x * k + z * s, pos[1] + y, pos[2] - x * s + z * k];
    hud.raiz.style.visibility = 'hidden';
    cameras.atualizar = () => {
      cameras.camera.fov = 40;
      cameras.camera.updateProjectionMatrix();
      cameras.camera.position.set(...mundo(a));
      cameras.camera.lookAt(...mundo(b));
    };
  }, [qual, de, para]);
  const espelho = await pagina.evaluate(() => window.__rua.dele.carro.ficha.espelho);
  const [ex, ey, ez] = espelho;
  const lados = [['esquerdo', [ex + 1, ey + 0.35, ez - 1.3], [ex - 0.1, ey, ez + 0.1]], ['direito', [-ex - 1, ey + 0.35, ez + 1.5], [-ex + 0.1, ey, ez + 0.1]], ['de-cima', [0, 5, ez + 0.01], [0, 0, ez]]];
  for (const quando of ['aberto', 'dobrado']) {
    if (quando === 'dobrado') {
      await pagina.evaluate(() => { const { frota, dele } = window.__rua; frota.empurrarEspelho(dele, { lado: 0, para: 1, em: null, velocidade: 1 }); frota.empurrarEspelho(dele, { lado: 1, para: -1, em: null, velocidade: 1 }); });
      await pagina.waitForTimeout(600);
    }
    for (const [nome, de, para] of lados) {
      await olhar('dele', de, para);
      await pagina.waitForTimeout(300);
      await foto(`espelho-${quando}-${nome}`);
    }
    await pagina.evaluate(() => { const { jogo, camera } = window.__imont; delete jogo.cameras.atualizar; jogo.hud.raiz.style.visibility = ''; camera('motorista'); });
    await pagina.waitForTimeout(1300);
    await foto(`espelho-${quando}-motorista`);
    await pagina.evaluate(() => window.__imont.camera('atras'));
  }
  const parado = await pagina.evaluate(() => {
    const { frota, dele } = window.__rua;
    const [x, , z] = dele.objeto.pos;
    const longe = (c) => Math.hypot(c.objeto.pos[0] - x, c.objeto.pos[2] - z);
    const c = (window.__parado = frota.carros.filter((o) => o !== dele).sort((a, b) => longe(a) - longe(b))[0]);
    const { pos, rot } = c.objeto;
    const rumo = 2 * Math.atan2(rot[1], rot[3]);
    const [s, k] = [Math.sin(rumo), Math.cos(rumo)];
    const [ex, , ez] = c.carro.ficha.espelho;
    const antes = [...c.carro.espelhos];
    frota.esbarrar(pos[0] + ex * k + ez * s, pos[2] - ex * s + ez * k, 0.3, -s, -k);
    return { id: c.carro.ficha.id, espelho: c.carro.ficha.espelho, antes, depois: [...c.carro.espelhos], dormindo: c.carro.dormindo };
  });
  console.log('parado:', JSON.stringify(parado));
  const [px, py, pz] = parado.espelho;
  await olhar('parado', [px + 1, py + 0.35, pz - 1.3], [px - 0.1, py, pz + 0.1]);
  await pagina.waitForTimeout(700);
  await foto('espelho-parado');
}

/** O toque e os retrovisores numa abertura só do jogo. */
export async function latariaToda(p) {
  await toque(p);
  await p.pagina.evaluate(() => { const { jogo } = window.__imont; const rua = jogo.passeio ?? jogo.partida; delete rua.frota.passo; delete jogo.cameras.atualizar; for (const k of ['enquadrar', 'suavizar']) delete jogo.aPe[k]; });
  await dobrados(p);
}
