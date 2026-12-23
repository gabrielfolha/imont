// Roteiros de foto das pessoas. Cada um recebe a página do estúdio já aberta.
const no = (pagina, f, ...a) => pagina.evaluate(([nome, args]) => window.estudio[nome](...args), [f, a]);

/** Corpos em repouso, virados para o sol: fila de frente e de costas, rostos de perto. */
export async function corpos({ pagina, foto }, lista = ['manobrista', 1, 2, 3, 4, 5, 6, 7], nome = 'fila') {
  console.log(JSON.stringify(await no(pagina, 'fila', lista, 0.8, 0, Math.PI - 0.35)));
  await no(pagina, 'foto', [0.6, 1.35, -7.4], [0, 0.86, 0], 28);
  await foto(`${nome}-frente`);
  await no(pagina, 'foto', [-1.2, 1.5, 7.4], [0, 0.86, 0], 28);
  await foto(`${nome}-costas`);
  await no(pagina, 'foto', [2.0, 1.6, -1.7], [2.0, 1.48, 0], 38);
  await foto(`${nome}-rostos-1`);
  await no(pagina, 'foto', [-1.1, 1.6, -1.7], [-1.2, 1.46, 0], 38);
  await foto(`${nome}-rostos-2`);
}

export const outros = (x) => corpos(x, ['gari', 'mercado', 'borracheiro', { cliente: 3 }, { cliente: 8 }, { cliente: 12 }, 11, 12], 'outros');

const passos = (de, n, dt) => Array.from({ length: n }, (_, i) => de + i * dt);
/** Andar e correr quadro a quadro, de lado e de frente. */
export async function andar({ pagina, foto }) {
  const t = passos(3, 8, 0.14);
  await no(pagina, 'tira', { quem: 'manobrista', v: 1.35, tempos: t });
  await foto('andar-lado');
  await no(pagina, 'tira', { quem: 3, v: 1.25, tempos: t, vista: [1.2, 1.2, 4.5] });
  await foto('andar-frente');
  await no(pagina, 'tira', { quem: 'manobrista', v: 3.4, tempos: passos(3, 8, 0.085) });
  await foto('correr-lado');
  await no(pagina, 'tira', { quem: 5, v: [[0, 0], [0.6, 1.3], [2.2, 0]], tempos: passos(0.5, 16, 0.2), colunas: 8, vista: [4.5, 1.1, 1.5] });
  await foto('arrancar-parar');
}

/** Cada gesto em quatro instantes. */
export async function gestos({ pagina, foto }) {
  const lista = [['conversar', 2, [1.2, 2.2, 3.4, 4.6]], ['celular', 1, [0.5, 1, 2, 3]], ['acenar', 3, [0.6, 0.9, 1.3, 1.7]], ['reclamar', 'borracheiro', [0.6, 0.9, 1.4, 2]], ['xingar', 11, [0.6, 0.9, 1.5, 2.2]], ['susto', 4, [0.35, 0.5, 0.7, 1]], ['relogio', { cliente: 5 }, [0.7, 1.2, 1.8, 2.4]], ['bracos', { cliente: 9 }, [0.6, 1, 2, 3]], ['cintura', 6, [0.6, 1, 2, 3]], ['limpar', 7, [0.7, 1.2, 1.8, 2.3]], ['entregar', { cliente: 7 }, [0.6, 0.9, 1.2, 1.6]], ['receber', 'manobrista', [0.6, 0.9, 1.3, 1.6]], ['guardar', 'manobrista', [0.5, 0.8, 1.2, 1.6]], ['agradecer', 'manobrista', [0.5, 0.8, 1.2, 1.5]]];
  for (const [gesto, quem, tempos] of lista) {
    await no(pagina, 'tira', { quem, gesto, tempos, vista: [1.6, 1.4, 3.6], fov: 32 });
    await foto(`gesto-${gesto}`);
  }
}

/** O gesto de tirar foto, de lado e de frente. */
export async function tirarFoto({ pagina, foto }) {
  await no(pagina, 'tira', { quem: 3, gesto: 'foto', tempos: [0.5, 1.2, 2.2, 3.8], vista: [2.6, 1.4, 2.6], fov: 32 });
  await foto('gesto-foto-1');
  await no(pagina, 'tira', { quem: 11, gesto: 'foto', tempos: [0.5, 1.2, 2.2, 3.8], vista: [-3.6, 1.4, -0.6], fov: 32 });
  await foto('gesto-foto-2');
}

/** Costas das regatas de perto: a estampa não pode apertar no meio. */
export async function costas({ pagina, foto }) {
  const lisa = { cima: 'regata', estampa: 'listras', baixo: 'bermuda', corBaixo: '#5b6673', estampaBaixo: 'lisa' };
  await no(pagina, 'fila', [6, { ...lisa, corCima: '#2b6fc2' }, { ...lisa, estampa: 'lisa', corCima: '#f0b429' }, { ...lisa, silhueta: 'f', baixo: 'vestido', estampa: 'flores', estampaBaixo: 'flores', corCima: '#d8453a', corBaixo: '#d8453a' }], 0.7, 0, 0);
  await no(pagina, 'foto', [0.2, 1.4, -3.6], [0, 1.05, 0], 30);
  await foto('costas');
}

/** As portas que o jogo separa da malha: fechadas, abertas e vistas por dentro. */
export async function portas({ pagina, foto }, ids = ['hatch91', 'lumiar4']) {
  for (const id of ids) {
    console.log(id, JSON.stringify(await no(pagina, 'carro', id, 0)));
    await no(pagina, 'foto', [4.2, 1.5, 1.4], [0.3, 0.7, 0], 32);
    await foto(`porta-${id}-fechada`);
    await no(pagina, 'carro', id, 1.1, 0.5);
    await no(pagina, 'foto', [3.4, 1.6, -2.6], [0.5, 0.7, 0], 32);
    await foto(`porta-${id}-tras`);
    await no(pagina, 'foto', [2.6, 1.5, 3.4], [0.5, 0.7, 0.2], 32);
    await foto(`porta-${id}-frente`);
  }
}

/** Entrar no carro, quadro a quadro, visto de fora e de cima do capô. */
export async function embarcar({ pagina, foto }) {
  const instantes = [0.05, 0.14, 0.24, 0.33, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 1];
  for (const id of ['hatch91', 'lumiar4']) {
    await no(pagina, 'embarcar', { id, quem: 'manobrista', instantes, de: [4.2, 1.7, -1.9], para: [0.75, 0.75, 0], fov: 34 });
    await foto(`embarcar-${id}`);
  }
  await no(pagina, 'embarcar', { id: 'hatch91', quem: 'manobrista', instantes, de: [2.6, 1.9, 3.6], para: [0.75, 0.75, 0], fov: 32 });
  await foto('embarcar-frente');
}
