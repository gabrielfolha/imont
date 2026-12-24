// A câmera de ré, os espelhos e o mouse. Mesmo formato de roteiros-jogo.mjs.
import { fluidez } from './roteiros-jogo.mjs';
import { lugares, mundoUnico } from './roteiros-unico.mjs';

/** Dois carros atrás do que se dirige, com a frente a `longe` metros do para-choque dele, cada um tantos metros para a esquerda. */
const porAtras = (pagina, longe, lados = [1.5, -1.5]) => pagina.evaluate(([d, l]) => {
  const { jogo } = window.__imont;
  const partida = jogo.partida ?? jogo.passeio;
  const { pos: [x, y, z], rot } = partida.dele.objeto;
  const rumo = 2 * Math.atan2(rot[1], rot[3]);
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const f = partida.ficha;
  partida.frota.carros.filter((o) => o !== partida.dele).slice(0, 2).forEach((o, i) => {
    const g = o.carro.ficha;
    const [a, b] = [l[i], -(f.comprimento - f.entreEixos / 2 - f.balancoDianteiro) - d - g.entreEixos / 2 - g.balancoDianteiro];
    o.carro.colocar([x + a * c + b * s, y + 0.01, z - a * s + b * c], rot);
    partida.frota.saltar(o);
  });
}, [longe, lados]);

/** Põe o carro no meio da rua, parado e com o volante assim, na ré ou para a frente. */
const parar = (pagina, volante, re) => pagina.evaluate(([v, r]) => {
  const t = window.__imont;
  t.comandar({ volante: v, freioMao: 1 });
  const { cambio } = t.jogo.partida ?? t.jogo.passeio;
  if ((cambio.marcha === 'R') !== r) cambio.alternarRe(0);
}, [volante, re]);

/** Volta os três espelhos ao que eram: 36 e 46 graus, virados para fora, e sem crescer na ré. */
const comoAntes = (pagina) => pagina.evaluate(() => {
  const { espelhos: r } = window.__imont.jogo;
  const antigos = [[36, 0.12, -0.105], [46, 0, -0.045], [36, -0.12, -0.105]];
  r.espelhos.forEach((e, i) => {
    const [graus, x, y] = antigos[i];
    e.camera.zoom = 1;
    e.camera.fov = (2 * Math.atan(Math.tan((graus * Math.PI) / 360) / e.camera.aspect) * 180) / Math.PI;
    e.camera.updateProjectionMatrix();
    e.direcao.set(x, y, -1).normalize();
  });
  const mostrar = r.desenharNaTela.bind(r);
  r.desenharNaTela = (...a) => {
    const { cresceu } = r;
    r.cresceu = 0;
    mostrar(...a);
    r.cresceu = cresceu;
  };
});

/** Os espelhos antes e depois, com um carro de cada lado a 1 m e a 3 m, indo para a frente e na ré. */
export async function espelhosDistancia({ pagina, foto }) {
  await pagina.evaluate(async (id) => { const t = window.__imont; t.comandar({}); t.missao(0); if (id) { await t.carro(id); t.missao(0); } t.por(0, 6, 0); }, process.env.CARRO ?? '');
  for (const quando of ['depois', 'antes']) {
    if (quando === 'antes') await comoAntes(pagina);
    for (const re of [false, true]) {
      await parar(pagina, 0, re);
      for (const longe of [1, 3]) {
        await porAtras(pagina, longe);
        await pagina.waitForTimeout(1300);
        await foto(`espelhos-${quando}-${re ? 're' : 'frente'}-${longe}m`);
      }
    }
    await pagina.evaluate(() => window.__imont.camera('motorista'));
    await pagina.waitForTimeout(900);
    await foto(`espelhos-${quando}-motorista`);
    await pagina.evaluate(() => window.__imont.camera('atras'));
  }
}

/** O espelho direito na ré: num carro que o inclina, no mesmo com a opção desligada e num que não tem isso. */
export async function espelhoNaRe({ pagina, foto }) {
  for (const [id, quer, nome] of [['lumiar-s5', true, 'inclina'], ['lumiar-s5', false, 'desligado'], ['lumiar4', true, 'normal']]) {
    await pagina.evaluate(async ([c, q]) => { const t = window.__imont; t.comandar({}); t.missao(0); await t.carro(c); t.missao(0); t.por(0, 6, 0); t.jogo.opcoes.espelhoBaixa = q; }, [id, quer]);
    await porAtras(pagina, 1);
    await parar(pagina, 0, true);
    await pagina.waitForTimeout(1600);
    console.log(nome.padEnd(10), 'inclinou', await pagina.evaluate(() => window.__imont.jogo.espelhos.baixou.toFixed(2)));
    await foto(`espelho-re-${nome}`);
  }
}

