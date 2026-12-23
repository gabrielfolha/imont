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
      /** O meio de uma frente, visto do outro lado da rua. */
      frente(l, longe, lado, alto) {
        const [dx, dz] = [l.porta.x - l.x, l.porta.z - l.z];
        const t = Math.hypot(dx, dz) || 1;
        const [fx, fz] = [dx / t, dz / t];
        return { de: [l.porta.x + fx * longe - fz * lado, alto, l.porta.z + fz * longe + fx * lado], para: [l.porta.x - fx * 3, 1.8, l.porta.z - fz * 3], x: l.porta.x + fx * longe * 0.6, z: l.porta.z + fz * longe * 0.6, rumo: Math.atan2(fz, -fx) };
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
    const { casa } = jogo.casa;
    const { x, y, z, rumo } = casa.lugar;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const noMapa = ([u, v]) => [x + u * c + v * s, z - u * s + v * c];
    const [a, b, p] = [[4.6, -7.4], [-0.6, 4.5], [-6, -4.6]].map(noMapa);
    const r = window.__noite.frente(jogo.historia.cidade.marco('restaurante'), 15, 7, 1.7);
    return [{ nome: 'restaurante', ...r }, { nome: 'casa', x: p[0], z: p[1], rumo: rumo + Math.PI / 2, de: [a[0], 1.7, a[1]], para: [b[0], 2.2, b[1]] }];
  });
  return [
    carro('avenida', naRua(vias, 128, 200, 128, 600)),
    { nome: 'centro', x: -13.7, z: 121, rumo: -1.1, de: [-19.5, 1.7, 133.5], para: [6, 2.2, 122] },
    carro('rotatoria', naRua(vias, pts[k][0], pts[k][1], pequena.x, pequena.z)),
    carro('bairro', naRua(vias, -1276, -1540, -1276, -1700)),
    ...daqui,
  ];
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
  for (const l of await lugares(pagina)) {
    if (quais && !quais.includes(l.nome)) continue;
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
      const e = await na(pagina, () => { const { gpuMs, cpuMs, desenhos, triangulos, fps } = window.__imont.estado; return { gpuMs, cpuMs, desenhos, triangulos, fps, postes: window.__imont.jogo.noite?.quantos }; });
      console.log(l.nome.padEnd(12), HORAS[m] ?? m, `placa ${e.gpuMs?.toFixed(1)} ms, processador ${e.cpuMs.toFixed(1)} ms, ${e.fps.toFixed(0)} quadros/s, ${e.desenhos} desenhos, ${(e.triangulos / 1e6).toFixed(2)} M triângulos, ${e.postes} postes`);
    }
  }
}

/** O relógio corre das 18h20 às 19h50 em um minuto, com o carro andando: nenhum quadro pode engasgar quando as luzes acendem. */
export async function anoitecendo({ pagina }) {
  await chegar(pagina);
  const [avenida] = await lugares(pagina);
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
