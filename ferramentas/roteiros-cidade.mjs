// Roteiros de foto e medição do modo cidade. Abrir com IMONT_CONSULTA='?cidade'.
import { readFileSync } from 'node:fs';

const medidas = (pagina) => pagina.evaluate(() => {
  const { x, y, z, rumo, velocidade, fps, cpuMs, gpuMs, escala, desenhos, triangulos, geometrias, texturas, blocos, carregamento, abertura, memoria, rua } = window.__imont.estado;
  return { x, y, z, rumo, velocidade, fps, cpuMs, gpuMs, escala, desenhos, triangulos, geometrias, texturas, blocos, carregamento, abertura, memoria, rua };
});

/** Fotos do nível da rua, de cima e do banco do motorista, e as medidas parado e andando. */
export async function cidade({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({}));
  await pagina.waitForTimeout(2500);
  await foto('cidade-rua');
  console.log(JSON.stringify(await medidas(pagina)));
  for (const c of ['motorista', 'cima']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(700);
    await foto(`cidade-${c}`);
  }
  await pagina.evaluate(() => window.__imont.camera('atras'));
  // anda um pouco para a frente, em tempo real, e fotografa de novo
  await pagina.evaluate(() => window.__imont.comandar({ frente: 0.6 }));
  await pagina.waitForTimeout(7000);
  await foto('cidade-andando');
  console.log(JSON.stringify(await medidas(pagina)));
}

/** Vai a um ponto (IMONT_PONTO="x,z,rumo") e fotografa de fora e de dentro: para olhar um lugar com crítica. */
export async function cidadeEm({ pagina, foto }) {
  const [x, z, rumo] = (process.env.IMONT_PONTO ?? '0,0,0').split(',').map(Number);
  await pagina.evaluate(async ([a, b, c]) => {
    window.__imont.comandar({});
    await window.__imont.ir(a, b, c);
  }, [x, z, rumo]);
  await pagina.waitForTimeout(2500);
  const nome = process.env.IMONT_NOME ?? 'ponto';
  for (const c of ['atras', 'motorista', 'cima']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(600);
    await foto(`cidade-${nome}-${c}`);
  }
  console.log(JSON.stringify(await medidas(pagina)));
}

/**
 * Entrega de uma ida só (rodar em 1440x900 com proporção 2): três fotos do nível do motorista, a placa de vídeo com os
 * carros parados, descer do carro, entrar num estacionado e o centro onde o terreno era vazio.
 */
export async function entrega({ pagina, foto }) {
  const ir = (x, z, rumo) => pagina.evaluate(async ([a, b, c]) => {
    window.__imont.comandar({});
    await window.__imont.ir(a, b, c);
  }, [x, z, rumo]);
  const linha = async (nome) => {
    const m = await medidas(pagina);
    const mais = await pagina.evaluate(() => {
      const { aPe, carro, placa, naFisica, parados } = window.__imont.estado;
      return { aPe, carro, placa, naFisica, parados };
    });
    console.log(nome, JSON.stringify({ fps: m.fps, cpuMs: m.cpuMs, gpuMs: m.gpuMs, escala: m.escala, desenhos: m.desenhos, triangulos: m.triangulos, memoria: m.memoria, abertura: m.abertura, rua: m.rua, ...mais, falhas: m.carregamento.falhas, msPorMaior: m.carregamento.msPorMaior }));
  };
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  for (const [nome, x, z, rumo] of [['coletora', -218.9, -27.3, -2.63], ['bairro', -243, 49.4, -2.643], ['centro', -45.9, 191.9, 1.466]]) {
    await ir(x, z, rumo);
    await pagina.waitForTimeout(2600);
    await foto(`entrega-${nome}-motorista`);
    await linha(nome);
  }
  // o centro onde havia terreno vazio, de fora do carro
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await pagina.waitForTimeout(700);
  await foto('entrega-centro-testada');
  // desce (freio de mão puxado e F) e fotografa a pé
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  await pagina.waitForTimeout(600);
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(2200);
  await foto('entrega-a-pe');
  await linha('a pé');
  // vai para a porta de um carro parado e entra nele
  const modelo = await pagina.evaluate(() => window.__imont.pertoDeUmParado());
  await pagina.waitForTimeout(500);
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(3500);
  await foto('entrega-no-estacionado');
  console.log('carro parado escolhido:', modelo);
  await linha('no estacionado');
}

