// O dia inteiro jogado sozinho, do menu até dormir: a pé, de carro na rua de verdade, no turno e de volta para casa.
// Abrir com IMONT_CONSULTA='?mundo' e IMONT_LIMITE=900.
//   IMONT_PRESSA=0.5   segundos do jogo que passam a cada espiada; menos que isto, mais perto do ritmo de quem joga
//   IMONT_CEGO=1       só desenha na hora da foto: num servidor sem placa de vídeo o jogo anda na velocidade certa
//   IMONT_PACIENCIA=4  multiplica o que cada espera aguenta, para máquina lenta
//   IMONT_PARAR=1      para na primeira etapa que falhar; sem isto ele pula para a seguinte e diz onde parou
//   IMONT_DE=9         depois de acordar, vai direto a esta etapa, com as do meio dadas como feitas: 9 é só a volta para casa
import { umaPeca } from './peca-unica.mjs';
import { levarGuia, umTurno } from './roteiros-turno.mjs';

const PRESSA = Number(process.env.IMONT_PRESSA ?? 0.5);
const PACIENCIA = Number(process.env.IMONT_PACIENCIA ?? 1);
const CEGO = process.env.IMONT_CEGO === '1';
const DE = Number(process.env.IMONT_DE ?? 1);

/** Leva para dentro da página quem joga no lugar de uma pessoa. */
async function levarQuemJoga(pagina) {
  await pagina.evaluate(async (texto) => { window.__quem = await import(URL.createObjectURL(new Blob([texto], { type: 'text/javascript' }))); }, await umaPeca('quem-joga.ts'));
}

/** O navegador sem janela prende o ponteiro e solta em seguida, e isso é a pausa. Aqui ele recusa, como faz quem não deixa. */
async function semPonteiro(pagina) {
  const recusar = () => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('sem ponteiro')); };
  await pagina.addInitScript(recusar);
  await pagina.evaluate(recusar);
}

/** O que interessa saber em qualquer hora do dia. Onde ele mora não entra. */
const lendo = (pagina) => pagina.evaluate(() => {
  const { jogo, estado } = window.__imont;
  const h = jogo.historia;
  return {
    relogio: h?.rotina.relogio, turno: h?.rotina.dia.turno, tela: estado.tela, modo: jogo.aPe.quem.modo, dinheiro: h?.motor.caderno.dinheiro, litros: +jogo.passeio.carro.tanque.toFixed(1), toques: h?.mundo.toques,
    dica: document.querySelector('.dicaTecla.visivel span')?.textContent, aviso: document.querySelector('.aviso.visivel')?.textContent, fps: Math.round(estado.fps),
  };
});

const tecla = (pagina, t) => pagina.keyboard.press(t, { delay: 90 });
/** Espera, no ritmo do relógio de verdade, uma condição escrita como função do jogo. */
const ate = (pagina, f, segundos = 25) => pagina.waitForFunction(`(${f})(window.__imont.jogo)`, null, { timeout: segundos * 1000 * PACIENCIA, polling: 60 });

/** Liga ou desliga o desenho dos quadros. Tudo o mais do jogo segue igual. */
const desenhar = (pagina, sim) => pagina.evaluate(async (v) => {
  const { r } = window.__imont.jogo.video;
  window.__desenho ??= r.render;
  // quem pergunta o que a câmera vê conta com as matrizes que o desenho atualiza
  r.render = v ? window.__desenho : (cena, camera) => {
    cena.updateMatrixWorld();
    if (!camera.parent) camera.updateMatrixWorld();
  };
  if (v) for (let i = 0; i < 2; i++) await new Promise((ok) => requestAnimationFrame(ok));
}, sim);
/** Fotos de quem joga sem desenhar: só na hora delas a tela é pintada. */
const fotoAsCegas = (pagina, foto) => async (nome) => {
  await desenhar(pagina, true);
  await foto(nome);
  await desenhar(pagina, false);
};

