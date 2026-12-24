// A cidade de noite: seis lugares em quatro horas, o custo na placa de vídeo e os quadros enquanto escurece.
// Abrir com IMONT_CONSULTA='?mundo'. LUGARES=avenida,centro e HORAS=1170,1260 tiram só esses. Nada aqui imprime onde fica a casa.
import { lerGrafo, naRua } from './roteiros-cidade.mjs';

const HORAS = { 900: '15h00', 1110: '18h30', 1170: '19h30', 1260: '21h00', 1470: '00h30' };
const na = (pagina, f, dado) => pagina.evaluate(f, dado);

async function chegar(pagina) {
  if (await na(pagina, () => window.__imont.jogo.tela !== 'jogando')) await pagina.keyboard.press('Enter');
  await pagina.waitForFunction(() => window.__imont.jogo.historia && window.__imont.jogo.tela === 'jogando', null, { timeout: 60_000, polling: 100 });
  await na(pagina, () => {
    const { jogo } = window.__imont;
    if (jogo.aPe.fora) jogo.aPe.zerar();
    window.__imont.comandar({ freioMao: 1 });
    jogo.hud.raiz.style.visibility = 'hidden';
    jogo.video.automatica = false;
    jogo.opcoes.espelhosNaTela = false;
    const { enquadrar, suavizar } = jogo.aPe;
    const chao = (x, z) => jogo.passeio.mundo.alturaAbaixo(x, 600, z, 800) ?? jogo.consulta.altura(x, z);
    window.__noite = {
      hora(m) {
        jogo.historia.rotina.dia.minuto = m;
        jogo.luz.mostrar(m);
      },
      /** Câmera parada; as alturas contam do chão. */
      olhar(de, para, fov = 58) {
        const [a, b] = [de, para].map(([x, y, z]) => [x, chao(x, z) + y, z]);
        jogo.aPe.suavizar = () => undefined;
        jogo.aPe.enquadrar = (camera) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(...a); camera.lookAt(...b); return true; };
      },
      soltar() {
        jogo.aPe.enquadrar = enquadrar;
        jogo.aPe.suavizar = suavizar;
      },
    };
  });
}

/** Cada lugar: onde o carro para, e a câmera, que é a de trás do carro quando não se diz outra. */
async function lugares(pagina) {
  const { nos, vias } = lerGrafo();
  const pequena = nos.filter((n) => n.tipo === 2).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  const t = pequena.vias.map((k) => vias[k]).find((v) => !v.mao && v.comprimento > 45) ?? vias[pequena.vias[0]];
  const pts = nos[t.b] === pequena ? [...t.pts].reverse() : t.pts;
  let [k, falta] = [0, 34];
  while (k < pts.length - 2 && falta > 0) falta -= Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]), k++;
  const carro = (nome, [x, z, rumo]) => ({ nome, x, z, rumo });
  const daqui = await na(pagina, () => {
    const { jogo } = window.__imont;
    // dos dois lotes a frente fica em z = 0, com a rua em z negativo
    const visto = (nome, { x, z, rumo }, ...pontos) => {
      const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
      const [a, b, p] = pontos.map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]);
      return { nome, x: p[0], z: p[1], rumo: rumo + Math.PI / 2, de: [a[0], 1.7, a[1]], para: [b[0], 2.2, b[1]] };
    };
    return [visto('restaurante', jogo.lote.casa.lugar, [11, -14], [-3, 2], [-14, -9]), visto('casa', jogo.casa.casa.lugar, [4.6, -7.4], [-0.6, 4.5], [-6, -4.6])];
  });
  return { vias, todos: [
    carro('avenida', naRua(vias, 128, 200, 128, 600)),
    { nome: 'centro', x: -13.7, z: 121, rumo: -1.1, de: [-19.5, 1.7, 133.5], para: [6, 2.2, 122] },
    carro('rotatoria', naRua(vias, pts[k][0], pts[k][1], pequena.x, pequena.z)),
    carro('bairro', naRua(vias, -1276, -1540, -1276, -1700)),
    ...daqui,
    // no semáforo da avenida, a uma quadra: a lâmpada acesa tem de se ver daqui
    carro('semaforo', naRua(vias, 128, 285, 128, 100)),
    // PONTO=x,z: de qualquer lugar da cidade, visto de cima e de lado
    ...(process.env.PONTO ? [process.env.PONTO.split(',').map(Number)].map(([x, z]) => ({ nome: 'ponto', x: x + 14, z: z + 14, rumo: 0, de: [x - 7, 5, z + 7], para: [x, 0, z] })) : []),
  ] };
}

