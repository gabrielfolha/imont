// Conferência de cada junção: o jogo inteiro por alto, e os carros da garagem um a um.
import { ligarPiloto } from './roteiros-jogo.mjs';

const E = (pagina) => pagina.evaluate(() => window.__imont.estado);
const simular = (pagina, s) => pagina.evaluate((x) => window.__imont.simular(x), s);

/** Mediana do tempo de quadro, da CPU e da placa em `s` segundos de relógio. */
async function medir(pagina, nome, s = 3) {
  await pagina.waitForTimeout(600);
  await pagina.evaluate(() => (window.__quadros.length = 0));
  const gpu = [];
  for (let t = 0; t < s; t += 0.25) {
    await pagina.waitForTimeout(250);
    gpu.push(await pagina.evaluate(() => window.__imont.estado.gpuMs));
  }
  const m = await pagina.evaluate(() => {
    const q = window.__quadros;
    const meio = (l, p = 0.5) => l.sort((a, b) => a - b)[Math.floor(l.length * p)];
    const passo = q.slice(1).map((v, i) => v[0] - q[i][0]);
    const { desenhos, triangulos, escala } = window.__imont.estado;
    return { quadro: +meio([...passo]).toFixed(2), p95: +meio([...passo], 0.95).toFixed(2), cpu: +meio(q.map((v) => v[1])).toFixed(2), desenhos, triangulos, escala };
  });
  gpu.sort((a, b) => a - b);
  console.log(nome.padEnd(24), JSON.stringify({ ...m, gpu: +(gpu[gpu.length >> 1] ?? 0).toFixed(2) }));
}

/** Menu, as missões pelo piloto, a ré, as câmeras e o tempo de quadro. */
export async function conferir({ pagina, foto }) {
  await foto('junta-menu');
  const missoes = await pagina.evaluate(() => window.__imont.jogo.partida.missoes.map((m) => m.nome));
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  await medir(pagina, 'atrás');
  for (const c of ['atras', 'motorista', 'roda', 'cima']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await pagina.waitForTimeout(500);
    await foto(`junta-${c}`);
    if (c === 'motorista') await medir(pagina, 'motorista');
  }
  await pagina.evaluate(() => window.__imont.camera('atras'));
  for (const [i, nome] of missoes.entries()) {
    await ligarPiloto(pagina, i);
    await pagina.waitForTimeout(250);
    await foto(`junta-missao-${i}`);
    for (let t = 0; t < 120 && (await E(pagina)).tela === 'jogando'; t += 5) await simular(pagina, 5);
    await pagina.waitForTimeout(400);
    const { resultado, tela, toques } = await E(pagina);
    console.log(`missão ${nome}:`, tela, resultado ? `nota ${resultado.nota}, ${toques} toques` : 'SEM RESULTADO');
    await foto(`junta-missao-${i}-fim`);
  }
}

/** Só o tempo de quadro das duas câmeras que mais se usam, no mesmo carro e na mesma escala, para comparar duas versões. */
export async function ritmo({ pagina, foto }) {
  await pagina.evaluate(async (c) => {
    const t = window.__imont;
    await t.carro(c);
    t.comandar({ freioMao: 1 });
    t.missao(0);
    t.jogo.video.automatica = false;
    t.jogo.video.fixarEscala(devicePixelRatio);
  }, process.env.CARRO ?? 'lumiar4');
  for (const c of ['motorista', 'atras']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await medir(pagina, c, 4);
    await foto(`junta-ritmo-${c}`);
  }
}

/** O pior caso da placa: escala cheia e dois espelhos em todos os quadros, na rua e no restaurante. */
export async function placa({ pagina, foto }) {
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    jogo.rodizio.fixo = 2;
    jogo.video.automatica = false;
    jogo.video.fixarEscala(devicePixelRatio);
    window.__imont.comandar({ freioMao: 1 });
  });
  for (const [fase, nome] of [[0, 'rua'], [3, 'restaurante'], [7, 'garagem dele']]) {
    await pagina.evaluate((i) => { const t = window.__imont; t.missao(i); if (t.jogo.tela === 'chaves') t.jogo.expediente.fecharChaves(); }, fase);
    for (const c of ['atras', 'motorista']) {
      await pagina.evaluate((n) => window.__imont.camera(n), c);
      await medir(pagina, `${nome} ${c}`, 3);
      await foto(`junta-placa-${fase}-${c}`);
    }
  }
}