/** Passa o tempo do jogo mais depressa que o relógio até `fim` valer. `agora` conta como vai, para quem lê a saída. */
async function apressar(pagina, { fim, segundos, desiste = '() => null', agora, aoOlhar }) {
  let passou = 0;
  for (let n = 0; passou < segundos; n++) {
    const r = await pagina.evaluate(`(() => {
      const { jogo } = window.__imont;
      const antes = jogo.passeio.tempo;
      const ok = window.__quem.passar(jogo, ${PRESSA}, () => (${fim})(jogo), () => !!window.__ele?.semChao);
      return { ok, desistiu: (${desiste})(jogo), passou: jogo.passeio.tempo - antes, tela: jogo.tela, ha: ${agora ? `(${agora})(jogo)` : 'null'} };
    })()`);
    passou += r.passou;
    if (r.ok) return passou;
    if (r.desistiu) throw new Error(r.desistiu);
    if (r.tela !== 'jogando') throw new Error(`o jogo ficou ${r.tela}`);
    // o quadro desenhado busca a rua nova e a história aparece na tela
    await pagina.waitForTimeout(r.passou < PRESSA / 2 ? 120 : 16);
    await aoOlhar?.(passou, r);
    // com o chão faltando o jogo não anda: a rede tem um minuto
    if (n > 40 && passou < 0.5) throw new Error(`nada anda: ${r.ha}`);
  }
  throw new Error(`passou de ${segundos} s do jogo: ${await pagina.evaluate(`(${agora ?? '() => ""'})(window.__imont.jogo)`)}`);
}

const largar = (pagina) => pagina.evaluate(() => { window.__quem.largar(window.__imont.jogo); window.__ele = null; });

/** Vai a pé até um ponto dado por uma função do jogo, até `chegou` valer. */
async function andarAte(pagina, alvo, chegou, segundos = 150) {
  await pagina.evaluate(`(() => { const { jogo } = window.__imont; window.__ele = window.__quem.andar(jogo, (${alvo})(jogo)); })()`);
  try {
    const s = await apressar(pagina, { fim: chegou, segundos, agora: '() => `faltam ${window.__ele.falta.toFixed(1)} m a pé`' });
    return `${await pagina.evaluate(() => window.__ele.metros.toFixed(0))} m a pé em ${s.toFixed(0)} s`;
  } finally {
    await largar(pagina);
  }
}

/** Entra em casa pelo portão, sobe ao quarto e para ao lado da cama, abrindo o que estiver fechado. */
async function subirParaDormir(pagina) {
  await pagina.evaluate(([pontos, cama]) => { window.__ele = window.__quem.andarEmCasa(window.__imont.jogo, pontos, cama); }, [PARA_A_CAMA, CAMA]);
  try {
    const s = await apressar(pagina, { fim: ESTA('dormir'), segundos: 60, agora: '() => `faltam ${window.__ele.falta.toFixed(1)} m para o próximo ponto da casa`' });
    return `${await pagina.evaluate(() => window.__ele.metros.toFixed(0))} m do portão à cama em ${s.toFixed(0)} s`;
  } finally {
    await largar(pagina);
  }
}

/** Dirige até perto de um ponto, encosta e para. Fotografa o caminho de tempos em tempos. */
async function dirigirAte(pagina, foto, nome, alvo, aoMenos) {
  await pagina.evaluate(`(() => { const { jogo } = window.__imont; window.__ele = window.__quem.dirigir(jogo, (${alvo})(jogo), ${aoMenos}); })()`);
  let proxima = 12;
  let n = 0;
  try {
    await apressar(pagina, {
      // o jogo já aceitou a chegada e o carro está rente à guia: chegou, mesmo que ele ainda quisesse ajeitar
      fim: '(j) => window.__ele.pronto || (window.__ele.desistiu && window.__ele.juntoDaGuia && !j.historia.guia.marcado)', desiste: '() => (window.__ele.desistiu ? window.__ele.resumo : null)', segundos: 1500, agora: '(j) => `${window.__ele.resumo}, em ${j.hud.raiz.querySelector(".ruaAtual").textContent}`',
      aoOlhar: async (passou, { ha }) => {
        if (passou < proxima) return;
        proxima += 60;
        console.log(`   ${passou.toFixed(0)} s:`, ha);
        await foto(`${nome}-${String(n++).padStart(2, '0')}`);
      },
    });
    return await pagina.evaluate(() => window.__ele.resumo);
  } finally {
    const { toques, esperas } = await pagina.evaluate(() => ({ toques: [...window.__ele.diario.toques], esperas: [...window.__ele.diario.esperas] }));
    for (const v of toques) console.log('   TOQUE', v);
    for (const v of esperas) console.log('   ESPERA', v);
    await largar(pagina);
  }
}

