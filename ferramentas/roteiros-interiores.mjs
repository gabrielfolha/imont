// O que há atrás das portas da cidade: casas, sobrado, lojas e prédio, de dia e de noite, e o custo de entrar e sair.
// Abrir com IMONT_CONSULTA='?mundo' e IMONT_LIMITE=600. Os prédios são escolhidos pelo que têm dentro, e não pelo endereço.

const [DIA, NOITE] = [10 * 60 + 30, 19 * 60 + 50];
const na = (pagina, f, a) => pagina.evaluate(f, a);

async function chegar(pagina) {
  await pagina.keyboard.press('Enter');
  await pagina.waitForTimeout(600);
  await pagina.waitForFunction(() => window.__imont.jogo.historia && window.__imont.jogo.interiores.pronto, null, { timeout: 120_000 });
  await na(pagina, () => {
    const { jogo } = window.__imont;
    const { interiores, aPe, cidade } = jogo;
    const { enquadrar, suavizar } = aPe;
    const noMapa = (l, [u, y, v]) => {
      const [s, c] = [Math.sin(l.rumo), Math.cos(l.rumo)];
      return [l.x + u * c + v * s, l.y + y, l.z - u * s + v * c];
    };
    window.__dentro = {
      /** O que há em volta: uma linha por porta. */
      async achar(x, z, raio) {
        const saida = [];
        for (const e of await cidade.gerador.entradas(x, z, raio)) {
          if (e.tranca) continue;
          const { montagem: m, ms } = await cidade.gerador.entrar(e.id, 0);
          if (m) saida.push({ id: e.id, lugar: e.lugar, feitio: m.feitio, ramo: m.ramo, cima: m.comodos.some((c) => c.y > 2), comodos: m.comodos.length, area: m.comodos.reduce((s, c) => s + (c.area[2] - c.area[0]) * (c.area[3] - c.area[1]), 0), andares: m.elevador?.andares ?? 0, ms, triangulos: m.malhas.reduce((s, q) => s + q.indices.length / 3, 0) });
        }
        return saida;
      },
      async ir(l, v = 2.4, u = 0) {
        const [x, , z] = noMapa(l, [u, 0, v]);
        jogo.indoPara = { x, z };
        await cidade.esperar(x, z);
        for (let k = 0; k < 100 && jogo.passeio.mundo.alturaAbaixo(x, l.y + 2.4, z, 12) === null; k++) await new Promise((r) => setTimeout(r, 50));
        jogo.aPe.comecar({ x, z, rumo: l.rumo + Math.PI }, jogo.passeio.mundo.alturaAbaixo(x, l.y + 2.4, z, 12) ?? l.y);
        jogo.aPe.camera.comecar(l.rumo + Math.PI);
        jogo.indoPara = null;
      },
      pe([u, y, v], olha) {
        const l = interiores.atual.m.lugar;
        const [x, py, z] = noMapa(l, [u, y, v]);
        aPe.comecar({ x, z, rumo: l.rumo + olha }, py);
        aPe.camera.comecar(l.rumo + olha);
      },
      olhar(de, para) {
        const l = interiores.atual.m.lugar;
        const [p, q] = [noMapa(l, de), noMapa(l, para)];
        aPe.suavizar = () => undefined;
        aPe.enquadrar = (camera) => {
          camera.position.set(...p);
          camera.fov = 66;
          camera.near = 0.06;
          camera.updateProjectionMatrix();
          camera.lookAt(...q);
          return true;
        };
      },
      soltar() {
        aPe.enquadrar = enquadrar;
        aPe.suavizar = suavizar;
      },
      hora(m) {
        jogo.historia.rotina.dia.minuto = m;
        jogo.luz.mostrar(m);
      },
      /** Os quadros de tantos segundos: o maior, o de 95% e a CPU do pior. */
      medir(segundos) {
        return new Promise((ok) => {
          const vaos = [];
          let [antes, cpu] = [0, 0];
          const quadro = jogo.quadro;
          jogo.quadro = (...a) => {
            const t = performance.now();
            quadro.apply(jogo, a);
            cpu = Math.max(cpu, performance.now() - t);
          };
          const fim = performance.now() + segundos * 1000;
          const passo = (t) => {
            if (antes) vaos.push(t - antes);
            antes = t;
            if (performance.now() < fim) return void requestAnimationFrame(passo);
            jogo.quadro = quadro;
            vaos.sort((a, b) => a - b);
            ok(`maior ${vaos.at(-1).toFixed(1)} ms, 95% ${vaos[Math.floor(vaos.length * 0.95)].toFixed(1)} ms, CPU do pior ${cpu.toFixed(1)} ms, ${vaos.length} quadros`);
          };
          requestAnimationFrame(passo);
        });
      },
    };
  });
}

