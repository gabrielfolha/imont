// A casa do personagem e as geminadas ao lado: fachada, portão, garagem e tudo o que há dentro. Abrir com IMONT_CONSULTA='?mundo' e IMONT_LIMITE=400.
// Todo ponto é dito nas coordenadas do lote (u para a esquerda de quem olha da rua, v para o fundo, y para cima do pátio), e nada
// aqui imprime onde ele fica. Para experimentar a luz de dentro sem mexer no código: IMONT_FORCA=1.6,7,0.62,5.5 (a de todo canto, a
// das janelas, a da lâmpada e o reflexo no piso).

const DIA = 10 * 60 + 30;
const NOITE = 19 * 60 + 40;
/** O meio do portão e o da garagem, no lote. */
const [NO_PORTAO, NA_GARAGEM] = [-1.925, -1.8];
const CIMA = 2.8;
const FORCA = process.env.IMONT_FORCA?.split(',').map(Number);

/** De onde se olha e para onde, com quem joga em `pe` para a luz e o que há dentro da casa acompanharem. */
const VISTAS = {
  fora: {
    'casa-frente': { de: [0.3, 1.65, -7.2], para: [0, 2.9, 5.6], pe: [2.9, 0, -1.2] },
    'casa-de-lado': { de: [6.5, 1.65, -6.2], para: [-0.6, 2.2, 4.5], pe: [2.9, 0, -1.2] },
    'casa-portao-perto': { de: [-1.9, 1.55, -3.4], para: [-1.9, 1.2, 5], pe: [2.9, 0, -1.2] },
    'casa-patio': { de: [3.1, 1.62, 0.7], para: [-1, 2.2, 6], pe: [3.2, 0, 1] },
    'casa-garagem': { de: [0.2, 1.62, 3.4], para: [-1.9, 1.15, 10], pe: [3, 0, 3] },
    'casa-motor': { de: [1.6, 1.3, 2.9], para: [-0.5, 0.6, 0.2], pe: [3, 0, 3] },
    'casa-do-alto': { de: [5, 9, -9], para: [0, 1.5, 7], pe: [2.9, 0, -1.2] },
    'casa-fundos': { de: [2.8, 1.62, 21], para: [-0.8, 2.4, 16], pe: [3, 0, 20] },
  },
  dentro: {
    'casa-sala': { de: [0.35, 1.6, 7.4], para: [2.6, 1.1, 12], pe: [1.2, 0, 8.4] },
    'casa-sala-tv': { de: [0.3, 1.5, 11.6], para: [3.3, 1.1, 8.6], pe: [1.2, 0, 10] },
    'casa-cozinha': { de: [0.2, 1.6, 12.4], para: [2.6, 1.05, 17], pe: [1, 0, 13] },
    'casa-cozinha-2': { de: [0.9, 1.6, 16.2], para: [2.9, 1.05, 12.4], pe: [1, 0, 13] },
    'casa-escada': { de: [1.6, 1.6, 12.5], para: [-2, 1.2, 13.6], pe: [1, 0, 13] },
    'casa-lavanderia': { de: [0.1, 1.6, 14.8], para: [-1.2, 1, 17], pe: [-0.4, 0, 15] },
    'casa-quarto': { de: [0.7, CIMA + 1.6, 11.3], para: [2.8, CIMA + 0.8, 7.8], pe: [0.9, CIMA, 11] },
    'casa-quarto-2': { de: [0.7, CIMA + 1.6, 7.5], para: [3.1, CIMA + 0.7, 10.1], pe: [0.9, CIMA, 8] },
    'casa-quarto-do-lado': { de: [-0.2, CIMA + 1.6, 11.5], para: [-2.4, CIMA + 0.9, 7.2], pe: [-0.6, CIMA, 11] },
    'casa-quarto-dos-fundos': { de: [1.1, CIMA + 1.6, 14.8], para: [-2.4, CIMA + 0.8, 16.8], pe: [0.6, CIMA, 15] },
    'casa-banheiro': { de: [2.4, CIMA + 1.6, 13.6], para: [2.6, CIMA + 0.9, 17], pe: [2.2, CIMA, 14] },
    'casa-louca': { de: [2.15, CIMA + 1.55, 13.5], para: [3.1, CIMA + 0.55, 15], pe: [2.2, CIMA, 16] },
    'casa-sacada': { de: [2.9, CIMA + 1.6, 6.6], para: [-2.5, CIMA + 0.6, -6], pe: [2.4, CIMA, 6.3] },
  },
};

