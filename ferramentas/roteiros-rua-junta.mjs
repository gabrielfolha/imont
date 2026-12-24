// O trânsito e a gente iguais para todos: duas, três e seis janelas na mesma rua, e o amigo que entra num prédio fechado aqui.
// Uso: IMONT_CONSULTA='?local' node ferramentas/foto-jogo.mjs juntoRua 1100 700 1   (e juntoLonge, juntoTres, juntoSeis, juntoCinco, juntoNasce, juntoPredio)
import { botao, esperar, fim, juntar, medidas, n, naRua, naSala, por, segunda } from './roteiros-junto.mjs';

const saida = (nome) => new URL(`./saida/jogo-${nome}.png`, import.meta.url).pathname;
const [NOMES, PEQUENA] = [['ana', 'beto', 'caio', 'duda', 'enzo', 'fabi'], { width: 640, height: 400 }];

/** Anota, a cada quadro, o que está na rua desta janela, e o que surgiu ou sumiu à vista de quem joga nela. */
const vigiar = (p) => p.evaluate(() => {
  const { jogo } = window.__imont;
  const v = (window.__vigia = { surgiu: [], sumiu: [], amostras: [], vaos: [], lentos: [], cheios: [], estreias: [], cpus: [], amostrar: true, fim: false });
  let antes = null;
  let quadro = 0;
  // quanto o processador trabalhou em cada quadro do jogo: o resto da demora é da placa ou de outra janela
  let cpu = 0;
  let partes = {};
  let deAntes = {};
  const soltar = [];
  const medir = (o, nome, conta) => {
    const [original, propria] = [o?.[nome], o && Object.hasOwn(o, nome)];
    if (!original) return;
    o[nome] = function (...a) {
      const antes = performance.now();
      const r = original.apply(this, a);
      conta(performance.now() - antes);
      return r;
    };
    soltar.push(() => (propria ? (o[nome] = original) : delete o[nome]));
  };
  medir(jogo, 'quadro', (ms) => (cpu = Math.max(cpu, ms)));
  // o que chegou à placa num quadro demorado: programas novos, malhas e texturas
  const { r } = jogo.video;
  const naPlaca = () => ({ programas: r.info.programs.length, malhas: r.info.memory.geometries, texturas: r.info.memory.textures });
  let tinha = naPlaca();
  /** Que malhas da cena usam estes programas. */
  const deQuem = (novos) => {
    const usam = new Map(novos.map((q) => [q, []]));
    jogo.cena.traverse((o) => {
      for (const m of [o.material ?? []].flat()) for (const q of r.properties.get(m)?.programs?.values() ?? []) if (usam.has(q)) {
        const pais = [];
        for (let a = o; a && a !== jogo.cena; a = a.parent) pais.push(a.name || a.type);
        usam.get(q).push(`${o.isInstancedMesh ? 'copias ' : ''}${o.isBatchedMesh ? 'lote ' : ''}${pais.join('<')}`);
      }
    });
    return [...usam].map(([q, l]) => `${q.name || 'sem nome'} ${q.cacheKey.length} usado por ${l.length}: ${l[0] ?? 'ninguém na cena'}`);
  };
  // de que foi feito cada quadro demorado
  for (const [o, nome, chave] of [[jogo.vida.elenco, 'criar', 'criar'], [r, 'compile', 'compilar'], [r.shadowMap, 'render', 'sombra'], [jogo.junto, 'quadro', 'junto'], [jogo.cidade, 'atualizar', 'cidade'], [jogo.passeio, 'avancar', 'fisica'], [jogo, 'viver', 'viver'], [jogo.vida, 'desenhar', 'vida'], [r, 'render', 'placa'], [jogo.interiores, 'passo', 'interiores']]) medir(o, nome, (ms) => (partes[chave] = (partes[chave] ?? 0) + ms));
  v.soltar = () => soltar.forEach((f) => f());
  const inicio = performance.now();
  const laco = (t) => {
    if (v.fim) return;
    if (quadro) v.vaos.push(t - quadro);
    // o trabalho de um quadro atrasa o seguinte: vale a conta dos dois
    if (quadro) v.lentos.push([Math.round(t - quadro), +(v.cpus.at(-1) ?? 0).toFixed(1), +cpu.toFixed(1), +((performance.now() - inicio) / 1000).toFixed(1), Object.fromEntries([deAntes, partes].flatMap((q, i) => Object.entries(q).filter(([, ms]) => ms > 4).map(([k, ms]) => [i ? k : `${k}-antes`, Math.round(ms)])))]);
    v.cpus.push(cpu);
    const tem = naPlaca();
    if (tem.programas > tinha.programas) v.estreias.push([+((performance.now() - inicio) / 1000).toFixed(1), Math.round(cpu), ...deQuem(r.info.programs.slice(tinha.programas))]);
    if (cpu > 40) v.cheios.push([+((performance.now() - inicio) / 1000).toFixed(1), Math.round(cpu), ...Object.keys(tem).map((k) => tem[k] - tinha[k]), partes, r.info.programs.slice(tinha.programas).map((q) => `${q.name} ${q.type ?? ''}`)]);
    tinha = tem;
    [cpu, deAntes, partes] = [0, partes, {}];
    quadro = t;
    const { vida, junto, aPe, passeio, cidade } = jogo;
    const { transito, visao } = vida;
    const eu = aPe.fora ? [aPe.quem.x, aPe.quem.z] : [passeio.foto().pos[0], passeio.foto().pos[2]];
    const agora = { carros: new Map(), gente: new Map() };
    for (const m of transito.motoristas) if (transito.naRua(m)) agora.carros.set(m, [m.pose.x, m.pose.z, m.naVaga || !!m.manobra]);
    for (const r of junto?.rua?.espelho.todos ?? []) if (r.c) agora.carros.set(r.m, [r.m.pose.x, r.m.pose.z, r.m.naVaga || r.caminho.re]);
    for (const q of vida.passantes) if (q.guia !== 'fora' && q.guia !== 'carro') agora.gente.set(q, [q.x, q.z, false]);
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (antes) {
      for (const [o, ate, mesmo] of [['carros', 120, 5], ['gente', 45, 2.5]]) {
        const visto = (q) => !q[2] && d(q, eu) < ate && !visao.naoVe(q[0], q[1]) && (o === 'carros' || !cidade.portas.some((e) => Math.hypot(e.x - q[0], e.z - q[1]) < 4));
        const [tinha, tem] = [[...antes[o].values()], [...agora[o].values()]];
        const ha = () => +((performance.now() - inicio) / 1000).toFixed(1);
        for (const [k, q] of antes[o]) if (!agora[o].has(k) && visto(q) && !tem.some((u) => d(u, q) < mesmo)) v.sumiu.push([o, ha(), Math.round(d(q, eu))]);
        for (const [k, q] of agora[o]) if (!antes[o].has(k) && visto(q) && !tinha.some((u) => d(u, q) < mesmo)) v.surgiu.push([o, ha(), Math.round(d(q, eu))]);
      }
    }
    antes = agora;
    if (v.amostrar && junto) v.amostras.push({ t: junto.sala.relogio, eu, carros: [...agora.carros.values()].map((q) => [+q[0].toFixed(2), +q[1].toFixed(2)]), gente: [...agora.gente.values()].map((q) => [+q[0].toFixed(2), +q[1].toFixed(2)]) });
    requestAnimationFrame(laco);
  };
  requestAnimationFrame(laco);
});
const colher = (p) => p.evaluate(() => {
  const v = window.__vigia;
  v.fim = true;
  v.soltar();
  const cpus = v.cpus.sort((a, b) => a - b);
  const vaos = v.vaos.sort((a, b) => a - b);
  return { estreias: v.estreias.slice(0, 20), cheios: v.cheios.slice(0, 12), lentos: v.lentos.sort((a, b) => b[0] - a[0]).slice(0, 5), cpu: { metade: +cpus[cpus.length >> 1].toFixed(1), quase: +cpus[Math.floor(cpus.length * 0.95)].toFixed(1), maior: +cpus.at(-1).toFixed(1) }, surgiu: v.surgiu, sumiu: v.sumiu, amostras: v.amostras, quadro: { metade: +vaos[vaos.length >> 1].toFixed(1), quase: +vaos[Math.floor(vaos.length * 0.95)].toFixed(1), maior: +vaos.at(-1).toFixed(1), quantos: vaos.length } };
});