/** A câmera de ré e o espelho direito na rua de verdade, ao volante do carro dele. Abrir com IMONT_CONSULTA='?mundo'. */
export async function reNaCidade({ pagina, foto }) {
  await pagina.evaluate(() => { const { jogo } = window.__imont; if (jogo.tela !== 'jogando') jogo.pausar(false); if (jogo.historia.celular.aberto) jogo.historia.celular.alternar(false); jogo.aPe.zerar(); window.__imont.comandar({ freioMao: 1 }); });
  const ler = async (nome) => {
    await pagina.waitForTimeout(1800);
    const { fps, cpuMs, gpuMs } = await pagina.evaluate(() => window.__imont.estado);
    const { inclinou, camera } = await pagina.evaluate(() => ({ inclinou: window.__imont.jogo.espelhos.baixou.toFixed(2), camera: !!document.querySelector('.cameraRe.ligada') }));
    console.log(`${nome.padEnd(22)} câmera de ré ${camera ? 'acesa' : 'apagada'}, espelho ${inclinou}; fps ${fps.toFixed(0)}, cpu ${cpuMs.toFixed(1)}, placa ${gpuMs?.toFixed(1)} ms`);
    await foto(`mundo-re-${nome.replaceAll(' ', '-')}`);
  };
  for (const [id, quer, nome] of [['lumiar-s5', true, 'inclina'], ['lumiar-s5', false, 'desligado'], ['lumiar4', true, 'normal']]) {
    await pagina.evaluate(async ([c, q]) => {
      const { jogo, ir, camera } = window.__imont;
      if (jogo.passeio.ficha.id !== c) await jogo.porCima.trocarCarro(c);
      jogo.opcoes.espelhoBaixa = q;
      camera('atras');
      const { ruas } = jogo.historia.cidade;
      const l = jogo.historia.cidade.marco('restaurante');
      const r = ruas.perto(l.x, l.z);
      const e = ruas.eixo(r.peca, r.s);
      await ir(e.x, e.z, e.rumo);
    }, [id, quer]);
    await pagina.waitForTimeout(600);
    await parar(pagina, 0, false);
    if (nome === 'inclina') await ler('para a frente');
    await porAtras(pagina, 1);
    await parar(pagina, 0, true);
    await ler(nome);
    if (nome === 'desligado') continue;
    await parar(pagina, 0.7, true);
    await pagina.evaluate(() => window.__imont.camera('motorista'));
    await ler(`${nome} motorista`);
  }
  await parar(pagina, 0, false);
}

/** A câmera de ré com o volante reto, a meio curso e no batente, de fora e ao volante, e um pedaço de cada carro. */
export async function cameraRe({ pagina, foto }) {
  await pagina.evaluate(() => { const t = window.__imont; t.comandar({}); t.missao(0); t.por(0, 6, 0); });
  for (const [volante, camera, nome, carro] of [[0, 'atras', 'reta', false], [0.6, 'atras', 'volante', false], [0, 'atras', 'carro-1m', true], [-1, 'motorista', 'batente', true]]) {
    await pagina.evaluate((c) => window.__imont.camera(c), camera);
    // um bem atrás, a 1 m, e o outro longe, fora da conta
    await porAtras(pagina, carro ? 1 : 14, [0.25, carro ? -1.8 : -1.5]);
    await parar(pagina, volante, true);
    await pagina.waitForTimeout(1300);
    await foto(`re-${nome}`);
  }
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(400);
  await foto('re-painel');
  await pagina.keyboard.press('KeyT');
  await parar(pagina, 0, false);
  await pagina.waitForTimeout(300);
  console.log('fora da ré:', await pagina.evaluate(() => (document.querySelector('.cameraRe.ligada') ? 'CONTINUA ACESA' : 'apagada')));
  await pagina.evaluate(() => window.__imont.camera('atras'));
  const carros = (process.env.CARROS ?? 'hatch91,major,norte,carreto,picolo,tufao').split(',');
  for (const id of carros) {
    await pagina.evaluate(async (c) => { const t = window.__imont; await t.carro(c); t.missao(0); t.por(0, 6, 0); }, id);
    await porAtras(pagina, 1.6);
    await parar(pagina, 0.6, true);
    await pagina.waitForTimeout(1500);
    const caixa = await pagina.evaluate(() => { const { x, y, width, height } = document.querySelector('.cameraRe').getBoundingClientRect(); return { x, y, width, height }; });
    await pagina.screenshot({ path: new URL(`saida/jogo-re-carro-${id}.png`, import.meta.url).pathname, clip: caixa });
  }
}

/** Quanto custa a ré para a placa de vídeo, parada, devagar e depressa, com a câmera e sem ela. */
export async function medirRe({ pagina }) {
  await pagina.evaluate(() => { const t = window.__imont; t.jogo.video.automatica = false; t.comandar({}); t.missao(0); t.por(0, 6, 0); });
  const ler = async (nome) => {
    await pagina.waitForTimeout(3000);
    const { fps, cpuMs, gpuMs, desenhos } = await pagina.evaluate(() => window.__imont.estado);
    console.log(nome.padEnd(34), `fps ${fps.toFixed(1)}  cpu ${cpuMs.toFixed(2)} ms  placa ${gpuMs?.toFixed(2)} ms  desenhos ${desenhos}`);
  };
  for (const camera of ['atras', 'motorista']) {
    await pagina.evaluate((c) => window.__imont.camera(c), camera);
    await parar(pagina, 0, false);
    await ler(`${camera}, para a frente`);
    await parar(pagina, 0, true);
    await ler(`${camera}, ré com a câmera`);
    // o rodízio da ré depressa, sem sair do lugar
    await pagina.evaluate(() => { const { rodizio } = window.__imont.jogo; const { vez } = rodizio; rodizio.vez = (_, re) => vez.call(rodizio, 3, re); });
    await ler(`${camera}, ré depressa com a câmera`);
    await pagina.evaluate(() => { const { jogo } = window.__imont; delete jogo.rodizio.vez; jogo.opcoes.cameraRe = false; });
    await ler(`${camera}, ré sem a câmera`);
    await pagina.evaluate(() => { window.__imont.jogo.opcoes.cameraRe = true; });
  }
}