/** As três de uma vez, com u contado da casa do personagem. */
const DAS_TRES = {
  'tres-frente': { de: [0.6, 2.2, -9.6], para: [0, 2.9, 5.6], pe: [2.9, 0, -1.2] },
  'tres-de-la': { de: [13.5, 0.4, -5.4], para: [0, 1.9, 4], pe: [9.5, -2, -1.2] },
  'tres-de-ca': { de: [-13.5, 3.6, -5.4], para: [0.5, 1.6, 4], pe: [-9.5, 1, -1.2] },
  'tres-do-alto': { de: [9, 11, -13], para: [-0.5, 0.5, 7], pe: [2.9, 0, -1.2] },
  'tres-calcada': { de: [9.6, -0.2, -1.1], para: [-6, 1.5, -0.4], pe: [9.4, -2, -1.2] },
  'tres-fundos': { de: [6, 7.5, 29], para: [-0.5, 1.5, 15], pe: [0, 0, 20] },
};
/** Do que se vê de cada vizinha: estas vistas, viradas. */
const DE_CADA_UMA = ['casa-frente', 'casa-patio', 'casa-garagem', 'casa-sala', 'casa-sala-tv', 'casa-cozinha', 'casa-quarto', 'casa-quarto-2', 'casa-quarto-do-lado', 'casa-quarto-dos-fundos', 'casa-sacada'];

/** Começa a jogar, e deixa à mão pôr o carro, a pessoa e a câmera em qualquer ponto do lote. */
export async function chegar(pagina) {
  await pagina.keyboard.press('Enter');
  await pagina.waitForTimeout(600);
  await pagina.waitForFunction(() => window.__imont.jogo.historia, null, { timeout: 60_000 });
  await pagina.evaluate(async () => {
    const { jogo, ir } = window.__imont;
    const { casa } = jogo.casa;
    const { x, z, rumo } = casa.lugar;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    let [lugar, lado] = [casa.lugar, 1];
    const noMapa = ([u, a, v]) => [lugar.x + u * lado * c + v * s, lugar.y + a, lugar.z - u * lado * s + v * c];
    const enquadrar = jogo.aPe.enquadrar;
    const suavizar = jogo.aPe.suavizar;
    window.__casa = {
      casa,
      /** Daqui em diante os pontos são da casa 0 (a do personagem), 1 (à direita) ou 2 (à esquerda), estas com a planta virada. */
      da(k) {
        const qual = jogo.casa.casas[k];
        [this.casa, lugar, lado] = [qual, qual.lugar, k ? -1 : 1];
      },
      hora(m) {
        jogo.historia.rotina.dia.minuto = m;
        jogo.luz.mostrar(m);
      },
      carro(u, v, vira = 0) {
        const [a, , b] = noMapa([u, 0, v]);
        jogo.passeio.colocar(a, b, rumo + vira, lugar.y + 2);
      },
      pe([u, a, v], olha = 0) {
        const [px, py, pz] = noMapa([u, a, v]);
        jogo.aPe.comecar({ x: px, z: pz, rumo: rumo + olha * lado }, py);
      },
      olhar(de, para) {
        const [p, q] = [noMapa(de), noMapa(para)];
        jogo.aPe.quem.corpo.malha.visible = false;
        jogo.aPe.suavizar = () => undefined;
        jogo.aPe.enquadrar = (camera) => {
          camera.position.set(...p);
          camera.fov = 62;
          camera.updateProjectionMatrix();
          camera.lookAt(...q);
          return true;
        };
      },
      soltar() {
        jogo.aPe.quem.corpo.malha.visible = true;
        jogo.aPe.enquadrar = enquadrar;
        jogo.aPe.suavizar = suavizar;
      },
      semTela: (sim) => (jogo.hud.raiz.style.visibility = sim ? 'hidden' : ''),
    };
    await ir(x, z, rumo);
  });
  await pagina.evaluate(([m, forca]) => {
    window.__casa.hora(m);
    if (forca) window.__casa.casa.claridade.forca.value.set(...forca);
  }, [DIA, FORCA]);
}

