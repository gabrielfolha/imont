// Trânsito, ônibus, faróis e gente nas ruas da cidade. Abrir com IMONT_CONSULTA='?cidade'.

const contar = (pagina) => pagina.evaluate(() => {
  const { vida } = window.__imont.jogo;
  const { fps, cpuMs, gpuMs, escala, desenhos, triangulos, rua, x, z } = window.__imont.estado;
  const naRua = vida.transito.motoristas.filter((m) => vida.transito.naRua(m));
  const perto = (p, r) => Math.hypot(p.x - x, p.z - z) < r;
  return {
    rua, fps: Math.round(fps), cpu: +cpuMs.toFixed(1), gpu: +gpuMs.toFixed(1), escala, desenhos, triangulos,
    carros: naRua.length, carrosPerto: naRua.filter((m) => perto(m.pose, 60)).length, gentePerto: vida.gente.multidao.pessoas.filter((p) => p.guia !== 'fora' && perto(p, 40)).length,
  };
});

/** Põe a câmera onde se pedir, solta do carro: `de` e `para` em metros da cidade, com a altura contada do chão. */
export const soltarCamera = (pagina, de, para, fov = 50) => pagina.evaluate(([a, b, f]) => {
  const { jogo } = window.__imont;
  const { cameras, passeio } = jogo;
  const chao = (x, z) => passeio.mundo.alturaAbaixo(x, 600, z, 800) ?? 0;
  cameras.__atualizar ??= cameras.atualizar;
  cameras.atualizar = a ? () => {
    const { camera } = cameras;
    camera.position.set(a[0], chao(a[0], a[2]) + a[1], a[2]);
    camera.fov = f;
    camera.lookAt(b[0], chao(b[0], b[2]) + b[1], b[2]);
    camera.updateMatrixWorld();
  } : cameras.__atualizar;
}, [de, para, fov]);

/** Fotos do carro do jogador andando pela cidade cheia, e as medidas. */
export async function vida({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({}));
  await pagina.waitForTimeout(2500);
  await foto('vida-1');
  console.log(JSON.stringify(await contar(pagina)));
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(3000);
  await foto('vida-2');
  console.log(JSON.stringify(await contar(pagina)));
  await pagina.evaluate(() => { window.__imont.camera('atras'); window.__imont.comandar({ frente: 0.45 }); });
  for (const n of [3, 4]) {
    await pagina.waitForTimeout(4000);
    await foto(`vida-${n}`);
    console.log(JSON.stringify(await contar(pagina)));
  }
}

/** Um cruzamento com farol visto da esquina, por alguns ciclos: carros, gente atravessando, luzes. */
export async function vidaEsquina({ pagina, foto }) {
  const c = await pagina.evaluate(async () => {
    const { vida, passeio } = window.__imont.jogo;
    const { x, z } = passeio.foto().pos.reduce((o, v, i) => ({ ...o, [['x', 'y', 'z'][i]]: v }), {});
    const perto = [...vida.rede.farois.keys()].map((no) => {
      const l = vida.rede.postes.filter((p) => p.cruzamento === no).map((p) => p.direita);
      return { x: l.reduce((s, p) => s + p[0], 0) / l.length, z: l.reduce((s, p) => s + p[1], 0) / l.length, bracos: l.length };
    }).filter((q) => q.bracos > 3).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    window.__imont.comandar({ freioMao: 1 });
    return perto;
  });
  for (const [n, [dx, dz]] of [[1, [-15, 14]], [2, [16, -13]], [3, [13, 15]]]) {
    await soltarCamera(pagina, [c.x + dx, 5, c.z + dz], [c.x, 0.6, c.z], 60);
    await pagina.waitForTimeout(6000);
    await foto(`vida-esquina-${n}`);
    console.log(JSON.stringify(await contar(pagina)));
  }
}