const dica = (pagina) => na(pagina, () => document.querySelector('.dicaTecla.visivel span')?.textContent ?? null);
const pronto = (pagina, id) => pagina.waitForFunction((k) => window.__imont.jogo.interiores.atual?.m.id === k && window.__imont.jogo.interiores.atual.pronto, id, { timeout: 20_000 }).then(() => true, () => false);

/** Procura até ter o que se pediu: quantos de cada. */
async function escolher(pagina, pedidos) {
  const { x, z } = await na(pagina, () => { const { pos } = window.__imont.jogo.passeio.foto(); return { x: pos[0], z: pos[2] }; });
  const tem = {};
  for (let volta = 0; volta < 14; volta++) {
    const [cx, cz] = [x + 150 * Math.cos(volta * 2.4) * Math.sqrt(volta), z + 150 * Math.sin(volta * 2.4) * Math.sqrt(volta)];
    for (const e of await na(pagina, ([a, b]) => window.__dentro.achar(a, b, 90), [cx, cz])) for (const [nome, { quantos, serve }] of Object.entries(pedidos)) {
      const lista = (tem[nome] ??= []);
      if (lista.length < quantos && serve(e) && !lista.some((o) => o.ramo === e.ramo && e.feitio === 'loja')) lista.push(e);
    }
    if (Object.entries(pedidos).every(([n, p]) => tem[n]?.length >= p.quantos)) break;
  }
  return tem;
}

/** Vistas de cada cômodo, na altura dos olhos: da quina de onde mais se vê, com quem joga num pedaço livre do chão. */
const vistasDe = (pagina) => na(pagina, () => {
  const { m } = window.__imont.jogo.interiores.atual;
  const caixas = Array.from({ length: m.caixas.length / 6 }, (_, i) => m.caixas.slice(i * 6, i * 6 + 6));
  const bate = ([x, y, z], folga) => caixas.some(([cx, cy, cz, a, b, c]) => Math.abs(x - cx) < a + folga && Math.abs(y - cy) < b && Math.abs(z - cz) < c + folga);
  const ateOnde = (p, q) => {
    for (let t = 0; t < 1; t += 0.04) if (bate(p.map((v, k) => v + (q[k] - v) * t), 0.05)) return t;
    return 1;
  };
  const vistos = new Set();
  return m.comodos.flatMap(({ nome, area: [x0, z0, x1, z1], y, pe }) => {
    if (vistos.has(nome + Math.round(y)) || (x1 - x0) * (z1 - z0) < 2.2 || ['vazio', 'sob', 'patamar'].includes(nome)) return [];
    vistos.add(nome + Math.round(y));
    const olho = y + Math.min(1.75, pe - 0.3);
    const quinas = [0.22, 0.75].flatMap((d) => [[x0 + d, z1 - d, x1 - 0.5, z0 + 0.5], [x1 - d, z1 - d, x0 + 0.5, z0 + 0.5], [x0 + d, z0 + d, x1 - 0.5, z1 - 0.5], [x1 - d, z0 + d, x0 + 0.5, z1 - 0.5]].map(([a, b, p, q]) => ({ de: [a, olho, b], para: [p, y + 0.9, q], d })));
    const nota = ({ de, para, d }) => ateOnde(de, para) * Math.hypot(para[0] - de[0], para[2] - de[2]) - d;
    const { de, para } = quinas.reduce((a, b) => (nota(b) > nota(a) ? b : a));
    let livre = null;
    for (let x = x0 + 0.4; x < x1 - 0.3; x += 0.2) for (let z = z0 + 0.4; z < z1 - 0.3; z += 0.2) {
      if ([0.2, 0.6, 1, 1.5].some((h) => bate([x, y + h, z], 0.28))) continue;
      const longe = Math.abs(Math.hypot(x - de[0], z - de[2]) - 2.6) + Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2) * 0.3;
      if (!livre || longe < livre.longe) livre = { x, z, longe };
    }
    return livre ? [{ nome: `${nome}${y > 1 ? '-cima' : ''}`, de, para, pe: [livre.x, y + 0.05, livre.z] }] : [];
  });
});

