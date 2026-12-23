// O tranco depois de Jogar: abre a página várias vezes, tirando uma coisa de cada vez, e diz em que foi gasto o tempo dos quadros longos.
// Uso: IMONT_CONSULTA='?mundo' IMONT_LIMITE=300 node ferramentas/foto-jogo.mjs tranco 1440 900 1

/** Cada visita: quanto espera no menu antes de clicar, em ms, o que fica sem fazer, e se a placa compila tudo de novo. */
const VISITAS = [
  { nome: 'clica logo que o menu aparece', espera: 400 },
  { nome: 'clica depois de 10 s de menu', espera: 10_000, foto: true },
  { nome: 'clica logo, sem o horizonte', espera: 400, tirar: ['abrirHorizonte'] },
  { nome: 'clica logo, sem trânsito nem gente', espera: 400, tirar: ['povoar'] },
  { nome: 'clica logo, com a placa fria', espera: 400, frio: true },
  { nome: 'clica depois de 10 s de menu, com a placa fria', espera: 10_000, frio: true },
];
/** Quanto se olha depois do clique, em ms. */
const OLHA = 10_000;
/** Acima disto um quadro é tranco, em ms. Numa máquina lenta, o que conta é passar do dobro do quadro comum. */
const TRANCO = 34;
/** Quantos quadros longos são explicados em cada visita. */
const EXPLICA = 5;

const n1 = (v) => v.toFixed(1).replace('.', ',');
const mega = (b) => `${n1(b / 1e6)} MB`;