/** Quantos dos que estão perto dos dois jogadores numa janela também estão na outra, no mesmo instante da sala, e a quantos metros do mesmo lugar. */
function iguais(a, b, o, ate) {
  const [erros, faltas, quantos] = [[], [], []];
  let k = 0;
  for (const x of a.amostras) {
    while (k < b.amostras.length - 1 && Math.abs(b.amostras[k + 1].t - x.t) <= Math.abs(b.amostras[k].t - x.t)) k++;
    const y = b.amostras[k];
    if (!y || Math.abs(y.t - x.t) > 0.012) continue;
    const perto = x[o].filter((q) => Math.hypot(q[0] - x.eu[0], q[1] - x.eu[1]) < ate && Math.hypot(q[0] - y.eu[0], q[1] - y.eu[1]) < ate);
    let falta = 0;
    for (const q of perto) {
      const longe = Math.min(Infinity, ...y[o].map((u) => Math.hypot(u[0] - q[0], u[1] - q[1])));
      if (longe > (o === 'carros' ? 4 : 2)) falta++;
      else erros.push(longe);
    }
    faltas.push(falta);
    quantos.push(perto.length);
  }
  erros.sort((p, q) => p - q);
  const media = (l) => n(l.reduce((p, q) => p + q, 0) / (l.length || 1));
  return `${media(quantos)} perto, faltam ${media(faltas)}; metade a ${n(erros[erros.length >> 1] ?? NaN)} m, 95% a ${n(erros[Math.floor(erros.length * 0.95)] ?? NaN)} m`;
}
const contar = (nome, v) => console.log(`${nome}: surgiram à vista ${v.surgiu.length} ${JSON.stringify(v.surgiu.slice(0, 8))}, sumiram ${v.sumiu.length} ${JSON.stringify(v.sumiu.slice(0, 8))}; quadro ${JSON.stringify(v.quadro)} cpu ${JSON.stringify(v.cpu)} os piores [ms, cpu de antes, cpu, aos s, partes] ${JSON.stringify(v.lentos)}${v.cheios.length ? `\n  quadros de mais de 40 ms [aos s, ms, programas, malhas, texturas, partes, quais programas] ${JSON.stringify(v.cheios)}` : ''}${v.estreias.length ? `\n  materiais que estrearam andando [aos s, ms, quais] ${JSON.stringify(v.estreias)}` : ''}`);
const comparar = (nomes, vs) => {
  for (let i = 0; i < vs.length; i++) for (let j = 0; j < vs.length; j++) if (i !== j && (i === 0 || j === 0)) console.log(`o que ${nomes[i]} vê e ${nomes[j]} também: carros ${iguais(vs[i], vs[j], 'carros', 80)} | gente ${iguais(vs[i], vs[j], 'gente', 45)}`);
};
const resumo = (p) => p.evaluate(() => {
  const { jogo } = window.__imont;
  const { vida, junto } = jogo;
  return JSON.stringify({ daqui: vida.transito.motoristas.filter((m) => vida.transito.naRua(m)).length, limite: vida.transito.entradas.limite, gente: vida.passantes.filter((q) => q.guia !== 'fora' && !junto.rua.gente.emUso.has(q)).length, deFora: junto.rua.naTela, dele: junto.rua.dele, ...junto.rua.contas });
});