async function visitar(pagina, foto, nome, e, { noite = false, comodos = 4 } = {}) {
  await na(pagina, (m) => { window.__dentro.soltar(); window.__dentro.hora(m); }, noite ? NOITE : DIA);
  await na(pagina, (l) => window.__dentro.ir(l), e.lugar);
  const montou = await pronto(pagina, e.id);
  await pagina.waitForTimeout(700);
  const fim = noite ? '-noite' : '';
  console.log(`${nome}${fim}: ${e.feitio} ${e.ramo}, ${e.comodos} cômodos, ${Math.round(e.area)} m², ${e.triangulos} triângulos; montou ${montou}; dica ${await dica(pagina)}`);
  const onde = await na(pagina, () => window.__imont.jogo.interiores.atual?.aqui([...window.__imont.jogo.aPe.quem.pe]).map((v) => v.toFixed(2)).join(' '));
  console.log(`   na rua, no quadro da porta: ${onde}`);
  await foto(`dentro-${nome}-1rua${fim}`);
  if (!montou) return;
  await na(pagina, (l) => window.__dentro.ir(l, 0.95), e.lugar);
  await pagina.waitForTimeout(350);
  const antes = await dica(pagina);
  await pagina.keyboard.press('KeyF', { delay: 60 });
  await pagina.waitForTimeout(1300);
  await foto(`dentro-${nome}-2porta${fim}`);
  const medida = na(pagina, () => window.__dentro.medir(2.6));
  await pagina.keyboard.down('KeyW');
  await pagina.waitForTimeout(1500);
  await pagina.keyboard.up('KeyW');
  console.log(`   na porta: ${antes}; entrando: ${await medida}; dentro ${await na(pagina, () => window.__imont.jogo.interiores.dentro)}`);
  await foto(`dentro-${nome}-3entrou${fim}`);
  if (!(await na(pagina, () => window.__imont.jogo.interiores.dentro))) return;
  const vistas = (await vistasDe(pagina)).slice(0, comodos);
  for (const v of vistas) {
    await na(pagina, (q) => { window.__dentro.pe(q.pe, 2.4); window.__dentro.olhar(q.de, q.para); }, v);
    await pagina.waitForTimeout(700);
    await foto(`dentro-${nome}-${v.nome}${fim}`);
    if (noite || !/banheiro|cozinha|quarto/.test(v.nome)) continue;
    // com a câmera de quem joga, que é a que importa em cômodo pequeno
    await na(pagina, () => window.__dentro.soltar());
    await pagina.waitForTimeout(900);
    await foto(`dentro-${nome}-${v.nome}-jogando`);
  }
  const { desenhos, triangulos, gpuMs, cpuMs } = await na(pagina, () => window.__imont.estado);
  console.log(`   lá dentro: ${desenhos} desenhos, ${triangulos} triângulos, GPU ${gpuMs?.toFixed?.(1)} ms, CPU ${cpuMs?.toFixed?.(1)} ms`);
}

const CASA = { quantos: 3, serve: (e) => e.feitio === 'moradia' && !e.cima && e.area > 35 && e.area < 140 };
const SOBRADO = { quantos: 1, serve: (e) => e.feitio === 'moradia' && e.cima && e.area > 80 };
const LOJA = { quantos: 3, serve: (e) => e.feitio === 'loja' && e.area > 25 && !['escritorio', 'recepcao'].includes(e.ramo) };
const PREDIO = { quantos: 1, serve: (e) => e.feitio === 'hall' && e.andares > 2 };

