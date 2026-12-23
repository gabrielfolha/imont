// Roteiros de foto e medição do jogo. Cada um recebe a página já aberta no menu.
export * from './roteiros-gente.mjs';
export * from './roteiros-queda.mjs';
export * from './roteiros-cliente.mjs';
export * from './roteiros-junta.mjs';
export * from './roteiros-frota.mjs';
export * from './roteiros-turno.mjs';

const estado = (pagina) => pagina.evaluate(() => {
  const { x, z, rumo, velocidade, marcha, freio, acelerador, toques, tempo, tela, encaixe, resultado } = window.__imont.estado;
  return { x, z, rumo, velocidade, marcha, freio, acelerador, toques, tempo, tela, encaixe, resultado };
});

/** Liga o piloto automático numa missão, usando os mesmos comandos do jogador. */
export const ligarPiloto = (pagina, missao) => pagina.evaluate((i) => {
  const t = window.__imont;
  const P = window.__piloto;
  t.comandar({});
  t.missao(i);
  const { partida } = t.jogo;
  const { missao: m, manobra } = partida;
  const piloto = new P.Piloto((p) => (m.parada ? P.ladeira(p, manobra, m.parada.vaga) : P[m.entrada](p, manobra)), 1 / 240);
  t.comandar(() => {
    const c = piloto.comando({ ...partida.visao, velocidade: partida.carro.velocidade });
    return { ...c, volante: c.volante * manobra.via.lado };
  });
}, missao);

const simular = (pagina, s) => pagina.evaluate((x) => window.__imont.simular(x), s);

export async function geral({ pagina, foto }) {
  await foto('menu');
  await pagina.evaluate(() => { window.__imont.comandar({}); window.__imont.missao(0); });
  await pagina.waitForTimeout(700);
  await foto('atras');
  for (const c of ['motorista', 'cima']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(500);
    await foto(c);
  }
  console.log(await estado(pagina));
}

/** Baliza inteira, do menu ao resultado, com o jogo desenhando em tempo real. */
export async function baliza({ pagina, foto }) {
  await ligarPiloto(pagina, 0);
  const quando = [[9, 'baliza-1'], [16, 'baliza-2'], [22, 'baliza-3'], [30, 'baliza-4']];
  const cameras = ['atras', 'atras', 'motorista', 'cima'];
  for (const [i, [t, nome]] of quando.entries()) {
    await pagina.evaluate((c) => window.__imont.camera(c), cameras[i]);
    await pagina.waitForFunction((s) => window.__imont.estado.tempo > s, t, { timeout: 60_000 });
    await foto(nome);
    console.log(t, JSON.stringify(await estado(pagina)));
  }
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await pagina.waitForFunction(() => window.__imont.estado.tela === 'resultado', null, { timeout: 60_000 });
  await pagina.waitForTimeout(400);
  await foto('resultado');
  const { fps, cpuMs, gpuMs, escala, desenhos, triangulos } = await pagina.evaluate(() => window.__imont.estado);
  console.log(JSON.stringify((await estado(pagina)).resultado), { fps, cpuMs, gpuMs, escala, desenhos, triangulos });
}

/** Garagem e ladeira do começo ao fim, em tempo acelerado, com fotos no caminho. */
export async function outras({ pagina, foto }) {
  await ligarPiloto(pagina, 1);
  for (const [s, c, nome] of [[14, 'atras', 'garagem-1'], [9, 'motorista', 'garagem-2'], [6, 'atras', 'garagem-3']]) {
    await pagina.evaluate((x) => window.__imont.camera(x), c);
    await simular(pagina, s);
    await pagina.waitForTimeout(900);
    await foto(nome);
    console.log(JSON.stringify(await estado(pagina)));
  }
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await simular(pagina, 40);
  await pagina.waitForTimeout(500);
  await foto('garagem-fim');
  console.log(JSON.stringify((await estado(pagina)).resultado));

  // ladeira: sobe até a faixa, segura 3 s, arranca com freio de mão e encosta
  await ligarPiloto(pagina, 2);
  await simular(pagina, 9);
  await pagina.waitForTimeout(900);
  await foto('ladeira-1');
  console.log(JSON.stringify(await estado(pagina)));
  await pagina.evaluate(() => window.__imont.camera('cima'));
  await pagina.waitForTimeout(500);
  await foto('ladeira-cima');
  await simular(pagina, 5);
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(700);
  await foto('ladeira-2');
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await simular(pagina, 80);
  await pagina.waitForTimeout(700);
  await foto('ladeira-fim');
  console.log(JSON.stringify(await estado(pagina)));
}