/** Segue a rua em que está, na mão dela, e freia para o que houver à frente. */
const dirigir = (p, v) => p.evaluate((alvo) => {
  const { jogo } = window.__imont;
  window.__imont.comandar(() => {
    const { pos: [x, , z] } = jogo.passeio.foto();
    const { rumo, velocidade } = window.__imont.estado;
    const [fx, fz] = [Math.sin(rumo), Math.cos(rumo)];
    let melhor = null;
    for (const q of jogo.cidade.plantas()) for (const { pontos: l } of q.vias) for (let k = 2; k < l.length; k += 2) {
      const [ax, az] = [l[k - 2], l[k - 1]];
      const [dx, dz] = [l[k] - ax, l[k + 1] - az];
      const c = Math.hypot(dx, dz) || 1;
      const s = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (c * c)));
      const nota = Math.hypot(x - ax - dx * s, z - az - dz * s) + (1 - Math.abs((dx * fx + dz * fz) / c)) * 12;
      if (!melhor || nota < melhor.nota) melhor = { nota, ax, az, dx: dx / c, dz: dz / c, s: s * c };
    }
    if (!melhor) return { frente: 0.3 };
    const u = melhor.dx * fx + melhor.dz * fz >= 0 ? 1 : -1;
    const [ex, ez] = [melhor.dx * u, melhor.dz * u];
    // a direita de quem vai para (ex, ez) é (-ez, ex)
    const [mx, mz] = [melhor.ax + melhor.dx * (melhor.s + 9 * u) - ez * 1.7, melhor.az + melhor.dz * (melhor.s + 9 * u) + ex * 1.7];
    const erro = Math.atan2(mx - x, mz - z) - rumo;
    const { transito } = jogo.vida;
    const frente = [...transito.motoristas.filter((m) => transito.naRua(m)).map((m) => m.pose), ...(jogo.junto?.vistos ?? []).map((c) => c.forma)].some((q) => {
      const [a, b] = [q.x - x, q.z - z];
      const longe = a * fx + b * fz;
      return longe > 1 && longe < 5 + velocidade * 1.3 && Math.abs(a * fz - b * fx) < 1.7;
    });
    const quer = frente ? 0 : alvo;
    return { frente: velocidade < quer ? 0.5 : 0, tras: velocidade > quer + 1 ? 0.6 : 0, volante: Math.max(-1, Math.min(1, Math.atan2(Math.sin(erro), Math.cos(erro)) * 2)) };
  });
}, v);
const separacao = (a, b) => Promise.all([a, b].map((p) => p.evaluate(() => { const { pos } = window.__imont.jogo.passeio.foto(); return [pos[0], pos[2]]; }))).then(([p, q]) => Math.round(Math.hypot(p[0] - q[0], p[1] - q[1])));