/** Atrás do ônibus, no ponto e andando. */
export async function vidaOnibus({ pagina, foto }) {
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  const seguir = (de, para) => pagina.evaluate(([a, b]) => {
    const { vida, cameras, passeio } = window.__imont.jogo;
    const m = vida.transito.motoristas.find((q) => q.linha);
    const chao = (x, z) => passeio.mundo.alturaAbaixo(x, 600, z, 800) ?? 0;
    cameras.atualizar = () => {
      const p = m.pose;
      const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
      const ir = ([x, y, z]) => [p.x + c * x + s * z, chao(p.x, p.z) + y, p.z - s * x + c * z];
      cameras.camera.position.set(...ir(a));
      cameras.camera.fov = 55;
      cameras.camera.lookAt(...ir(b));
      cameras.camera.updateMatrixWorld();
    };
  }, [de, para]);
  const espera = (f, s) => pagina.waitForFunction(f, null, { timeout: s * 1000 }).catch(() => console.log('não aconteceu'));
  await seguir([-7, 3.2, 12], [0, 1.2, 0]);
  await espera(() => { const { vida } = window.__imont.jogo; return vida.transito.naRua(vida.transito.motoristas.find((q) => q.linha)); }, 25);
  await pagina.waitForTimeout(1500);
  await foto('vida-onibus-1');
  await espera(() => window.__imont.jogo.vida.transito.motoristas.find((q) => q.linha).linha.portas > 0.9, 35);
  await seguir([-8, 2.6, 9], [-1.5, 1.2, 1]);
  await pagina.waitForTimeout(1800);
  await foto('vida-onibus-2');
  console.log(JSON.stringify(await contar(pagina)));
}

/** Bate na traseira de um carro do trânsito e fotografa a pancada, a reclamação e a volta para a faixa. */
export async function vidaBatida({ pagina, foto }) {
  await pagina.waitForTimeout(1500);
  const achou = await pagina.evaluate(async () => {
    const i = window.__imont;
    const { vida, passeio } = i.jogo;
    const [x, , z] = passeio.foto().pos;
    const perto = vida.transito.motoristas.filter((m) => {
      if (m.linha || !vida.transito.naRua(m)) return false;
      const t = m.trecho(m.s);
      const s = m.s - t.ini;
      return !t.via.passa && s > 26 && t.via.linha.total - s > 25;
    }).sort((a, b) => Math.hypot(a.pose.x - x, a.pose.z - z) - Math.hypot(b.pose.x - x, b.pose.z - z))[0];
    if (!perto) return null;
    window.__alvo = perto;
    perto.espera = 30;
    const e = perto.em(perto.s - perto.veiculo.comprimento - 15);
    await i.ir(e.x, e.z, e.rumo);
    window.__batidas = [];
    vida.transito.ouvintes.add((ev) => window.__batidas.push(`${ev.tipo} ${(ev.forca ?? 0).toFixed(1)}`));
    return perto.trecho(perto.s).via.id;
  });
  console.log('alvo', achou);
  if (!achou) return;
  await pagina.waitForTimeout(1200);
  const lado = async (de, para) => {
    const p = await pagina.evaluate(() => { const { x, z, rumo } = window.__alvo.pose; return { x, z, rumo }; });
    const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
    const ir = ([x, y, z]) => [p.x + c * x + s * z, y, p.z - s * x + c * z];
    await soltarCamera(pagina, ir(de), ir(para), 50);
  };
  await lado([5.5, 2.2, -7.5], [0, 0.7, -1.5]);
  await pagina.evaluate(() => window.__imont.comandar({ frente: 0.75 }));
  await pagina.waitForFunction(() => window.__alvo.solto, null, { timeout: 12000 }).catch(() => console.log('não bateu'));
  await foto('vida-batida-1');
  await pagina.evaluate(() => window.__imont.comandar({ tras: 1 }));
  await pagina.waitForTimeout(1700);
  await foto('vida-batida-2');
  await pagina.waitForTimeout(1500);
  await soltarCamera(pagina, null, null);
  await pagina.waitForTimeout(900);
  await foto('vida-batida-3');
  await pagina.waitForFunction(() => !window.__alvo.solto, null, { timeout: 15000 }).catch(() => console.log('não voltou'));
  await pagina.waitForTimeout(2500);
  await foto('vida-batida-4');
  console.log(JSON.stringify({ ...(await contar(pagina)), eventos: await pagina.evaluate(() => window.__batidas) }));
}