/** O caminho do jogador: cliques e teclas de verdade, sem comando imposto. */
export async function teclas({ pagina, foto }) {
  const t = pagina.keyboard;
  const e = () => pagina.evaluate(() => {
    const { velocidade, marcha, freio, acelerador, volante, toques, tela } = window.__imont.estado;
    return JSON.stringify({ v: +(velocidade * 3.6).toFixed(2), marcha, freio: +freio.toFixed(2), acelerador: +acelerador.toFixed(2), volante: +volante.toFixed(3), toques, tela });
  });
  const segurar = async (tecla, ms) => { await t.down(tecla); await pagina.waitForTimeout(ms); const r = await e(); await t.up(tecla); return r; };
  await pagina.getByRole('button', { name: 'Jogar' }).click();
  await pagina.waitForTimeout(300);
  await t.press('KeyL'); // pula a apresentação
  await pagina.waitForTimeout(200);
  console.log('W 1 s      ', await segurar('KeyW', 1000));
  console.log('S 0,25 s   ', await segurar('KeyS', 250));
  console.log('S 1,2 s    ', await segurar('KeyS', 1200));
  await pagina.waitForTimeout(300);
  await t.down('AltLeft');
  console.log('Alt+S 1,5 s', await segurar('KeyS', 1500));
  await t.up('AltLeft');
  console.log('A 0,8 s    ', await segurar('KeyA', 800));
  await pagina.waitForTimeout(600);
  console.log('volante solto, parado', await e());
  console.log('S de novo  ', await segurar('KeyS', 900), '| aviso:', await pagina.evaluate(() => document.querySelector('.aviso').textContent));
  await foto('teclas-licao');
  await t.press('KeyR');
  console.log('R          ', await e());
  console.log('W em ré    ', await segurar('KeyW', 900));
  await foto('teclas-re');
  console.log('S em ré    ', await segurar('KeyS', 900));
  await t.press('KeyR');
  await segurar('KeyW', 900);
  await t.press('KeyR');
  await pagina.waitForTimeout(120);
  await foto('teclas-espera');
  console.log('R andando  ', await e());
  await pagina.waitForTimeout(1800);
  console.log('  depois   ', await e());
  await t.press('Backspace');
  await pagina.waitForTimeout(200);
  console.log('Backspace  ', await e());
  for (const [tecla, nome] of [['KeyZ', 'esquerda'], ['KeyX', 'direita'], ['KeyV', 'tras']]) {
    await pagina.evaluate(() => window.__imont.camera('motorista'));
    await t.down(tecla);
    await pagina.waitForTimeout(700);
    await foto(`olhar-${nome}`);
    await t.up(tecla);
  }
  await t.press('KeyT');
  await pagina.waitForTimeout(200);
  await foto('ajustes');
  await pagina.locator('.ajustes input').first().fill('600');
  await pagina.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await pagina.getByRole('button', { name: 'Copiar ajustes' }).click();
  await pagina.waitForTimeout(200);
  console.log('copiado    ', (await pagina.evaluate(() => navigator.clipboard.readText())).replace(/\s+/g, ' '));
  console.log('salvo      ', await pagina.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('imont')).ajustes)));
  await pagina.getByRole('button', { name: 'Voltar ao padrão' }).click();
  await t.press('KeyT');
  await t.press('Escape');
  console.log('Esc        ', await e());
  await pagina.getByRole('button', { name: 'Manual' }).click();
  await pagina.getByRole('button', { name: 'Volante no trackpad' }).click();
  await pagina.getByRole('button', { name: 'Jogar' }).click();
  await pagina.waitForTimeout(500);
  await t.press('KeyL');
  console.log('ponteiro preso', await pagina.evaluate(() => document.pointerLockElement?.tagName ?? 'não'));
  await pagina.mouse.move(700, 400);
  await pagina.mouse.move(820, 400, { steps: 6 });
  console.log('dedo para a direita', await e());
  await t.press('ShiftLeft');
  console.log('Shift sobe ', await e());
  console.log('W manual   ', await segurar('KeyW', 1800));
  await t.press('ShiftLeft');
  console.log('Shift sobe ', await e());
  await foto('manual');
  await t.press('ControlLeft');
  console.log('Ctrl desce ', await e());
}

/** Milissegundos de CPU e GPU por quadro, com e sem os espelhos. */
export async function medir({ pagina }) {
  await pagina.evaluate(() => { const t = window.__imont; t.jogo.video.automatica = false; t.comandar({}); t.missao(0); });
  const ler = async (nome, espelhos, camera) => {
    await pagina.evaluate(([n, c]) => { const t = window.__imont; t.camera(c); t.jogo.rodizio.fixo = n; t.jogo.opcoes.espelhosNaTela = n !== 0; }, [espelhos, camera]);
    await pagina.waitForTimeout(3500);
    const { fps, cpuMs, gpuMs, escala, desenhos, triangulos } = await pagina.evaluate(() => window.__imont.estado);
    console.log(nome.padEnd(28), `fps ${fps.toFixed(1)}  cpu ${cpuMs.toFixed(2)} ms  gpu ${gpuMs?.toFixed(2)} ms  escala ${escala}  desenhos ${desenhos}  triângulos ${triangulos}`);
  };
  for (const c of ['atras', 'motorista', 'cima']) {
    await ler(`${c}, rodízio`, null, c);
    await ler(`${c}, 2 espelhos por quadro`, 2, c);
    await ler(`${c}, sem espelhos`, 0, c);
  }
}

/** Objetos conhecidos atrás do carro: verde à esquerda do motorista, magenta à direita, azul no meio. */
export async function espelhos({ pagina, foto }) {
  await pagina.evaluate(() => {
    const t = window.__imont;
    t.comandar({});
    t.missao(0);
    const { modelo } = t.jogo;
    const roda = modelo.rodas.te.children[0];
    let malha;
    roda.traverse((o) => { malha ??= o.isMesh ? o : undefined; });
    const { x, z } = t.estado;
    for (const [dx, cor] of [[2.6, 0x00ff40], [-2.0, 0xff00c8], [0, 0x2040ff]]) {
      const m = malha.clone();
      m.material = malha.material.clone();
      m.material.map = null;
      m.material.color.setHex(cor);
      m.material.emissive.setHex(cor);
      m.material.emissiveIntensity = 1;
      m.position.set(x + dx, 0.6, z - 8);
      m.scale.setScalar(1.6);
      t.jogo.cenario.cena.add(m);
    }
  });
  await pagina.waitForTimeout(600);
  await foto('espelhos-fora');
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(400);
  await foto('espelhos-dentro');
}

/** Tempo até poder jogar e nível do som que sai de verdade. */
export async function abertura({ pagina, foto }) {
  await pagina.reload({ waitUntil: 'commit' });
  await pagina.waitForTimeout(700);
  await foto('abertura');
  await pagina.waitForFunction(() => window.__imont);
  console.log('pronto em', await pagina.evaluate(() => Math.round(performance.now())), 'ms depois de abrir a página');
  await pagina.getByRole('button', { name: 'Jogar' }).click();
  const nivel = (rotulo) => pagina.evaluate(async (r) => {
    const s = window.__imont.jogo.som;
    const a = (s.analisador ??= Object.assign(s.ctx.createAnalyser(), { fftSize: 32768 }));
    s.geral.connect(a);
    await new Promise((x) => setTimeout(x, 900));
    const d = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(d);
    const pico = Math.max(...d.map(Math.abs));
    return `${r}: pico ${pico.toFixed(3)}, médio ${Math.sqrt(d.reduce((t, v) => t + v * v, 0) / d.length).toFixed(3)}`;
  }, rotulo);
  console.log(await nivel('motor em marcha lenta'));
  await pagina.keyboard.down('KeyW');
  console.log(await nivel('acelerando'));
  await pagina.keyboard.up('KeyW');
  await pagina.evaluate(() => window.__imont.jogo.som.batida(1.2));
  console.log(await nivel('batida'));
}