/** De dia, um de cada. */
export async function interioresDia({ pagina, foto }) {
  await chegar(pagina);
  await na(pagina, () => (window.__imont.jogo.hud.raiz.style.opacity = '1'));
  const tem = await escolher(pagina, { casa: CASA, sobrado: SOBRADO, loja: LOJA, predio: PREDIO });
  for (const [tipo, lista] of Object.entries(tem)) for (const [n, e] of lista.entries()) await visitar(pagina, foto, `${tipo}${n + 1}`, e, { comodos: tipo === 'sobrado' ? 7 : 5 });
  if (tem.predio?.[0]) await subir(pagina, foto, '');
  console.log(JSON.stringify(await na(pagina, () => ({ ...window.__imont.jogo.interiores.medidas, trancadas: window.__imont.jogo.interiores.trancadas.size }))));
}

/** De noite, os mesmos. */
export async function interioresNoite({ pagina, foto }) {
  await chegar(pagina);
  const tem = await escolher(pagina, { casa: { ...CASA, quantos: 2 }, sobrado: SOBRADO, loja: { ...LOJA, quantos: 2 }, predio: PREDIO });
  for (const [tipo, lista] of Object.entries(tem)) for (const [n, e] of lista.entries()) await visitar(pagina, foto, `${tipo}${n + 1}`, e, { noite: true, comodos: 3 });
  if (tem.predio?.[0]) await subir(pagina, foto, '-noite');
}

/** Do hall ao apartamento, pelo elevador. */
async function subir(pagina, foto, fim) {
  await na(pagina, () => {
    window.__dentro.soltar();
    const { elevador: e } = window.__imont.jogo.interiores.atual.m;
    window.__dentro.pe([e.x, e.y + 0.05, e.z], Math.PI);
  });
  await pagina.waitForTimeout(700);
  console.log('no elevador:', await dica(pagina));
  await foto(`dentro-predio-elevador${fim}`);
  await pagina.keyboard.press('KeyF', { delay: 60 });
  await pagina.waitForFunction(() => window.__imont.jogo.interiores.atual?.m.nivel === 1 && window.__imont.jogo.tela === 'jogando', null, { timeout: 15_000 }).catch(() => console.log('não subiu'));
  await pagina.waitForTimeout(1200);
  await foto(`dentro-predio-corredor${fim}`);
  for (const v of (await vistasDe(pagina)).slice(0, 5)) {
    await na(pagina, (q) => { window.__dentro.pe(q.pe, 2.4); window.__dentro.olhar(q.de, q.para); }, v);
    await pagina.waitForTimeout(700);
    await foto(`dentro-predio-1andar-${v.nome}${fim}`);
  }
}

/** Andando pela calçada, com interiores entrando e saindo: o que isso custa por quadro. */
export async function interioresCusto({ pagina, foto }) {
  await chegar(pagina);
  const tem = await escolher(pagina, { casa: { ...CASA, quantos: 1 }, loja: { ...LOJA, quantos: 1 } });
  for (const [tipo, [e]] of Object.entries(tem)) {
    await na(pagina, (l) => window.__dentro.ir(l, 2.6), e.lugar);
    await pagina.waitForTimeout(2500);
    console.log(`${tipo}, parado: ${await na(pagina, () => window.__dentro.medir(3))}`);
    for (const giro of [Math.PI / 2, -Math.PI / 2]) {
      await na(pagina, ([l, g]) => { const { aPe } = window.__imont.jogo; aPe.camera.comecar(l.rumo + g); }, [e.lugar, giro]);
      const antes = await na(pagina, () => window.__imont.jogo.interiores.medidas.montados);
      const medida = na(pagina, () => window.__dentro.medir(9));
      await pagina.keyboard.down('KeyW');
      await pagina.waitForTimeout(8600);
      await pagina.keyboard.up('KeyW');
      console.log(`${tipo}, andando pela calçada: ${await medida}; ${(await na(pagina, () => window.__imont.jogo.interiores.medidas.montados)) - antes} interiores montados`);
    }
    await foto(`dentro-calcada-${tipo}`);
  }
  console.log(JSON.stringify(await na(pagina, () => window.__imont.jogo.interiores.medidas)));
}

