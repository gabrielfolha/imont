// Roteiros de foto das missões na cidade. Abrir com IMONT_CONSULTA='?cidade'.

const esperar = (pagina, conta, prazo = 25_000, dado) => pagina.waitForFunction(conta, dado, { timeout: prazo, polling: 100 });
const historia = (pagina) => esperar(pagina, () => window.__imont.jogo.historia);
/** Com o turno de hoje feito, o celular toca. */
const livre = async (pagina) => {
  await historia(pagina);
  await pagina.evaluate(() => (window.__imont.jogo.historia.rotina.dia.turno = 'feito'));
};

/** Leva o carro ao destino da missão, parado e com o freio de mão puxado. */
const irAoDestino = (pagina, qual = 0) => pagina.evaluate(async (i) => {
  const j = window.__imont;
  j.comandar({ freioMao: 1 });
  const d = j.jogo.historia.motor.destinos[i];
  await j.ir(d.x, d.z, d.rumo);
  j.jogo.historia.mundo.saltou();
}, qual);

const resumo = (pagina) => pagina.evaluate(() => {
  const { motor, parados } = window.__imont.jogo.historia;
  const a = motor.ativa;
  return JSON.stringify({ missao: a?.missao, cena: a?.cena, pessoas: Object.fromEntries(Object.entries(a?.pessoas ?? {}).map(([k, p]) => [k, p.onde])), pergunta: a?.pergunta?.opcoes.map((o) => o.id), saldo: motor.caderno.dinheiro, aoVolante: parados.aoVolante });
});

/** A primeira missão inteira, do convite ao cartão de fim, com o celular aberto e fechado. */
export async function historiaPrimeira({ pagina, foto }) {
  await livre(pagina);
  await pagina.evaluate(() => window.__imont.comandar({ freioMao: 1 }));
  await esperar(pagina, () => window.__imont.jogo.historia.motor.caderno.recados.length > 0);
  await pagina.waitForTimeout(700);
  await foto('historia-1-convite');
  await pagina.keyboard.press('Tab');
  await pagina.waitForTimeout(700);
  await foto('historia-2-celular');
  await pagina.keyboard.press('1');
  await pagina.waitForTimeout(1500);
  console.log(await resumo(pagina));
  await foto('historia-3-aceita');
  await pagina.keyboard.press('Tab');
  await irAoDestino(pagina);
  await pagina.waitForTimeout(1300);
  await foto('historia-4-vindo');
  for (const [n, espera] of [['porta', 3500], ['sentando', 1800]]) {
    await pagina.waitForTimeout(espera);
    await foto(`historia-5-${n}`);
  }
  await esperar(pagina, () => window.__imont.jogo.historia.motor.ativa?.pergunta, 30_000);
  await pagina.waitForTimeout(500);
  console.log(await resumo(pagina));
  await foto('historia-6-pergunta');
  await pagina.evaluate(() => window.__imont.camera('motorista'));
  await pagina.waitForTimeout(700);
  await foto('historia-7-dentro');
  await pagina.keyboard.press('Tab');
  await pagina.waitForTimeout(600);
  await foto('historia-8-dentro-celular');
  await pagina.keyboard.press('2');
  await pagina.keyboard.press('Tab');
  await pagina.evaluate(() => window.__imont.camera('atras'));
  await irAoDestino(pagina);
  await esperar(pagina, () => Object.keys(window.__imont.jogo.historia.motor.caderno.feitas).length > 0, 30_000);
  await pagina.waitForTimeout(700);
  console.log(await resumo(pagina));
  await foto('historia-9-fim');
  await pagina.keyboard.press('Tab');
  await pagina.waitForTimeout(400);
  await pagina.getByText('Contatos').click();
  await pagina.waitForTimeout(400);
  await foto('historia-10-contatos');
}