/** Uma rua de lâmpada de sódio perto daqui, vista de um poste para o seguinte. */
async function noSodio(pagina, vias, l) {
  const p = await na(pagina, ({ x, z }) => {
    const s = [...window.__imont.jogo.cidade.emPe()].filter((q) => q.nome === 'poste' && q.luz === 'sodio');
    const longe = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const bons = s.filter((a) => s.filter((b) => a !== b && longe(a, b) < 90).length >= 3).sort((a, b) => longe(a, { x, z }) - longe(b, { x, z }));
    const a = bons[0];
    const b = a && s.filter((q) => q !== a && longe(a, q) > 15).sort((q, r) => longe(a, q) - longe(a, r))[0];
    return a && { de: [a.x - a.dx * 4, a.z - a.dz * 4], para: [b.x - b.dx * 4, b.z - b.dz * 4] };
  }, l);
  if (!p) return l;
  const [x, z, rumo] = naRua(vias, ...p.de, ...p.para);
  return { ...l, x, z, rumo };
}

const esperar = async (pagina, ms = 2500) => {
  await pagina.waitForTimeout(ms);
  await pagina.waitForFunction(() => window.__imont.jogo.cidade.tarefas.length === 0, null, { timeout: 20_000, polling: 200 }).catch(() => undefined);
};

/** Os seis lugares, nas horas pedidas, com o custo de cada quadro ao lado. */
export async function noite({ pagina, foto }) {
  await chegar(pagina);
  const quais = process.env.LUGARES?.split(',');
  const horas = (process.env.HORAS ?? '1110,1170,1260,1470').split(',').map(Number);
  const camera = process.env.CAMERA ?? 'atras';
  const { vias, todos } = await lugares(pagina);
  for (let l of todos) {
    if (quais && !quais.includes(l.nome)) continue;
    if (l.nome === 'bairro') {
      await na(pagina, (l) => window.__imont.ir(l.x, l.z, l.rumo), l);
      l = await noSodio(pagina, vias, l);
    }
    await na(pagina, async (l) => {
      const v = window.__noite;
      v.soltar();
      await window.__imont.ir(l.x, l.z, l.rumo);
    }, l);
    await na(pagina, ({ l, camera }) => (l.de ? window.__noite.olhar(l.de, l.para) : window.__imont.camera(camera)), { l, camera });
    await na(pagina, (m) => window.__noite.hora(m), horas[0]);
    await esperar(pagina);
    for (const m of horas) {
      await na(pagina, (m) => window.__noite.hora(m), m);
      await pagina.waitForTimeout(process.env.MEDIR ? 5000 : 1100);
      await foto(`noite-${l.nome}-${HORAS[m] ?? m}${camera === 'atras' || l.de ? '' : `-${camera}`}`);
      const e = await na(pagina, () => { const { gpuMs, cpuMs, desenhos, triangulos, fps } = window.__imont.estado; return { gpuMs, cpuMs, desenhos, triangulos, fps, luzes: JSON.stringify({ ...window.__imont.jogo.noite?.quantos, lampioes: [...window.__imont.jogo.cidade.lojas?.todas() ?? []].filter((q) => q.alto).length }) }; });
      console.log(l.nome.padEnd(12), HORAS[m] ?? m, `placa ${e.gpuMs?.toFixed(1)} ms, processador ${e.cpuMs.toFixed(1)} ms, ${e.fps.toFixed(0)} quadros/s, ${e.desenhos} desenhos, ${(e.triangulos / 1e6).toFixed(2)} M triângulos, ${e.luzes}`);
    }
  }
}

