/** O que fotografar no cruzamento de teste. */

/** Anda `s` segundos sem desenhar e desenha o último quadro, com a câmera onde mandarem. */
const andar = (pagina, s, camera) =>
  pagina.evaluate(([t, c]) => {
    const r = window.cruzamento;
    if (c) r.olhar(...c);
    for (let i = 0; i < t * 30; i++) r.quadro(1 / 30, i > t * 30 - 6);
  }, [s, camera]);

const ESQUINA = [[-15, 8, -17], [2, 0.5, 2], 50];

export async function geral({ pagina, foto, abrir }) {
  await abrir();
  await andar(pagina, 8, ESQUINA);
  await foto('geral-1');
  await andar(pagina, 9, [[13, 3, -12], [-2, 1.2, 3], 45]);
  await foto('geral-2');
  await andar(pagina, 6, [[-3, 1.7, -14], [1, 1.6, 8], 55]);
  await foto('geral-3');
  await andar(pagina, 1, [[35, 62, -40], [36, 0, 30], 50]);
  await foto('geral-4');
}

/** O ônibus no ponto: chegando, com as portas abertas e saindo. */
export async function onibus({ pagina, foto, abrir }) {
  await abrir();
  for (const [n, alvo, de, para, fov] of [
    ['onibus-1', 'chega', [-9, 2.2, 13], [0, 1.3, 1], 50],
    ['onibus-2', 'aberto', [-5.4, 2.1, 9.5], [-1.2, 1.2, 0], 62],
    ['onibus-3', 'aberto', [-3.6, 1.75, 10.5], [-1.6, 1.3, 1], 55],
    ['onibus-4', 'sai', [9, 3, 12], [0, 1.4, 0], 50],
  ]) {
    const s = await pagina.evaluate(([alvo, de, para, fov]) => {
      const { transito, quadro, acompanhar } = window.cruzamento;
      const o = transito.motoristas.at(-1);
      const pronto = { chega: () => o.linha.seta === -1 && o.v < 3 && o.linha.portas === 0, aberto: () => o.linha.aberto, sai: () => o.linha.portas === 0 && o.lado < -0.1 && o.v > 1.5 && o.linha.seta === 1 }[alvo];
      let i = 0;
      while (!(pronto() && transito.naRua(o)) && i++ < 6000) quadro(1 / 30, false);
      for (let k = 0; k < 6; k++) {
        acompanhar(o.id, de, para, fov);
        quadro(1 / 60);
      }
      return i / 30;
    }, [alvo, de, para, fov]);
    console.log(n, s.toFixed(1));
    await foto(n);
  }
}

/** Quanto custa por quadro, com a cena cheia e três espelhos, vista da esquina e de dentro da rua. */
export async function custo({ pagina, foto, abrir }) {
  for (const [n, busca] of [['vazio', 'carros=1&gente=0'], ['carros', 'carros=15&gente=0'], ['cheio', 'carros=15&gente=40'], ['espelhos', 'carros=15&gente=40&espelhos=3']]) {
    await abrir(busca);
    await pagina.evaluate((c) => window.cruzamento.olhar(...c), ESQUINA);
    await pagina.waitForTimeout(6000);
    console.log(n, JSON.stringify(await pagina.evaluate(() => {
      const { medidor: m, info } = window.cruzamento;
      return { fps: Math.round(m.fps), cpu: +m.cpuMs.toFixed(2), gpu: m.gpuMs && +m.gpuMs.toFixed(2), desenhos: info().calls, triangulos: info().triangles };
    })));
    await foto(`custo-${n}`);
  }
}