/**
 * Uma volta de 3 minutos dirigindo sozinho pelas ruas (segue o eixo da rua mais perto, sempre em frente), com a
 * memória, os quadros e o maior serviço de montagem anotados a cada 15 s. Serve para ver se bloco que ficou para trás
 * devolve a memória. Rodar em 1440x900, proporção 1.
 */
export async function volta({ pagina, foto }) {
  await pagina.evaluate(() => {
    const t = window.__imont;
    const j = t.jogo;
    // mira um ponto 9 m à frente no eixo da rua mais perto, no sentido em que o carro já olha
    t.comandar(() => {
      const f = j.passeio.foto();
      const [x, , z] = f.pos;
      const rumo = t.estado.rumo;
      const [fx, fz] = [Math.sin(rumo), Math.cos(rumo)];
      let melhor = null;
      for (const p of j.cidade.plantas()) {
        for (const v of p.vias) {
          const q = v.pontos;
          for (let k = 2; k < q.length; k += 2) {
            const [ax, az, bx, bz] = [q[k - 2], q[k - 1], q[k], q[k + 1]];
            const [dx, dz] = [bx - ax, bz - az];
            const l = Math.hypot(dx, dz) || 1;
            const s = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (l * l)));
            const d = Math.hypot(x - ax - dx * s, z - az - dz * s);
            const alinhado = Math.abs((dx * fx + dz * fz) / l);
            // prefere a rua em que já está e que segue em frente
            const nota = d + (1 - alinhado) * 12;
            if (!melhor || nota < melhor.nota) melhor = { nota, ax, az, dx: dx / l, dz: dz / l, s: s * l };
          }
        }
      }
      if (!melhor) return { frente: 0.3 };
      const sentido = melhor.dx * fx + melhor.dz * fz >= 0 ? 1 : -1;
      const [mx, mz] = [melhor.ax + melhor.dx * (melhor.s + 9 * sentido), melhor.az + melhor.dz * (melhor.s + 9 * sentido)];
      const erro = Math.atan2(mx - x, mz - z) - rumo;
      const v = t.estado.velocidade;
      return { frente: v < 9 ? 0.5 : 0, tras: v > 11 ? 0.3 : 0, volante: Math.max(-1, Math.min(1, Math.atan2(Math.sin(erro), Math.cos(erro)) * 2)) };
    });
  });
  const partida = await medidas(pagina);
  let andou = 0;
  let antes = partida;
  for (let s = 15; s <= 180; s += 15) {
    await pagina.waitForTimeout(15_000);
    const m = await medidas(pagina);
    andou += Math.hypot(m.x - antes.x, m.z - antes.z);
    antes = m;
    console.log(`${s} s`, JSON.stringify({ memoriaMB: Math.round(m.memoria / 1e6), fps: Math.round(m.fps), cpuMs: +m.cpuMs.toFixed(1), gpuMs: m.gpuMs && +m.gpuMs.toFixed(1), blocos: m.blocos, geometrias: m.geometrias, texturas: m.texturas, triangulos: m.triangulos, msQuadroMaior: +m.carregamento.msQuadroMaior.toFixed(1), msPorMaior: +m.carregamento.msPorMaior.toFixed(1), kmh: Math.round(m.velocidade * 3.6), rua: m.rua, andou: Math.round(andou) }));
  }
  await foto('volta-fim');
}