/** O relógio corre das 18h20 às 19h50 em um minuto, com o carro andando: nenhum quadro pode engasgar quando as luzes acendem. */
export async function anoitecendo({ pagina }) {
  await chegar(pagina);
  const { todos: [avenida] } = await lugares(pagina);
  await na(pagina, (l) => window.__imont.ir(l.x, l.z, l.rumo), avenida);
  await na(pagina, () => window.__noite.hora(1095));
  await esperar(pagina, 6000);
  await na(pagina, () => {
    window.__quadros.length = 0;
    const { jogo } = window.__imont;
    const quadro = jogo.quadro.bind(jogo);
    const de = performance.now();
    jogo.quadro = (...a) => {
      jogo.historia.rotina.dia.minuto = 1095 + ((performance.now() - de) / 1000) * 2;
      return quadro(...a);
    };
  });
  await pagina.waitForTimeout(50_000);
  const saida = await na(pagina, () => {
    const q = window.__quadros;
    const ms = q.slice(1).map(([t], i) => t - q[i][0]);
    return { quadros: ms.length, pior: Math.max(...ms), lentos: ms.filter((v) => v > 34).length, cpuPior: Math.max(...q.map((x) => x[1])), minuto: window.__imont.jogo.historia.rotina.dia.minuto, programas: window.__imont.jogo.video.r.info.programs.length };
  });
  console.log('anoitecendo', JSON.stringify(saida));
}