/** Os primeiros segundos de verdade: do carregamento ao menu e do clique em Jogar à rua. */
export async function fluidez({ pagina, foto }) {
  const pronto = await pagina.evaluate(() => performance.now());
  const resumo = async (rotulo, de, ate) => {
    await pagina.waitForFunction((t) => performance.now() > t, ate, { timeout: 30_000 });
    console.log(rotulo.padEnd(26), await pagina.evaluate(([a, b]) => {
      const q = window.__quadros.filter(([t]) => t >= a && t < b);
      const passos = q.slice(1).map(([t], i) => t - q[i][0]).sort((x, y) => x - y);
      const cpu = q.map((x) => x[1]).sort((x, y) => x - y);
      const em = (l, p) => (l[Math.min(l.length - 1, Math.floor(l.length * p))] ?? 0).toFixed(1);
      return `fps ${(q.length / ((b - a) / 1000)).toFixed(0)}  passo p95 ${em(passos, 0.95)} pior ${em(passos, 1)} ms  cpu médio ${(cpu.reduce((s, x) => s + x, 0) / cpu.length).toFixed(1)} pior ${em(cpu, 1)} ms  escala ${Math.min(...q.map((x) => x[2] ?? 9)).toFixed(2)}`;
    }, [de, ate]));
  };
  console.log('pronto em', Math.round(pronto), 'ms');
  console.log('quadros lentos na abertura:', await pagina.evaluate(() => window.__quadros.slice(1).map(([t, c], i) => [Math.round(t), Math.round(t - window.__quadros[i][0]), Math.round(c)]).filter((x) => x[1] > 25 || x[2] > 15).map((x) => x.join('/')).join(' ')) || 'nenhum');
  for (let s = 0; s < 5; s++) await resumo(`menu, segundo ${s + 1}`, pronto + s * 1000, pronto + (s + 1) * 1000);
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  const jogou = await pagina.evaluate(() => performance.now());
  for (let s = 0; s < 5; s++) await resumo(`jogando, segundo ${s + 1}`, jogou + s * 1000, jogou + (s + 1) * 1000);
  for (const c of ['motorista', 'cima']) {
    await pagina.keyboard.press('KeyC');
    const t = await pagina.evaluate(() => performance.now());
    await resumo(`câmera ${c}, 1º segundo`, t, t + 1000);
  }
  await foto('fluidez');
}

/** Do clique em Jogar até a rua: a câmera mostra a vaga e volta para o carro. Depois, a guia em vários momentos. */
export async function objetivo({ pagina, foto }) {
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  await pagina.waitForTimeout(900);
  await foto('apresentacao-1');
  await pagina.waitForTimeout(1500);
  await foto('apresentacao-2');
  await pagina.waitForTimeout(1200);
  await foto('objetivo-1');
  console.log((await estado(pagina)).tela);
  await ligarPiloto(pagina, 0);
  for (const [s, c, nome] of [[14, 'atras', 'objetivo-2'], [6, 'motorista', 'objetivo-3'], [7, 'atras', 'objetivo-4'], [5, 'cima', 'objetivo-5']]) {
    await simular(pagina, s);
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(500);
    await foto(nome);
  }
  await pagina.evaluate(() => { window.__imont.comandar(null); window.__imont.jogo.jogar(1); });
  await pagina.waitForTimeout(1000);
  await foto('apresentacao-garagem');
  await pagina.keyboard.press('KeyW');
  await pagina.waitForTimeout(400);
  console.log('tecla pula:', (await estado(pagina)).tela);
}

/** O painel de dentro do carro em duas velocidades. */
export async function painel({ pagina, foto }) {
  await pagina.evaluate(() => { const t = window.__imont; t.comandar({ freioMao: 1 }); t.missao(2); t.camera('motorista'); });
  await pagina.waitForTimeout(700);
  await foto('painel-parado');
  await pagina.evaluate(() => window.__imont.comandar({ frente: 0.55 }));
  await pagina.waitForFunction(() => window.__imont.estado.velocidade * 3.6 > 24, null, { timeout: 20_000 });
  await foto('painel-andando');
  console.log((await estado(pagina)).velocidade * 3.6);
}

/** Minimapa e instrumentos nas três missões e nas câmeras. */
export async function instrumentos({ pagina, foto }) {
  const lances = [[0, 1, 'atras'], [0, 12, 'atras'], [0, 21, 'motorista'], [1, 14, 'atras'], [2, 4, 'motorista'], [2, 25, 'atras']];
  for (const [i, [missao, s, camera]] of lances.entries()) {
    await ligarPiloto(pagina, missao);
    await simular(pagina, s);
    await pagina.evaluate((c) => window.__imont.camera(c), camera);
    await pagina.waitForTimeout(700);
    await foto(`instrumentos-${i + 1}`);
  }
}

/** Câmera da roda: indo para a frente, de ré ao lado do carro parado e chegando na guia. */
export async function roda({ pagina, foto }) {
  await ligarPiloto(pagina, 0);
  await pagina.evaluate(() => window.__imont.camera('roda'));
  for (const [i, s] of [6, 8, 8, 5].entries()) {
    await simular(pagina, s);
    await pagina.waitForTimeout(700);
    await foto(`roda-${i + 1}`);
  }
}

/** O carro da vez por fora, por dentro, de cima e na garagem; depois troca de carro no meio da missão. */
export async function carro({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({}); window.__imont.missao(0); });
  for (const c of ['atras', 'motorista', 'roda', 'cima']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(600);
    await foto(`carro-${c}`);
  }
  const t = await pagina.evaluate(() => {
    const vezes = ['hatch91', 'lumiar4', 'hatch91'].map((id) => { const a = performance.now(); window.__imont.carro(id); return Math.round(performance.now() - a); });
    window.__imont.missao(0);
    window.__imont.camera('motorista');
    return vezes;
  });
  console.log('trocar de carro, ms:', t.join(', '), 'agora', await pagina.evaluate(() => window.__imont.jogo.bordo.ficha.id));
  await pagina.waitForTimeout(700);
  await foto('carro-trocado');
}

/** Setas nas lanternas, no painel e no resultado. As fotos esperam a lâmpada acender. */
export async function setas({ pagina, foto }) {
  await ligarPiloto(pagina, 0);
  const acesa = () => pagina.waitForFunction(() => window.__imont.jogo.partida.setas.acesa);
  await pagina.keyboard.press('KeyE');
  await acesa();
  await pagina.waitForTimeout(120);
  await foto('seta-direita');
  await pagina.evaluate(() => window.__imont.camera('vitrine'));
  await acesa();
  await pagina.waitForTimeout(120);
  await foto('seta-frente');
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.keyboard.press('KeyP');
  await acesa();
  await pagina.waitForTimeout(120);
  await foto('alerta');
  await pagina.keyboard.press('KeyP');
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await simular(pagina, 60);
  await pagina.waitForTimeout(500);
  await foto('nota');
  console.log(JSON.stringify((await estado(pagina)).resultado));
}