/** O grafo de ruas lido do disco (decímetros para metros), só com o que a travessia usa. */
export function lerGrafo() {
  const g = JSON.parse(readFileSync(new URL('../public/cidade/ruas.json', import.meta.url), 'utf8'));
  const nos = [];
  for (let k = 0; k < g.nos.length; k += 2) nos.push({ x: g.nos[k] / 10, z: g.nos[k + 1] / 10, tipo: g.sinais[k / 2], vias: [] });
  for (let k = 0; k < (g.ilhas?.length ?? 0); k += 3) Object.assign(nos[g.ilhas[k]], { ilha: g.ilhas[k + 1] / 10, raio: g.ilhas[k + 2] / 10 });
  const vias = g.vias.map((v, t) => {
    const pts = nos[v.a].tipo === 2 ? [] : [[nos[v.a].x, nos[v.a].z]];
    for (let k = 0; k < (v.p?.length ?? 0); k += 2) pts.push([v.p[k] / 10, v.p[k + 1] / 10]);
    if (nos[v.b].tipo !== 2) pts.push([nos[v.b].x, nos[v.b].z]);
    let comprimento = 0;
    for (let k = 1; k < pts.length; k++) comprimento += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    nos[v.a].vias.push(t);
    nos[v.b].vias.push(t);
    return { a: v.a, b: v.b, nome: g.nomes[v.n], k: v.k, mao: v.m === 1, anel: v.r === 1, g: v.g / 10, pts, comprimento };
  });
  return { nos, vias };
}

/** Altura do relevo no ponto de grade mais perto, em metros acima da base. */
function lerRelevo() {
  const { relevo } = JSON.parse(readFileSync(new URL('../public/cidade/indice.json', import.meta.url), 'utf8'));
  const bin = readFileSync(new URL('../public/cidade/relevo.bin', import.meta.url));
  const cm = new Int16Array(bin.buffer, bin.byteOffset, bin.byteLength / 2);
  return (x, z) => {
    const [i, j] = [Math.round((x - relevo.x0) / relevo.passo), Math.round((z - relevo.z0) / relevo.passo)];
    return i < 0 || j < 0 || i >= relevo.nx || j >= relevo.nz ? -1e9 : cm[j * relevo.nx + i] / 100;
  };
}