/** Quatro carros trancando a rua: descer, andar até outro, entrar nele e sair dirigindo. */
export async function historiaCarros({ pagina, foto }) {
  await livre(pagina);
  await pagina.evaluate(() => {
    window.__imont.comandar({ freioMao: 1 });
    window.__imont.jogo.historia.motor.comecar('quebra-cabeca');
  });
  const onde = await pagina.evaluate(async () => {
    const j = window.__imont;
    const d = j.jogo.historia.motor.destinos[0];
    const [s, c] = [Math.sin(d.rumo), Math.cos(d.rumo)];
    await j.ir(d.x - s * 12, d.z - c * 12, d.rumo);
    j.jogo.historia.mundo.saltou();
    return d.rumo;
  });
  await pagina.waitForTimeout(2500);
  await foto('carros-1-rua');
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(4500);
  await foto('carros-2-desceu');
  await pagina.evaluate((r) => (window.__imont.jogo.aPe.camera.rumo = r), onde);
  await pagina.keyboard.down('KeyW');
  await esperar(pagina, () => {
    const { aPe, passeio } = window.__imont.jogo;
    return aPe.alvo && aPe.alvo !== passeio.dele;
  }, 15_000);
  await pagina.keyboard.up('KeyW');
  await pagina.waitForTimeout(400);
  await foto('carros-3-perto');
  await pagina.keyboard.press('KeyF');
  await esperar(pagina, () => !window.__imont.jogo.aPe.fora, 20_000);
  await pagina.waitForTimeout(900);
  console.log(await resumo(pagina));
  await foto('carros-4-assumiu');
  await pagina.evaluate(() => window.__imont.comandar({ tras: 0, frente: 0.5, volante: 0.3 }));
  await pagina.waitForTimeout(2500);
  await foto('carros-5-andando');
  await pagina.keyboard.press('Tab');
  await pagina.waitForTimeout(500);
  await foto('carros-6-celular');
  console.log(await resumo(pagina));
}

/** Quanto a história pesa: anda pela rua com e sem ela, no mesmo trecho. */
export async function historiaPeso({ pagina }) {
  await livre(pagina);
  const medir = async (nome) => {
    await pagina.evaluate(() => window.__imont.comandar({ frente: 0.45 }));
    await pagina.waitForTimeout(6000);
    console.log(nome, JSON.stringify(await pagina.evaluate(() => {
      const { fps, cpuMs, gpuMs, desenhos, triangulos, escala } = window.__imont.estado;
      return { fps, cpuMs, gpuMs, desenhos, triangulos, escala };
    })));
  };
  await medir('com história');
  await pagina.keyboard.press('Tab');
  await medir('com o celular aberto');
}

/** Põe o personagem de pé num ponto, depois que o chão de lá chega. */
const aPeEm = (pagina, onde) => pagina.evaluate(async (qual) => {
  const j = window.__imont.jogo;
  const { x, z } = qual === 'casa' ? j.historia.rotina.casa.porta : j.historia.cidade.marco(qual).porta;
  j.indoPara = { x, z };
  await j.cidade.esperar(x, z);
  j.aPe.comecar({ x, z, rumo: 0 }, j.passeio.mundo.alturaAbaixo(x, 600, z, 800));
  j.indoPara = null;
}, onde);
const noDia = (pagina) => pagina.evaluate(() => {
  const { rotina, motor } = window.__imont.jogo.historia;
  return JSON.stringify({ relogio: rotina.relogio, turno: rotina.dia.turno, dica: rotina.dica, dinheiro: motor.caderno.dinheiro, recados: motor.caderno.recados.map((r) => r.texto) });
});

/** Vira para o carro dele e anda até alcançar a porta. */
const ateOCarro = async (pagina) => {
  await pagina.evaluate(() => {
    const { aPe, passeio } = window.__imont.jogo;
    const { pos } = passeio.foto();
    aPe.camera.rumo = Math.atan2(pos[0] - aPe.quem.x, pos[2] - aPe.quem.z);
  });
  await pagina.keyboard.down('KeyW');
  await esperar(pagina, () => window.__imont.jogo.aPe.alvo);
  await pagina.keyboard.up('KeyW');
  await pagina.waitForTimeout(300);
};