/** Teclado de verdade: anda, freia, ré, desce, anda a pé e volta. */
export async function mao({ pagina, foto }) {
  const tecla = async (c, ms) => { await pagina.keyboard.down(c); await pagina.waitForTimeout(ms); await pagina.keyboard.up(c); };
  const diz = async (n) => { const e = await E(pagina); console.log(n.padEnd(26), `marcha ${e.marcha}, ${(e.velocidade * 3.6).toFixed(1)} km/h, z ${e.z.toFixed(2)}`); };
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  await pagina.waitForTimeout(400);
  await foto('junta-apresenta');
  await pagina.keyboard.press('KeyH');
  await pagina.waitForTimeout(300);
  await tecla('KeyW', 1200); await diz('W');
  await tecla('KeyS', 1500); await diz('S até parar');
  await tecla('KeyR', 80); await pagina.waitForTimeout(300); await diz('R');
  await tecla('KeyW', 1500); await diz('W na ré');
  await foto('junta-re');
  await tecla('KeyS', 1800); await diz('S na ré');
  await tecla('KeyS', 1500); await diz('S outra vez');
  await tecla('Space', 130); await pagina.waitForTimeout(500);
  await pagina.keyboard.press('KeyF'); await pagina.waitForTimeout(1300);
  await foto('junta-descendo');
  await pagina.waitForTimeout(2200);
  await tecla('KeyW', 1300);
  await foto('junta-a-pe');
  console.log('fora do carro:', await pagina.evaluate(() => window.__imont.jogo.aPe.fora));
  await tecla('KeyS', 1200);
  await pagina.keyboard.press('KeyF'); await pagina.waitForTimeout(6500);
  console.log('fora do carro:', await pagina.evaluate(() => window.__imont.jogo.aPe.fora));
  await foto('junta-de-volta');
  await pagina.keyboard.press('KeyH');
  await pagina.waitForTimeout(400);
  await foto('junta-teclas');
}

/** Cada carro na rua: de trás, por dentro, com a porta aberta, e o que custa. CARROS=a,b escolhe. */
export async function elenco({ pagina, foto }) {
  const ids = (process.env.CARROS ?? 'lumiar4,hatch91,quadradinho,carreto,tufao,cerrado,norte,major,sterna,vertice,picolo').split(',');
  await pagina.evaluate(() => { window.__imont.comandar({ freioMao: 1 }); window.__imont.missao(0); });
  for (const id of ids) {
    const a = Date.now();
    await pagina.evaluate((i) => window.__imont.carro(i), id);
    const ms = Date.now() - a;
    await pagina.evaluate(() => { window.__imont.camera('atras'); window.__imont.jogo.continuar(); });
    await medir(pagina, `${id} (${ms} ms)`, 1);
    await foto(`elenco-${id}-atras`);
    await pagina.evaluate(() => window.__imont.camera('motorista'));
    await pagina.waitForTimeout(400);
    await foto(`elenco-${id}-dentro`);
    await pagina.evaluate(() => { const { aPe, cameras } = window.__imont.jogo; cameras.trocar('atras'); aPe.porta(cameras.camera, false); });
    await pagina.waitForTimeout(1300);
    await foto(`elenco-${id}-porta`);
    // anda de verdade e volta ao começo
    const v = await pagina.evaluate(() => {
      const t = window.__imont;
      t.missao(0);
      t.comandar({});
      t.simular(0.1);
      t.comandar({ frente: 0.6 });
      t.simular(3);
      const { velocidade, marcha } = t.estado;
      t.comandar({ freioMao: 1 });
      t.missao(0);
      const { ficha, montado } = t.jogo.bordo;
      return [`${(velocidade * 3.6).toFixed(1)} km/h em 3 s`, marcha, ficha.tracao, ficha.transmissao.tipo, montado.fabrica.roda];
    });
    console.log('  ', v.join(', '));
  }
}

/** O turno do manobrista com as mãos: dirige, desce, anda pelo pátio, volta, abre as chaves e olha as câmeras. */
export async function pantufa({ pagina, foto }) {
  const tecla = async (c, ms) => { await pagina.keyboard.down(c); await pagina.waitForTimeout(ms); await pagina.keyboard.up(c); };
  const fora = () => pagina.evaluate(() => { const { aPe, tela } = window.__imont.jogo; const { x, z } = aPe.quem.andante; return `${tela}, fora: ${aPe.fora}, em ${x.toFixed(1)}, ${z.toFixed(1)}`; });
  await foto('turno-menu');
  await pagina.getByRole('button', { name: 'Primeiro cliente' }).click();
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  await pagina.waitForTimeout(1500);
  await foto('turno-inicio');
  await tecla('KeyW', 900);
  await tecla('KeyS', 900);
  await tecla('Space', 130);
  await pagina.waitForTimeout(400);
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(3200);
  console.log('desceu:', await fora());
  await foto('turno-desceu');
  await tecla('KeyW', 1500);
  console.log('andou:', await fora());
  await foto('turno-andou');
  await tecla('KeyS', 1500);
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(6500);
  console.log('voltou:', await fora());
  await pagina.keyboard.press('KeyB');
  await pagina.waitForTimeout(300);
  console.log('chaves:', await fora());
  await foto('turno-chaves');
  await pagina.keyboard.press('KeyB');
  for (const c of ['motorista', 'cima', 'atras']) {
    await pagina.evaluate((n) => window.__imont.camera(n), c);
    await medir(pagina, `restaurante ${c}`, 2);
    await foto(`turno-${c}`);
  }
}