/** O caminho mais rápido de um ponto a outro pelas mãos certas, preferindo avenida, já na faixa da direita e dando a volta nas ilhas. */
export function caminho(grafo, de, ate) {
  const { nos, vias } = grafo;
  const perto = ([x, z]) => nos.reduce((m, n, i) => (n.vias.length && Math.hypot(n.x - x, n.z - z) < Math.hypot(nos[m].x - x, nos[m].z - z) ? i : m), 0);
  const [inicio, fim] = [perto(de), perto(ate)];
  const custo = new Float64Array(nos.length).fill(Infinity);
  const veio = new Array(nos.length).fill(null);
  custo[inicio] = 0;
  const fila = new Set([inicio]);
  while (fila.size) {
    let n = -1;
    for (const q of fila) if (n < 0 || custo[q] < custo[n]) n = q;
    fila.delete(n);
    if (n === fim) break;
    for (const t of nos[n].vias) {
      const v = vias[t];
      const outro = v.a === n ? v.b : v.a;
      if (v.mao && v.a !== n) continue;
      const c = custo[n] + v.comprimento * [0.7, 0.6, 0.85, 1, 4][v.k] + 4;
      if (c < custo[outro]) {
        custo[outro] = c;
        veio[outro] = { t, de: n };
        fila.add(outro);
      }
    }
  }
  const passos = [];
  for (let n = fim; veio[n]; n = veio[n].de) passos.unshift({ ...veio[n], ate: n });
  const linha = [];
  const nomes = [];
  passos.forEach((p, i) => {
    const v = vias[p.t];
    let pts = v.a === p.de ? v.pts : [...v.pts].reverse();
    // mão dupla: na faixa da direita; a direita de quem vai em (dx, dz) é (-dz, dx)
    const fora = v.mao ? 0 : Math.min(v.g - 1.4, 1.7);
    pts = pts.map(([x, z], k) => {
      const [a, b] = [pts[Math.max(0, k - 1)], pts[Math.min(pts.length - 1, k + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x - ((b[1] - a[1]) / l) * fora, z + ((b[0] - a[0]) / l) * fora];
    });
    const no = nos[p.de];
    if (i > 0 && no.tipo === 2 && linha.length) {
      // em volta da ilha, no sentido anti-horário (o ângulo cresce), pelo meio da pista
      const raio = (no.ilha + no.raio) / 2;
      const ang = ([x, z]) => Math.atan2(x - no.x, z - no.z);
      const a0 = ang(linha.at(-1));
      let vao = ang(pts[0]) - a0;
      while (vao <= 0.2) vao += Math.PI * 2;
      for (let f = 0.12; f < 0.9; f += 0.11) linha.push([no.x + Math.sin(a0 + vao * f) * raio, no.z + Math.cos(a0 + vao * f) * raio]);
    }
    linha.push(...pts);
    if (v.nome && nomes.at(-1) !== v.nome) nomes.push(v.nome);
  });
  return { linha, nomes, rotatorias: passos.filter((p, i) => i > 0 && nos[p.de].tipo === 2).length };
}

/** O ponto de rua mais perto de (x, z), na faixa da direita de quem olha para o alvo: [x, z, rumo]. */
export function naRua(vias, x, z, paraX, paraZ) {
  let melhor = null;
  for (const v of vias) {
    if (v.k === 4) continue;
    for (let k = 1; k < v.pts.length; k++) {
      const [a, b] = [v.pts[k - 1], v.pts[k]];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dz) || 1;
      const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l)));
      const d = Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f);
      if (!melhor || d < melhor.d) melhor = { d, x: a[0] + dx * f, z: a[1] + dz * f, dx: dx / l, dz: dz / l, v };
    }
  }
  const sentido = melhor.v.mao || melhor.dx * (paraX - melhor.x) + melhor.dz * (paraZ - melhor.z) >= 0 ? 1 : -1;
  const fora = melhor.v.mao ? 0 : Math.min(melhor.v.g - 1.4, 1.7);
  const [dx, dz] = [melhor.dx * sentido, melhor.dz * sentido];
  return [melhor.x - dz * fora, melhor.z + dx * fora, Math.atan2(dx, dz)];
}

/**
 * A travessia da cidade: do sul ao norte pela avenida, a 60 km/h, pelas rotatórias, seguindo o caminho do grafo de ruas.
 * Anota a cada 15 s a memória, os blocos e o pior quadro do intervalo, e conta os quadros acima de 34 ms. No fim, seis
 * fotos na altura dos olhos. SEGUNDOS muda a duração (padrão 240). Serve em `?cidade` e em `?mundo`.
 */