/** Dois na mesma rua: os carros e a gente que um vê, o outro vê. */
export async function juntoRua({ pagina, foto }) {
  const { outra, erros, fotos } = await juntar(pagina, null);
  await Promise.all([por(pagina, naRua(0)), por(outra, naRua(-11))]);
  await pagina.waitForTimeout(24_000);
  console.log('Ana', await resumo(pagina), 'Beto', await resumo(outra));
  await Promise.all([vigiar(pagina), vigiar(outra)]);
  await pagina.waitForTimeout(6000);
  await fotos('junto-20-rua');
  await pagina.waitForTimeout(6000);
  const vs = await Promise.all([colher(pagina), colher(outra)]);
  comparar(['Ana', 'Beto'], vs);
  contar('Ana', vs[0]);
  contar('Beto', vs[1]);
  // com a câmera de cima, a mesma esquina nas duas telas
  for (const p of [pagina, outra]) await p.evaluate(() => window.__imont.camera('cima'));
  await pagina.waitForTimeout(1500);
  await fotos('junto-21-cima');
  for (const p of [pagina, outra]) await p.evaluate(() => window.__imont.camera('atras'));
  console.log('Ana:', JSON.stringify(await medidas(pagina)), 'Beto:', JSON.stringify(await medidas(outra)));
  // Beto sai da sala: a rua dele segue sozinha, e a de Ana nem percebe
  await Promise.all([vigiar(pagina), vigiar(outra)]);
  await outra.bringToFront();
  await outra.keyboard.press('i');
  await botao(outra, /^Sair da sala/);
  await outra.waitForTimeout(300);
  await outra.evaluate(() => window.__imont.jogo.pausar(false));
  await outra.waitForTimeout(6000);
  contar('Ana, quando Beto sai da sala', await colher(pagina));
  contar('Beto, fora da sala', await colher(outra));
  console.log('a rua do Beto, sozinho:', await outra.evaluate(() => {
    const { jogo } = window.__imont;
    const { transito, entradas = transito.entradas } = jogo.vida;
    return JSON.stringify({ junto: jogo.junto, carros: transito.motoristas.filter((m) => transito.naRua(m)).length, limite: entradas.limite, onibus: entradas.comOnibus, olhos: jogo.vida.visao.outros.length, emprestadas: jogo.vida.missoes.emprestadas.size });
  }));
  fim(erros);
}