const na = (pagina, f, a) => pagina.evaluate(f, a);

/** Uma foto de cada vista. A casa tem alguns quadros para se montar por dentro. */
async function fotografar(pagina, foto, vistas, hora = '') {
  const fim = hora + (FORCA ? `-${FORCA.join('_')}` : '');
  for (const [nome, { de, para, pe }] of Object.entries(vistas)) {
    await na(pagina, ([d, p, q]) => {
      window.__casa.pe(q);
      window.__casa.olhar(d, p);
    }, [de, para, pe]);
    await pagina.waitForFunction(() => window.__casa.casa.montada, null, { timeout: 20_000 }).catch(() => console.log(nome, 'SEM O QUE HÁ DENTRO'));
    await pagina.waitForTimeout(500);
    await foto(nome + fim);
    const { desenhos, triangulos } = await na(pagina, () => window.__imont.estado);
    console.log((nome + fim).padEnd(28), `${desenhos} desenhos, ${triangulos} triângulos na tela toda`);
  }
}

/** A casa por fora, de dia: rua, portão, pátio, garagem com o carro dentro e fundos. */
export async function casaFora({ pagina, foto }) {
  await chegar(pagina);
  await na(pagina, (u) => {
    window.__casa.carro(u, 8.3);
    window.__casa.semTela(true);
  }, NA_GARAGEM);
  await fotografar(pagina, foto, VISTAS.fora);
}

/** A casa por dentro, cômodo por cômodo, com a luz acesa de cada um. */
export async function casaDentro({ pagina, foto }) {
  await chegar(pagina);
  await na(pagina, (u) => {
    window.__casa.carro(u, 8.3);
    window.__casa.semTela(true);
  }, NA_GARAGEM);
  await fotografar(pagina, foto, VISTAS.dentro);
}

/** As mesmas vistas de mais luz, já de noite. */
export async function casaNoite({ pagina, foto }) {
  await chegar(pagina);
  await na(pagina, ([m, u]) => {
    window.__casa.hora(m);
    window.__casa.carro(u, 8.3);
    window.__casa.semTela(true);
  }, [NOITE, NA_GARAGEM]);
  const escolhidas = ['casa-frente', 'casa-patio', 'casa-garagem', 'casa-sala', 'casa-cozinha', 'casa-escada', 'casa-quarto', 'casa-sacada'];
  await fotografar(pagina, foto, Object.fromEntries(Object.entries({ ...VISTAS.fora, ...VISTAS.dentro }).filter(([n]) => escolhidas.includes(n))), '-noite');
}

/** As três geminadas por fora: de frente, de cada lado, do alto, da calçada e dos fundos; e de noite. */
export async function geminadasFora({ pagina, foto }) {
  await chegar(pagina);
  await na(pagina, (u) => {
    window.__casa.carro(u, 8.3);
    window.__casa.semTela(true);
  }, NA_GARAGEM);
  await fotografar(pagina, foto, DAS_TRES);
  await na(pagina, (m) => window.__casa.hora(m), NOITE);
  await fotografar(pagina, foto, Object.fromEntries(Object.entries(DAS_TRES).slice(0, 3)), '-noite');
}