export async function travessia({ pagina, foto }) {
  const grafo = lerGrafo();
  const { nos, vias } = grafo;
  const { linha, nomes, rotatorias } = caminho(grafo, [-1240, 4300], [-237, -1655]);
  let comprimento = 0;
  for (let k = 1; k < linha.length; k++) comprimento += Math.hypot(linha[k][0] - linha[k - 1][0], linha[k][1] - linha[k - 1][1]);
  console.log(`caminho: ${(comprimento / 1000).toFixed(1)} km, ${rotatorias} rotatórias pequenas; ${nomes.join(' > ')}`);
  await pagina.evaluate(() => window.__imont.comandar({}));
  // no mundo único o jogo abre no menu: o botão é Continuar (já jogou) ou Jogar
  if ((process.env.IMONT_CONSULTA ?? '').includes('mundo')) {
    await pagina.getByRole('button', { name: /^(Continuar|Jogar)$/ }).first().click({ timeout: 8000 });
    // a rua aparece e a vida (trânsito e gente) entra logo depois do menu
    await pagina.waitForFunction(() => window.__imont.estado.tela === 'jogando' && window.__imont.jogo.vida, null, { timeout: 30_000 });
    await pagina.waitForTimeout(1500);
  }
  await pagina.waitForTimeout(500);
  const rumoEm = (k) => Math.atan2(linha[k + 1][0] - linha[k][0], linha[k + 1][1] - linha[k][1]);
  await pagina.evaluate(([x, z, r]) => window.__imont.ir(x, z, r), [...linha[0], rumoEm(0)]);
  await pagina.evaluate((pts) => {
    const t = window.__imont;
    const eu = (window.__travessia = { k: 0, pior: 0, lentos: 0, quadros: 0, parado: 0, fim: false, pts });
    let antes = performance.now();
    const medir = (agora) => {
      const dt = agora - antes;
      antes = agora;
      eu.quadros++;
      eu.pior = Math.max(eu.pior, dt);
      if (dt > 34) eu.lentos++;
      requestAnimationFrame(medir);
    };
    requestAnimationFrame(medir);
    const giro = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    t.comandar(() => {
      const e = t.estado;
      // o ponto do caminho mais perto, sem voltar atrás, e a mira 11 m adiante
      while (eu.k < pts.length - 2 && Math.hypot(pts[eu.k + 1][0] - e.x, pts[eu.k + 1][1] - e.z) <= Math.hypot(pts[eu.k][0] - e.x, pts[eu.k][1] - e.z) + 0.5) eu.k++;
      let [m, falta] = [eu.k, 11];
      while (m < pts.length - 1 && falta > 0) falta -= Math.hypot(pts[m + 1][0] - pts[m][0], pts[m + 1][1] - pts[m][1]), m++;
      if (eu.k >= pts.length - 3) eu.fim = true;
      const erro = giro(Math.atan2(pts[m][0] - e.x, pts[m][1] - e.z) - e.rumo);
      // a curva que vem uns 30 m adiante manda na velocidade
      let [n, longe] = [m, 22];
      while (n < pts.length - 2 && longe > 0) longe -= Math.hypot(pts[n + 1][0] - pts[n][0], pts[n + 1][1] - pts[n][1]), n++;
      const curva = Math.abs(giro(Math.atan2(pts[n + 1][0] - pts[n][0], pts[n + 1][1] - pts[n][1]) - e.rumo));
      const alvo = eu.fim ? 0 : Math.max(5.5, 16.7 - Math.max(curva, Math.abs(erro) * 2) * 13);
      eu.parado = e.velocidade < 0.6 && !eu.fim ? eu.parado + 1 / 60 : 0;
      return { frente: e.velocidade < alvo ? 0.75 : 0, tras: e.velocidade > alvo + 1.5 ? 0.5 : 0, volante: Math.max(-1, Math.min(1, erro * 2.2)) };
    });
  }, linha);
  const segundos = Number(process.env.SEGUNDOS ?? 240);
  let antes = await medidas(pagina);
  let andou = 0;
  let lentos = 0;
  for (let s = 15; s <= segundos; s += 15) {
    await pagina.waitForTimeout(15_000);
    const m = await medidas(pagina);
    const eu = await pagina.evaluate(() => {
      const q = window.__travessia;
      const copia = { k: q.k, pior: q.pior, lentos: q.lentos, quadros: q.quadros, parado: q.parado, fim: q.fim };
      [q.pior, q.lentos, q.quadros] = [0, 0, 0];
      return copia;
    });
    andou += Math.hypot(m.x - antes.x, m.z - antes.z);
    antes = m;
    lentos += eu.lentos;
    // ainda no menu (quase nada desenhado e o carro parado): não adianta gastar a trava
    if (s === 15 && m.desenhos < 30 && m.velocidade < 0.5) throw new Error(`a rua não apareceu: ${m.desenhos} desenhos, tela ${await pagina.evaluate(() => window.__imont.estado.tela)}`);
    console.log(`${s} s`, JSON.stringify({ kmh: Math.round(m.velocidade * 3.6), andou: Math.round(andou), rua: m.rua, quadros: eu.quadros, piorQuadroMs: +eu.pior.toFixed(1), acimaDe34: eu.lentos, memoriaMB: Math.round(m.memoria / 1e6), blocos: m.blocos, geometrias: m.geometrias, texturas: m.texturas, cpuMs: +m.cpuMs.toFixed(1), gpuMs: m.gpuMs && +m.gpuMs.toFixed(1), msQuadroMaior: +m.carregamento.msQuadroMaior.toFixed(1) }));
    if (eu.fim) break;
    // encalhou (bateu num carro parado, saiu da pista): volta ao caminho 25 m adiante e segue
    if (eu.parado > 6) {
      const k = Math.min(linha.length - 2, eu.k + 6);
      console.log(`encalhou em (${m.x.toFixed(0)}, ${m.z.toFixed(0)}), ${m.rua}: volta ao caminho adiante`);
      await pagina.evaluate(([x, z, r, i]) => window.__imont.ir(x, z, r).then(() => void (window.__travessia.k = i)), [...linha[k], rumoEm(k), k]);
    }
  }
  console.log(`travessia: ${Math.round(andou)} m andados, ${lentos} quadros acima de 34 ms`);

  // seis fotos na altura dos olhos
  const pequenas = nos.filter((n) => n.tipo === 2).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const chegada = (no) => {
    // 30 m antes da praça, numa rua de mão dupla que chega nela
    const t = no.vias.map((k) => vias[k]).find((v) => !v.mao && v.comprimento > 45) ?? vias[no.vias[0]];
    const pts = nos[t.b] === no ? [...t.pts].reverse() : t.pts;
    let [k, falta] = [0, 30];
    while (k < pts.length - 2 && falta > 0) falta -= Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]), k++;
    return naRua(vias, pts[k][0], pts[k][1], no.x, no.z);
  };
  // o morro: o ponto de rua mais alto entre 900 e 2000 m do marco zero, olhando para o centro
  const altura = lerRelevo();
  const alto = vias.filter((v) => v.k < 4).flatMap((v) => v.pts).filter(([x, z]) => Math.hypot(x, z) > 900 && Math.hypot(x, z) < 2000).reduce((m, p) => (altura(p[0], p[1]) > altura(m[0], m[1]) ? p : m));
  const lugares = [
    ['rotatoria-centro', ...chegada(pequenas[0])],
    ['rotatoria-bairro', ...chegada(pequenas[5])],
    ['avenida', ...naRua(vias, 128, 200, 128, 600)],
    ['bairro', ...naRua(vias, -1276, -1540, -1276, -1700)],
    ['morro', ...naRua(vias, alto[0], alto[1], 0, 0)],
    ['saida', ...naRua(vias, -1217, 4700, -1217, 5400)],
  ];
  await pagina.evaluate(() => window.__imont.comandar({}));
  for (const [nome, x, z, rumo] of lugares) {
    await pagina.evaluate(([a, b, c]) => window.__imont.ir(a, b, c), [x, z, rumo]);
    await pagina.evaluate(() => window.__imont.camera('motorista'));
    await pagina.waitForTimeout(3500);
    const m = await medidas(pagina);
    console.log(`foto ${nome}: (${x.toFixed(0)}, ${z.toFixed(0)}) ${m.rua}; ${Math.round(m.fps)} quadros/s, placa ${m.gpuMs && m.gpuMs.toFixed(1)} ms, ${m.desenhos} desenhos, ${m.triangulos} triângulos`);
    await foto(`travessia-${nome}`);
  }
}