/** Só a ida de Beto, para achar o que pesa num quadro. */
export async function juntoIda({ pagina }) {
  const { outra, erros } = await juntar(pagina, null);
  await Promise.all([por(pagina, naRua(0)), por(outra, naRua(11))]);
  await pagina.waitForTimeout(20_000);
  await vigiar(outra);
  await dirigir(outra, 11);
  await pagina.waitForTimeout(26_000);
  contar('Beto, na ida', await colher(outra));
  fim(erros);
}

/** Beto vai embora dirigindo e volta; depois Ana, que simulava a rua dos dois, para o jogo e some. */
export async function juntoLonge({ pagina }) {
  const { outra, erros, fotos, fotoB } = await juntar(pagina, null);
  await Promise.all([por(pagina, naRua(0)), por(outra, naRua(11))]);
  await pagina.waitForTimeout(20_000);
  await Promise.all([vigiar(pagina), vigiar(outra)]);
  await dirigir(outra, 11);
  for (let s = 0; s < 30; s += 6) {
    await pagina.waitForTimeout(6000);
    console.log(`${s + 6} s, a ${await separacao(pagina, outra)} m: Ana`, await resumo(pagina), 'Beto', await resumo(outra));
    if (s === 12) await fotoB('junto-22-longe-beto');
  }
  await outra.evaluate(() => window.__imont.comandar({ tras: 0.7 }));
  const [a, b] = await Promise.all([colher(pagina), colher(outra)]);
  contar('Ana, na ida', a);
  contar('Beto, na ida', b);
  // de volta à mesma rua, para Ana sumir
  await por(outra, naRua(-14));
  await outra.waitForTimeout(16_000);
  console.log('juntos outra vez: Ana', await resumo(pagina), 'Beto', await resumo(outra));
  await vigiar(outra);
  await fotos('junto-23-antes');
  await pagina.goto('about:blank');
  await outra.waitForTimeout(1500);
  await fotoB('junto-24-logo-depois-beto');
  await outra.waitForTimeout(9000);
  await fotoB('junto-25-sozinho-beto');
  contar('Beto, quando Ana fecha a janela', await colher(outra));
  console.log('Beto', await resumo(outra));
  fim(erros);
}

/** Entra mais gente na sala, uma janela de cada vez. */
async function mais(link, pagina, quantos, tela) {
  const paginas = [];
  for (const nome of NOMES.slice(2, quantos)) {
    const { outra } = await segunda(pagina, link, tela);
    await outra.locator('.jogarJunto .apelido input').fill(nome[0].toUpperCase() + nome.slice(1));
    await botao(outra, /^Entrar na sala/);
    await esperar(outra, () => window.__imont.jogo.junto?.sala.amigos.length, null, 60_000);
    await outra.evaluate(() => window.__imont.comandar({ freioMao: 1, tras: 1 }));
    await outra.evaluate(() => window.__imont.jogo.pausar(false));
    paginas.push(outra);
  }
  return paginas;
}
const fotografar = (nome, paginas) => Promise.all(paginas.map((p, i) => p.screenshot({ path: saida(`${nome}-${NOMES[i]}`) })));