/** Cada geminada ao lado, da rua à sacada. IMONT_QUAL=1 a da direita, 2 a da esquerda; sem ele, as duas. */
export async function geminadasDentro({ pagina, foto }) {
  await chegar(pagina);
  await na(pagina, () => window.__casa.semTela(true));
  const vistas = Object.entries({ ...VISTAS.fora, ...VISTAS.dentro }).filter(([n]) => DE_CADA_UMA.includes(n));
  for (const k of process.env.IMONT_QUAL ? [+process.env.IMONT_QUAL] : [1, 2]) {
    await na(pagina, (i) => window.__casa.da(i), k);
    await fotografar(pagina, foto, Object.fromEntries(vistas.map(([n, v]) => [n.replace('casa', k === 1 ? 'direita' : 'esquerda'), v])));
  }
}

/** Quanto custa a rua dela: parado em frente, no pátio, e a 30 km/h de uma ponta à outra, com as casas montando e sumindo. */
export async function geminadasCusto({ pagina }) {
  await chegar(pagina);
  await na(pagina, (u) => {
    window.__casa.carro(u, 8.3);
    window.__quadros = [];
    let antes = performance.now();
    const contar = (t) => {
      const { cpuMs, gpuMs, desenhos, triangulos } = window.__imont.estado;
      window.__quadros.push([t - antes, cpuMs, gpuMs, desenhos, triangulos]);
      antes = t;
      requestAnimationFrame(contar);
    };
    requestAnimationFrame(contar);
  }, NA_GARAGEM);
  const conta = async (nome) => console.log(nome.padEnd(22), await na(pagina, () => {
    const q = window.__quadros.splice(0).slice(2);
    const em = (i, p) => q.map((l) => l[i] ?? 0).sort((a, b) => a - b)[Math.floor((q.length - 1) * p)];
    return `${q.length} quadros; meio ${em(0, 0.5).toFixed(1)} ms, p99 ${em(0, 0.99).toFixed(1)}, pior ${em(0, 1).toFixed(1)}, acima de 34 ms ${q.filter((l) => l[0] > 34).length}; processador ${em(1, 0.5).toFixed(1)} ms, placa ${em(2, 0.5).toFixed(1)} ms; ${em(3, 0.5)} desenhos (até ${em(3, 1)}), ${em(4, 0.5)} triângulos (até ${em(4, 1)})`;
  }));
  const parado = async (nome, { de, para, pe }) => {
    await na(pagina, ([d, p, q]) => {
      window.__casa.pe(q);
      window.__casa.olhar(d, p);
    }, [de, para, pe]);
    await pagina.waitForTimeout(3000);
    await na(pagina, () => window.__quadros.splice(0));
    await pagina.waitForTimeout(6000);
    await conta(nome);
  };
  await parado('em frente às três', DAS_TRES['tres-frente']);
  await parado('na calçada', DAS_TRES['tres-calcada']);
  await parado('no pátio', VISTAS.fora['casa-patio']);
  await parado('na sala', VISTAS.dentro['casa-sala']);
  for (const nome of ['rua subindo', 'rua descendo', 'rua subindo de novo']) {
    await na(pagina, (sobe) => new Promise((pronto) => {
      let [comeco, passos] = [0, 0];
      const andar = (t) => {
        comeco ||= t;
        const u = (sobe ? 1 : -1) * (60 - ((t - comeco) / 1000) * 8.3);
        const alto = 1.8 - u * 0.2;
        if (passos++ % 20 === 0) window.__casa.pe([u, alto - 1, -4]);
        window.__casa.olhar([u, alto, -4.4], [u - (sobe ? 9 : -9), alto - 0.4, 1]);
        if (Math.abs(u) <= 60) requestAnimationFrame(andar);
        else pronto();
      };
      window.__quadros.splice(0);
      requestAnimationFrame(andar);
    }), nome !== 'rua descendo');
    await conta(nome);
  }
}

