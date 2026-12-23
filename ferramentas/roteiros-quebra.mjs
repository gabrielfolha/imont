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
  if (jogo.gente) jogo.gente.grupo.visible = false;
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

/** Guarda a velocidade de cada batida do carro de quem joga, em km/h: a do lançamento não vale, porque a guia freia. */
const anotarToques = (pagina) => pagina.evaluate(() => {
  const { jogo } = window.__imont;
  const { quebra } = jogo.partida ?? jogo.passeio;
  window.__toques = [];
  window.__semOuvir?.();
  window.__semOuvir = quebra.ouvir((i) => {
    if (i.quem && i.efeito !== 'baque' && window.__toques.length < 12) window.__toques.push(`${i.objeto.nome} a ${(i.velocidade * 3.6).toFixed(0)}: ${i.efeito}${i.rombo ? `, buraco de ${(i.rombo.buraco.colunas.at(-1) - i.rombo.buraco.colunas[0]).toFixed(1)} m em ${i.rombo.cacos.length} pedaços` : ''}`);
  });
});
/** As batidas desde a última leitura. */
const lerToques = (pagina) => pagina.evaluate(() => window.__toques?.splice(0) ?? []);

/** Anda até cada hora da lista, em segundos, e tira uma foto. */
async function sequencia({ pagina, foto }, nome, horas) {
  let agora = 0;
  for (const h of horas) {
    const estado = await pagina.evaluate((dt) => {
      const t = window.__imont;
      if (dt > 0) t.simular(dt);
      t.jogo.quadro(0);
      const p = t.jogo.partida;
      return { v: +(p.carro.velocidade * 3.6).toFixed(1), toques: p.toques, mexidos: [...p.quebra.mexidos.values()].map((m) => `${m.objeto.nome}${m.solto ? ' solto' : m.rombos.length ? ' aberto' : ''} ${m.cedido.toFixed(2)}`) };
    }, h - agora);
    agora = h;
    await pagina.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await foto(`quebra-${nome}-${h.toFixed(2)}`);
    console.log(nome, h, JSON.stringify(estado), (await lerToques(pagina)).join('; '));
  }
}

/**
 * De frente para um muro ou portão da rua, com o caminho livre: o lugar do carro e as câmeras. O muro tem de ser cheio de
 * verdade no trecho todo em que o carro passa; o baixo é o que tem grade em cima. Acha sozinho, porque as casas são sorteadas.
 */
const deFrente = (pagina, qual) => pagina.evaluate((q) => {
  const { partida: p } = window.__imont.jogo;
  const { quebra, frota: { mundo } } = p;
  const chao = (x, z) => mundo.alturaAbaixo(x, 30, z) ?? 0;
  const lugares = [];
  for (const o of p.obstaculos) {
    if (o.nome !== (q === 'portao' ? 'portao' : 'muro') || o.forma.tipo !== 'caixa' || Math.abs(o.pos[0]) < 6) continue;
    const meio = o.nome === 'portao' ? 0 : Math.max(o.forma.meia[0], o.forma.meia[2]) - 1.5;
    for (let d = -meio; d <= meio + 1e-6; d += 0.4) lugares.push([o.pos[0], o.pos[2] + d]);
  }
  const serve = ([x, z]) => {
    const lado = Math.sign(x);
    const pe = chao(lado * 7, z);
    if (q !== 'portao') for (let u = -1.4; u <= 1.41; u += 0.35) {
      const cheio = (quebra.cheioEm(x, z + u) ?? -Infinity) - pe;
      if (q === 'muro' ? cheio < 1.6 : cheio < 0.35 || cheio > 1) return false;
    }
    for (const h of [0.35, 0.9]) for (let u = -1; u <= 1.01; u += 0.25) if (mundo.livre([lado * 2.2, pe + h, z + u], [lado, 0, 0], 5.1, new Set()) < 5) return false;
    return true;
  };
  const melhor = lugares.filter(serve).sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]))[0];
  if (!melhor) return null;
  const [lado, z] = [Math.sign(melhor[0]), melhor[1]];
  return {
    carro: { x: lado * 4, z, rumo: (lado * Math.PI) / 2 }, de: [lado * 3.6, 1.9, z + 4.6], para: [lado * 7.3, 0.9, z + 0.2], fov: 55,
    depois: { de: [lado * 3.4, 1.7, z + 1.6], para: [lado * 7.8, 0.55, z] },
  };
}, qual);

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
  muro: { frente: 'muro', kmh: 44 },
  muroForte: { frente: 'muro', kmh: 75 },
  muroRacha: { frente: 'muro', kmh: 26, horas: [0, 0.16, 0.6] },
  muroBaixo: { frente: 'muroBaixo', kmh: 44 },
  portao: { frente: 'portao', kmh: 27 },
  portaoFraco: { frente: 'portao', kmh: 13, horas: [0, 0.4, 1] },
  cancela: { carro: { missao: 3, x: 8.4, z: 5.4, kmh: 24, rumo: 3.1416 }, de: [11.4, 1.9, 4.2], para: [7.8, 0.9, 0.4], horas: [0, 0.4, 0.7, 1.2, 2.4] },
  orelhao: { carro: { x: -1.2, z: 4.1, kmh: 24, rumo: -1.5708 }, de: [-2.4, 1.8, 8.5], para: [-5.6, 1, 3.9], horas: [0, 0.35, 0.5, 0.8, 1.3, 2.4] },
  grade: { carro: { x: 3.4, z: -28.3, kmh: 28 }, de: [-0.6, 1.7, -26.3], para: [3.4, 0.6, -23.9], horas: [0, 0.24, 0.4, 0.7, 1.4] },
};