const MINUSCULA = { width: 240, height: 150 };
/** `tela` é a de cada foto; para abrir e para medir, todas as outras ficam minúsculas, que a placa de vídeo é uma só. */
async function varios(pagina, quantos, tela, onde, nome) {
  await pagina.setViewportSize(quantos > 3 ? MINUSCULA : tela);
  const { outra, erros, link } = await juntar(pagina, null, quantos > 3 ? MINUSCULA : tela);
  const paginas = [pagina, outra, ...(await mais(link, pagina, quantos, quantos > 3 ? MINUSCULA : tela))];
  await Promise.all(paginas.map((p, i) => por(p, onde[i])));
  await pagina.waitForTimeout(16_000);
  if (quantos > 3) await Promise.all(paginas.map((p) => p.setViewportSize(tela)));
  console.log('a sala:', JSON.stringify(await Promise.all(paginas.map(naSala))));
  await Promise.all(paginas.map(vigiar));
  await pagina.waitForTimeout(5000);
  await fotografar(nome, paginas);
  await pagina.waitForTimeout(3000);
  const vs = await Promise.all(paginas.map(colher));
  comparar(NOMES, vs);
  vs.forEach((v, i) => contar(NOMES[i], v));
  // uma janela por vez do tamanho de um jogo de verdade: a de quem simula a rua e a de quem só a recebe
  for (const k of [0, 1]) {
    await Promise.all(paginas.map((p, i) => p.setViewportSize(i === k ? { width: 1100, height: 700 } : MINUSCULA)));
    await pagina.waitForTimeout(1500);
    await vigiar(paginas[k]);
    await pagina.waitForTimeout(5000);
    contar(`${NOMES[k]} numa janela de 1100 por 700, com ${quantos} na sala`, await colher(paginas[k]));
  }
  const ms = await Promise.all(paginas.map(medidas));
  ms.forEach((m, i) => console.log(NOMES[i], JSON.stringify(m)));
  fim(erros);
}
export const juntoTres = ({ pagina }) => varios(pagina, 3, { width: 900, height: 560 }, [naRua(0), naRua(-11), naRua(-22)], 'junto-30-tres');
export const juntoSeis = ({ pagina }) => varios(pagina, 6, PEQUENA, [0, 1, 2, 3, 4, 5].map((i) => naRua(-9 * i)), 'junto-31-seis');

/** Onde cada um nasceu numa partida nova: a que distância ficam uns dos outros, as pessoas e os carros. Só distâncias, nunca o lugar. */
async function nascidos(paginas) {
  const l = await Promise.all(paginas.map((p) => p.evaluate(() => {
    const { jogo } = window.__imont;
    const { quem } = jogo.aPe;
    const { pos } = jogo.passeio.foto();
    return { pe: [quem.x, quem.z], modo: quem.modo, carro: [pos[0], pos[2]], calcada: jogo.consulta.ruaPerto(quem.x, quem.z)?.onde, pista: jogo.consulta.ruaPerto(pos[0], pos[2])?.onde };
  })));
  const menor = (k) => Math.min(...l.flatMap((a, i) => l.slice(i + 1).map((b) => Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]))));
  console.log(`${l.length} partidas novas: as duas pessoas mais juntas a ${menor('pe').toFixed(2)} m, os dois carros mais juntos a ${menor('carro').toFixed(2)} m; pessoas ${l.map((q) => `${q.modo} ${q.calcada}`)}; carros ${l.map((q) => q.pista)}; do primeiro: pessoas ${l.map((q) => Math.hypot(q.pe[0] - l[0].pe[0], q.pe[1] - l[0].pe[1]).toFixed(1))}, carros ${l.map((q) => Math.hypot(q.carro[0] - l[0].carro[0], q.carro[1] - l[0].carro[1]).toFixed(1))} m`);
}

/** Duas partidas novas na mesma sala, sem ninguém se mexer. */
export async function juntoNasce({ pagina }) {
  const { outra, erros, fotos } = await juntar(pagina, null);
  await pagina.waitForTimeout(4000);
  await nascidos([pagina, outra]);
  await fotos('junto-50-nasce');
  fim(erros);
}

/** O trabalho inteiro de um quadro, do processador e da placa um depois do outro, sem esperar a tela. */
const quadroInteiro = (p) => p.evaluate(async () => {
  const { jogo } = window.__imont;
  const gl = jogo.video.r.getContext();
  const [ponto, tudo, cpu] = [new Uint8Array(4), [], []];
  for (let i = 0; i < 240; i++) {
    const antes = performance.now();
    jogo.quadro(1 / 60);
    cpu.push(performance.now() - antes);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, ponto);
    tudo.push(performance.now() - antes);
    await new Promise((r) => setTimeout(r, 4));
  }
  const meio = (l) => +l.sort((a, b) => a - b)[l.length >> 1].toFixed(2);
  const { calls, triangles } = jogo.video.r.info.render;
  return { cpuEPlaca: meio(tudo), cpu: meio(cpu), junto: +(jogo.junto?.custo ?? 0).toFixed(2), daRua: +(jogo.junto?.custoDaRua ?? 0).toFixed(2), chamadas: calls, triangulos: triangles };
});