/** O lado da porta do motorista do carro dele. */
const PORTA_DO_CARRO = '(j) => { const { x, z, rumo } = j.historia.parados.meu; const l = j.passeio.ficha.largura / 2 + 0.75; return { x: x + Math.cos(rumo) * l, z: z - Math.sin(rumo) * l }; }';
const NO_CARRO = '(j) => j.aPe.alvo !== null && j.historia.parados.donoDe(j.aPe.alvo) === "o seu"';
const CASA = '(j) => j.historia.rotina.casa.porta';
const TRABALHO = '(j) => j.historia.cidade.marco("restaurante").porta';
/** O quadro de chaves fica na calçada do restaurante, nestas coordenadas do lote. */
const QUADRO = '(j) => { const { x, z, rumo } = j.indice.lotes.restaurante; const [s, c] = [Math.sin(rumo), Math.cos(rumo)]; return { x: x + 1.9 * c - 1.3 * s, z: z - 1.9 * s - 1.3 * c }; }';
/** Do portão da garagem à cama, nas coordenadas do lote de casa: garagem, sala, cozinha, escada, corredor e quarto. No último ponto ele olha para a cama. */
const PARA_A_CAMA = [[-1.925, -1.2], [-1.925, 2], [-0.55, 6.5], [-0.55, 8.02], [1.33, 8.02], [1.33, 11.3], [0.65, 11.9], [0.5, 13], [-0.3, 13.8], [-2.9, 13.8], [-2.9, 12.65], [-0.2, 12.65], [0.9, 12.9], [0.9, 9]];
const CAMA = [2.4, 9];
const NO_PORTAO = `(j) => { const p = (${CASA})(j); return Math.hypot(p.x - j.aPe.quem.x, p.z - j.aPe.quem.z) < 1.3; }`;
const ESTA = (dica) => `(j) => j.historia.rotina.dica === '${dica}'`;

/** Entra no carro dele, que está ao alcance da mão. Com a cortina fechada a tecla não vale: ele espera abrir, como faria qualquer um. */
const entrar = async (pagina) => {
  await ate(pagina, `(j) => j.tela === 'jogando' && (${NO_CARRO})(j)`, 15);
  await tecla(pagina, 'KeyF');
  await ate(pagina, "(j) => j.aPe.quem.modo === 'dentro'", 15);
  if (!(await pagina.evaluate(() => window.__imont.jogo.historia.parados.aoVolante === 'meu'))) throw new Error('entrou no carro de outra pessoa');
};
const descer = async (pagina) => {
  await tecla(pagina, 'KeyF');
  await ate(pagina, "(j) => j.aPe.quem.modo === 'aPe'", 15);
};

/** Marca um destino pelo mapa grande, como o jogador faz. */
async function marcar(pagina, foto, nome, id) {
  await tecla(pagina, 'KeyM');
  await pagina.waitForTimeout(700);
  const botao = pagina.locator(`[data-ponto="${id}"]`).first();
  const peloMapa = await botao.isVisible().catch(() => false);
  if (peloMapa) {
    await foto(`${nome}-mapa`);
    await botao.click();
    await pagina.waitForTimeout(500);
    await foto(`${nome}-mapa-marcado`);
    if (await botao.isVisible()) await tecla(pagina, 'KeyM');
  } else await pagina.evaluate((p) => { const { guia } = window.__imont.jogo.historia; guia.marcar(guia.pontos.find((v) => v.id === p)); }, id);
  await ate(pagina, "(j) => j.tela === 'jogando' && j.historia.guia.marcado && j.historia.guia.rota.length > 1", 8);
  const m = await pagina.evaluate(() => { const r = window.__imont.jogo.historia.guia.rota; return r.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - r[i].x, p.z - r[i].z), 0); });
  if (!peloMapa) throw new Error(`o mapa grande não abriu com M ou não tem o botão ${id}; por dentro o caminho saiu, com ${m.toFixed(0)} m`);
  return `caminho de ${m.toFixed(0)} m no mapa`;
}