/**
 * Todas as rotatórias da cidade vistas do chão, do banco do motorista, a uns 28 m da entrada: uma foto por rotatória
 * (rotatoria-01 ...), na ordem da distância ao centro, a mesma da folha de cima. As pequenas são os nós de praça
 * redonda; as grandes, cada anel de mão única. Abrir em `?cidade` ou `?mundo`; leva uns 2 minutos. SO=3,7 tira só essas.
 */
export async function rotatorias({ pagina, foto }) {
  const grafo = lerGrafo();
  const { nos, vias } = grafo;
  // de onde olhar: 28 m antes do fim de uma rua que chega (de preferência de mão dupla), virado para a rotatória
  const olhar = (chegadas, alvo) => {
    const t = chegadas.find((v) => !v.via.mao && v.via.comprimento > 45) ?? chegadas.find((v) => v.via.comprimento > 45) ?? chegadas[0];
    if (!t) return null;
    const pts = t.peloFim ? [...t.via.pts].reverse() : t.via.pts;
    let [k, falta] = [0, 28];
    while (k < pts.length - 2 && falta > 0) falta -= Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]), k++;
    return naRua(vias, pts[k][0], pts[k][1], alvo[0], alvo[1]);
  };
  const lista = [];
  nos.forEach((no, i) => {
    if (no.tipo !== 2) return;
    const chegadas = no.vias.map((t) => ({ via: vias[t], peloFim: vias[t].b === i }));
    lista.push({ x: no.x, z: no.z, tipo: 'praça', lugar: olhar(chegadas, [no.x, no.z]) });
  });
  const vistos = new Set();
  vias.forEach((v, t) => {
    if (!v.anel || vistos.has(t)) return;
    const grupo = [];
    const fila = [t];
    vistos.add(t);
    while (fila.length) {
      const q = fila.pop();
      grupo.push(q);
      for (const n of [vias[q].a, vias[q].b]) for (const o of nos[n].vias) if (vias[o].anel && !vistos.has(o)) fila.push(o) && vistos.add(o);
    }
    const pts = grupo.flatMap((q) => vias[q].pts);
    const [x, z] = [pts.reduce((m, p) => m + p[0], 0) / pts.length, pts.reduce((m, p) => m + p[1], 0) / pts.length];
    const doAnel = new Set(grupo.flatMap((q) => [vias[q].a, vias[q].b]));
    const chegadas = [...doAnel].flatMap((n) => nos[n].vias.filter((o) => !vias[o].anel).map((o) => ({ via: vias[o], peloFim: vias[o].b === n })));
    lista.push({ x, z, tipo: 'anel', lugar: olhar(chegadas, [x, z]) });
  });
  lista.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const so = process.env.SO?.split(',').map(Number);
  await pagina.evaluate(() => window.__imont.comandar({}));
  if ((process.env.IMONT_CONSULTA ?? '').includes('mundo')) {
    await pagina.getByRole('button', { name: /^(Continuar|Jogar)$/ }).first().click({ timeout: 8000 });
    await pagina.waitForFunction(() => window.__imont.estado.tela === 'jogando', null, { timeout: 30_000 });
  }
  for (const [n, r] of lista.entries()) {
    if ((so && !so.includes(n + 1)) || !r.lugar) continue;
    const [x, z, rumo] = r.lugar;
    await pagina.evaluate(([a, b, c]) => window.__imont.ir(a, b, c), [x, z, rumo]);
    await pagina.evaluate(() => window.__imont.camera('motorista'));
    await pagina.waitForTimeout(2600);
    const m = await medidas(pagina);
    console.log(`rotatória ${n + 1} (${r.tipo}) em (${r.x.toFixed(0)}, ${r.z.toFixed(0)}), vista de (${x.toFixed(0)}, ${z.toFixed(0)}) ${m.rua}; ${Math.round(m.fps)} quadros/s`);
    await foto(`rotatoria-${String(n + 1).padStart(2, '0')}`);
  }
}