/** Quanto custa, numa janela só, ter cinco amigos à vista: os outros cinco jogos seguem na sala sem desenhar nada, e depois saem. */
export async function juntoCinco({ pagina }) {
  const tela = pagina.viewportSize();
  await pagina.setViewportSize(MINUSCULA);
  const { outra, erros, link } = await juntar(pagina, null, MINUSCULA);
  const outras = [outra, ...(await mais(link, pagina, 6, MINUSCULA))];
  await pagina.waitForTimeout(4000);
  await nascidos([pagina, ...outras]);
  await por(pagina, naRua(-34));
  for (const [i, p] of outras.entries()) await por(p, naRua(-34 + 9 * (i + 1)));
  for (const p of outras) await p.evaluate(() => {
    window.__imont.jogo.video.r.render = () => undefined;
    window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 66);
  });
  await pagina.bringToFront();
  await pagina.setViewportSize(tela);
  await pagina.waitForTimeout(9000);
  console.log('a sala:', JSON.stringify(await naSala(pagina)), 'à vista e com o modelo inteiro:', await pagina.evaluate(() => [...window.__imont.jogo.junto.todos.values()].filter((d) => d.carro.naTela && d.carro.naTela === d.carro.inteiro).length));
  await pagina.screenshot({ path: saida('junto-32-cinco-a-vista') });
  await vigiar(pagina);
  await pagina.waitForTimeout(6000);
  contar('com cinco amigos à vista', await colher(pagina));
  const [com, rede] = [await quadroInteiro(pagina), await medidas(pagina)];
  await Promise.all(outras.map((p) => p.close()));
  await pagina.waitForTimeout(12_000);
  await vigiar(pagina);
  await pagina.waitForTimeout(6000);
  contar('no mesmo lugar, sem os cinco', await colher(pagina));
  const sem = await quadroInteiro(pagina);
  console.log('um quadro inteiro com os cinco:', JSON.stringify(com), 'sem eles:', JSON.stringify(sem), 'a rede:', JSON.stringify(rede));
  fim(erros);
}

/** O jogo sem sala nenhuma: não abre ligação, não baixa nada de rede, e a mesma volta de carro serve para comparar os quadros. */
export async function juntoSozinho({ pagina }) {
  const [pedidos, ligacoes] = [[], []];
  pagina.on('request', (r) => pedidos.push(r.url()));
  pagina.on('websocket', (w) => ligacoes.push(w.url()));
  await pagina.addInitScript(() => {
    const Original = window.RTCPeerConnection;
    window.__pares = 0;
    window.RTCPeerConnection = function (...a) {
      window.__pares++;
      return new Original(...a);
    };
  });
  await pagina.reload();
  await pagina.waitForFunction(() => window.__imont && window.__imont.jogo.vida !== null, null, { timeout: 60_000 });
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1, tras: 1 }));
  await botao(pagina, /^(Continuar|Jogar)$/);
  await por(pagina, naRua(11));
  await pagina.waitForTimeout(12_000);
  await vigiar(pagina);
  await dirigir(pagina, 11);
  await pagina.waitForTimeout(24_000);
  contar('sozinho', await colher(pagina));
  const deRede = pedidos.filter((u) => /direto|na-cidade|trystero/.test(u) || !/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(u));
  console.log(`pedidos ${pedidos.length}, de rede ou de fora: ${JSON.stringify(deRede)}; ligações abertas ${ligacoes.length}, pares ${await pagina.evaluate(() => window.__pares)}`);
}