/** O mouse de verdade: a dica, o clique que prende, o olhar, a volta sozinha, o Esc e a setinha que some. */
export async function mouse({ pagina, foto }) {
  await pagina.evaluate(() => { const t = window.__imont; t.comandar({}); t.missao(0); t.por(0, 6, 0); t.comandar(null); t.jogo.continuar(); });
  const { width, height } = pagina.viewportSize();
  const estado = () => pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const d = jogo.cameras.camera.getWorldDirection(jogo.modelo.grupo.position.clone());
    return { tela: jogo.tela, preso: !!document.pointerLockElement, setinha: jogo.video.r.domElement.style.cursor || 'aparece', olhar: Math.round((Math.atan2(d.x, d.z) * 180) / Math.PI), aviso: document.querySelector('.aviso.visivel')?.textContent ?? '' };
  });
  const diz = async (nome) => console.log(nome.padEnd(26), JSON.stringify(await estado()));
  const mexer = async (n, dx) => { for (let i = 0; i < n; i++) { await pagina.mouse.move(width / 2 + dx * (i + 1), height / 2); await pagina.waitForTimeout(16); } };
  await pagina.waitForTimeout(6500);
  await mexer(6, 8);
  await pagina.waitForTimeout(120);
  await diz('mexeu solto');
  await foto('mouse-dica');
  await pagina.waitForTimeout(2300);
  await diz('parado 2 s');
  await pagina.mouse.click(width / 2, height / 2);
  await pagina.waitForTimeout(400);
  await diz('clicou');
  await mexer(20, 12);
  await diz('olhou em volta');
  await foto('mouse-olhando');
  await pagina.keyboard.down('KeyW');
  await pagina.waitForTimeout(6000);
  await diz('andou 6 s');
  await pagina.keyboard.up('KeyW');
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(300);
  await diz('abriu os ajustes');
  await pagina.keyboard.press('KeyT');
  await pagina.waitForTimeout(400);
  await diz('fechou os ajustes');
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(500);
  await diz('Esc');
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(300);
  await diz('outro Esc');
}

/**
 * Tudo numa ida só: a abertura, a placa de vídeo, as fotos da ré e dos espelhos, o mouse e, com o tempo que sobrar até
 * MINUTOS, o mundo único com a ré engatada em duas janelas. Uma parte que falha não leva as outras. PARTES escolhe
 * algumas, separadas por vírgula.
 */
export async function conferirRe({ pagina, foto }) {
  const inicio = Date.now();
  const sobra = () => Number(process.env.MINUTOS ?? 5) - (Date.now() - inicio) / 60_000;
  const pedidas = process.env.PARTES?.split(',');
  const parte = async (nome, fazer, precisa = 0.3) => {
    if (pedidas && !pedidas.includes(nome)) return;
    if (sobra() < precisa) return console.log(`== ${nome}: pulado, faltam ${sobra().toFixed(1)} min`);
    console.log(`== ${nome}`);
    try {
      await fazer();
    } catch (e) {
      console.log(`FALHOU: ${e.message.split('\n')[0]}`);
      await foto(`falhou-${nome}`);
    }
  };
  const abrir = async (consulta = '?fases') => {
    // com um jogador de verdade no meio da manobra, a página pergunta antes de sair
    await pagina.evaluate(() => window.__imont.comandar({}));
    await pagina.goto(new URL(`/imont/${consulta}`, pagina.url()).href);
    await pagina.waitForFunction(() => window.__imont, null, { timeout: 60_000 });
    await pagina.waitForTimeout(800);
  };
  await parte('abertura', () => fluidez({ pagina, foto }));
  await parte('placa', async () => { await abrir(); await medirRe({ pagina }); });
  await parte('camera', async () => { await abrir(); await cameraRe({ pagina, foto }); });
  await parte('espelhos', async () => { await abrir(); await espelhosDistancia({ pagina, foto }); });
  await parte('mouse', async () => { await abrir(); await mouse({ pagina, foto }); });
  await parte('lugares', async () => {
    process.env.RE = '1';
    for (const [width, height] of [[1280, 705], [1440, 900]]) {
      await pagina.setViewportSize({ width, height });
      await abrir('?mundo');
      await lugares({ pagina, foto });
    }
  }, 1);
  await parte('mundo', async () => { await abrir('?mundo'); await mundoUnico({ pagina, foto }); }, 1);
}