/** Aparece de pé num ponto, para seguir o ensaio depois de uma etapa que falhou. */
const pular = (pagina, alvo) => pagina.evaluate(`(async () => {
  const { jogo } = window.__imont;
  const p = (${alvo})(jogo);
  jogo.indoPara = p;
  await jogo.cidade.esperar(p.x, p.z);
  jogo.aPe.comecar({ x: p.x, z: p.z, rumo: 0 }, jogo.passeio.mundo.alturaAbaixo(p.x, 600, p.z, 800));
  jogo.indoPara = null;
})()`);
/** Encosta o carro perto deste ponto, com ele dentro: uns metros adiante na mesma rua, para não ficar na frente da porta. */
const pularDeCarro = (pagina, alvo, adiante = 0) => pagina.evaluate(`(async () => {
  const { jogo } = window.__imont;
  const { cidade } = jogo.historia;
  const p = (${alvo})(jogo);
  const perto = cidade.junto(p.x, p.z);
  const l = cidade.junto(perto.x + Math.sin(perto.rumo) * ${adiante}, perto.z + Math.cos(perto.rumo) * ${adiante});
  jogo.aPe.zerar();
  await window.__imont.ir(l.x, l.z, l.rumo);
  jogo.passeio.cambio.estacionar();
  jogo.historia.mundo.saltou();
})()`);

