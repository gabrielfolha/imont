// O que se mediu de cima, para a cidade ser a de verdade: o contorno de cada telhado e a altura de cada prédio.
//   contornos: Google Open Buildings v3 (CC BY 4.0 / ODbL), que separa os prédios colados que a Microsoft junta numa mancha só;
//   alturas:   Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0), altura e presença de prédio em malha de 1 m.
// Usado por preparar.mjs quando a variável IMONT_MEDIDO aponta a pasta dos arquivos, que fica FORA do repositório (baixar-medido.mjs
// baixa). Sem ela a cidade sai só com o OpenStreetMap e a Microsoft, e com a altura por regra, como antes.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { grausDe, projetar } from './lugar.mjs';
import { area, cortarEm, dentro, finura, limpar } from './recorte.mjs';

/** De latitude e longitude para UTM 22 sul (metros), que é a malha das alturas. */
export function utm(lat, lon) {
  const [a, f, k0] = [6378137, 1 / 298.257223563, 0.9996];
  const e2 = f * (2 - f);
  const [p, l] = [(lat * Math.PI) / 180, ((lon + 51) * Math.PI) / 180];
  const ep = e2 / (1 - e2);
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  const T = Math.tan(p) ** 2;
  const C = ep * Math.cos(p) ** 2;
  const A = Math.cos(p) * l;
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  return [
    k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120) + 500000,
    k0 * (M + N * Math.tan(p) * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720)) + 1e7,
  ];
}

const meioDe = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
/** Pontos espalhados por dentro de um contorno, de `passo` em `passo` metros (sempre pelo menos um). */
export function porDentro(pts, passo) {
  const [xs, zs] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const l = [];
  for (let z = Math.min(...zs) + passo / 2; z < Math.max(...zs); z += passo) for (let x = Math.min(...xs) + passo / 2; x < Math.max(...xs); x += passo) if (dentro(x, z, pts)) l.push([x, z]);
  return l.length ? l : [meioDe(pts)];
}

