// Fotos do cliente do restaurante: chega, entrega a chave, espera com a paciência acabando, acerta e vai embora.

/** Anda até a condição valer (ou `limite` segundos), desenhando só os últimos quadros. */
const ate = (pagina, condicao, limite = 40, extra = 0) => pagina.evaluate(([texto, max, mais]) => {
  const { jogo } = window.__imont;
  const vale = new Function('c', 'jogo', `return ${texto}`);
  let n = 0;
  for (; n < max * 60 && !vale(window.__c, jogo); n++) jogo.quadro(1 / 60, n % 3 === 0);
  for (let k = 0; k < Math.max(12, mais * 60); k++) jogo.quadro(1 / 60);
  return { n, estado: window.__c.estado, fala: window.__c.quem.p.fala?.texto };
}, [condicao, limite, extra]);

const olhar = (pagina, de, para, fov = 40) => pagina.evaluate(([d, p, f]) => {
  const { jogo } = window.__imont;
  jogo.aPe.suavizar = () => undefined;
  jogo.aPe.enquadrar = (camera) => {
    camera.fov = f;
    camera.position.set(...d);
    camera.lookAt(...p);
    return true;
  };
}, [de, para, fov]);

export async function cliente({ pagina, foto }) {
  await pagina.evaluate(() => {
    const { jogo, missao, comandar, cliente: chamar } = window.__imont;
    missao(0);
    comandar({ frente: 0, tras: 0, freioMao: 1 });
    jogo.video.r.setAnimationLoop(null);
    window.__cena = chamar(3);
    window.__c = window.__cena.cliente;
    for (let i = 0; i < 20; i++) jogo.quadro(1 / 60);
  });
  let i = 0;
  const tirar = async (...condicao) => {
    const r = await ate(pagina, ...condicao);
    console.log(i, JSON.stringify(r));
    await foto(`cliente-${i++}`);
  };
  await olhar(pagina, [0.6, 1.75, 22], [5.3, 0.95, 17.6]);
  await tirar('true', 1, 1.5);
  await tirar('c.estado === "chegando"', 1, 1.1);
  await tirar('c.estado === "comAChave"', 20, 0.4);
  await olhar(pagina, [3.2, 1.6, 21.4], [6.1, 1.1, 19.6]);
  await tirar('c.troca && c.troca.t > 0.8', 20);
  await tirar('c.estado === "entregando"', 20, 0.3);
  await olhar(pagina, [0.6, 1.75, 22], [5.8, 0.95, 17.6]);
  await tirar('c.estado === "jantando" || c.quem.p.x > 7', 20);
  await pagina.evaluate(() => {
    // o carro some da porta e volta no fim da espera
    window.__imont.jogo.aPe.quem.porEm(6.2, 30, Math.PI);
    window.__cena.t = 24.5;
  });
  await olhar(pagina, [3.4, 1.6, 20.6], [6.1, 1.15, 18.4], 38);
  await tirar('c.estado === "esperando"', 20, 0.8);
  await pagina.evaluate(() => (window.__cena.t = 34));
  await tirar('c.paciencia < 0.53 && c.quem.p.gesto', 25, 0.7);
  await pagina.evaluate(() => (window.__cena.t = 58));
  await tirar('c.paciencia < 0.25 && c.quem.p.fala', 25, 0.4);
  await pagina.evaluate(() => window.__imont.jogo.aPe.quem.porEm(6.2, 21.1, Math.PI));
  await olhar(pagina, [3.2, 1.6, 21.4], [6.1, 1.1, 19.6]);
  await tirar('c.estado === "acertando" && c.troca && c.troca.t > 0.8', 20);
  await tirar('c.troca && c.troca.objeto === "nota" && c.troca.t > 0.8', 20);
  await olhar(pagina, [0.6, 1.75, 22], [5.0, 0.95, 17.6]);
  await tirar('c.estado === "indo"', 20, 2.6);
  await tirar('c.estado === "aoVolante"', 25, 0.6);
}