/** Uma ou mais cenas: `CENA=nova,placa`. Sem dizer, todas. */
export async function quebra({ pagina, foto }) {
  await congelar(pagina);
  const nomes = process.env.CENA?.split(',') ?? Object.keys(CENAS);
  for (const n of nomes) {
    const { frente, kmh, ...cena } = CENAS[n];
    if (frente) {
      await pagina.evaluate(() => window.__imont.missao(0));
      const achada = await deFrente(pagina, frente);
      if (!achada) {
        console.log(n, 'nenhum com o caminho livre');
        continue;
      }
      Object.assign(cena, achada, { carro: { ...achada.carro, kmh }, horas: cena.horas ?? [0, 0.14, 0.2, 0.3, 0.45, 0.7, 1.1, 2.5] });
    }
    const { carro, de, para, fov, horas, depois } = cena;
    const id = carro.carro === 'pesado' ? process.env.PESADO ?? 'lumiar4' : 'hatch91';
    await lancar(pagina, { ...carro, carro: id });
    await anotarToques(pagina);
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

/** O que se derruba na cidade: velocidade, a câmera (para trás, para o lado da rua, altura), para onde ela olha e a que horas se fotografa. */
const NA_CIDADE = {
  arvore: { kmh: 45, camera: [3.5, 5.5, 1.9], mira: [1.5, 1.7], fov: 60, horas: [0, 0.2, 0.32, 0.5, 0.8, 1.3, 2.5, 5] },
  poste: { kmh: 95, camera: [7, 7, 2.2], mira: [1.5, 2.8], fov: 66, horas: [0, 0.16, 0.4, 0.9, 1.5, 2.2, 5] },
  placa: { kmh: 40, camera: [3, 4.5, 1.8], mira: [1, 1.1], fov: 50, horas: [0, 0.26, 0.4, 0.7, 2] },
  lixeira: { kmh: 30, camera: [2.5, 4, 1.6], mira: [1.5, 0.6], fov: 50, horas: [0, 0.36, 0.55, 0.9, 2] },
  saco: { kmh: 25, camera: [2.5, 4, 1.6], mira: [1.5, 0.4], fov: 50, horas: [0, 0.45, 0.8, 2] },
  orelhao: { kmh: 40, camera: [3, 5, 1.8], mira: [1, 1], fov: 52, horas: [0, 0.3, 0.6, 1.2, 2.5] },
  banco: { kmh: 40, camera: [3, 5, 1.6], mira: [1, 0.6], fov: 52, horas: [0, 0.3, 0.6, 1.2, 2.5] },
  // de frente, saindo da rua
  muro: { kmh: 48, camera: [3.4, 4.6, 1.8], mira: [0.4, 0.9], fov: 58, horas: [0, 0.16, 0.24, 0.4, 0.7, 1.2, 3] },
  portao: { kmh: 30, camera: [3.4, 4.6, 1.8], mira: [0.4, 0.9], fov: 58, horas: [0, 0.24, 0.34, 0.5, 0.8, 1.4, 3] },
};

/** Leva quem joga para perto da mais próxima com a rua livre e joga o carro nela, vindo ao longo da guia. Devolve se achou. */
const lancarNaCidade = (pagina, nome, { kmh, camera, mira, fov }) => pagina.evaluate(async (o) => {
  const t = window.__imont;
  const { jogo } = t;
  const { passeio: p, soltas, cidade, cameras } = jogo;
  const casa = (window.__daqui ??= [...p.foto().pos]);
  const longe = ({ peca }) => Math.hypot(peca.x - casa[0], peca.z - casa[2]);
  const chao = (x, z) => p.mundo.alturaAbaixo(x, 600, z, 800);
  const grossa = ({ objetos: [{ forma }] }) => (o.nome === 'arvore' && forma.tipo === 'cilindro' ? Math.round(forma.raio * 50) : 0);
  const deFrente = o.nome === 'muro' || o.nome === 'portao';
  const todas = [...soltas.pedacos.values()].flatMap((q) => (deFrente ? q.muros : q.coisas)).filter((c) => c.peca.nome === o.nome && !c.objetos.some((x) => p.quebra.mexidos.has(x)))
    .filter((c) => !deFrente || (c.peca.meio > 1.3 && c.peca.meio < 5 && (o.nome === 'portao' || (c.objetos[0].cheio > 1.9 && c.objetos[0].reacao.materia === 'reboco'))));
  todas.sort((a, b) => grossa(a) - grossa(b) || longe(a) - longe(b));
  for (const c of todas.slice(0, 40)) {
    const { x, z, dx, dz } = c.peca;
    jogo.indoPara = { x, z };
    await cidade.esperar(x, z);
    const y = chao(x, z);
    // de 20 em 20 cm: por entre três raios passava um tronco, e o carro parava nele
    const larguras = Array.from({ length: 12 }, (_, i) => -1.4 + i * 0.2);
    const livre = (s) => larguras.every((u) => p.mundo.livre([x + dz * s * 0.6 + dx * u, y + 0.7, z - dx * s * 0.6 + dz * u], [dz * s, 0, -dx * s], 9, new Set()) > 8.9);
    const s = !deFrente && livre(1) ? 1 : livre(-1) ? -1 : 0;
    if (!s) continue;
    // espera o desenho de perto do bloco, que é o que se vê ao dirigir
    for (let k = 0; k < 1500 && !c.trechos.perto.length && o.nome !== 'placa'; k++) {
      cidade.atualizar(x, z, 12);
      await new Promise((r) => setTimeout(r, 6));
    }
    jogo.indoPara = null;
    const [ax, az] = [-dz * s, dx * s];
    const recuo = 2.2 + p.ficha.comprimento / 2;
    p.colocar(x - ax * recuo - dx * 0.3, z - az * recuo - dz * 0.3, Math.atan2(ax, az));
    const { J } = p.mundo;
    const v = new J.Vec3((ax * o.kmh) / 3.6, 0, (az * o.kmh) / 3.6);
    p.carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    for (const r of p.carro.rodas) r.omega = o.kmh / 3.6 / p.ficha.raioRoda;
    t.comandar(() => { p.cambio.marcha = 'N'; return {}; });
    // a câmera vai para o lado da coisa que tiver mais espaço, que é o da rua
    const vao = (l) => p.mundo.livre([x + dx * l * 0.6, y + 1.5, z + dz * l * 0.6], [dx * l, 0, dz * l], 12, new Set([o.nome]));
    const lado = vao(1) > vao(-1) ? 1 : -1;
    const [atras, fora, alto] = o.camera;
    const de = [x - ax * atras + dx * lado * fora, 0, z - az * atras + dz * lado * fora];
    const para = [x + ax * o.mira[0], y + o.mira[1], z + az * o.mira[0]];
    de[1] = Math.max(chao(de[0], de[2]), y - 1) + alto;
    cameras.atualizar = () => {
      cameras.camera.fov = o.fov;
      cameras.camera.position.set(...de);
      cameras.camera.lookAt(...para);
      cameras.camera.updateMatrixWorld();
    };
    window.__alvo = c;
    if (jogo.vida) jogo.vida.gente.grupo.visible = false;
    return true;
  }
  jogo.indoPara = null;
  return false;
}, { nome, kmh, camera, mira, fov });

/** As ruas da cidade, com IMONT_CONSULTA='?cidade'. Uma ou mais: `CENA=arvore,poste`. Não diz onde foi. */
export async function quebraCidade({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  await pagina.waitForTimeout(4000);
  for (const nome of process.env.CENA?.split(',') ?? Object.keys(NA_CIDADE)) {
    const cena = NA_CIDADE[nome];
    if (!(await lancarNaCidade(pagina, nome, cena))) {
      console.log(nome, 'nenhuma por perto com a rua livre');
      continue;
    }
    // daqui em diante o relógio do jogo só anda quando o roteiro manda
    await pagina.evaluate(() => {
      const { jogo } = window.__imont;
      jogo.video.r.setAnimationLoop(null);
      jogo.video.automatica = false;
      jogo.hud.raiz.style.visibility = 'hidden';
      jogo.opcoes.espelhosNaTela = false;
    });
    await anotarToques(pagina);
    let agora = 0;
    for (const h of cena.horas) {
      const estado = await pagina.evaluate((dt) => {
        const t = window.__imont;
        if (dt > 0) t.simular(dt);
        t.jogo.quadro(0);
        const { passeio: p } = t.jogo;
        const { peca, objetos } = window.__alvo;
        const m = objetos.map((x) => p.quebra.mexidos.get(x)).find(Boolean);
        return { v: +(p.carro.velocidade * 3.6).toFixed(1), alvo: m ? (m.solto ? 'solto' : m.rombos.length ? 'aberto' : 'mexido') : 'em pé', andou: m ? +Math.hypot(m.agora.pos[0] - peca.x, m.agora.pos[2] - peca.z).toFixed(1) : 0, caidos: [...p.quebra.mexidos.values()].filter((x) => x.solto).length };
      }, h - agora);
      agora = h;
      await pagina.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await foto(`quebra-cidade-${nome}-${h.toFixed(2)}`);
      console.log(nome, h, JSON.stringify(estado), (await lerToques(pagina)).join('; '));
    }
  }
}

/** Com o relógio correndo: parado, andando a uns 60 km/h e derrubando. Diz o processador por quadro, o da quebra e o maior intervalo entre quadros. */
export async function custoQuebraCidade({ pagina }) {
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    window.__quebra = [];
    let soma = 0;
    const contar = (o, nome) => {
      const de = o[nome].bind(o);
      o[nome] = (...a) => { const antes = performance.now(); const r = de(...a); soma += performance.now() - antes; return r; };
    };
    contar(jogo.soltas, 'seguir');
    contar(jogo.soltas, 'atualizar');
    contar(jogo.passeio.quebra, 'passo');
    const quadro = jogo.quadro.bind(jogo);
    jogo.quadro = (...a) => { soma = 0; quadro(...a); window.__quebra.push(soma); };
    window.__imont.comandar({ freioMao: 1 });
  });
  await pagina.waitForTimeout(4000);
  const zerar = () => pagina.evaluate(() => { window.__quadros.splice(0); window.__quebra.splice(0); });
  const medir = async (nome) => {
    const linha = await pagina.evaluate(() => {
      const [q, k] = [window.__quadros.splice(0), window.__quebra.splice(0).sort((a, b) => a - b)];
      const vaos = q.slice(1).map((x, i) => x[0] - q[i][0]).sort((a, b) => a - b);
      const cpu = q.map((x) => x[1]).sort((a, b) => a - b);
      const [meio, p99] = [(l) => +l[l.length >> 1].toFixed(2), (l) => +l[Math.floor(l.length * 0.99)].toFixed(2)];
      const { jogo, estado } = window.__imont;
      return { quadros: q.length, vaoMeio: meio(vaos), vaoPior: +vaos.at(-1).toFixed(1), acimaDe34: vaos.filter((v) => v > 34).length, cpuMeio: meio(cpu), cpuPior: +cpu.at(-1).toFixed(1), quebraMedia: +(k.reduce((s, v) => s + v, 0) / k.length).toFixed(3), quebra99: p99(k), quebraPior: +k.at(-1).toFixed(2), corpos: jogo.passeio.mundo.sistema.GetNumBodies(), kmh: Math.round(estado.velocidade * 3.6), caidos: [...jogo.passeio.quebra.mexidos.values()].filter((m) => m.solto).length };
    });
    console.log(nome.padEnd(18), JSON.stringify(linha));
  };
  await zerar();
  await pagina.waitForTimeout(4000);
  await medir('parado');
  await pagina.evaluate(() => window.__imont.comandar(() => ({ frente: window.__imont.estado.velocidade < 16.7 ? 1 : 0.2 })));
  await zerar();
  await pagina.waitForTimeout(12000);
  await medir('andando');
  for (const nome of ['lixeira', 'arvore', 'poste', 'portao', 'muro']) {
    if (!(await lancarNaCidade(pagina, nome, NA_CIDADE[nome]))) continue;
    await zerar();
    await pagina.waitForTimeout(3000);
    await medir(`derrubando ${nome}`);
  }
}