/** A pé ao lado do quadro de chaves, o F abre as chaves e a chave escolhida leva a outro carro. */
export async function quadro({ pagina, foto }) {
  const onde = () => pagina.evaluate(() => { const { aPe, tela, bordo } = window.__imont.jogo; return `${tela}, fora: ${aPe.fora}, ${bordo.ficha.nome}`; });
  await pagina.evaluate(() => { window.__imont.missao(3); window.__imont.sentar(); });
  await pagina.waitForTimeout(800);
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(3500);
  console.log('desceu:', await onde());
  await pagina.evaluate(() => { const { aPe, partida } = window.__imont.jogo; aPe.quem.andante.caminhante.colocar([1.9, partida.palco.mapa.altura(1.9, -1.3) + 0.02, -1.3]); });
  await pagina.waitForTimeout(600);
  await foto('quadro-perto');
  console.log('dica:', await pagina.evaluate(() => document.querySelector('.dicaTecla.visivel')?.textContent));
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(500);
  console.log('F no quadro:', await onde());
  await foto('quadro-aberto');
  await pagina.keyboard.press('KeyF');
  await pagina.waitForTimeout(400);
  console.log('F de novo:', await onde());
}

/** "Vaga dupla" pelas teclas: a pé desde o começo, entra no carro da frente sem pegar chave, desce com as duas portas presas e vai buscar o do cliente. */
export async function vagaDupla({ pagina, foto }) {
  const tecla = async (c, ms = 90) => { await pagina.keyboard.down(c); await pagina.waitForTimeout(ms); await pagina.keyboard.up(c); };
  const diz = async (n) => console.log(n.padEnd(30), await pagina.evaluate(() => {
    const { jogo, estado } = window.__imont;
    const { aPe, partida, expediente: e } = jogo;
    const c = partida.dele;
    const [x, , z] = aPe.fora ? aPe.quem.pe : c.objeto.pos;
    const dono = e?.plantao.de(c)?.dono ?? 'da rua';
    const aviso = document.querySelector('.aviso.visivel')?.textContent ?? '';
    return `${estado.tela}, ${aPe.quem.modo}, em ${x.toFixed(1)} ${z.toFixed(1)}, ${partida.dirigindo ? `dirigindo ${c.identidade.placa} (${dono})` : 'a pé'}, chaves ${[...(e?.plantao.naMao ?? [])].map((k) => k.dono)}, alvo ${e?.destino?.que ?? 'nenhum'} | ${aviso}`;
  }));
  /** Um lugar livre a uns passos da porta do carro deste cliente, olhando para ela. */
  const perto = (id) => pagina.evaluate((quem) => {
    const { jogo } = window.__imont;
    const { plantao, turno } = jogo.expediente;
    const c = plantao.carro(turno.carro(quem));
    const [x, y, z] = c.objeto.pos;
    const rumo = 2 * Math.atan2(c.objeto.rot[1], c.objeto.rot[3]);
    jogo.aPe.quem.porEm(x + 5 * Math.sin(rumo), z + 5 * Math.cos(rumo), rumo + Math.PI, y + 1);
    jogo.aPe.camera.comecar(rumo + Math.PI);
  }, id);
  await pagina.getByRole('button', { name: 'Vaga dupla' }).click();
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  await pagina.waitForTimeout(2600);
  await diz('começo');
  await foto('dupla-0-comeco');
  await tecla('KeyB');
  await pagina.waitForTimeout(400);
  await diz('fechou o quadro sem chave');
  await tecla('KeyW', 1500);
  await diz('andou');
  await foto('dupla-1-a-pe');
  await perto('rita');
  await tecla('KeyW', 900);
  await diz('ao lado do carro da frente');
  await foto('dupla-2-ao-lado');
  await tecla('KeyF');
  await pagina.waitForTimeout(6500);
  await diz('entrou sem chave');
  await foto('dupla-3-dentro');
  await tecla('KeyW', 1300);
  await tecla('KeyS', 1500);
  await diz('andou e freou');
  // um carro de cada lado, a um palmo da lata
  await pagina.evaluate(() => {
    const { partida } = window.__imont.jogo;
    const { pos: [x, y, z], rot } = partida.dele.objeto;
    const rumo = 2 * Math.atan2(rot[1], rot[3]);
    const outros = partida.frota.carros.filter((c) => c !== partida.dele && !window.__imont.jogo.expediente.plantao.de(c)).slice(0, 2);
    outros.forEach((c, i) => {
      const d = (i ? -1 : 1) * (partida.ficha.largura / 2 + c.carro.ficha.largura / 2 + 0.22);
      c.carro.colocar([x + d * Math.cos(rumo), y + 0.01, z - d * Math.sin(rumo)], rot);
      partida.frota.saltar(c);
    });
  });
  await pagina.waitForTimeout(700);
  await foto('dupla-4-apertado');
  await tecla('KeyF');
  await pagina.waitForTimeout(900);
  await diz('desceu apertado');
  await foto('dupla-5-janela');
  await pagina.waitForTimeout(1800);
  await tecla('KeyW', 900);
  await diz('segue andando');
  await perto('osvaldo');
  await tecla('KeyW', 900);
  await foto('dupla-6-cliente');
  await tecla('KeyF');
  await pagina.waitForTimeout(6500);
  await diz('no carro do cliente');
  await foto('dupla-7-dirigindo');
  await tecla('KeyW', 900);
  await tecla('KeyS', 1200);
  await diz('dirigiu');
}