/** O carro de quem joga largado em cima de uma faixa, com gente em volta: desviam, reclamam, um tira foto. */
export async function vidaFaixa({ pagina, foto }) {
  await pagina.evaluate(async () => {
    const i = window.__imont;
    const { vida, passeio } = i.jogo;
    const [x, , z] = passeio.foto().pos;
    const t = vida.rede.aPe.travessias.filter((q) => q.pontos.length > 1).map((q) => {
      const [a, b] = [q.pontos[0], q.pontos.at(-1)];
      return { a, b, d: Math.hypot((a[0] + b[0]) / 2 - x, (a[2] + b[2]) / 2 - z), l: Math.hypot(a[0] - b[0], a[2] - b[2]) };
    }).filter((q) => q.d < 90 && q.l > 5).sort((p, q) => p.d - q.d)[0];
    const atravessa = Math.atan2(t.b[0] - t.a[0], t.b[2] - t.a[2]);
    // no meio da metade direita da pista, atravancando a faixa
    await i.ir(t.a[0] + (t.b[0] - t.a[0]) * 0.3, t.a[2] + (t.b[2] - t.a[2]) * 0.3, atravessa + Math.PI / 2);
    i.comandar({ freioMao: 1 });
    window.__faixa = t;
  });
  const t = await pagina.evaluate(() => window.__faixa);
  const [mx, mz] = [(t.a[0] + t.b[0]) / 2, (t.a[2] + t.b[2]) / 2];
  await pagina.waitForTimeout(12000);
  for (const [n, [dx, dz]] of [[1, [-8, 7]], [2, [8, -7]]]) {
    await soltarCamera(pagina, [mx + dx, 3, mz + dz], [mx, 0.9, mz], 55);
    await pagina.waitForTimeout(3500);
    await foto(`vida-faixa-${n}`);
  }
  console.log(JSON.stringify(await contar(pagina)));
}

/** Contra um poste de farol, para ver que ele segura, e quanto custa a cidade com a vida e sem ela. */
export async function vidaPoste({ pagina, foto }) {
  await pagina.evaluate(async () => {
    const i = window.__imont;
    const { vida, passeio } = i.jogo;
    const [x, , z] = passeio.foto().pos;
    const p = [...vida.rede.postes].filter((q) => q.grupo).sort((a, b) => Math.hypot(a.direita[0] - x, a.direita[1] - z) - Math.hypot(b.direita[0] - x, b.direita[1] - z))[0];
    const [px, pz] = p.direita;
    await i.ir(px - Math.sin(p.rumo) * 11, pz - Math.cos(p.rumo) * 11, p.rumo);
    i.comandar({ frente: 0.7 });
    window.__poste = [px, pz, p.rumo];
  });
  const [px, pz, rumo] = await pagina.evaluate(() => window.__poste);
  await soltarCamera(pagina, [px + Math.cos(rumo) * 6 - Math.sin(rumo) * 5, 2.4, pz - Math.sin(rumo) * 6 - Math.cos(rumo) * 5], [px, 1, pz], 50);
  await pagina.waitForTimeout(3500);
  await foto('vida-poste');
  const passou = await pagina.evaluate(() => { const [x, , z] = window.__imont.jogo.passeio.foto().pos; const [a, b, r] = window.__poste; return (x - a) * Math.sin(r) + (z - b) * Math.cos(r); });
  console.log(`o carro parou a ${(-passou).toFixed(2)} m do poste (o para-choque fica uns 2 m à frente do meio)`);
}

/** Quanto pesa a vida na placa de vídeo: a mesma vista com ela e sem ela, várias vezes. */
export async function vidaCusto({ pagina }) {
  await pagina.evaluate(() => window.__imont.comandar({}));
  await pagina.waitForTimeout(3000);
  for (const com of [true, false, true, false]) {
    await pagina.evaluate((v) => { window.__imont.jogo.vida.grupo.visible = v; }, com);
    await pagina.waitForTimeout(3500);
    const medidas = [];
    for (let n = 0; n < 6; n++) {
      medidas.push(await contar(pagina));
      await pagina.waitForTimeout(400);
    }
    const media = (k) => +(medidas.reduce((s, m) => s + m[k], 0) / medidas.length).toFixed(1);
    console.log(com ? 'com a vida' : 'sem a vida', JSON.stringify({ gpu: media('gpu'), cpu: media('cpu'), fps: media('fps'), escala: media('escala'), desenhos: media('desenhos'), triangulos: media('triangulos'), carros: medidas[0].carros, gentePerto: medidas[0].gentePerto }));
  }
}