export async function abrirMedidas(pasta) {
  const { x0, y0, w, h, passo, acerto } = JSON.parse(await readFile(join(pasta, 'alturas.json'), 'utf8'));
  const malha = await readFile(join(pasta, 'alturas.u8'));
  const n = w * h;
  // O conjunto do Google sai deslocado do OpenStreetMap e da Microsoft, igual na cidade toda: `acerto` é a mediana de 14 mil pares.
  const google = [];
  for (const linha of (await readFile(join(pasta, 'contornos-google.csv'), 'utf8')).split('\n')) {
    const m = linha.match(/^[^,]+,[^,]+,([^,]+),([^,]+),"[^(]*\(+([^()]*)\)/);
    if (m) google.push({ m2: +m[1], conf: +m[2], pts: limpar(m[3].split(',').slice(0, -1).map((s) => { const [lon, lat] = s.trim().split(' ').map(Number); const [x, z] = projetar(lat, lon); return [x + acerto[0], z + acerto[1]]; })) });
  }
  // dentro de um prédio a malha é uma régua reta: basta a posição do meio e o giro, que é o mesmo na cidade toda
  const giro = (() => { const [a, b, c] = [utm(...grausDe(0, 0)), utm(...grausDe(100, 0)), utm(...grausDe(0, 100))]; return [(b[0] - a[0]) / 100, (b[1] - a[1]) / 100, (c[0] - a[0]) / 100, (c[1] - a[1]) / 100]; })();
  /** Lê altura (m) e presença (0 a 1) em volta de um ponto do jogo. */
  const emVolta = (mx, mz, casa = false) => {
    const [e0, n0] = utm(...grausDe(mx - acerto[0], mz - acerto[1]));
    return (x, z) => {
      const [dx, dz] = [x - mx, z - mz];
      const [c, l] = [Math.floor(e0 + dx * giro[0] + dz * giro[2] - x0), Math.floor(y0 - (n0 + dx * giro[1] + dz * giro[3]))];
      const fora = c < 0 || l < 0 || c >= w || l >= h;
      if (casa) return fora ? -1 : l * w + c;
      return fora ? null : [malha[l * w + c] * passo, malha[n + l * w + c] / 255];
    };
  };
  /** Mede um contorno: quanto dele tem prédio em 2023 e em que altura fica o telhado (percentis da altura, em metros). */
  const medir = (pts) => {
    const ler = emVolta(...meioDe(pts));
    const alturas = [];
    let presenca = 0;
    const dentroDele = porDentro(pts, Math.max(1, Math.sqrt(area(pts)) / 40));
    for (const [x, z] of dentroDele) {
      const v = ler(x, z);
      if (!v) continue;
      presenca += v[1];
      alturas.push(v[0]);
    }
    alturas.sort((a, b) => a - b);
    const p = (f) => alturas[Math.min(alturas.length - 1, Math.floor(alturas.length * f))] ?? 0;
    return { presenca: presenca / (alturas.length || 1), p25: p(0.25), p50: p(0.5), p75: p(0.75), p90: p(0.9), p98: p(0.98) };
  };
  return { google, emVolta, medir, malha, n, passo };
}

const CELULA = 40;
const celulasDe = (pts) => {
  const [xs, zs] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const ks = [];
  for (let j = Math.floor(Math.min(...zs) / CELULA); j <= Math.floor(Math.max(...zs) / CELULA); j++) for (let i = Math.floor(Math.min(...xs) / CELULA); i <= Math.floor(Math.max(...xs) / CELULA); i++) ks.push(`${i},${j}`);
  return ks;
};
const grade = () => {
  const casas = new Map();
  return {
    por: (o) => { for (const k of celulasDe(o.pts)) (casas.get(k) ?? casas.set(k, []).get(k)).push(o); },
    perto: (pts) => [...new Set(celulasDe(pts).flatMap((k) => casas.get(k) ?? []))],
  };
};
/** Que parte de `p` (0 a 1) está em cima de `q`. */
export function coberto(p, q) {
  const l = p.amostra ??= porDentro(p.pts, Math.max(0.35, Math.sqrt(area(p.pts)) / 16));
  return l.reduce((s, [x, z]) => s + (dentro(x, z, q.pts) ? 1 : 0), 0) / l.length;
}

/** Tira de `pts` a beirada que entra em `outro`, cortando na linha da parede dele que custa menos área. */
function recuar(pts, outro) {
  const volta = outro.reduce((s, a, i) => { const b = outro[(i + 1) % outro.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  let melhor = [];
  outro.forEach((a, i) => {
    const b = outro[(i + 1) % outro.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1) return;
    const [nx, nz] = [((b[1] - a[1]) / l) * volta, (-(b[0] - a[0]) / l) * volta];
    for (const q of cortarEm(pts, a[0] + nx * 0.04, a[1] + nz * 0.04, nx, nz)) if (!melhor.length || area(q) > area(melhor)) melhor = q;
  });
  return melhor.length ? limpar(melhor) : melhor;
}

/**
 * Uma lista só de contornos, das três fontes. O desenho do OpenStreetMap vale mais. Onde Microsoft e Google veem o mesmo telhado,
 * fica o da Microsoft (a cidade não troca de cara à toa). Onde ela junta vários numa mancha, entram os do Google, um a um. O que só o
 * Google vê entra se a altura de 2023 confirma que há prédio ali; o que só a Microsoft vê e 2023 mostra vazio, sai.
 * `fixo(x, z)`: onde nada muda (volta só o que a Microsoft diz, marcado com `antigo`).
 */
export function fundir(osm, microsoft, medidas, fixo) {
  const conta = { iguais: 0, separados: 0, pedacos: 0, soMicrosoft: 0, vazioEm2023: 0, soGoogle: 0, trocados: 0, recuados: 0, encobertos: 0 };
  const doMapa = grade();
  for (const o of osm) doMapa.por({ pts: o.pts });
  const google = medidas.google.map((g) => ({ ...g, medida: medidas.medir(g.pts) })).filter((g) => !fixo(...meioDe(g.pts)) && g.pts.length > 2);
  const porGoogle = grade();
  google.forEach(porGoogle.por);
  const serve = (g) => g.conf >= 0.7 ? g.medida.presenca >= 0.3 : g.medida.presenca >= 0.5;
  const saida = [];
  const sobras = [];
  const entra = (o, fonte, peso) => saida.push({ pts: o.pts, fonte, peso });
  for (const m of microsoft) {
    if (m.pts.length < 3) continue;
    if (fixo(...meioDe(m.pts))) { saida.push({ pts: m.pts, fonte: 'microsoft', peso: 9, antigo: 1 }); continue; }
    const m2 = area(m.pts);
    const dele = [];
    let mesmo = null;
    for (const g of porGoogle.perto(m.pts)) {
      const dentroDela = coberto(g, m);
      if (dentroDela < 0.05) continue;
      const comum = dentroDela * area(g.pts);
      const uniao = m2 + area(g.pts) - comum;
      if (comum / uniao > 0.5 && (!mesmo || comum / uniao > mesmo.iou)) mesmo = { g, iou: comum / uniao };
      if (dentroDela >= 0.5) dele.push({ g, comum });
    }
    const grandes = dele.filter(({ g }) => area(g.pts) >= 30 && (serve(g) || g.conf >= 0.75));
    const cobre = grandes.reduce((s, d) => s + d.comum, 0) / m2;
    if (grandes.length >= 2 && cobre >= 0.5 && !(mesmo && mesmo.iou > 0.75)) {
      conta.separados++;
      for (const { g } of dele) if (!g.usado && (serve(g) || g.conf >= 0.75)) { g.usado = 1; conta.pedacos++; entra(g, 'google', 5 + g.conf); }
      if (cobre < 0.8) sobras.push({ pts: m.pts, fonte: 'microsoft', sobra: 1 });
      continue;
    }
    for (const { g } of dele) g.usado ||= area(g.pts) > 0 ? 2 : 0;
    if (mesmo) { mesmo.g.usado = 1; conta.iguais++; entra(m, 'microsoft', 7); continue; }
    const presenca = medidas.medir(m.pts).presenca;
    // um só do Google, de outro tamanho: fica o que acompanha melhor o que há em pé
    const [um] = dele.sort((a, b) => b.comum - a.comum);
    if (um && serve(um.g) && area(um.g.pts) >= 30 && um.g.medida.presenca > presenca + 0.12) { conta.trocados++; um.g.usado = 1; entra(um.g, 'google', 6); continue; }
    if (presenca < 0.12) { conta.vazioEm2023++; continue; }
    conta.soMicrosoft++;
    entra(m, 'microsoft', 6);
  }
  for (const g of google) {
    if (g.usado || !serve(g) || area(g.pts) < 16) continue;
    conta.soGoogle++;
    entra(g, 'google', g.conf);
  }
  // ninguém em cima de ninguém: o de menos peso recua até a parede do outro
  const postos = grade();
  const prontos = [];
  const m2De = new Map(saida.map((o) => [o, area(o.pts)]));
  for (const o of saida.sort((a, b) => b.peso - a.peso || m2De.get(b) - m2De.get(a))) {
    if (o.antigo) { postos.por(o); prontos.push(o); continue; }
    const inteiro = m2De.get(o);
    let fica = true;
    for (const q of [...doMapa.perto(o.pts), ...postos.perto(o.pts)]) {
      if (coberto(o, q) === 0 && coberto(q, o) === 0) continue;
      const pts = recuar(o.pts, q.pts);
      if (pts.length < 3 || area(pts) < inteiro * 0.6 || finura(pts) < 2) { fica = false; break; }
      o.pts = pts;
      o.amostra = null;
      conta.recuados++;
    }
    if (!fica) { conta.encobertos++; if (inteiro > 60) sobras.push({ pts: o.pts, fonte: o.fonte, sobra: 1 }); continue; }
    postos.por(o);
    prontos.push(o);
  }
  return { contornos: prontos, sobras, conta };
}

/**
 * A malha de alturas mede mais alto do que é. Pela sombra de 214 torres numa imagem CBERS-4A (INPE) de sol baixo, a altura de
 * verdade é 75% da que vem no meio do telhado: a de 72 m tem 54 m, e a porta mais alta dela no cadastro é do 15º.
 */
const ESCALA = 0.75;
export const metros = (h) => h * ESCALA;
/** Quantos andares de 3 m cabem debaixo de um telhado visto a `h` metros na malha (o metro que sobra é a cobertura). */
export const andaresPela = (h) => Math.max(1, Math.round((metros(h) - 1) / 3));
/** Daqui para cima, na malha, o telhado é de um prédio de quatro andares ou mais. */
const QUATRO = (3.5 * 3 + 1) / ESCALA;
/** A malha borra a parede em uns metros: o telhado se mede daqui para dentro, onde nem a rua nem o vizinho alto entram na conta. */
const BEIRADA = 2.5;

const daParede = (x, z, pts) => {
  let menor = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = [pts[j], pts[i]];
    const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
    const f = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1)));
    menor = Math.min(menor, Math.hypot(a[0] + ux * f - x, a[1] + uz * f - z));
  }
  return menor;
};

