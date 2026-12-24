// O personagem que se escolhe: no menu, na rua e no guarda-roupa de casa; e a gente da rua, cada um andando de um jeito. Abrir com IMONT_CONSULTA='?mundo'.
import { andarParado, comecarNaCalcada } from './roteiros-calcada.mjs';
import { chegar } from './roteiros-casa.mjs';

const botao = (pagina, nome) => pagina.locator('.menu:visible, .garagem:visible').getByRole('button', { name: nome, exact: true });
const apertar = async (pagina, ...nomes) => {
  for (const n of nomes) {
    await botao(pagina, n).click();
    await pagina.waitForTimeout(120);
  }
};
const vestido = (pagina) => pagina.evaluate(() => {
  const { quem } = window.__imont.jogo.aPe;
  const { cima, corCima, cabelo, colete } = quem.corpo.aparencia;
  return { cima, corCima, cabelo, colete, veste: quem.veste && { uniforme: quem.veste.uniforme }, malhas: window.__imont.jogo.cena.children.filter((o) => o === quem.corpo.malha).length };
});

/** Menu, corpo, rosto de perto, roupa, e ele andando na rua com o que se escolheu. Depois de recarregar a página, continua igual. */
export async function personagem({ pagina, foto }) {
  console.log('antes de escolher ', JSON.stringify(await vestido(pagina)));
  await foto('eu-menu');
  await apertar(pagina, 'Personagem');
  await pagina.waitForTimeout(1500);
  await foto('eu-de-sempre');
  await apertar(pagina, 'Cabelo: próxima', 'Cabelo: próxima', 'Cabelo: próxima', 'Barba: próxima', 'Barba: próxima', 'De grau');
  await pagina.waitForTimeout(1300);
  await foto('eu-rosto');
  await apertar(pagina, 'Roupa de folga', 'Em cima: próxima', 'Cor de cima: Mostarda', 'Embaixo: próxima', 'Embaixo: próxima', 'Cor de baixo: Marinho', 'Com boné', 'Cor do boné: Vinho');
  await pagina.waitForTimeout(1300);
  await foto('eu-bone');
  await apertar(pagina, 'Cor do calçado: Branco');
  await pagina.waitForTimeout(1300);
  await foto('eu-roupa');
  await apertar(pagina, 'Pronto');
  await pagina.waitForTimeout(800);
  await foto('eu-menu-depois');
  console.log('escolhido         ', JSON.stringify(await vestido(pagina)));
  await pagina.reload();
  await pagina.waitForFunction(() => window.__imont?.jogo?.historia, null, { timeout: 90_000 });
  await pagina.waitForTimeout(1500);
  console.log('depois de recarregar', JSON.stringify(await vestido(pagina)));
  await comecarNaCalcada(pagina);
  await pagina.evaluate(() => {
    const { jogo } = window.__imont;
    const q = window.__cal.trecho();
    jogo.aPe.comecar({ x: q.c[0], z: q.c[1], rumo: Math.atan2(q.ux, q.uz) }, window.__cal.chao(q.c[0], q.c[1]));
    // daqui em diante valem as teclas, e a tela que escurece para o jogo
    jogo.entrada.imposto = null;
  });
  await pagina.waitForTimeout(1500);
  await foto('eu-na-rua');
  await pagina.keyboard.down('KeyW');
  await pagina.waitForTimeout(1600);
  await foto('eu-andando');
  await pagina.keyboard.up('KeyW');
  // no turno, o uniforme; e de volta à roupa dele quando acaba
  for (const turno of ['dentro', 'feito']) {
    await pagina.evaluate((t) => window.__imont.jogo.noEscuro('', () => { window.__imont.jogo.historia.rotina.dia.turno = t; }), turno);
    await pagina.waitForTimeout(1200);
    console.log(turno === 'dentro' ? 'no turno          ' : 'turno feito       ', JSON.stringify(await vestido(pagina)));
    await foto(`eu-turno-${turno}`);
  }
}

/** De frente para o guarda-roupa do quarto: a tecla F abre o provador, e Pronto devolve ao quarto já vestido. */
export async function guardaRoupa({ pagina, foto }) {
  await chegar(pagina);
  await pagina.evaluate(() => {
    const { casa } = window.__casa;
    const { roupeiros, camas: [cama] } = casa.obra;
    const r = [...roupeiros].filter((o) => Math.abs(o.y - cama.y) < 0.1).sort((a, b) => Math.hypot(a.x - cama.x, a.z - cama.z) - Math.hypot(b.x - cama.x, b.z - cama.z))[0];
    const olha = Math.atan2(-r.olha[0], -r.olha[1]);
    window.__casa.pe([r.x + r.olha[0] * 0.7, r.y, r.z + r.olha[1] * 0.7], olha);
    window.__casa.soltar();
    // quem é posto num lugar olha para onde há espaço para a câmera; aqui se quer o armário
    window.__imont.jogo.aPe.camera.comecar(casa.lugar.rumo + olha);
  });
  await pagina.waitForFunction(() => window.__casa.casa.montada, null, { timeout: 20_000 });
  await pagina.waitForTimeout(1500);
  console.log('dica    ', await pagina.evaluate(() => document.querySelector('.dicaTecla.visivel span')?.textContent ?? null));
  await foto('eu-armario-1');
  await pagina.keyboard.press('KeyF', { delay: 90 });
  await pagina.waitForTimeout(1500);
  await foto('eu-armario-2');
  await apertar(pagina, 'Em cima: próxima', 'Cor de cima: Azul', 'Pronto');
  await pagina.waitForTimeout(1500);
  console.log('no quarto', JSON.stringify(await vestido(pagina)), await pagina.evaluate(() => window.__imont.jogo.tela));
  await foto('eu-armario-3');
}

/** Quem passa na calçada do centro, e uma dupla de conversa vista de frente. */
export async function andares({ pagina, foto }) {
  await comecarNaCalcada(pagina);
  for (let k = 0, feitas = 0; k < 14 && feitas < 5; k++) {
    await andarParado(pagina, 6);
    const o = await pagina.evaluate((dupla) => {
      const { jogo } = window.__imont;
      const { quem } = jogo.aPe;
      const { mundo } = jogo.passeio;
      const gente = jogo.vida.gente.multidao.pessoas.filter((p) => p.guia === 'mente' && Math.hypot(p.vx, p.vz) > 0.5 && Math.hypot(p.x - quem.x, p.z - quem.z) < 60);
      for (const p of gente.filter((q) => !!q.par === dupla)) {
        const v = Math.hypot(p.vx, p.vz);
        const [dx, dz] = [p.vx / v, p.vz / v];
        const y = window.__cal.chao(p.x, p.z) + 1.4;
        const livre = mundo.livre([p.x + dx * 0.5, y, p.z + dz * 0.5], [dx, 0, dz], 4.6);
        if (livre < 4.5) continue;
        window.__cal.olhar([p.x + dx * 4.4, 1.55, p.z + dz * 4.4], [p.x, 0.95, p.z], 34);
        return { jeito: Math.round(p.ritmo * 100) / 100, gesto: p.gesto, maos: p.jeito.maos };
      }
      return null;
    }, feitas < 2);
    if (!o) continue;
    await andarParado(pagina, 0.35);
    await foto(`andares-${++feitas}`);
    console.log(feitas < 3 ? 'dupla' : 'sozinho', JSON.stringify(o));
  }
}
