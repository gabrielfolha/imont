// O comércio do cadastro visto da rua: vai a cada ponto de IMONT_RUAS ("nome:x,z,rumo;nome:x,z,rumo") e fotografa os dois lados.
// Com mais dois números ("nome:x,z,rumo,alvoX,alvoZ") tira uma foto só, da rua para o prédio que fica no alvo.
// Abrir com IMONT_CONSULTA='?mundo'.

const DIA = 15 * 60;
const na = (pagina, f, dado) => pagina.evaluate(f, dado);

export async function comercio({ pagina, foto }) {
  if (await na(pagina, () => window.__imont.jogo.tela !== 'jogando')) await pagina.keyboard.press('Enter');
  await pagina.waitForFunction(() => window.__imont.jogo.mapa && window.__imont.jogo.tela === 'jogando', null, { timeout: 40_000, polling: 100 });
  await na(pagina, () => { const { aPe } = window.__imont.jogo; if (aPe.fora) aPe.zerar(); window.__imont.comandar({ freioMao: 1 }); });
  const ruas = (process.env.IMONT_RUAS ?? '').split(';').filter(Boolean).map((r) => {
    const [nome, onde] = r.split(':');
    const [x, z, rumo, ax, az] = onde.split(',').map(Number);
    return { nome, x, z, rumo, ax, az };
  });
  for (const r of ruas) {
    await na(pagina, ({ x, z, rumo }) => window.__imont.ir(x, z, rumo), r);
    await pagina.waitForTimeout(2000);
    await pagina.waitForFunction(() => { const c = window.__imont.jogo.cidade; return c.tarefas.length === 0 && [...c.blocos.values()].every((b) => b.resposta); }, null, { timeout: 40_000, polling: 200 });
    await na(pagina, (m) => { const { jogo } = window.__imont; jogo.historia.rotina.dia.minuto = m; jogo.luz.mostrar(m); }, DIA);
    for (const lado of Number.isFinite(r.az) ? [0] : [1, -1]) {
      await na(pagina, ({ r, lado }) => {
        const { jogo } = window.__imont;
        const [s, c] = [Math.sin(r.rumo) * lado, Math.cos(r.rumo) * lado];
        const chao = (x, z) => jogo.consulta.altura(x, z);
        // do meio da pista, na altura de quem está em pé, olhando para as fachadas da direita
        const [a, b] = [[r.x - s * 12 + c * 2, 2, r.z - c * 12 - s * 2], [r.x + s * 16 - c * 7, 3.4, r.z + c * 16 + s * 7]].map(([x, y, z]) => [x, chao(x, z) + y, z]);
        if (!lado) { a.splice(0, 3, r.x, chao(r.x, r.z) + 2.6, r.z); b.splice(0, 3, r.ax, chao(r.ax, r.az) + 4, r.az); }
        jogo.aPe.suavizar = () => undefined;
        jogo.aPe.enquadrar = (camera) => { camera.fov = 58; camera.position.set(...a); camera.lookAt(...b); return true; };
      }, { r, lado });
      await pagina.waitForTimeout(900);
      await foto(lado ? `rua-${r.nome}-${lado > 0 ? 'ida' : 'volta'}` : `ponto-${r.nome}`);
    }
    const { desenhos, triangulos, fps } = await na(pagina, () => window.__imont.estado);
    console.log(`${r.nome}: ${desenhos} desenhos, ${triangulos} triângulos, ${fps} quadros por segundo`);
  }
}