/** Pontos fixos para comparar o cenário antes e depois: nome, câmera, para onde olha e abertura em graus. */
const VISTAS = [
  ['chao-baliza', [2.6, 0.55, -3], [-7, 2.4, 16], 60],
  ['chao-esquerda', [-2.4, 1.6, 2], [9, 2.6, 22], 62],
  ['chao-direita', [2.8, 1.6, 26], [-8.5, 2.6, 8], 62],
  ['ladeira', [-1.4, 1.5, 26], [2.4, 7.4, 62], 55],
  ['descida', [1.6, 7.9, 70], [-2.2, 1.6, 40], 55],
  ['fachada', [-2.5, 1.65, 14], [9, 2.3, 13], 62],
  ['calcada', [5.9, 1.6, -2], [6.4, 1.1, 14], 60],
  ['alto', [3, 11, -30], [-1.5, 1, 6], 55],
];

/** Fotos do cenário nos mesmos pontos: as três câmeras do jogador e depois as vistas, sem painel na tela. IMONT_VISTAS escolhe algumas; IMONT_OLHAR="nome:x,y,z:x,y,z:graus;..." troca por outras. */
export async function cenario({ pagina, foto }) {
  const so = process.env.IMONT_VISTAS?.split(',');
  const querer = (n) => !so || so.includes(n);
  await pagina.evaluate(() => { const t = window.__imont; t.jogo.video.automatica = false; t.comandar({}); t.missao(0); });
  await pagina.waitForTimeout(500);
  for (const c of ['atras', 'motorista', 'cima'].filter(querer)) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(500);
    await foto(`cenario-${c}`);
  }
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    jogo.hud.raiz.style.display = 'none';
    jogo.opcoes.espelhosNaTela = false;
    window.__imont.camera('atras');
  });
  const olhar = process.env.IMONT_OLHAR?.split(';').map((v) => v.split(':')).map(([n, a, b, g]) => [n, a.split(',').map(Number), b.split(',').map(Number), Number(g ?? 60)]);
  for (const [nome, de, para, graus] of olhar ?? VISTAS.filter(([n]) => querer(n))) {
    await pagina.evaluate(([d, p, g]) => {
      const { cameras } = window.__imont.jogo;
      const c = cameras.camera;
      cameras.atualizar = () => {
        c.near = 0.05;
        c.fov = g;
        c.up.set(0, 1, 0);
        c.position.set(...d);
        c.lookAt(...p);
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
      };
    }, [de, para, graus]);
    await pagina.waitForTimeout(350);
    await foto(`cenario-${nome}`);
  }
}

/** Volante e pedais no trackpad, com o ponteiro preso e movimentos de mouse de verdade. */
export async function pedais({ pagina, foto }) {
  const ler = (nome) => pagina.evaluate((n) => {
    const { velocidade, marcha, freio, acelerador, volante } = window.__imont.estado;
    return `${n.padEnd(26)} ${(velocidade * 3.6).toFixed(1)} km/h  ${marcha}  freio ${freio.toFixed(2)}  acel ${acelerador.toFixed(2)}  volante ${volante.toFixed(3)}  pé ${window.__imont.jogo.entrada.pe?.posicao.toFixed(2)}`;
  }, nome);
  let [x, y] = [700, 420];
  const deslizar = async (dx, dy, passos = 12) => { x += dx; y += dy; await pagina.mouse.move(x, y, { steps: passos }); await pagina.waitForTimeout(60); };
  await pagina.getByRole('button', { name: 'Volante e pedais no trackpad' }).click();
  await foto('menu-pedais');
  await pagina.getByRole('button', { name: 'Jogar' }).click();
  await pagina.waitForTimeout(300);
  await pagina.keyboard.press('KeyL');
  await pagina.waitForTimeout(300);
  await pagina.mouse.move(x, y);
  await pagina.mouse.down(); await pagina.mouse.up();
  console.log('preso', await pagina.evaluate(() => document.pointerLockElement?.tagName ?? 'não'));
  await deslizar(0, -90);
  console.log(await ler('90 pontos para a frente'));
  await pagina.waitForTimeout(700);
  await foto('pedais-acelera');
  await deslizar(150, 8, 6);
  console.log(await ler('150 para a direita, torto'));
  await pagina.mouse.down(); await pagina.mouse.up();
  await pagina.waitForTimeout(60);
  console.log(await ler('clique tira o pé'));
  await deslizar(0, 110);
  console.log(await ler('110 para trás'));
  await foto('pedais-freia');
  await pagina.waitForTimeout(900);
  console.log(await ler('parado no freio'));
  await pagina.keyboard.press('KeyR');
  await pagina.waitForTimeout(60);
  console.log(await ler('R'));
  await deslizar(-60, -100);
  await pagina.waitForTimeout(600);
  console.log(await ler('acelera em ré, diagonal'));
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(500);
  await foto('pedais-dentro');
  await pagina.mouse.down(); await pagina.mouse.up();
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(200);
  await foto('pedais-ajustes');
}

/** Escolhe a "Ajuda na tela" pelo painel, como o jogador. */
const ajudar = async (pagina, nome) => {
  await pagina.keyboard.press('KeyT');
  await pagina.locator('.ajustes').getByRole('button', { name: nome, exact: true }).click();
  await pagina.keyboard.press('KeyT');
};

/** As três ajudas na mesma cena, e o carro largado em outra vaga. */
export async function ajuda({ pagina, foto }) {
  await ligarPiloto(pagina, 0);
  await pagina.waitForTimeout(600);
  await foto('ajuda-normal-inicio');
  await simular(pagina, 13);
  await pagina.waitForTimeout(6200);
  await foto('ajuda-normal');
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(150);
  await foto('ajuda-painel');
  await pagina.keyboard.press('KeyT');
  for (const n of ['Nenhuma', 'Completa']) {
    await ajudar(pagina, n);
    await pagina.waitForTimeout(700);
    await foto(`ajuda-${n.toLowerCase()}`);
  }
}

