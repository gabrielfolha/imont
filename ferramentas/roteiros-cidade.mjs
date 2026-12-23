// Roteiros de foto e medição do modo cidade. Abrir com IMONT_CONSULTA='?cidade'.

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