/** O caminho de quem chega: o carro na rua, a tecla F, o portão andando, a garagem, e a pé até a porta da sala. */
export async function casaChegada({ pagina, foto }) {
  await chegar(pagina);
  const dica = () => pagina.evaluate(() => document.querySelector('.dicaTecla.visivel span')?.textContent ?? null);
  await na(pagina, (u) => {
    window.__casa.carro(u, -5.5);
    window.__casa.soltar();
  }, NO_PORTAO);
  // quem começa o dia a pé entra no carro com a tecla
  if (await na(pagina, () => window.__imont.jogo.aPe.fora)) {
    await na(pagina, (u) => window.__casa.pe([u + 1.6, 0, -5.4], -Math.PI / 2), NO_PORTAO);
    await pagina.waitForTimeout(400);
    await pagina.keyboard.press('KeyF');
    await pagina.waitForFunction(() => window.__imont.jogo.aPe.quem.modo === 'dentro', null, { timeout: 20_000 });
  }
  await pagina.waitForTimeout(900);
  console.log('ao volante ', await dica());
  await foto('casa-chegada-1');
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(2300);
  await foto('casa-chegada-2');
  await pagina.waitForFunction(() => !window.__casa.casa.portao.quer, null, { timeout: 20_000 });
  await na(pagina, () => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(700);
  await foto('casa-chegada-3');
  await na(pagina, () => window.__imont.camera('atras'));
  await na(pagina, (u) => window.__casa.carro(u, 8.3), NA_GARAGEM);
  await pagina.waitForTimeout(900);
  await foto('casa-chegada-4');
  await pagina.keyboard.press('KeyF');
  await pagina.waitForFunction(() => window.__imont.jogo.aPe.quem.modo === 'aPe', null, { timeout: 20_000 });
  await na(pagina, () => window.__casa.pe([-0.6, 0, 8.02], Math.PI / 2));
  await pagina.waitForTimeout(600);
  console.log('na porta   ', await dica());
  await foto('casa-chegada-5');
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(900);
  await foto('casa-chegada-6');
  await na(pagina, () => window.__casa.pe([1.2, 0, 8.6], 0));
  await pagina.waitForTimeout(900);
  await foto('casa-chegada-7');
}

/** A noite e a manhã: ao lado da cama a tecla F vira o dia, e ele acorda no quarto, com o carro na garagem. */
export async function casaDormir({ pagina, foto }) {
  await chegar(pagina);
  const estado = () => pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { casa } = window.__casa;
    const { quem } = jogo.aPe;
    const { objeto: { pos } } = jogo.passeio.dele;
    return { dica: document.querySelector('.dicaTecla.visivel span')?.textContent ?? null, relogio: jogo.historia.rotina.relogio, comodo: casa.comodoEm(quem.pe)?.nome ?? null, carro: casa.comodoEm(pos)?.nome ?? 'fora de casa' };
  });
  await na(pagina, ([m, u]) => {
    window.__casa.hora(m);
    window.__casa.carro(u, 8.3, Math.PI);
    window.__casa.pe([0.9, 2.8, 9], Math.PI / 2);
    window.__casa.soltar();
  }, [22 * 60, NA_GARAGEM]);
  await pagina.waitForFunction(() => window.__casa.casa.montada, null, { timeout: 20_000 });
  // a câmera do jogo no cômodo mais apertado, e depois no quarto
  await na(pagina, () => window.__casa.pe([2.3, 2.8, 14.6], 0));
  await pagina.waitForTimeout(1200);
  await foto('casa-dormir-0');
  await na(pagina, () => window.__casa.pe([0.9, 2.8, 9], Math.PI / 2));
  await pagina.waitForTimeout(1200);
  console.log('ao lado da cama ', JSON.stringify(await estado()));
  await foto('casa-dormir-1');
  await pagina.keyboard.press('KeyF', { delay: 90 });
  await pagina.waitForFunction(() => window.__imont.jogo.historia.rotina.dia.n === 2 && window.__imont.jogo.tela === 'jogando', null, { timeout: 20_000 });
  await pagina.waitForTimeout(1500);
  console.log('no dia seguinte ', JSON.stringify(await estado()));
  await foto('casa-dormir-2');
}