/** Sensor de estacionamento na ré da baliza, de fora e de dentro, e as batidas do bipe por segundo. */
export async function sensor({ pagina, foto }) {
  await ligarPiloto(pagina, 0);
  await pagina.waitForTimeout(200);
  const ler = () => pagina.evaluate(() => {
    const { bordo, partida, ajustes } = window.__imont.jogo;
    void ajustes;
    const a = bordo.arredores;
    return JSON.stringify({ t: +partida.tempo.toFixed(1), marcha: partida.cambio.marcha, setores: Object.fromEntries(Object.entries(bordo.sensor.medir(a)).filter(([, v]) => v !== null).map(([k, v]) => [k, +v.toFixed(2)])) });
  });
  for (const [s, camera, nome] of [[21.6, 'atras', 'sensor-1'], [0.2, 'motorista', 'sensor-2'], [3, 'atras', 'sensor-3'], [1.5, 'motorista', 'sensor-4']]) {
    await pagina.evaluate((c) => window.__imont.camera(c), camera);
    await simular(pagina, s);
    await pagina.waitForTimeout(450);
    await foto(nome);
    console.log(await ler());
  }
  // o som de verdade: quantas batidas saem em 2 s para cada distância
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(100);
  const batidas = (intervalo) => pagina.evaluate((i) => new Promise((fim) => {
    const { som } = window.__imont.jogo;
    const { g } = som.bipe;
    let [n, alto, soma, vezes] = [0, false, 0, 0];
    const ler = setInterval(() => {
      const agora = g.gain.value > 0.03;
      n += agora && !alto ? 1 : 0;
      alto = agora;
      soma += Number(agora);
      vezes++;
    }, 4);
    const tocar = setInterval(() => som.sensor(i === null ? null : { onde: 'tras', intervalo: i }, 0.5), 16);
    setTimeout(() => { clearInterval(ler); clearInterval(tocar); fim(`intervalo ${i}: ${n} batidas, ${Math.round((100 * soma) / vezes)}% do tempo tocando`); }, 2000);
  }), intervalo);
  await pagina.evaluate(() => { window.__imont.jogo.quadro = () => undefined; });
  for (const i of [0.6, 0.3, 0.13, 0, null]) console.log(await batidas(i));
}

/** Espelhos em quadro na câmera do motorista: indo para a frente, na ré e com os dois. */
export async function espelhoDireito({ pagina, foto }) {
  await ligarPiloto(pagina, 0);
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(500);
  await foto('direito-frente');
  await simular(pagina, 22.2);
  await pagina.waitForTimeout(1100);
  await foto('direito-re');
  await pagina.keyboard.press('KeyG');
  await pagina.waitForTimeout(200);
  await foto('direito-dois');
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(200);
  await foto('direito-ajustes');
  await pagina.keyboard.press('KeyT');
  await pagina.evaluate(() => { const t = window.__imont; t.comandar({}); t.carro('hatch91'); t.camera('motorista'); });
  await pagina.waitForTimeout(700);
  await foto('direito-hatch');
}

/** Freio de mão com a tecla de verdade: puxa, acelera contra ele, solta, e o puxão com o carro andando. */
export async function alavanca({ pagina, foto }) {
  const t = pagina.keyboard;
  const ler = async (nome) => console.log(nome.padEnd(30), await pagina.evaluate(() => {
    const { partida } = window.__imont.jogo;
    return `mão ${partida.carro.pedais.freioMao}  resistindo ${partida.resistindo}  ${(partida.carro.velocidade * 3.6).toFixed(1)} km/h  ${partida.cambio.marcha}`;
  }));
  await pagina.getByRole('button', { name: 'Jogar' }).click();
  await pagina.waitForTimeout(400);
  await t.press('Space', { delay: 60 });
  await pagina.waitForTimeout(300);
  await ler('Espaço pula a apresentação');
  await t.press('Space', { delay: 60 });
  await pagina.waitForTimeout(150);
  await ler('toque');
  await t.down('KeyW');
  await pagina.waitForTimeout(1500);
  await ler('acelerando contra ele');
  await foto('alavanca');
  await t.press('Space', { delay: 60 });
  await pagina.waitForTimeout(1300);
  await ler('soltou, ainda no W');
  await t.up('KeyW');
  await t.down('Space');
  await pagina.waitForTimeout(500);
  await ler('puxão, segurando');
  await t.up('Space');
  await pagina.waitForTimeout(100);
  await ler('soltou a tecla');
}

/** Painel com muitas marchas e com reduzida: empresta a caixa de uma picape ao carro da vez. */
export async function caixas({ pagina, foto }) {
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    Object.assign(jogo.bordo.ficha.transmissao, { marchas: [4.7, 2.84, 1.91, 1.38, 1, 0.81, 0.7, 0.58, 0.48], reduzida: 2.5 });
    jogo.partida.trocarCambio('automatico');
    jogo.opcoes.cambio = 'manual';
    jogo.jogar(0, false);
  });
  const t = pagina.keyboard;
  await t.press('KeyL');
  for (let i = 0; i < 4; i++) await t.press('ShiftLeft', { delay: 40 });
  await t.down('KeyW');
  await pagina.waitForTimeout(900);
  await foto('caixas');
  await t.up('KeyW');
  console.log(await pagina.evaluate(() => { const { partida: p } = window.__imont.jogo; return `${p.cambio.posicoes.join(' ')} em ${p.cambio.marcha}, reduzida ${p.carro.trem.reduzida}, ${p.carro.trem.rpm.toFixed(0)} rpm`; }));
}

/** Céu e sombra de perto, para comparar qualidade entre versões. `NOME` separa as fotos. */
export async function qualidade({ pagina, foto }) {
  const n = process.env.NOME ?? 'agora';
  await pagina.evaluate(() => { const t = window.__imont; t.comandar({}); t.missao(0); t.camera('atras'); });
  await pagina.waitForTimeout(900);
  await foto(`qualidade-${n}-sombra`);
  await pagina.evaluate(() => { const { cameras } = window.__imont.jogo; cameras.arrastar(330, 260); });
  await pagina.waitForTimeout(500);
  await foto(`qualidade-${n}-ceu`);
}

/** Na pausa o jogo quase não desenha; ao voltar, volta inteiro e na mesma resolução. */
export async function pausa({ pagina, foto }) {
  const quadros = async (nome) => {
    const n = await pagina.evaluate(async () => { const { r } = window.__imont.jogo.video; const a = r.info.render.frame; await new Promise((f) => setTimeout(f, 1000)); return r.info.render.frame - a; });
    console.log(nome.padEnd(10), `${n} desenhos de cena por segundo, escala ${await pagina.evaluate(() => window.__imont.jogo.video.escala)}`);
  };
  await pagina.evaluate(() => window.__imont.jogo.jogar(0, false));
  await quadros('jogando');
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(3500);
  await quadros('pausado');
  await foto('pausa');
  await pagina.keyboard.press('Escape');
  await quadros('voltou');
}

