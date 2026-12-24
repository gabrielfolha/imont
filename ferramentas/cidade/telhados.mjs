/*
 * A cor de cada telhado, vista do satélite, nos blocos já gravados. Rode depois de preparar.mjs e antes de horizonte.mjs:
 *   IMONT_MEDIDO=<pasta> node ferramentas/cidade/telhados.mjs
 * A pasta tem cbers/<dia>_b<banda>.json e .f32, recortados das cenas por baixar-medido.mjs: CBERS-4A, câmera WPM, do INPE.
 *
 * O preto e branco enxerga 2 m; a cor, só 8 m, quase uma casa inteira. Em cada ponto de 8 m se sabe, pelos contornos, quanto é de
 * cada telhado e quanto é de chão; a conta desfaz a mistura até a soma dar o que o satélite viu. Três dias diferentes votam.
 * Sai no campo `tl` de cada prédio: a letra é a cor (c barro, n cinza, z chapa pintada de verde ou azul) e o algarismo é o claro,
 * de 0 (quase preto) a 9 (branco). Sem o campo, o telhado é pequeno demais para se saber.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { utm } from './medido.mjs';

const PASTA = join(import.meta.dirname, '../../public/cidade');
const MEDIDO = process.env.IMONT_MEDIDO;
if (!MEDIDO) throw new Error('falta IMONT_MEDIDO: a pasta com cbers/');
const { origem, lado } = JSON.parse(readFileSync(join(PASTA, 'indice.json'), 'utf8'));
/** Cada cena e quanto ela está fora do lugar, em metros para leste e para o norte (medido nos contornos do mapa). */
const CENAS = { 20250326: [4, 6], 20250223: [8, 10], 20260603: [6, 12] };
/** Quanto da luz volta do asfalto velho no azul, no verde, no vermelho e no preto e branco: é com ele que se compara o resto. */
const ASFALTO = [0.085, 0.1, 0.11, 0.1];
const RAIO = 6371008.8;
const KZ = (RAIO * Math.PI) / 180;
const KX = KZ * Math.cos((origem.lat * Math.PI) / 180);
const emUtm = (x, z) => utm(origem.lat - z / KZ, origem.lon + x / KX);

const dentro = (x, z, c) => {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [[ax, az], [bx, bz]] = [c[i], c[j]];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) sim = !sim;
  }
  return sim;
};
const meio = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

const nomes = readdirSync(PASTA).filter((n) => n.startsWith('b_')).sort();
const blocos = nomes.map((n) => JSON.parse(readFileSync(join(PASTA, n), 'utf8')));
const predios = blocos.flatMap((b) => b.predios.filter((p) => p.u !== 'terreno' && p.u !== 'obra').map((p) => ({ p, pts: Array.from({ length: p.p.length / 2 }, (_, k) => [p.p[k * 2] / 100 + b.i * lado, p.p[k * 2 + 1] / 100 + b.j * lado]) })));
/** De metro em metro dentro de cada telhado: leste, norte e se está longe da beirada. */
const pontos = predios.map(({ pts }) => {
  const [xs, zs] = [pts.map((q) => q[0]), pts.map((q) => q[1])];
  const saida = [];
  for (let z = Math.min(...zs) + 0.5; z < Math.max(...zs); z++) for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x++) {
    if (!dentro(x, z, pts)) continue;
    const miolo = dentro(x - 1.4, z, pts) && dentro(x + 1.4, z, pts) && dentro(x, z - 1.4, pts) && dentro(x, z + 1.4, pts);
    saida.push(...emUtm(x, z), miolo ? 1 : 0);
  }
  return saida;
});
/** O meio das ruas largas: ali o ponto de 8 m é quase só asfalto. */
const ruas = blocos.flatMap((b) => b.vias.filter((v) => v.g >= 480 && v.k !== 'servico').flatMap((v) => Array.from({ length: v.e.length / 4 }, (_, k) => emUtm(v.e[k * 4] / 100 + b.i * lado, v.e[k * 4 + 1] / 100 + b.j * lado))));

function banda(dia, k) {
  const q = JSON.parse(readFileSync(join(MEDIDO, 'cbers', `${dia}_b${k}.json`), 'utf8'));
  const f = readFileSync(join(MEDIDO, 'cbers', `${dia}_b${k}.f32`));
  const d = new Float32Array(f.buffer, f.byteOffset, q.w * q.h);
  // o que chega ao satélite até do ponto mais escuro é o ar no caminho
  const amostra = [];
  for (let a = 0; a < d.length; a += 37) if (d[a] > 0) amostra.push(d[a]);
  amostra.sort((a, b) => a - b);
  const ar = amostra[Math.floor(amostra.length * 0.003)] * 0.97;
  return { ...q, d: Float32Array.from(d, (v) => Math.max(0, v - ar)) };
}