/** Roda na página antes do jogo: anota cada quadro e o que foi mandado à placa nele. */
function espiar() {
  const jeito = JSON.parse(sessionStorage.getItem('tranco') ?? 'null');
  if (!jeito) return;
  // toda visita começa igual: este navegador é só do teste
  localStorage.clear();
  const zero = () => ({ programas: 0, quais: [], texturas: 0, bytesTexturas: 0, remessas: 0, bytes: 0 });
  const visto = (window.__tranco = { quadros: [], horizonte: null, rua: null, clique: null });
  let placa = zero();
  let antes = performance.now();
  const laco = () => {
    const agora = performance.now();
    const jogo = window.__imont?.jogo;
    visto.quadros.push({ de: antes, dura: agora - antes, escala: jogo?.video.escala, ...placa });
    if (jogo?.paisagem) visto.horizonte ??= agora;
    if (jogo?.vida) visto.rua ??= agora;
    [antes, placa] = [agora, zero()];
    requestAnimationFrame(laco);
  };
  requestAnimationFrame(laco);
  const P = WebGL2RenderingContext.prototype;
  const contar = (nome, soma) => {
    const original = P[nome];
    P[nome] = function (...a) {
      soma(a);
      return original.apply(this, a);
    };
  };
  const tamanho = (x) => (typeof x === 'number' ? x : (x?.byteLength ?? (x?.width ?? 0) * (x?.height ?? 0) * 4));
  // de cada programa, o nome e o que ele tem de especial, lidos nos dois shaders dele
  let fontes = ['', ''];
  contar('shaderSource', ([, texto]) => (fontes = [fontes[1], texto]));
  contar('linkProgram', () => {
    const texto = fontes.join('\n');
    const jeitos = ['BATCHING', 'INSTANCING', 'SKINNING', 'MAP', 'ALPHATEST', 'FOG', 'SHADOWMAP'].filter((d) => new RegExp(`#define USE_${d}\\b`).test(texto));
    placa.programas++;
    placa.quais.push(`${[/#define SHADER_TYPE (.*)/, /#define SHADER_NAME (.*)/].map((r) => r.exec(texto)?.[1] ?? '').join(' ')} ${jeitos.join('+').toLowerCase()}`);
  });
  for (const nome of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) contar(nome, (a) => {
    placa.texturas++;
    placa.bytesTexturas += tamanho(a.find((x) => x && typeof x === 'object'));
  });
  contar('bufferData', ([, dados]) => {
    placa.remessas++;
    placa.bytes += tamanho(dados);
  });
  contar('bufferSubData', ([, , dados, , quantos]) => {
    placa.remessas++;
    placa.bytes += quantos ? quantos * dados.BYTES_PER_ELEMENT : tamanho(dados);
  });
  if (jeito.frio) {
    // um número diferente em cada shader: nada do que o navegador guardou serve, como na primeira visita
    const semente = (1000 + Math.random() * 9000).toFixed(4);
    const original = P.shaderSource;
    P.shaderSource = function (shader, texto) {
      const nunca = this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER ? `gl_FragCoord.x < -${semente}` : `float(gl_VertexID) < -${semente}`;
      original.call(this, shader, texto.replace(/void main\(\)\s*\{/, (m) => `${m} if (${nunca}) return;`));
    };
  }
  // a porta de teste aparece antes de o jogo começar a andar: é a hora de tirar o que esta visita não tem
  let porta;
  Object.defineProperty(window, '__imont', {
    configurable: true,
    get: () => porta,
    set(v) {
      porta = v;
      for (const nome of jeito.tirar ?? []) v.jogo[nome] = async () => undefined;
    },
  });
}

/** O perfil no relógio da página: cada amostra com a hora dela, em ms. A marca é uma função que se sabe quando rodou. */
function acertarRelogio(perfil, marca) {
  const nos = new Map(perfil.nodes.map((n) => [n.id, n]));
  let t = perfil.startTime;
  const amostras = perfil.samples.map((no, i) => ({ t: (t += perfil.timeDeltas[i]) / 1000, no }));
  const primeira = amostras.find(({ no }) => nos.get(no).callFrame.functionName === 'marcaDoPerfil');
  if (!primeira) throw new Error('a marca não apareceu no perfil');
  const falta = marca - primeira.t;
  for (const a of amostras) a.t += falta;
  return { nos, amostras, raiz: perfil.nodes[0] };
}

const DO_NAVEGADOR = { '(program)': 'navegador e placa', '(idle)': 'parado, esperando', '(garbage collector)': 'limpeza de memória' };

/** Quem chamou quem entre `de` e `ate`, só o que pesou. Uma fila de chamadas únicas vira uma linha. */
function explicar({ nos, amostras, raiz }, de, ate, anotar) {
  const proprio = new Map();
  for (let i = 1; i < amostras.length; i++) {
    const [a, b] = [Math.max(de, amostras[i - 1].t), Math.min(ate, amostras[i].t)];
    // o tempo entre duas amostras é de quem estava rodando na primeira
    if (b > a) proprio.set(amostras[i - 1].no, (proprio.get(amostras[i - 1].no) ?? 0) + b - a);
  }
  const total = new Map();
  const somar = (n) => {
    const s = (proprio.get(n.id) ?? 0) + (n.children ?? []).reduce((q, id) => q + somar(nos.get(id)), 0);
    total.set(n.id, s);
    return s;
  };
  somar(raiz);
  const conta = Math.max(3, (ate - de) * 0.06);
  const filhos = (n) => (n.children ?? []).map((id) => nos.get(id)).filter((f) => total.get(f.id) >= conta).sort((a, b) => total.get(b.id) - total.get(a.id));
  const linhas = [];
  const descer = (n, nivel) => {
    const nomes = [];
    const ms = total.get(n.id);
    let aqui = n;
    for (;;) {
      nomes.push(DO_NAVEGADOR[aqui.callFrame.functionName] ?? anotar(aqui.callFrame));
      const f = filhos(aqui);
      if (f.length !== 1 || total.get(f[0].id) < ms * 0.85) break;
      aqui = f[0];
    }
    // o meio de uma fila comprida não ajuda ninguém
    const fila = nomes.length > 7 ? [...nomes.slice(0, 3), '…', ...nomes.slice(-3)] : nomes;
    linhas.push(`${'  '.repeat(nivel + 3)}${ms.toFixed(0).padStart(4)}  ${fila.join(' > ')}`);
    if (nivel < 8) for (const f of filhos(aqui)) descer(f, nivel + 1);
  };
  for (const f of filhos(raiz)) descer(f, 0);
  return linhas;
}

const resumo = (quadros, limite) => {
  const longos = quadros.filter((q) => q.dura > limite);
  return `${quadros.length} quadros, pior ${Math.max(0, ...quadros.map((q) => q.dura)).toFixed(0)} ms, ${longos.length} acima de ${limite.toFixed(0)} ms${longos.length ? ` (${longos.slice(0, 20).map((q) => q.dura.toFixed(0)).join(', ')})` : ''}`;
};

async function visitar(pagina, cdp, visita, foto) {
  await pagina.evaluate((j) => sessionStorage.setItem('tranco', JSON.stringify(j)), visita);
  await pagina.reload({ waitUntil: 'commit' });
  await pagina.waitForFunction(() => window.__imont && document.querySelector('.carregando')?.classList.contains('sumindo') !== false, null, { timeout: 90_000, polling: 20 });
  const menu = await pagina.evaluate(() => performance.now());
  if (visita.foto) {
    await pagina.waitForTimeout(visita.espera - 1000);
    await foto('tranco-menu');
    await pagina.waitForTimeout(1000);
  } else await pagina.waitForTimeout(visita.espera);
  await cdp.send('Profiler.start');
  const marca = await pagina.evaluate(() => {
    function marcaDoPerfil() {
      const a = performance.now();
      while (performance.now() - a < 6);
      return a;
    }
    return marcaDoPerfil();
  });
  await pagina.evaluate(() => addEventListener('click', () => (window.__tranco.clique ??= performance.now()), { capture: true, once: true }));
  await pagina.getByRole('button', { name: /^(Jogar|Continuar)$/ }).first().click();
  await pagina.waitForFunction(() => window.__imont.estado.tela === 'jogando', null, { timeout: 12_000, polling: 20 });
  await pagina.waitForTimeout(OLHA);
  const { profile } = await cdp.send('Profiler.stop');
  const { quadros, horizonte, rua, clique } = await pagina.evaluate(() => window.__tranco);
  const marcas = await pagina.evaluate(() => performance.getEntriesByType('mark').map((m) => ({ t: m.startTime, nome: m.name })));
  const gente = await pagina.evaluate(() => {
    const { vida, passeio } = window.__imont.jogo;
    if (!vida) return 'rua vazia';
    const [x, , z] = passeio.foto().pos;
    const perto = (l) => l.filter((p) => Math.hypot(p.x - x, p.z - z) < 60).length;
    return `${vida.rodando.length} carros na rua, ${perto(vida.rodando)} a menos de 60 m, com ${vida.transito.entradas.ruasPerto().length} faixas de trânsito em volta; ${perto(vida.gente.multidao.pessoas.filter((p) => p.guia !== 'fora'))} pessoas a menos de 60 m`;
  });
  if (visita.foto) await foto('tranco-rua');

  const depois = (t) => (t === null ? 'não veio' : `${n1((t - menu) / 1000)} s`);
  const naRua = quadros.filter((q) => q.de + q.dura > clique && q.de < clique + OLHA);
  const comum = [...naRua].sort((a, b) => a.dura - b.dura)[naRua.length >> 1]?.dura ?? 0;
  const limite = Math.max(TRANCO, comum * 2);
  console.log(`\n== ${visita.nome}`);
  console.log(`   menu aos ${n1(menu / 1000)} s da abertura; depois dele, clique em ${depois(clique)}, horizonte em ${depois(horizonte)}, rua viva em ${depois(rua)}`);
  console.log(`   no menu : ${resumo(quadros.filter((q) => q.de > menu && q.de + q.dura < clique), limite)}`);
  console.log(`   na rua  : ${resumo(naRua, limite)}; o comum é ${comum.toFixed(0)} ms`);
  console.log(`   no fim  : ${gente}`);

  // no código compilado só os métodos têm nome: das outras funções se mostra o começo
  await cdp.send('Debugger.enable');
  const fontes = new Map();
  for (const { callFrame: c } of profile.nodes) {
    if (!c.url.startsWith('http') || fontes.has(c.scriptId)) continue;
    const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId: c.scriptId }).catch(() => ({ scriptSource: '' }));
    fontes.set(c.scriptId, scriptSource.split('\n'));
  }
  await cdp.send('Debugger.disable');
  const legenda = new Map();
  const anotar = (c) => {
    const nome = c.functionName || 'anônima';
    if (!fontes.has(c.scriptId) || c.functionName.length > 3) return nome;
    const onde = `${c.scriptId}:${c.lineNumber}:${c.columnNumber}`;
    if (!legenda.has(onde)) {
      const linha = fontes.get(c.scriptId)[c.lineNumber] ?? '';
      legenda.set(onde, { chama: `${nome}#${legenda.size + 1}`, texto: linha.slice(Math.max(0, c.columnNumber - 24), c.columnNumber + 110) });
    }
    return legenda.get(onde).chama;
  };
  const perfil = acertarRelogio(profile, marca);
  const piores = naRua.filter((q) => q.dura > limite).sort((a, b) => b.dura - a.dura).slice(0, EXPLICA).sort((a, b) => a.de - b.de);
  for (const q of piores) {
    const antes = quadros[quadros.indexOf(q) - 1];
    const escala = antes && antes.escala !== q.escala ? ` | a escala foi de ${antes.escala} para ${q.escala}` : '';
    console.log(`   ${n1((q.de - clique) / 1000)} s depois do clique, ${q.dura.toFixed(0)} ms | placa: ${q.programas} programas${q.quais.length ? ` [${q.quais.join(', ')}]` : ''}, ${q.texturas} texturas (${mega(q.bytesTexturas)}), ${q.remessas} remessas (${mega(q.bytes)})${escala}`);
    // o que o jogo mandou à placa logo antes também conta: ela termina no quadro seguinte
    for (const m of marcas.filter(({ t }) => t > q.de - 40 && t < q.de + q.dura)) console.log(`         ${(m.t - q.de).toFixed(0).padStart(4)} ms: ${m.nome}`);
    for (const l of explicar(perfil, q.de, q.de + q.dura, anotar)) console.log(l);
  }
  for (const { chama, texto } of legenda.values()) console.log(`   ${chama} = ${texto}`);
}

/** Em cada visita: quando ficou pronto o quê, os quadros longos no menu e na rua, e o que rodou em cada um deles. */
export async function tranco({ pagina, foto }) {
  const cdp = await pagina.context().newCDPSession(pagina);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await pagina.addInitScript(espiar);
  for (const visita of VISITAS) {
    try {
      await visitar(pagina, cdp, visita, foto);
    } catch (erro) {
      // uma visita que falha não leva as outras junto
      console.log(`\n== ${visita.nome}: ${erro.message.split('\n')[0]}`);
      await cdp.send('Profiler.stop').catch(() => undefined);
    }
  }
}