const LADO = Math.PI / 2;
/** Onde fotografar o restaurante e o que se quer ver em cada lugar. */
const PONTOS_RESTAURANTE = {
  embarque: [-2.4, -3.4, LADO], portao: [9.6, 1.5, 0], corredor: [9.7, 13, 0], dupla: [7, 13, -LADO], rampa: [-1, 27.45, -LADO, 1.2], alto: [-4, 18, LADO, 2.75], saida: [-12.75, 5, 2 * LADO], subida: [27, -4.2, LADO], comeco: [-31, -4.2, LADO],
};

/** O restaurante em cada ponto e câmera pedidos: IMONT_PONTOS=rampa,alto IMONT_CAMERAS=atras,motorista,cima */
export async function restaurante({ pagina, foto }) {
  const pontos = (process.env.IMONT_PONTOS ?? Object.keys(PONTOS_RESTAURANTE).join()).split(',');
  const cameras = (process.env.IMONT_CAMERAS ?? 'atras,motorista,cima').split(',');
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 0 }); window.__imont.missao(3); window.__imont.sentar(); });
  for (const n of pontos) {
    await pagina.evaluate((p) => window.__imont.por(...p), PONTOS_RESTAURANTE[n]);
    await simular(pagina, 0.6);
    for (const c of cameras) {
      await pagina.evaluate((k) => window.__imont.camera(k), c);
      await pagina.waitForTimeout(700);
      await foto(`restaurante-${n}-${c}`);
    }
    const e = await estado(pagina);
    console.log(n, `fps ${e.fps?.toFixed(0)} cpu ${e.cpuMs?.toFixed(1)} gpu ${e.gpuMs?.toFixed(1)} escala ${e.escala} desenhos ${e.desenhos} triângulos ${e.triangulos}`);
  }
}

/** Peso de cada mapa na placa e, trocando de um para o outro várias vezes, se sobra memória para trás. */
export async function folga({ pagina }) {
  await pagina.evaluate(() => { const t = window.__imont; t.jogo.video.automatica = false; t.comandar({ freioMao: 0 }); });
  const ler = async (nome, camera) => {
    await pagina.evaluate((c) => window.__imont.camera(c), camera);
    await pagina.waitForTimeout(2600);
    const { fps, cpuMs, gpuMs, escala, desenhos, triangulos } = await pagina.evaluate(() => window.__imont.estado);
    console.log(`${nome}, ${camera}`.padEnd(26), `fps ${fps.toFixed(0)}  cpu ${cpuMs.toFixed(1)} ms  gpu ${gpuMs?.toFixed(1)} ms  escala ${escala}  desenhos ${desenhos}  triângulos ${triangulos}`);
  };
  await pagina.evaluate(() => window.__imont.missao(0));
  for (const c of ['atras', 'motorista']) await ler('bairro', c);
  await pagina.evaluate(() => { window.__imont.missao(3); window.__imont.sentar(); });
  for (const n of ['embarque', 'corredor', 'alto']) {
    await pagina.evaluate((p) => window.__imont.por(...p), PONTOS_RESTAURANTE[n]);
    for (const c of ['atras', 'motorista']) await ler(n, c);
  }
  for (let i = 0; i < 5; i++) {
    for (const m of [0, 7]) {
      await pagina.evaluate((k) => { const t = window.__imont; t.missao(k); if (t.jogo.tela === 'chaves') t.jogo.expediente.fecharChaves(); }, m);
      await pagina.waitForTimeout(250);
    }
    console.log('memória', await pagina.evaluate(() => { const { memory, programs } = window.__imont.jogo.video.r.info; return JSON.stringify([memory.geometries, memory.textures, programs.length]); }));
  }
}

/** Menu, quadro de chaves e fim do turno, com o teclado de verdade. O turno inteiro, a pé e de carro, está em `novato`. */
export async function turno({ pagina, foto }) {
  const agora = () => pagina.evaluate(() => { const { jogo } = window.__imont; return `${jogo.tela}, ${jogo.aPe.quem.modo}, destino: ${JSON.stringify(jogo.expediente.destino)}`; });
  await foto('turno-menu');
  await pagina.getByRole('button', { name: 'Vaga dupla' }).click();
  await pagina.waitForTimeout(150);
  await foto('turno-menu-escolha');
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  await pagina.waitForTimeout(1200);
  await foto('turno-comeco');
  await pagina.keyboard.press('KeyB');
  await pagina.waitForTimeout(300);
  await foto('turno-chaves');
  await pagina.keyboard.press('ArrowUp');
  await pagina.waitForTimeout(100);
  await pagina.keyboard.press('Enter');
  await pagina.waitForTimeout(1500);
  await foto('turno-a-pe');
  console.log('escolheu no quadro:', await agora());
  for (const vez of ['abre', 'fecha']) {
    await pagina.keyboard.press('KeyB');
    await pagina.waitForTimeout(200);
    console.log(`B ${vez}:`, await agora());
  }
  // entrega com o carro posto na vaga e a tecla de descer
  await pagina.evaluate(() => { window.__imont.missao(3); });
  await pagina.waitForTimeout(1500);
  await pagina.evaluate((p) => { window.__imont.sentar(); window.__imont.por(...p); }, [14.45, 7.2, -LADO]);
  await pagina.waitForTimeout(600);
  await pagina.keyboard.press('KeyW', { delay: 60 });
  await pagina.waitForTimeout(300);
  await pagina.keyboard.press('KeyF', { delay: 90 });
  await pagina.waitForTimeout(2200);
  await foto('turno-recado');
  console.log('desceu:', await agora());
  await pagina.waitForTimeout(3600);
  await foto('turno-fim');
  console.log((await estado(pagina)).tela, await pagina.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('imont')).progresso)));
}