/** Um dia: acorda, vai trabalhar, volta e dorme. Abrir com IMONT_CONSULTA='?mundo'. */
export async function dia({ pagina, foto }) {
  const pausa = (ms) => pagina.waitForTimeout(ms);
  const jogar = async () => {
    await pagina.keyboard.press('Enter');
    await esperar(pagina, () => window.__imont.jogo.tela === 'jogando');
    await pausa(1500);
  };
  await historia(pagina);
  await pausa(900);
  await foto('dia-0-menu');
  await jogar();
  await foto('dia-1-acorda');
  await pagina.keyboard.press('Tab');
  await pausa(700);
  await foto('dia-2-celular');
  await pagina.keyboard.press('Tab');
  await pausa(300);
  await ateOCarro(pagina);
  await pagina.keyboard.press('KeyF');
  await esperar(pagina, () => !window.__imont.jogo.aPe.fora);
  await pagina.keyboard.down('KeyW');
  await pausa(2600);
  await foto('dia-3-dirigindo');
  await pagina.keyboard.up('KeyW');
  await pagina.keyboard.press('KeyF');
  await esperar(pagina, () => window.__imont.jogo.aPe.quem.modo === 'aPe');
  await aPeEm(pagina, 'restaurante');
  await pausa(900);
  console.log(await noDia(pagina));
  await foto('dia-4-restaurante');
  await pagina.keyboard.press('KeyF');
  await pagina.waitForURL(/turno/);
  await esperar(pagina, () => window.__imont?.jogo.expediente && window.__imont.jogo.tela === 'jogando');
  await pausa(1200);
  await foto('dia-5-turno');
  await Promise.all([pagina.waitForURL(/mundo/), pagina.evaluate(() => window.__imont.jogo.casa.fechou({ id: 'x', ganho: 10, possivel: 10, estrelas: 3, tempo: 90, toques: 0, servicos: [1] }))]);
  await esperar(pagina, () => window.__imont?.jogo.historia, 60_000);
  await jogar();
  console.log(await noDia(pagina));
  await foto('dia-6-voltou');
  await aPeEm(pagina, 'casa');
  await pausa(900);
  console.log(await noDia(pagina));
  await foto('dia-7-em-casa');
  await pagina.keyboard.press('KeyF');
  await pausa(700);
  await foto('dia-8-cortina');
  await pausa(1500);
  console.log(await noDia(pagina));
  await foto('dia-9-terca');
  // sexta, no fim da tarde e na saída do turno: a rua só com os faróis
  const medir = async (nome) => {
    await pausa(3500);
    console.log(nome, JSON.stringify(await pagina.evaluate(() => {
      const { fps, cpuMs, gpuMs, desenhos } = window.__imont.estado;
      return { fps, cpuMs, gpuMs, desenhos };
    })));
  };
  const sexta = (minuto) => pagina.evaluate((m) => void Object.assign(window.__imont.jogo.historia.rotina.dia, { n: 5, minuto: m, turno: 'feito' }), minuto);
  await sexta(17 * 60 + 50);
  await ateOCarro(pagina);
  await pagina.keyboard.press('KeyF');
  await esperar(pagina, () => !window.__imont.jogo.aPe.fora);
  await pausa(900);
  await foto('dia-10-entardecer');
  await sexta(23 * 60 + 30);
  await pausa(900);
  await foto('dia-11-noite');
  await medir('noite com farol');
  // sem a luz na cena os shaders se refazem uma vez: a espera deixa isso para trás
  await pagina.evaluate(() => (window.__imont.jogo.luz.farol.visible = false));
  await pausa(4000);
  await medir('noite sem farol');
}