/**
 * O telhado de um contorno na chapa da cidade, medido no miolo dele e sem as casas da chapa em que `fora` marca outra coisa (a encosta
 * de uma torre). `firme` é que parte do miolo está na altura de um quarto andar ou mais.
 */
export function telhadoDe(chapa, pts, fora) {
  const miolo = [];
  const beira = [];
  let todas = 0;
  let presenca = 0;
  for (const [x, z] of porDentro(pts, Math.max(1, Math.sqrt(area(pts)) / 40))) {
    const [i, j] = [Math.floor(x - chapa.x0), Math.floor(z - chapa.z0)];
    if (i < 0 || j < 0 || i >= chapa.w || j >= chapa.h) continue;
    const k = j * chapa.w + i;
    todas++;
    presenca += chapa.pre[k] / 255;
    if (!fora?.[k]) (daParede(x, z, pts) >= BEIRADA ? miolo : beira).push(chapa.alt[k] * chapa.passo);
  }
  const l = (miolo.length >= 12 ? miolo : [...miolo, ...beira]).sort((a, b) => a - b);
  const p = (f) => l[Math.min(l.length - 1, Math.floor(l.length * f))] ?? 0;
  return { presenca: presenca / (todas || 1), limpo: (miolo.length + beira.length) / (todas || 1), p25: p(0.25), p50: p(0.5), firme: l.filter((h) => h >= QUATRO).length / (l.length || 1) };
}