/** Garagem pelo menu: cor, acabamento, rodas, troca de carro, e a volta para a rua com a escolha. */
export async function garagem({ pagina, foto }) {
  const botao = (nome) => pagina.getByRole('button', { name: nome, exact: true });
  const tempo = async (nome, f) => { const a = Date.now(); await f(); console.log(nome.padEnd(34), `${Date.now() - a} ms`); };
  await foto('box-0');
  await tempo('abrir a garagem', async () => { await botao('Abrir garagem').click(); await pagina.waitForFunction(() => document.querySelector('.garagem .resumo').textContent.includes('comprimento')); });
  await pagina.waitForTimeout(700);
  await foto('box-1');
  await botao('Vermelho').click();
  await botao('Sólido').click();
  await botao('Rodas: próxima').click();
  await pagina.mouse.move(900, 420);
  await pagina.mouse.down();
  await pagina.mouse.move(1130, 400, { steps: 8 });
  await pagina.mouse.up();
  await pagina.waitForTimeout(500);
  await foto('box-2');
  const outro = process.env.OUTRO ?? 'Hatch 91';
  await tempo(`trazer ${outro}`, async () => { await botao(outro).click(); await pagina.waitForFunction((n) => window.__imont.jogo.garagem.montado?.ficha.nome === n, outro); });
  await botao('Azul-marinho').click();
  await pagina.waitForTimeout(400);
  await foto('box-3');
  await tempo('sair com outro carro', async () => { await pagina.keyboard.press('Escape'); await pagina.waitForFunction(() => window.__imont.jogo.tela === 'menu'); });
  await pagina.waitForTimeout(600);
  await foto('box-4');
  await pagina.evaluate(() => window.__imont.missao(0));
  await pagina.waitForTimeout(600);
  await foto('box-5');
  console.log(await pagina.evaluate(() => JSON.stringify([JSON.parse(localStorage.getItem('imont')).garagem, JSON.parse(localStorage.getItem('imont')).opcoes.carro])));
}

/** Tela de teclas pelo menu e no meio do jogo, onde ela pausa e devolve. */
export async function teclado({ pagina, foto }) {
  const agora = () => pagina.evaluate(() => [window.__imont.jogo.tela, document.querySelector('.cobertura.escura').hidden ? 'fechada' : 'aberta'].join(' '));
  const t = pagina.keyboard;
  await foto('menu');
  await pagina.getByRole('button', { name: 'Ver as teclas' }).click();
  await pagina.waitForTimeout(200);
  await foto('teclado');
  console.log('menu, botão      ', await agora());
  await t.press('Escape');
  console.log('Esc              ', await agora());
  await pagina.getByRole('button', { name: 'Jogar' }).click();
  await pagina.waitForTimeout(300);
  await t.press('KeyL');
  await pagina.waitForTimeout(300);
  await t.press('KeyH');
  console.log('jogando, H       ', await agora());
  await pagina.waitForTimeout(300);
  await t.press('KeyH');
  console.log('H de novo        ', await agora());
  await t.press('KeyQ');
  console.log('Q                ', await pagina.evaluate(() => window.__imont.jogo.partida.setas.lado));
  await pagina.waitForFunction(() => window.__imont.jogo.partida.setas.acesa);
  await pagina.waitForTimeout(100);
  await foto('seta-q');
  await t.press('KeyE');
  console.log('E                ', await pagina.evaluate(() => window.__imont.jogo.partida.setas.lado));
}

/** Cada carro da garagem no prato e, na rua, por dentro e por trás. CARROS="a,b" limita os ids. */
export async function frota({ pagina, foto }) {
  const todos = await pagina.evaluate(async () => { window.__imont.jogo.abrirGaragem(); return [...document.querySelectorAll('.garagem .escolha')][0].querySelectorAll('button').length; });
  const nomes = await pagina.evaluate(() => [...document.querySelector('.garagem .escolha').querySelectorAll('button')].map((b) => b.textContent));
  console.log(todos, 'carros');
  const quais = process.env.CARROS?.split(',');
  for (const [i, nome] of nomes.entries()) {
    if (quais && !quais.includes(nome)) continue;
    if (await pagina.evaluate(() => window.__imont.jogo.tela !== 'garagem')) await pagina.evaluate(() => { window.__imont.jogo.pausar(); window.__imont.jogo.abrirGaragem(); });
    const a = Date.now();
    await pagina.evaluate((n) => [...document.querySelector('.garagem .escolha').querySelectorAll('button')].find((b) => b.textContent === n).click(), nome);
    await pagina.waitForFunction((n) => window.__imont.jogo.garagem.montado?.ficha.nome === n, nome);
    const trouxe = Date.now() - a;
    await pagina.waitForTimeout(250);
    await foto(`frota-${i}-a`);
    const b = Date.now();
    await pagina.evaluate(() => window.__imont.jogo.garagem.sair());
    await pagina.waitForFunction(() => window.__imont.jogo.tela !== 'garagem');
    const saiu = Date.now() - b;
    await pagina.evaluate(() => { window.__imont.comandar({ frente: 0.5 }); window.__imont.missao(0); window.__imont.camera('motorista'); });
    await pagina.waitForTimeout(900);
    await foto(`frota-${i}-b`);
    await pagina.evaluate(() => window.__imont.camera('atras'));
    await pagina.waitForTimeout(500);
    await foto(`frota-${i}-c`);
    console.log(nome.padEnd(14), `trouxe em ${trouxe} ms, saiu em ${saiu} ms`, await pagina.evaluate(() => { const { velocidade, marcha } = window.__imont.estado; return `${(velocidade * 3.6).toFixed(1)} km/h ${marcha}`; }));
  }
}

/** Quanto cada passada desenha (chamadas e triângulos) e quem pesa em cada uma. */
export async function passadas({ pagina }) {
  await pagina.evaluate(() => { window.__imont.comandar({}); window.__imont.missao(0); });
  await pagina.waitForTimeout(500);
  const linhas = await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { r } = jogo.video;
    const { cena } = jogo.cenario;
    const contar = (f) => { const { calls, triangles } = r.info.render; f(); return [r.info.render.calls - calls, Math.round((r.info.render.triangles - triangles) / 1000)]; };
    const saida = [];
    const passada = (nome, sombra, f) => {
      const medir = () => { r.shadowMap.needsUpdate = sombra; return contar(f); };
      medir();
      const [c, t] = medir();
      const partes = cena.children.flatMap((o) => {
        if (!o.visible) return [];
        o.visible = false;
        const [c2, t2] = medir();
        o.visible = true;
        return c === c2 ? [] : [`${o.name || o.type}:${c - c2}/${t - t2}k`];
      });
      saida.push(`${nome}: ${c} chamadas, ${t} mil triângulos | ${partes.join(' ')}`);
      // as peças do carro que mais pesam nesta passada
      const pecas = [];
      jogo.modelo.grupo.traverse((o) => {
        if (!o.isMesh || !o.visible || !(o.geometry.index ?? o.geometry.attributes.position)) return;
        o.visible = false;
        const [, t2] = medir();
        o.visible = true;
        if (t - t2 > 1) pecas.push([t - t2, `${o.name || o.material.name || o.parent.name}:${t - t2}k`]);
      });
      saida.push(`   carro: ${pecas.sort((x, y) => y[0] - x[0]).map((p) => p[1]).join(' ')}`);
    };
    const { espelhos, cameras } = jogo;
    for (const [i, n] of ['esquerdo', 'interno', 'direito'].entries()) passada(`espelho ${n}`, false, () => { espelhos.vez = i; espelhos.desenhar(r, cena, jogo.modelo, 1); });
    for (const n of ['atras', 'motorista', 'cima']) {
      cameras.trocar(n);
      jogo.quadro(0);
      passada(`tela ${n}`, false, () => r.render(cena, cameras.camera));
      if (n === 'atras') passada('com sombra', true, () => r.render(cena, cameras.camera));
    }
    return saida;
  });
  console.log(linhas.join('\n'));
}