/** A cidade com missões, num roteiro só: loja, praça, vaga, retorno na rua sem saída e cruzamento largo, com o custo de cada lugar. Até uns 5 minutos. */
export async function vidaMissoes({ pagina, foto }) {
  const ir = async (x, z) => {
    await pagina.evaluate(async ([a, b]) => { await window.__imont.ir(a, b, 0); window.__imont.comandar({ freioMao: 1 }); }, [x, z]);
    await pagina.waitForTimeout(5000);
  };
  const esperar = (f, s) => pagina.waitForFunction(f, null, { timeout: s * 1000, polling: 200 }).then(() => true, () => false);
  const medir = async (onde) => {
    const contas = await pagina.evaluate(() => {
      const { vida } = window.__imont.jogo;
      return { visitas: vida.visitas.contas, aPe: vida.missoes.contas, cabem: { carros: vida.transito.entradas.limite, gente: vida.missoes.limite }, sentados: vida.gente.multidao.pessoas.filter((p) => p.assento).length };
    });
    console.log(onde, JSON.stringify({ ...(await contar(pagina)), ...contas }));
  };
  /** A câmera ao lado de `window.__alvo`, à altura dos olhos, a tantos metros. */
  const olhar = async (de, para = [0, 1, 0], fov = 50) => {
    const p = await pagina.evaluate(() => { const { x, z, rumo } = window.__alvo; return { x, z, rumo }; });
    const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
    const em = ([x, y, z]) => [p.x + c * x + s * z, y, p.z - s * x + c * z];
    await soltarCamera(pagina, em(de), em(para), fov);
    await pagina.waitForTimeout(400);
  };

  await ir(5.5, 11);
  // os cruzamentos são só os da janela em volta: escolhe o largo enquanto está no centro
  const largo = await pagina.evaluate(() => {
    const c = window.__imont.jogo.consulta.cruzamentos.filter((q) => q.largo).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    return c ? [c.x, c.z] : null;
  });
  await foto('missoes-1-centro');
  await medir('centro');
  // alguém a três passos de uma porta: `cena` com destino é quem entra ou sai dela
  const naPorta = await esperar(() => {
    const { vida } = window.__imont.jogo;
    const p = vida.gente.multidao.pessoas.find((q) => q.guia === 'cena' && !q.assento && Math.hypot(q.vx, q.vz) > 0.3 && vida.missoes.portas.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 1.5));
    const porta = p && vida.missoes.portas.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
    if (porta) window.__alvo = porta;
    return !!porta;
  }, 45);
  if (naPorta) await olhar([2.5, 1.7, 5]);
  await foto('missoes-2-porta');
  await soltarCamera(pagina, null, null);
  const naVaga = await esperar(() => {
    const m = [...window.__imont.jogo.vida.visitas.todas].map((v) => v.m).find((q) => q.manobra && !q.manobra.acabou && !q.manobra.presa);
    if (m) window.__alvo = m.pose;
    return !!m;
  }, 60);
  if (naVaga) await olhar([-6, 2, 7], [0, 0.8, 0]);
  await foto('missoes-3-vaga');
  await soltarCamera(pagina, null, null);

  await ir(150, 100);
  const sentou = await esperar(() => {
    const p = window.__imont.jogo.vida.gente.multidao.pessoas.find((q) => q.assento && q.assento.u === 1);
    if (p) window.__alvo = p;
    return !!p;
  }, 30);
  if (sentou) await olhar([2.2, 1.5, 4.2], [0, 0.7, 0]);
  await foto('missoes-4-praca');
  await medir('praça');
  await soltarCamera(pagina, null, null);

  await ir(-1276, -1543);
  await medir('casas');
  const volta = await esperar(() => {
    const m = window.__imont.jogo.vida.transito.motoristas.find((q) => q.retorna);
    if (m) window.__alvo = m.pose;
    return !!m;
  }, 60);
  if (volta) await olhar([-7, 2.4, 8], [0, 0.8, 0]);
  await foto('missoes-5-retorno');
  await soltarCamera(pagina, null, null);

  if (largo) {
    await ir(...largo);
    await soltarCamera(pagina, [largo[0] - 16, 5, largo[1] + 15], [largo[0], 0.6, largo[1]], 60);
    await pagina.waitForTimeout(5000);
  }
  await foto('missoes-6-largo');
  await medir('cruzamento largo');
  console.log(JSON.stringify({ naPorta, naVaga, sentou, volta, largo }));
}