/** O portão batido: a 27 km/h sai do trilho e cai, amanhece novo, e a 13 km/h só amassa e continua correndo. */
export async function casaBatida({ pagina, foto }) {
  await chegar(pagina);
  if (await na(pagina, () => window.__imont.jogo.aPe.fora)) {
    await na(pagina, (u) => {
      window.__casa.carro(u, -5.5);
      window.__casa.pe([u + 1.6, 0, -5.4], -Math.PI / 2);
    }, NO_PORTAO);
    await pagina.waitForTimeout(400);
    await pagina.keyboard.press('KeyF');
    await pagina.waitForFunction(() => window.__imont.jogo.aPe.quem.modo === 'dentro', null, { timeout: 20_000 });
  }
  await pagina.waitForFunction(() => window.__casa.casa.montada, null, { timeout: 20_000 }).catch(() => undefined);
  // daqui em diante o relógio do jogo só anda quando o roteiro manda
  await na(pagina, () => {
    const { jogo } = window.__imont;
    jogo.video.r.setAnimationLoop(null);
    jogo.video.automatica = false;
    jogo.opcoes.espelhosNaTela = false;
    window.__casa.semTela(true);
    window.__toques = [];
    jogo.passeio.quebra.ouvir((i) => i.quem && i.efeito !== 'baque' && window.__toques.push(`${i.objeto.nome} a ${(i.velocidade * 3.6).toFixed(0)}: ${i.efeito}`));
  });
  const lancar = (kmh) => na(pagina, ([u, v]) => {
    const t = window.__imont;
    const { passeio: p } = t.jogo;
    window.__casa.carro(u, -3.6);
    const { J } = p.mundo;
    const { rumo } = window.__casa.casa.lugar;
    const veloz = new J.Vec3((Math.sin(rumo) * v) / 3.6, 0, (Math.cos(rumo) * v) / 3.6);
    p.carro.corpo.SetLinearVelocity(veloz);
    J.destroy(veloz);
    for (const r of p.carro.rodas) r.omega = v / 3.6 / p.ficha.raioRoda;
    t.comandar(() => { p.cambio.marcha = 'N'; return {}; });
  }, [NO_PORTAO, kmh]);
  const passar = async (nome, dt) => {
    const estado = await na(pagina, (s) => {
      const t = window.__imont;
      if (s > 0) t.simular(s);
      t.jogo.quadro(0);
      const { casa } = window.__casa;
      return { kmh: +(t.jogo.passeio.carro.velocidade * 3.6).toFixed(1), caida: casa.folhaDoPortao.caida, aberto: +casa.portao.x.toFixed(2), toques: window.__toques.splice(0) };
    }, dt);
    await na(pagina, () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await foto(`casa-batida-${nome}`);
    console.log(nome, JSON.stringify(estado));
  };
  const deFora = () => na(pagina, () => window.__casa.olhar([2.6, 1.7, -4.6], [-1.6, 0.9, 1]));
  const deDentro = () => na(pagina, () => window.__casa.olhar([1.2, 1.7, 4.6], [-2, 0.7, 0.4]));
  await deFora();
  await lancar(27);
  for (const [nome, dt] of [['27-0', 0], ['27-1', 0.24], ['27-2', 0.16], ['27-3', 0.3], ['27-4', 2]]) await passar(nome, dt);
  await deDentro();
  await passar('27-dentro', 0);
  await na(pagina, (u) => {
    window.__casa.carro(u, -9);
    window.__imont.jogo.casa.interior.amanhecer();
  }, NO_PORTAO);
  await deFora();
  await passar('dia-seguinte', 0.1);
  await lancar(13);
  await passar('13-1', 0.5);
  await passar('13-2', 1.5);
  await na(pagina, (u) => {
    window.__casa.carro(u, -9);
    window.__casa.casa.apertar();
  }, NO_PORTAO);
  await passar('13-correndo', 2.4);
}
