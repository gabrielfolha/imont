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
