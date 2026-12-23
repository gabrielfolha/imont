// O turno na cidade do começo ao fim, com o relógio na mão: quando cada cliente chegou e saiu, e quanto o manobrista ficou sem nada para fazer.
import { naCidade } from './roteiros-turno.mjs';

/** Mais tempo que isto (s) sem nada para fazer, o turno está chato. */
const VAZIO = 60;

/** Anota o turno por dentro, a cada passo dele, seja qual for a velocidade do relógio. */
const anotar = () => {
  const { jogo } = window.__imont;
  const por = jogo.porExpediente.bind(jogo);
  const r = (window.__ritmo = { tempo: 0, fatos: [], vazios: [], soVendo: 0, segura: {} });
  jogo.porExpediente = (e) => {
    por(e);
    if (!e) return;
    const avancar = e.avancar.bind(e);
    const [fases, chaves] = [new Map(), new Set()];
    let [vazio, desde] = [0, 0];
    const acabou = () => { if (vazio > 5) r.vazios.push({ desde: Math.round(desde), durou: Math.round(vazio) }); vazio = 0; };
    e.avancar = (dt) => {
      avancar(dt);
      const { turno: t, plantao } = e;
      r.tempo = t.tempo;
      for (const v of t.visitas) {
        if (fases.get(v.id) !== v.fase) r.fatos.push([Math.round(t.tempo), v.id, v.fase]);
        fases.set(v.id, v.fase);
        if (v.guardado && !chaves.has(v.id)) (chaves.add(v.id), r.fatos.push([Math.round(t.tempo), v.id, 'guardado']));
      }
      if (plantao.segura) r.segura[plantao.segura] = (r.segura[plantao.segura] ?? 0) + dt;
      const vem = t.visitas.some((v) => v.fase === 'chegando' || v.fase === 'acertando');
      if (t.pedidos.length || t.atual || plantao.pergunta || t.acabou) return acabou();
      if (!vazio) desde = t.tempo;
      vazio += dt;
      if (vem) r.soVendo += dt;
    };
  };
};

export async function ritmo({ pagina, foto }) {
  await pagina.waitForFunction(() => window.__imont?.jogo?.historia, null, { timeout: 30_000 });
  await pagina.evaluate(anotar);
  try {
    await naCidade({ pagina, foto });
  } finally {
    const { tempo, fatos, vazios, soVendo, segura } = await pagina.evaluate(() => window.__ritmo);
    for (const [quando, quem, que] of fatos) if (quando > 0) console.log('ritmo', String(quando).padStart(5), quem, que);
    const pior = Math.max(0, ...vazios.map((v) => v.durou));
    console.log('ritmo vazios', JSON.stringify(vazios), 'pior', pior, 'soma', vazios.reduce((a, v) => a + v.durou, 0), 'destes vendo alguém chegar ou sair', Math.round(soVendo), 'de', Math.round(tempo), 'segura', JSON.stringify(segura));
    if (pior > VAZIO) console.log(`ritmo CHATO: ${pior} s sem nada para fazer`);
  }
}
