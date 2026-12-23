// O jeito de andar no jogo de verdade: tiras de 12 quadros do manobrista, de lado, de frente e de costas, no mesmo instante de jogo.
// Abrir com IMONT_CONSULTA='?mundo'. Uma tira por caso, em ferramentas/saida/jogo-passos-*.png. Nada aqui imprime coordenada.
import { fileURLToPath } from 'node:url';
import { andarParado, comecarNaCalcada } from './roteiros-calcada.mjs';

const QUADROS = 12;
const [LARGO, ALTO] = [320, 460];

/** O que se manda antes da tira, por quantos segundos, o que se manda no segundo quadro dela e quanto ela dura. `lado` 1 é para onde a câmera está. */
const CASOS = {
  andando: { antes: { frente: 1 }, preparo: 2, dura: 0.87 },
  trotando: { antes: { frente: 1, correr: true }, preparo: 1.6, dura: 0.71 },
  arrancando: { antes: {}, preparo: 0.8, depois: { frente: 1 }, dura: 1.2 },
  parando: { antes: { frente: 1 }, preparo: 1.6, depois: {}, dura: 1.1 },
  freando: { antes: { frente: 1, correr: true }, preparo: 1.4, depois: {}, dura: 1.3 },
  virando: { antes: { frente: 1 }, preparo: 1.4, depois: { frente: -1 }, dura: 1.3 },
  esquina: { antes: { frente: 1 }, preparo: 1.4, depois: { lado: 1 }, dura: 1.1 },
};

/** Só ele na calçada, com três câmeras que andam junto, à mesma distância. */
const palco = () => {
  const { jogo } = window.__imont;
  const { aPe, vida } = jogo;
  const q = window.__cal.calcada(null, 16) ?? window.__cal.trecho();
  const rumo = Math.atan2(q.ux, q.uz);
  vida.gente.grupo.visible = false;
  aPe.multidao = { pessoas: [], outros: [], parados: () => [] };
  // na foto só entra o mundo: nem painel, nem mapa, nem nome de rua
  jogo.video.r.domElement.dataset.mundo = '';
  document.head.append(Object.assign(document.createElement('style'), { textContent: 'body *{visibility:hidden!important}body [data-mundo]{visibility:visible!important}' }));
  const { mundo } = jogo.passeio;
  // de lado, a câmera fica onde há mais espaço ao longo de todo o caminho
  const espaco = (l) => Math.min(...[0, 3, 6, 9].map((s) => {
    const [x, z] = [q.c[0] + q.ux * s, q.c[1] + q.uz * s];
    return mundo.livre([x, window.__cal.chao(x, z) + 1.1, z], [q.uz * l, 0, -q.ux * l], 3.4);
  }));
  const lado = espaco(1) >= espaco(-1) ? 1 : -1;
  const longe = Math.max(1.7, espaco(lado) - 0.25);
  const p = (window.__passos = { vista: 0, manda: {}, lado });
  jogo.entrada.andar = () => ({ frente: 0, correr: false, ...p.manda, lado: (p.manda.lado ?? 0) * lado });
  aPe.suavizar = () => undefined;
  aPe.enquadrar = (camera) => {
    const [x, y, z] = aPe.quem.pe;
    const [dx, dz] = [[q.uz * lado, -q.ux * lado], [q.ux, q.uz], [-q.ux, -q.uz]][p.vista];
    const d = p.vista ? 3.1 : longe;
    camera.fov = (Math.atan(1.12 / d) * 360) / Math.PI;
    camera.position.set(x + dx * d, y + 1.15, z + dz * d);
    camera.lookAt(x, y + 0.92, z);
    return true;
  };
  p.comecar = () => {
    p.manda = {};
    aPe.comecar({ x: q.c[0], z: q.c[1], rumo }, window.__cal.chao(q.c[0], q.c[1]));
    aPe.quem.porEm(q.c[0], q.c[1], rumo, window.__cal.chao(q.c[0], q.c[1]) + 1);
    aPe.camera.comecar(rumo);
  };
};