/** Onde o espelho de dentro cai na tela do motorista, em cada carro (partes da largura e da altura). */
export async function espelhoInterno({ pagina, foto }) {
  await pagina.evaluate(() => { window.__imont.comandar({}); window.__imont.missao(0); });
  const ids = (process.env.IDS ?? 'lumiar4 hatch91 carreto cerrado major norte picolo quadradinho sterna tufao vertice').split(' ');
  for (const id of ids) {
    const l = await pagina.evaluate(async (i) => {
      const t = window.__imont;
      await t.carro(i);
      t.jogo.continuar();
      t.camera('motorista');
      t.jogo.quadro(0);
      t.jogo.quadro(1);
      const { camera } = t.jogo.cameras;
      const v = t.jogo.modelo.retrovisores.interno;
      const p = v.geometry.attributes.position;
      const q = camera.position.clone();
      const xs = [], ys = [];
      for (let k = 0; k < p.count; k++) {
        q.fromBufferAttribute(p, k);
        v.localToWorld(q).project(camera);
        xs.push(q.x / 2 + 0.5);
        ys.push(0.5 - q.y / 2);
      }
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((n) => n.toFixed(3)).join('  ');
    }, id);
    console.log(id.padEnd(12), l);
    if (process.env.FOTO) await foto(`interno-${id}`);
  }
}

/** Abertura com internet lenta (IMONT_REDE): quando o jogo abre, se dá para dirigir com as cores lisas e se engasga quando as imagens chegam. */
export async function rede({ pagina, foto }) {
  const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
  console.log('jogo aberto em', s(await pagina.evaluate(() => performance.now())));
  await pagina.evaluate(() => { const t = window.__imont; t.jogo.video.automatica = false; t.missao(0); t.comandar({ frente: 0.3 }); });
  await foto('rede-abriu');
  const desde = await pagina.evaluate(() => performance.now());
  const ler = () => pagina.evaluate((d) => {
    const r = performance.getEntriesByType('resource').filter((e) => e.name.includes('/texturas/'));
    const q = window.__quadros.filter(([t]) => t > d).map(([t], i, l) => (i ? t - l[i - 1][0] : 0));
    return { chegaram: r.filter((e) => e.responseEnd > 0).length, ultima: Math.max(0, ...r.map((e) => e.responseEnd)), velocidade: window.__imont.estado.velocidade, pior: Math.max(...q), engasgos: q.filter((v) => v > 50).length, quadros: q.length };
  }, desde);
  let antes = -1;
  for (let i = 0; i < 40; i++) {
    await pagina.waitForTimeout(1000);
    const l = await ler();
    if (i === 1) await foto('rede-meio');
    if (l.chegaram === antes) { console.log(`última imagem em ${s(l.ultima)}; ${l.chegaram} imagens; carro a ${(l.velocidade * 3.6).toFixed(0)} km/h; pior quadro ${l.pior.toFixed(0)} ms; ${l.engasgos} de ${l.quadros} quadros acima de 50 ms`); break; }
    antes = l.chegaram;
  }
  await foto('rede-fim');
}

/** Quanto cada parte da cena custa à placa de vídeo: tira uma de cada vez, em rodadas alternadas, e dá a mediana. */
export async function custo({ pagina }) {
  await pagina.evaluate(() => {
    const t = window.__imont;
    t.jogo.video.automatica = false;
    t.comandar({});
    t.missao(0);
    t.camera('atras');
    const { cenario } = t.jogo;
    const malhas = [];
    cenario.cena.traverse((o) => o.isMesh && malhas.push(o));
    const unico = (o) => o.geometry.attributes.camada !== undefined;
    const esconder = (quais) => { const l = malhas.filter((o) => o.visible && quais(o)); for (const o of l) o.visible = false; return () => l.forEach((o) => { o.visible = true; }); };
    const luz = cenario.sol.luz;
    window.__partes = {
      tudo: () => () => {},
      'sem material único': () => esconder(unico),
      'sem folha': () => esconder((o) => o.material.alphaTest > 0),
      'sem parados': () => esconder((o) => o.isInstancedMesh),
      'sem lâmpadas': () => { cenario.lampadas.grupo.visible = false; return () => { cenario.lampadas.grupo.visible = true; }; },
      'sem sombra': () => { luz.castShadow = false; return () => { luz.castShadow = true; }; },
    };
  });
  const nomes = (await pagina.evaluate(() => Object.keys(window.__partes))).filter((n) => !process.env.IMONT_PARTES || process.env.IMONT_PARTES.split(',').includes(n));
  for (const n of [2, 0]) {
    await pagina.evaluate((q) => { const t = window.__imont; t.jogo.rodizio.fixo = q; t.jogo.opcoes.espelhosNaTela = q !== 0; }, n);
    const lidos = Object.fromEntries(nomes.map((v) => [v, []]));
    for (let volta = 0; volta < Number(process.env.IMONT_VOLTAS ?? 3); volta++) {
      for (const v of nomes) {
        await pagina.evaluate((q) => { window.__volta = window.__partes[q](); }, v);
        await pagina.waitForTimeout(1600);
        lidos[v].push(await pagina.evaluate(() => { window.__volta(); return window.__imont.estado.gpuMs; }));
      }
    }
    for (const v of nomes) console.log(`${n} espelhos  ${v.padEnd(20)} ${lidos[v].sort((a, b) => a - b)[lidos[v].length >> 1].toFixed(2)} ms   ${lidos[v].map((x) => x.toFixed(2)).join(' ')}`);
  }
}