/** O dia inteiro. Diz como foi cada etapa e, no fim, em qual ele parou. */
export async function diaInteiro({ pagina, foto: retrato }) {
  const foto = CEGO ? fotoAsCegas(pagina, retrato) : retrato;
  if (CEGO) await desenhar(pagina, false);
  await semPonteiro(pagina);
  await levarQuemJoga(pagina);
  await levarGuia(pagina);
  await ate(pagina, '(j) => j.historia', 60);
  const falhas = [];
  let [n, feitas, puladas] = [0, 0, 0];
  /** Uma etapa: `faz` joga, e `pula` põe tudo no lugar da seguinte se ele não conseguir ou se ela não interessa. */
  const etapa = async (nome, faz, pula) => {
    const id = `dia-${String(++n).padStart(2, '0')}-${nome.normalize('NFD').replace(/[^a-zA-Z ]/g, '').replaceAll(' ', '-')}`;
    if (n > 2 && n < DE) {
      await pula();
      puladas++;
      return console.log(`${n}. ${nome}: pulada`);
    }
    const de = Date.now();
    try {
      const como = await faz(id);
      feitas++;
      await foto(id);
      console.log(`${n}. ${nome}: certo${como ? `, ${como}` : ''} (${((Date.now() - de) / 1000).toFixed(0)} s)`, JSON.stringify(await lendo(pagina)));
    } catch (e) {
      falhas.push(`${n}. ${nome}: ${e.message.split('\n')[0]}`);
      await foto(`${id}-PAROU`);
      console.log(`PAROU EM ${falhas.at(-1)}`, JSON.stringify(await lendo(pagina)));
      await largar(pagina);
      if (process.env.IMONT_PARAR || !pula) throw new Error(`PAROU EM ${falhas[0]}`);
      await pula();
    }
  };

  await etapa('menu', async () => {
    await foto('dia-00-menu');
    await tecla(pagina, 'Enter');
    await ate(pagina, "(j) => j.tela === 'jogando'");
  });
  await etapa('acorda em casa', async () => {
    await pagina.waitForTimeout(1200);
    const { longe, carro } = await pagina.evaluate(`(() => { const j = window.__imont.jogo; const c = (${CASA})(j); const m = j.historia.parados.meu; return { longe: Math.hypot(c.x - j.aPe.quem.x, c.z - j.aPe.quem.z), carro: Math.hypot(c.x - m.x, c.z - m.z) }; })()`);
    if (longe > 6 || carro > 25) throw new Error(`acordou a ${longe.toFixed(0)} m do portão, com o carro a ${carro.toFixed(0)} m`);
    return `carro a ${carro.toFixed(0)} m do portão`;
  }, () => pular(pagina, CASA));
  await etapa('marca o trabalho no mapa', (id) => marcar(pagina, foto, id, 'restaurante'), async () => undefined);
  await etapa('entra no carro', async () => {
    const como = await andarAte(pagina, PORTA_DO_CARRO, NO_CARRO);
    await entrar(pagina);
    return como;
  }, () => pagina.evaluate(() => window.__imont.jogo.aPe.zerar()));
  await etapa('dirige e estaciona perto do trabalho', (id) => dirigirAte(pagina, foto, id, TRABALHO, 16), () => pularDeCarro(pagina, TRABALHO, 22));
  await etapa('desce', () => descer(pagina), () => pular(pagina, TRABALHO));
  await etapa('anda até o quadro de chaves', () => andarAte(pagina, QUADRO, ESTA('começar o turno')), () => pular(pagina, QUADRO));
  await etapa('trabalha', async () => {
    await tecla(pagina, 'KeyF');
    await ate(pagina, "(j) => j.tela === 'jogando' && j.expediente?.plantao.partida", 40);
    await pagina.waitForTimeout(600);
    await umTurno({ pagina, foto, nome: 'dia', id: 'dia' });
    await ate(pagina, "(j) => j.tela === 'jogando' && j.historia.rotina.dia.turno === 'feito'", 30);
  }, async () => {
    // o fim do turno passa pela cortina, e só depois dela o dia segue
    await pagina.evaluate(() => {
      const { jogo } = window.__imont;
      window.__imont.comandar(null);
      if (jogo.expediente) jogo.turno.fechar({ ganho: 10, estrelas: 2, toques: 0, servicos: [] });
      else Object.assign(jogo.historia.rotina.dia, { turno: 'feito', minuto: 16 * 60 });
    });
    await ate(pagina, "(j) => !j.expediente && j.tela === 'jogando'", 15);
    await pular(pagina, QUADRO);
  });
  await etapa('volta ao carro', async () => {
    const como = await andarAte(pagina, PORTA_DO_CARRO, NO_CARRO, 240);
    await entrar(pagina);
    return como;
  }, () => pagina.evaluate(async () => { const { jogo } = window.__imont; const { x, z, rumo } = jogo.historia.parados.meu; await jogo.cidade.esperar(x, z); jogo.aPe.zerar(); jogo.passeio.colocar(x, z, rumo); }));
  await etapa('marca a casa no mapa', (id) => marcar(pagina, foto, id, 'casa'), async () => undefined);
  await etapa('dirige para casa e estaciona', (id) => dirigirAte(pagina, foto, id, CASA, 0), () => pularDeCarro(pagina, CASA));
  await etapa('desce em casa', () => descer(pagina), () => pular(pagina, CASA));
  await etapa('anda até o portão', () => andarAte(pagina, CASA, NO_PORTAO), () => pular(pagina, CASA));
  await etapa('dorme', async (id) => {
    const como = await subirParaDormir(pagina);
    await foto(`${id}-cama`);
    await tecla(pagina, 'KeyF');
    await ate(pagina, "(j) => j.historia.rotina.dia.n === 2 && j.tela === 'jogando'", 15);
    await pagina.waitForTimeout(900);
    if (!(await pagina.evaluate(() => { const { jogo } = window.__imont; return jogo.aPe.quem.pe[1] - jogo.casa.casa.lugar.y > 2.5; }))) throw new Error('não acordou no quarto');
    return como;
  }, async () => undefined);
  await etapa('fecha e continua no dia 2', async () => {
    await pagina.reload();
    await pagina.waitForFunction(() => window.__imont?.jogo.historia, null, { timeout: 60_000 * PACIENCIA });
    await pagina.waitForTimeout(700);
    await foto('dia-15-menu-continuar');
    await tecla(pagina, 'Enter');
    await ate(pagina, "(j) => j.tela === 'jogando' && j.historia.rotina.dia.n === 2 && j.aPe.fora");
    await pagina.waitForTimeout(700);
    // a página é outra: quem joga ficou na anterior
    await levarQuemJoga(pagina);
  });
  const quais = puladas ? `sem as ${puladas} puladas` : 'etapas';
  console.log(falhas.length ? `O DIA: ${feitas} de ${n - puladas} ${quais}.\nPAROU PRIMEIRO EM ${falhas.join('\nDEPOIS EM ')}` : `${puladas ? 'O PEDAÇO DO DIA' : 'O DIA INTEIRO'} DEU CERTO: ${feitas} ${quais}.`);
  if (falhas.length) throw new Error('o dia não fechou sozinho');
}