/** Junta as fotos numa imagem só: uma linha por vista. */
async function tira(pagina, nome, linhas) {
  const folha = await pagina.context().browser().newPage({ viewport: { width: LARGO * QUADROS, height: ALTO * linhas.length } });
  await folha.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${QUADROS},${LARGO}px)}img{display:block;width:${LARGO}px;height:${ALTO}px}</style>${linhas.flat().map((f) => `<img src="data:image/jpeg;base64,${f.toString('base64')}">`).join('')}`);
  await folha.screenshot({ path: fileURLToPath(new URL(`./saida/jogo-passos-${nome}.png`, import.meta.url)) });
  await folha.close();
}

async function filmar(pagina, nomes) {
  await comecarNaCalcada(pagina);
  await pagina.setViewportSize({ width: LARGO, height: ALTO });
  await pagina.evaluate(palco);
  for (const nome of nomes) {
    const { antes, preparo, depois, dura } = CASOS[nome];
    await pagina.evaluate(() => window.__passos.comecar());
    await andarParado(pagina, 0.6);
    await pagina.evaluate((c) => { window.__passos.manda = c; }, antes);
    await andarParado(pagina, preparo);
    const linhas = [[], [], []];
    for (let i = 0; i < QUADROS; i++) {
      for (const [v, l] of linhas.entries()) {
        await pagina.evaluate((n) => { window.__passos.vista = n; }, v);
        await andarParado(pagina, 0);
        l.push(await pagina.screenshot({ type: 'jpeg', quality: 88 }));
      }
      if (i === 0 && depois) await pagina.evaluate((c) => { window.__passos.manda = c; }, depois);
      await andarParado(pagina, dura / (QUADROS - 1));
    }
    await tira(pagina, nome, linhas);
    console.log('tira', nome);
  }
}

/** Andando, trotando, arrancando e parando. */
export const passos = ({ pagina }) => filmar(pagina, ['andando', 'trotando', 'arrancando', 'parando']);
/** Parando de uma corrida, dando meia-volta e virando a esquina. */
export const passosVirando = ({ pagina }) => filmar(pagina, ['freando', 'virando', 'esquina']);

/** Alguém passando colado na câmera: some em pontinhos, inteiro a partir de 1,15 m. */
export async function passosPerto({ pagina, foto }) {
  await comecarNaCalcada(pagina);
  await pagina.evaluate(() => {
    const { olhar } = window.__cal;
    const q = (window.__trecho = window.__cal.trecho());
    window.__imont.jogo.video.r.domElement.dataset.mundo = '';
    document.head.append(Object.assign(document.createElement('style'), { textContent: 'body *{visibility:hidden!important}body [data-mundo]{visibility:visible!important}' }));
    olhar([q.c[0], 1.55, q.c[1]], [q.c[0] + q.ux * 6, 1.35, q.c[1] + q.uz * 6], 56);
  });
  for (const longe of [1.6, 1.1, 0.9, 0.75, 0.55]) {
    await pagina.evaluate((d) => {
      const { vida } = window.__imont.jogo;
      const { c, ux, uz } = window.__trecho;
      const p = vida.gente.multidao.pessoas[6];
      const rumo = Math.atan2(-ux, -uz);
      p.largar(c[0] + ux * d + uz * 0.12, c[1] + uz * d - ux * 0.12, rumo);
      vida.gente.multidao.passantes?.delete(p);
      p.ficar(240, null, rumo);
      vida.gente.plantar(p);
    }, longe);
    await andarParado(pagina, 0.3);
    await foto(`passos-perto-${Math.round(longe * 100)}`);
  }
}

/** A câmera do jogo com o personagem de costas para uma parede, cada vez mais perto, e com parede do lado direito. */
export async function passosApertado({ pagina, foto }) {
  await comecarNaCalcada(pagina);
  const achou = await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const { mundo } = jogo.passeio;
    const { chao } = window.__cal;
    jogo.vida.gente.grupo.visible = false;
    const [cx, cz] = [jogo.aPe.quem.x, jogo.aPe.quem.z];
    const parede = (x, z, r) => mundo.livre([x, chao(x, z) + 1.4, z], [Math.sin(r), 0, Math.cos(r)], 6);
    // uma parede lisa: a mesma distância um metro para cada lado
    for (let d = 1; d < 40; d += 0.7) for (let a = 0; a < 6.28; a += 0.3) {
      const [x, z] = [cx + Math.sin(a) * d, cz + Math.cos(a) * d];
      for (let r = 0; r < 6.28; r += Math.PI / 16) {
        const l = [0, 1, -1].map((s) => parede(x + Math.cos(r) * s, z - Math.sin(r) * s, r));
        if (l[0] > 1.2 && l[0] < 4 && l.every((q) => Math.abs(q - l[0]) < 0.04)) return void (window.__parede = { x, z, r, longe: l[0] }) ?? true;
      }
    }
    return false;
  });
  if (!achou) throw new Error('não achei parede lisa por perto');
  for (const [nome, longe, vira] of [['costas-150', 1.5, 0], ['costas-80', 0.8, 0], ['costas-50', 0.5, 0], ['lado', 0.35, Math.PI / 2]]) {
    await pagina.evaluate(([d, v]) => {
      const { aPe } = window.__imont.jogo;
      const { x, z, r, longe: l } = window.__parede;
      const [px, pz] = [x + Math.sin(r) * (l - d), z + Math.cos(r) * (l - d)];
      // de costas para a parede, ou andando com ela à direita
      const rumo = r + Math.PI - v;
      aPe.comecar({ x: px, z: pz, rumo }, window.__cal.chao(px, pz));
      aPe.quem.porEm(px, pz, rumo, window.__cal.chao(px, pz) + 1);
      aPe.camera.comecar(rumo);
    }, [longe, vira]);
    await andarParado(pagina, 1.6);
    await foto(`passos-apertado-${nome}`);
  }
}