/** Quanto a luz rente ao chão clareia de verdade, em cima das lâmpadas mais perto da câmera: a cor na tela sem ela, com ela, e com o chão dela mais alto ou mais baixo. */
export async function rente({ pagina, foto }) {
  await chegar(pagina);
  const { todos } = await lugares(pagina);
  for (const nome of (process.env.LUGARES ?? 'rotatoria,restaurante').split(',')) {
    const l = todos.find((q) => q.nome === nome);
    await na(pagina, async (l) => { window.__noite.soltar(); await window.__imont.ir(l.x, l.z, l.rumo); }, l);
    await na(pagina, (l) => { if (l.de) window.__noite.olhar(l.de, l.para); else window.__imont.camera('atras'); window.__noite.hora(1260); }, l);
    await esperar(pagina);
    const saida = await na(pagina, () => {
      const { jogo } = window.__imont;
      const { noite, video: { r }, cameras: { camera } } = jogo;
      const { mapa } = noite;
      const gl = r.getContext();
      const v = mapa.constructor.valores;
      const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      const { x, y, z } = camera.position;
      const fotografar = mapa.fotografar.bind(mapa);
      let [sobe, sem] = [0, false];
      mapa.fotografar = (...a) => { const n = noite.dasLojas.instanceCount; if (sem) noite.dasLojas.instanceCount = 0; const f = fotografar(...a); noite.dasLojas.instanceCount = n; v.liga.w += sobe; return f; };
      const na = (p) => { const c = new Uint8Array(4); gl.readPixels(Math.round((p.x * 0.5 + 0.5) * w), Math.round((p.y * 0.5 + 0.5) * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); return [...c].slice(0, 3).join(); };
      const luzes = [...jogo.cidade.lojas.todas()].map((q) => ({ q, p: camera.position.clone().set(q.x + 0.6, q.y, q.z).project(camera), longe: Math.hypot(q.x - x, q.z - z) }))
        .filter(({ p, longe }) => Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95 && p.z < 1 && longe < 60).sort((a, b) => a.longe - b.longe).slice(0, 12);
      const ver = () => { jogo.quadro(0); return luzes.map(({ p }) => na(p)); };
      sem = true;
      const colunas = { sem: ver() };
      sem = false;
      for (const s of [0, -2, -1, 1, 2]) { sobe = s; colunas[`com${s}`] = ver(); }
      mapa.fotografar = fotografar;
      return { olho: +y.toFixed(2), exposicao: r.toneMappingExposure, luzes: luzes.map(({ q, p, longe }, i) => ({ longe: +longe.toFixed(1), tela: [Math.round((p.x * 0.5 + 0.5) * w), Math.round((0.5 - p.y * 0.5) * h)], y: +(q.y - y).toFixed(2), cor: q.cor.map((k) => +k.toFixed(2)).join(), alto: q.alto, apaga: q.apaga, ...Object.fromEntries(Object.entries(colunas).map(([k, c]) => [k, c[i]])) })) };
    });
    await foto(`noite-rente-${nome}`);
    console.log(nome, 'olho', saida.olho, 'exposição', saida.exposicao);
    for (const q of saida.luzes) console.log(JSON.stringify(q));
  }
}

/** Quanto custa cada parte da noite na placa de vídeo: tira uma por vez, com o carro parado. Rodar em proporção 2, com IMONT_SEM_LIMITE=1. */
export async function custo({ pagina }) {
  await chegar(pagina);
  const { vias, todos } = await lugares(pagina);
  for (const nome of (process.env.LUGARES ?? 'avenida,bairro').split(',')) {
    let l = todos.find((q) => q.nome === nome);
    if (nome === 'bairro') {
      await na(pagina, (l) => window.__imont.ir(l.x, l.z, l.rumo), l);
      l = await noSodio(pagina, vias, l);
    }
    await na(pagina, async (l) => { await window.__imont.ir(l.x, l.z, l.rumo); window.__imont.camera('atras'); window.__noite.hora(1260); }, l);
    await esperar(pagina, 5000);
    for (const parte of ['tudo', 'sem luz da rua', 'sem farol', 'sem clarões', 'sem luzes ao longe', 'sem fotografar', 'sem nada disso', 'tudo', 'de dia']) {
      await na(pagina, (parte) => {
        const { jogo } = window.__imont;
        const { noite, video: { r } } = jogo;
        const Mapa = noite.mapa.constructor;
        window.__volta?.();
        const volta = [];
        const sem = (p) => parte === p || parte === 'sem nada disso';
        const trocar = (o, k, v) => { const antes = o[k]; o[k] = v; volta.push(() => { o[k] = antes; }); };
        if (sem('sem luz da rua')) { const { ligar } = Mapa; trocar(Mapa, 'ligar', () => ligar(0)); }
        if (sem('sem farol')) { const { render } = r; trocar(r, 'render', (cena, camera) => { cena.traverse((o) => { if (o.isSpotLight) o.intensity = 0; }); render.call(r, cena, camera); }); }
        if (sem('sem clarões')) { for (const c of [...noite.claroes, noite.carros.clarao]) { c.layers.disableAll(); volta.push(() => c.layers.enable(0)); } }
        if (sem('sem luzes ao longe')) { noite.aoLonge.pontos.layers.disableAll(); volta.push(() => noite.aoLonge.pontos.layers.enable(0)); }
        if (sem('sem fotografar')) trocar(noite.mapa, 'fotografar', () => 0);
        window.__volta = () => volta.forEach((f) => f());
        window.__noite.hora(parte === 'de dia' ? 900 : 1260);
      }, parte);
      await pagina.waitForTimeout(2500);
      const [placa, fps] = await na(pagina, async () => {
        const soma = [0, 0];
        for (let k = 0; k < 8; k++) { await new Promise((f) => setTimeout(f, 500)); const { gpuMs, fps } = window.__imont.estado; soma[0] += gpuMs / 8; soma[1] += fps / 8; }
        return soma;
      });
      console.log(nome.padEnd(10), parte.padEnd(20), `placa ${placa.toFixed(1)} ms, ${fps.toFixed(0)} quadros/s (${(1000 / fps).toFixed(1)} ms por quadro)`);
    }
  }
}