/** A cor de todos os telhados numa banda de 8 m, com a mistura desfeita, em vezes o asfalto. */
function separar(q, partes, F, [dx, dz]) {
  const { d, w, h } = q;
  const chao = new Float32Array(w * h);
  for (let j = 2; j < h - 2; j++) for (let i = 2; i < w - 2; i++) {
    const a = j * w + i;
    if (F[a] === 0) { chao[a] = d[a]; continue; }
    let [s, p] = [0, 1e-6];
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
      const c = a + v * w + u;
      const peso = (1 - F[c]) ** 3 / (1 + u * u + v * v);
      s += d[c] * peso;
      p += peso;
    }
    chao[a] = s / p;
  }
  const cor = partes.map((l) => {
    let [s, p] = [0, 1e-6];
    for (const [a, f] of l) { s += d[a] * f * f; p += f * f; }
    return s / p;
  });
  const sobra = new Float32Array(w * h);
  for (let volta = 0; volta < 14; volta++) {
    for (let a = 0; a < sobra.length; a++) sobra[a] = F[a] ? d[a] - (1 - F[a]) * chao[a] : 0;
    partes.forEach((l, i) => { for (const [a, f] of l) sobra[a] -= f * cor[i]; });
    partes.forEach((l, i) => {
      let [s, p] = [0, 0.08];
      for (const [a, f] of l) { s += sobra[a] * f; p += f; }
      cor[i] = Math.max(0, cor[i] + (0.8 * s) / p);
    });
    for (let a = 0; a < sobra.length; a++) if (F[a] && F[a] < 1) chao[a] = Math.max(0, chao[a] + 0.25 * (1 - F[a]) * sobra[a]);
  }
  const rua = meio(ruas.map(([e, n]) => Math.floor((q.y0 - n - dz) / q.px) * w + Math.floor((e + dx - q.x0) / q.px)).filter((a) => F[a] < 0.02).map((a) => d[a]));
  return cor.map((v) => Math.max(0.05, v / rua));
}

const votos = predios.map(() => []);
for (const [dia, fora] of Object.entries(CENAS)) {
  if (!existsSync(join(MEDIDO, 'cbers', `${dia}_b0.json`))) throw new Error(`falta a cena ${dia}`);
  const cores = [1, 2, 3].map((k) => banda(dia, k));
  const [q, [dx, dz]] = [cores[0], fora];
  const F = new Float32Array(q.w * q.h);
  const partes = pontos.map((l) => {
    const m = new Map();
    for (let k = 0; k < l.length; k += 3) {
      const [i, j] = [Math.floor((l[k] + dx - q.x0) / q.px), Math.floor((q.y0 - l[k + 1] - dz) / q.px)];
      if (i < 2 || j < 2 || i >= q.w - 2 || j >= q.h - 2) continue;
      m.set(j * q.w + i, (m.get(j * q.w + i) ?? 0) + 1 / (q.px * q.px));
    }
    for (const [a, f] of m) F[a] += f;
    return [...m];
  });
  for (const l of partes) for (const e of l) e[1] /= Math.max(1, F[e[0]]);
  for (let a = 0; a < F.length; a++) F[a] = Math.min(1, F[a]);
  const [azul, verde, vermelho] = cores.map((c) => separar(c, partes, F, fora));
  const pb = banda(dia, 0);
  const em = (e, n) => pb.d[Math.floor((pb.y0 - n - dz) / pb.px) * pb.w + Math.floor((e + dx - pb.x0) / pb.px)] ?? 0;
  const rua = meio(ruas.map(([e, n]) => em(e, n)));
  pontos.forEach((l, i) => {
    let [s, n] = [0, 0];
    for (const so of [1, 0]) {
      if (n > 6) break;
      [s, n] = [0, 0];
      for (let k = 0; k < l.length; k += 3) if (l[k + 2] >= so) { s += em(l[k], l[k + 1]); n++; }
    }
    if (n) votos[i].push({ claro: (s / n / rua) * ASFALTO[3], va: Math.log(vermelho[i] / azul[i]), vv: Math.log((vermelho[i] * ASFALTO[2]) / (verde[i] * ASFALTO[1])) });
  });
}

const conta = {};
predios.forEach(({ p }, i) => {
  delete p.tl;
  const [v, area] = [votos[i], pontos[i].length / 3];
  if (v.length < 3 || area < 25) return void (conta.sem = (conta.sem ?? 0) + 1);
  const [va, vv, claro] = ['va', 'vv', 'claro'].map((k) => meio(v.map((q) => q[k])));
  const barro = va > 0.06 && vv > 0.03 && v.filter((q) => q.va > 0).length > 1;
  const letra = barro ? 'c' : area > 150 && va < -0.6 ? 'z' : 'n';
  p.tl = letra + Math.max(0, Math.min(9, Math.floor(claro / 0.06)));
  conta[letra] = (conta[letra] ?? 0) + 1;
});
// casas geminadas têm um telhado só
const daFileira = new Map();
for (const { p } of predios) if (Array.isArray(p.gm) && p.tl) { const k = p.gm.join(); if (daFileira.has(k)) p.tl = daFileira.get(k); else daFileira.set(k, p.tl); }
for (const { p } of predios) if (Array.isArray(p.gm) && !p.tl && daFileira.has(p.gm.join())) p.tl = daFileira.get(p.gm.join());
blocos.forEach((b, i) => writeFileSync(join(PASTA, nomes[i]), JSON.stringify(b)));
// o crédito vai junto com o dado
const indice = JSON.parse(readFileSync(join(PASTA, 'indice.json'), 'utf8'));
const CREDITO = 'Cor dos telhados: CBERS-4A, INPE (CC BY-SA 3.0)';
if (!indice.creditos.includes(CREDITO)) {
  indice.creditos.push(CREDITO);
  writeFileSync(join(PASTA, 'indice.json'), JSON.stringify(indice));
}
console.log('telhados vistos do satélite', JSON.stringify(conta));