/** O portão da frente que abre e fecha, o muro que se pula e a porta que não abre. */
export async function interioresPortao({ pagina, foto }) {
  await chegar(pagina);
  const recado = () => na(pagina, () => document.querySelector('.aviso.visivel')?.textContent?.trim() ?? null);
  const portoes = await na(pagina, () => {
    const { soltas, passeio } = window.__imont.jogo;
    const { pos } = passeio.foto();
    const perto = soltas.portoes(pos[0], pos[2], 150).map(({ peca: { x, z, dx, dz, meio = 0.5 } }) => ({ x, z, dx, dz, meio }));
    return [perto.find((p) => p.meio < 0.8), perto.find((p) => p.meio > 1)].filter(Boolean);
  });
  for (const [n, p] of portoes.entries()) {
    const ir = (lado, vira) => na(pagina, async ([q, s, v]) => {
      const { jogo } = window.__imont;
      const [x, z] = [q.x + q.dz * s, q.z - q.dx * s];
      const rumo = Math.atan2(-q.dz * s * v, q.dx * s * v);
      jogo.aPe.comecar({ x, z, rumo }, jogo.passeio.mundo.alturaAbaixo(x, jogo.passeio.mundo.alturaAbaixo(x, 400, z, 800) + 1, z, 5));
      jogo.aPe.camera.comecar(rumo);
    }, [p, lado, vira]);
    for (const lado of [1, -1]) {
      await ir(lado, 1);
      await pagina.waitForTimeout(600);
      const antes = await dica(pagina);
      await pagina.keyboard.press('KeyF', { delay: 60 });
      await pagina.waitForTimeout(1000);
      if (lado > 0) await foto(`dentro-portao${n + 1}`);
      await pagina.keyboard.down('KeyW');
      await pagina.waitForTimeout(2000);
      await pagina.keyboard.up('KeyW');
      const adiante = await na(pagina, () => { const { aPe: { quem }, passeio: { mundo } } = window.__imont.jogo; const [x, y, z] = quem.pe; return [0.2, 0.5, 1.2].map((h) => mundo.livre([x, y + h, z], [Math.sin(quem.rumo), 0, Math.cos(quem.rumo)], 3).toFixed(2)).join(' '); });
      const passou = await na(pagina, ([q, s]) => { const [x, , z] = window.__imont.jogo.aPe.quem.pe; return ((x - q.x) * q.dz - (z - q.z) * q.dx) * s; }, [p, lado]);
      console.log(`portão ${n + 1} (${(p.meio * 2).toFixed(1)} m), lado ${lado}: ${antes}; andando, ficou a ${passou.toFixed(2)} m do lado de onde veio; livre adiante ${adiante}`);
      await pagina.waitForTimeout(300);
      if ((await dica(pagina)) === 'fechar o portão') await pagina.keyboard.press('KeyF', { delay: 60 });
      await pagina.waitForTimeout(1000);
    }
  }
  const trancada = await na(pagina, async () => {
    const { passeio, cidade } = window.__imont.jogo;
    const { pos } = passeio.foto();
    for (let k = 0; k < 30; k++) {
      const e = (await cidade.gerador.entradas(pos[0] + 160 * Math.cos(k * 2.4) * Math.sqrt(k), pos[2] + 160 * Math.sin(k * 2.4) * Math.sqrt(k), 90)).find((q) => q.tranca);
      if (e) return e;
    }
    return null;
  });
  if (!trancada) return console.log('nenhuma porta trancada por perto');
  await na(pagina, (l) => window.__dentro.ir(l, 0.8), trancada.lugar);
  await pagina.waitForTimeout(1200);
  const antes = await dica(pagina);
  await pagina.keyboard.press('KeyF', { delay: 60 });
  await pagina.waitForTimeout(500);
  console.log(`porta trancada (${trancada.tranca}): ${antes}; ${await recado()}`);
  await foto('dentro-trancada');
}