/** Beto entra a pé numa loja que na tela de Ana está fechada; ela o vê sumir na porta, chega perto, e o vê lá dentro. */
export async function juntoPredio({ pagina, foto }) {
  const { outra, erros, fotos } = await juntar(pagina, null);
  await Promise.all([por(pagina, naRua(0)), por(outra, naRua(-9))]);
  for (const p of [pagina, outra]) {
    await esperar(p, () => window.__imont.jogo.interiores.pronto, null, 60_000);
    await p.evaluate(() => {
      const { jogo } = window.__imont;
      // ela com um comando de teste, para a janela que fica atrás não entrar em pausa; ele, com as teclas
      window.__imont.comandar(jogo.junto.sala.ordem === 0 ? {} : null);
      window.__naPorta = async (l, v, u = 0, olha = Math.PI) => {
        const [s, c] = [Math.sin(l.rumo), Math.cos(l.rumo)];
        const [x, z] = [l.x + u * c + v * s, l.z - u * s + v * c];
        const y = jogo.passeio.mundo.alturaAbaixo(x, l.y + 2.4, z, 12) ?? l.y;
        jogo.aPe.comecar({ x, z, rumo: l.rumo + olha }, y);
        jogo.aPe.camera.comecar(l.rumo + olha);
      };
    });
  }
  const loja = await pagina.evaluate(async ([x, z]) => {
    const { gerador } = window.__imont.jogo.cidade;
    const boas = [];
    for (const e of await gerador.entradas(x, z, 60)) {
      if (e.tranca) continue;
      const { montagem: m } = await gerador.entrar(e.id, 0);
      if (m?.feitio === 'loja' && !m.portao) boas.push({ id: e.id, lugar: e.lugar, longe: Math.hypot(e.lugar.x - x, e.lugar.z - z) });
    }
    return boas.sort((a, b) => a.longe - b.longe)[0] ?? null;
  }, naRua(0));
  if (!loja) throw new Error('não há loja aberta por perto');
  await outra.evaluate((l) => window.__naPorta(l, 2.2), loja.lugar);
  // ela, de longe, olhando para a porta: dali o interior não é montado
  await pagina.evaluate((l) => window.__naPorta(l, 11, 5, Math.PI + 0.42), loja.lugar);
  const comoAnaVe = () => pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const [d] = jogo.junto.todos.values();
    return JSON.stringify({ noPredio: d.amigo.pessoa.ultimo.noPredio, corpoNaTela: d.boneco.visivel, nome: [...document.querySelectorAll('.nomeAmigo:not([hidden])')].map((e) => e.textContent), interiorAqui: jogo.interiores.atual?.m.id ?? null, noMapa: jogo.junto.noMapa.length });
  });
  await esperar(outra, (id) => window.__imont.jogo.interiores.atual?.m.id === id && window.__imont.jogo.interiores.atual.pronto, loja.id, 20_000);
  await pagina.waitForTimeout(800);
  console.log('na calçada:', await comoAnaVe());
  await fotos('junto-40-na-porta');
  await outra.bringToFront();
  await outra.evaluate(() => window.__imont.jogo.pausar(false));
  await outra.keyboard.press('f');
  await outra.waitForTimeout(1300);
  await outra.keyboard.down('w');
  await esperar(outra, () => window.__imont.jogo.interiores.dentro, null, 8000).catch(() => console.log('ele não passou da porta'));
  await outra.waitForTimeout(900);
  await outra.keyboard.up('w');
  await outra.waitForTimeout(700);
  console.log('lá dentro, com Ana longe:', await comoAnaVe());
  await fotos('junto-41-la-dentro');
  await outra.evaluate(() => window.__imont.comandar({}));
  await pagina.bringToFront();
  await pagina.evaluate((l) => window.__naPorta(l, 2.6, 0.5), loja.lugar);
  await esperar(pagina, (id) => window.__imont.jogo.interiores.atual?.m.id === id && window.__imont.jogo.interiores.atual.pronto, loja.id, 20_000);
  await pagina.waitForTimeout(500);
  await pagina.evaluate(() => window.__imont.jogo.interiores.agir());
  await pagina.waitForTimeout(1500);
  console.log('com Ana na porta aberta:', await comoAnaVe());
  await fotos('junto-42-ana-na-porta');
  // ele sai, com ela outra vez longe
  await pagina.evaluate((l) => window.__naPorta(l, 11, 5, Math.PI + 0.42), loja.lugar);
  await esperar(pagina, () => window.__imont.jogo.interiores.atual === null, null, 15_000).catch(() => console.log('o interior dela não desmontou'));
  console.log('ela se afastou:', await comoAnaVe());
  await outra.evaluate(() => window.__imont.jogo.pausar(false));
  await outra.evaluate((l) => window.__naPorta(l, 1.6, 0, 0), loja.lugar);
  await pagina.waitForTimeout(900);
  console.log('ele saiu:', await comoAnaVe());
  await fotos('junto-43-saiu');
  fim(erros);
}
