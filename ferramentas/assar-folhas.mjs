// Monta public/texturas/folhas.webp: galhos, flores e capim compostos com folhas soltas CC0 já baixadas.
// Uso: node ferramentas/assar-folhas.mjs <pasta das fontes>
//   <fontes>/acg/<id>/<id>_1K-JPG_{Color,Opacity}.jpg
// Quatro colunas por três linhas de 512; a ordem das células está em src/cenario/plantas/folhagem.ts.
// Precisa de ImageMagick e cwebp na máquina. A lista e as licenças estão em public/texturas/CREDITOS.txt.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fontes = process.argv[2];
const L = 1024; // cada célula é pintada no dobro do tamanho e reduzida no fim
const ler = (arquivo, canais) => execFileSync('magick', [arquivo, '-resize', `${L}x${L}!`, '-depth', '8', `${canais}:-`], { maxBuffer: 1 << 28 });

let s = 7;
const r = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const entre = (a, b) => a + (b - a) * r();
const um = (v) => v[Math.floor(r() * v.length)];

/** Folhas de uma imagem: recorte (x0, x1, y0, y1), pé e ponta, em partes do lado. */
function conjunto(id, recortes) {
  const cor = ler(join(fontes, 'acg', id, `${id}_1K-JPG_Color.jpg`), 'rgb');
  const op = ler(join(fontes, 'acg', id, `${id}_1K-JPG_Opacity.jpg`), 'gray');
  return recortes.map(([x0, x1, y0, y1, bx, by, tx, ty]) => ({ cor, op, x0: x0 * L, x1: x1 * L, y0: y0 * L, y1: y1 * L, bx: bx * L, by: by * L, ex: (tx - bx) * L, ey: (ty - by) * L }));
}
const larga = conjunto('LeafSet022', [[0.4, 0.6, 0.03, 0.47, 0.485, 0.46, 0.5, 0.04], [0.74, 0.91, 0.04, 0.46, 0.82, 0.447, 0.8175, 0.055], [0.4, 0.6, 0.52, 0.97, 0.497, 0.957, 0.495, 0.54], [0.71, 0.91, 0.51, 0.96, 0.817, 0.945, 0.8, 0.525]]);
const miuda = conjunto('LeafSet024', [[0.03, 0.3, 0, 0.33, 0.175, 0.32, 0.167, 0.01], [0.37, 0.63, 0, 0.33, 0.5, 0.318, 0.5, 0.01], [0.7, 0.97, 0, 0.33, 0.83, 0.318, 0.83, 0.01], [0.03, 0.3, 0.335, 0.665, 0.163, 0.65, 0.163, 0.345], [0.37, 0.63, 0.335, 0.665, 0.4975, 0.655, 0.4975, 0.345]]);
const coracao = conjunto('LeafSet023', [[0.01, 0.48, 0.02, 0.3, 0.025, 0.18, 0.4675, 0.18], [0.515, 1, 0.01, 0.335, 0.525, 0.167, 0.9925, 0.1775], [0.02, 0.485, 0.35, 0.65, 0.0375, 0.5, 0.475, 0.495]]);
const hera = conjunto('LeafSet029', [[0.03, 0.31, 0.03, 0.3, 0.085, 0.1725, 0.2975, 0.16], [0.35, 0.66, 0.04, 0.315, 0.39, 0.17, 0.6475, 0.145], [0.06, 0.3, 0.36, 0.64, 0.075, 0.4975, 0.2925, 0.4675], [0.35, 0.66, 0.35, 0.655, 0.36, 0.4975, 0.6525, 0.4975], [0.69, 0.985, 0.34, 0.66, 0.71, 0.4975, 0.9775, 0.5]]);
const cipreste = conjunto('LeafSet019', [[0.07, 0.905, 0.31, 0.62, 0.8975, 0.355, 0.085, 0.4], [0.035, 0.94, 0.64, 0.98, 0.9275, 0.795, 0.05, 0.8], [0.28, 0.715, 0.06, 0.28, 0.7075, 0.1375, 0.29, 0.18]]);
const serrilha = conjunto('LeafSet001', [[0.05, 0.26, 0.03, 0.47, 0.155, 0.45, 0.15, 0.04], [0.68, 0.87, 0.08, 0.47, 0.82, 0.45, 0.77, 0.1], [0.4, 0.59, 0.55, 0.96, 0.48, 0.94, 0.49, 0.56]]);
const fita = conjunto('Foliage001', [[0.03, 0.105, 0.08, 0.91, 0.055, 0.905, 0.0875, 0.09], [0.14, 0.19, 0.05, 0.91, 0.165, 0.905, 0.1675, 0.06], [0.33, 0.385, 0.09, 0.91, 0.3575, 0.905, 0.35, 0.095], [0.72, 0.79, 0.1, 0.91, 0.74, 0.905, 0.775, 0.11]]);
const capim = conjunto('Foliage006', [[0.07, 0.12, 0.05, 0.96, 0.09, 0.955, 0.085, 0.055], [0.2, 0.25, 0.01, 0.44, 0.23, 0.43, 0.225, 0.02], [0.375, 0.42, 0.02, 0.45, 0.395, 0.445, 0.39, 0.03], [0.375, 0.425, 0.5, 0.98, 0.4, 0.97, 0.395, 0.51], [0.51, 0.565, 0.505, 0.97, 0.54, 0.965, 0.53, 0.515], [0.6, 0.97, 0.5, 0.96, 0.8475, 0.955, 0.84, 0.51]]);

/** Uma célula: cor multiplicada pela cobertura, em ponto flutuante. y cresce para baixo. */
const nova = () => new Float32Array(L * L * 4);
function sobre(tela, x, y, cor, a) {
  const i = (y * L + x) * 4;
  const resta = 1 - a;
  for (let k = 0; k < 3; k++) tela[i + k] = cor[k] * a + tela[i + k] * resta;
  tela[i + 3] = a + tela[i + 3] * resta;
}

/**
 * Cola uma folha: pé em (px, py), ponta para `ang` (0 para a direita, positivo sobe), comprimento em pontos.
 * `tom` multiplica a cor, `curva` arqueia a folha para baixo e a sombra dela escurece o que já está embaixo.
 */
function folha(tela, f, px, py, ang, comprimento, { tom = [1, 1, 1], largo = 1, curva = 0, sombra = 0.4, pintar } = {}) {
  const [cx, sy] = [Math.cos(ang), -Math.sin(ang)];
  const alcance = Math.ceil(comprimento * (1.15 + Math.abs(curva)));
  const lado = um([1, -1]);
  const amostra = (dx, dy) => {
    const u = (dx * cx + dy * sy) / comprimento;
    const v = ((-dx * sy + dy * cx) / comprimento - curva * u * u) * lado / largo;
    const x = f.bx + u * f.ex - v * f.ey, y = f.by + u * f.ey + v * f.ex;
    if (x < f.x0 || x > f.x1 - 1 || y < f.y0 || y > f.y1 - 1 || y > L - 2 || x > L - 2) return null;
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, q = y0 * L + x0;
    const bi = (b, c, k) => (b[q * c + k] * (1 - tx) + b[(q + 1) * c + k] * tx) * (1 - ty) + (b[(q + L) * c + k] * (1 - tx) + b[(q + L + 1) * c + k] * tx) * ty;
    const a = bi(f.op, 1, 0) / 255;
    return a < 0.02 ? null : { a, u, cor: [0, 1, 2].map((k) => bi(f.cor, 3, k) / 255) };
  };
  const caixa = (g) => [Math.max(0, Math.floor(px - alcance) + g), Math.min(L - 1, Math.ceil(px + alcance) + g), Math.max(0, Math.floor(py - alcance) + g), Math.min(L - 1, Math.ceil(py + alcance) + g)];
  if (sombra) {
    const [a, b, c, d] = caixa(0);
    for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) {
      const i = (y * L + x) * 4;
      if (!tela[i + 3]) continue;
      const p = amostra(x - px + 5, y - py - 9);
      if (p) for (let k = 0; k < 3; k++) tela[i + k] *= 1 - sombra * p.a;
    }
  }
  const [a, b, c, d] = caixa(0);
  for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) {
    const p = amostra(x - px, y - py);
    if (!p) continue;
    const base = pintar ? pintar(p.cor, p.u) : p.cor;
    sobre(tela, x, y, base.map((v, k) => v * tom[k]), p.a);
  }
}

function risco(tela, x0, y0, x1, y1, g0, g1, cor) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1, m = Math.max(g0, g1) + 1;
  for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - m)); y <= Math.min(L - 1, Math.max(y0, y1) + m); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - m)); x <= Math.min(L - 1, Math.max(x0, x1) + m); x++) {
      const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l2));
      const d = Math.hypot(x - x0 - dx * t, y - y0 - dy * t), g = g0 + (g1 - g0) * t;
      const a = Math.min(1, Math.max(0, g - d + 0.5));
      if (a) sobre(tela, x, y, cor.map((c) => c * (1.15 - 0.45 * (d / (g + 0.01)))), a);
    }
  }
}
const cinza = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
/** A folha escaneada, sozinha, é verde demais para uma rua: puxa para o oliva e tira um terço da cor, sem mexer em flor nem galho. */
const oliva = (c) => {
  const v = Math.min(1, Math.max(0, (c[1] - Math.max(c[0], c[2])) * 6)), l = cinza(c);
  return [c[0] + ((l + (c[0] - l) * 0.55) * 1.16 - c[0]) * v, c[1] + ((l + (c[1] - l) * 0.62) * 1.06 - c[1]) * v, c[2] + ((l + (c[2] - l) * 0.72) * 0.92 - c[2]) * v];
};
const tons = (lista, e = 0.12) => { const c = um(lista), f = entre(1 - e, 1 + e); return c.map((v) => v * f); };

/** Ramo que sai do pé da célula e abre: galhinhos com folhas nas pontas e nos lados, as de trás mais escuras. */
function ramo(folhas, { quantos, tamanho, cores, largo = 1, pende = 0.2, abre = 1.15, pintar }) {
  const tela = nova();
  const ripas = [];
  for (let i = 0; i < quantos; i++) {
    const a = Math.PI / 2 + ((i + 0.5) / quantos - 0.5) * 2 * abre + entre(-0.12, 0.12);
    const c = entre(0.55, 0.86) * L * (1 - 0.18 * Math.abs(a - Math.PI / 2));
    ripas.push({ a, c });
  }
  ripas.sort(() => r() - 0.5);
  ripas.forEach(({ a, c }, i) => {
    const fundo = 0.62 + 0.38 * ((i + 1) / ripas.length);
    let [x, y, ang] = [L / 2, L * 0.985, Math.PI / 2 + (a - Math.PI / 2) * 0.55];
    const passos = 9;
    const nos = [];
    for (let k = 0; k < passos; k++) {
      const [nx, ny] = [x + (Math.cos(ang) * c) / passos, y - (Math.sin(ang) * c) / passos];
      risco(tela, x, y, nx, ny, 7 * (1 - k / passos) + 2, 7 * (1 - (k + 1) / passos) + 2, [0.24 * fundo, 0.19 * fundo, 0.12 * fundo]);
      [x, y] = [nx, ny];
      ang += (a - Math.PI / 2) * 0.09 + entre(-0.1, 0.1);
      nos.push([x, y, ang, k / passos]);
    }
    for (const [nx, ny, na, t] of nos) {
      if (t < 0.12) continue;
      for (const lado of [1, -1]) {
        const g = na + lado * entre(0.5, 1.15) - pende * (Math.cos(na) > 0 ? 1 : -1) * 0.5;
        folha(tela, um(folhas), nx, ny, g, entre(0.75, 1.15) * tamanho * L * (0.8 + 0.3 * t), { tom: tons(cores).map((v) => v * fundo), largo: largo * entre(0.8, 1.1), curva: entre(-0.1, 0.25), pintar });
      }
    }
    const [nx, ny, na] = nos.at(-1);
    folha(tela, um(folhas), nx, ny, na, tamanho * L, { tom: tons(cores).map((v) => v * fundo), largo, pintar });
  });
  return tela;
}

/** Cacho de flores: `petalas` pétalas em volta do miolo, muitas por cima de um pouco de folha. */
function florido({ flores, tamanho, petalas, cor, miolo, verdes }) {
  const tela = nova();
  for (let i = 0; i < 9; i++) {
    const a = Math.PI / 2 + entre(-1.2, 1.2), c = entre(0.4, 0.8) * L;
    risco(tela, L / 2, L * 0.985, L / 2 + Math.cos(a) * c, L * 0.985 - Math.sin(a) * c, 6, 2, [0.25, 0.19, 0.13]);
    if (verdes) for (let k = 0; k < 4; k++) folha(tela, um(miuda), L / 2 + Math.cos(a) * c * entre(0.4, 1), L * 0.985 - Math.sin(a) * c * entre(0.4, 1), a + entre(-1, 1), entre(0.1, 0.15) * L, { tom: tons([[0.75, 0.85, 0.6]]) });
  }
  const pintar = (c) => { const l = 0.45 + cinza(c) * 1.05; return [l, l, l]; };
  for (let i = 0; i < flores; i++) {
    const d = Math.sqrt(r()) * 0.41 * L, g = r() * 6.283;
    const [x, y] = [L / 2 + Math.cos(g) * d * 1.05, L * 0.47 + Math.sin(g) * d];
    const escuro = 0.6 + 0.4 * (i / flores), e = entre(0.75, 1.15) * tamanho * L, gira = r() * 6.283, tom = tons([cor], 0.1).map((v) => v * escuro);
    for (let k = 0; k < petalas; k++) folha(tela, um(coracao), x, y, gira + (k / petalas) * 6.283 + entre(-0.15, 0.15), e, { tom, largo: entre(1, 1.3), pintar, sombra: k ? 0.12 : 0.35 });
    if (miolo) risco(tela, x, y, x + 1, y + 1, e * 0.16, e * 0.16, miolo);
  }
  return tela;
}

const verdeEscuro = [[0.55, 0.62, 0.5], [0.5, 0.6, 0.42], [0.62, 0.68, 0.52]];
const verdeVivo = [[0.95, 1.02, 0.72], [0.82, 0.95, 0.66], [1.08, 1.08, 0.72], [0.72, 0.86, 0.6]];

const CELULAS = [
  // 0 ligustro e canela: folha larga, escura e lustrosa
  () => ramo(larga, { quantos: 7, tamanho: 0.17, cores: verdeEscuro, largo: 0.95 }),
  // 1 sibipiruna, extremosa e o resto: folha miúda e clara
  () => ramo(miuda, { quantos: 9, tamanho: 0.098, cores: verdeVivo, abre: 1.25 }),
  // 2 araucária: tufo de grimpa, em estrela
  () => {
    const tela = nova();
    for (let i = 0; i < 26; i++) {
      const a = Math.PI / 2 + (i % 2 ? 1 : -1) * Math.sqrt(r()) * 1.75, f = 0.55 + 0.45 * (i / 26);
      folha(tela, um(cipreste), L / 2 + entre(-0.05, 0.05) * L, L * 0.72 + entre(-0.08, 0.08) * L, a, entre(0.42, 0.66) * L * (1 - 0.12 * Math.abs(a - Math.PI / 2)), { tom: tons([[0.62, 0.78, 0.6], [0.7, 0.86, 0.6]]).map((v) => v * f), largo: 0.85, sombra: 0.3 });
    }
    return tela;
  },
  // 3 folha de jerivá: nervura arqueada com folíolos dos dois lados
  () => {
    const tela = nova(), nos = [];
    let [x, y, a] = [L * 0.5, L * 0.99, Math.PI / 2];
    for (let k = 0; k < 46; k++) { nos.push([x, y, a, k / 46]); x += Math.cos(a) * L * 0.0205; y -= Math.sin(a) * L * 0.0205; }
    for (const [nx, ny, na, t] of nos) {
      if (t < 0.08) continue;
      const c = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.36 + 0.08;
      for (const lado of [1, -1]) folha(tela, um(fita), nx, ny, na + lado * entre(0.75, 1.15) * (1 - t * 0.45), c * L * entre(0.85, 1.1), { tom: tons([[0.72, 0.86, 0.6], [0.6, 0.76, 0.52]]), largo: 1.35, curva: -lado * entre(0.02, 0.28), sombra: 0.25 });
    }
    for (let k = 1; k < nos.length; k++) risco(tela, nos[k - 1][0], nos[k - 1][1], nos[k][0], nos[k][1], 7 * (1 - k / 50), 7 * (1 - k / 50), [0.42, 0.45, 0.22]);
    return tela;
  },
  // 4 ipê-amarelo e 5 primavera
  () => florido({ flores: 118, tamanho: 0.056, petalas: 5, cor: [1.0, 0.72, 0.05], miolo: [0.62, 0.32, 0.03] }),
  () => florido({ flores: 66, tamanho: 0.07, petalas: 3, cor: [0.86, 0.12, 0.42], miolo: [0.95, 0.9, 0.75], verdes: true }),
  // 6 capim da guia
  () => {
    const tela = nova();
    for (let i = 0; i < 74; i++) {
      const f = 0.6 + 0.4 * (i / 74), x = L / 2 + entre(-0.32, 0.32) * L, a = Math.PI / 2 - ((x - L / 2) / L) * 1.5 + entre(-0.35, 0.35);
      folha(tela, um(capim), x, L * 0.99, a, entre(0.25, 0.9) * L * (1 - Math.abs(x / L - 0.5)), { tom: tons([[0.78, 0.84, 0.6], [1, 0.95, 0.6], [0.62, 0.74, 0.5]]).map((v) => v * f), largo: entre(1, 1.7), curva: entre(-0.35, 0.35), sombra: 0.2 });
    }
    return tela;
  },
  // 7 trepadeira e cerca-viva: folha fechada cobrindo a célula quase toda
  () => {
    const tela = nova();
    for (let i = 0; i < 210; i++) {
      const d = Math.sqrt(r()) * 0.46 * L, g = r() * 6.283, f = 0.45 + 0.55 * (i / 210);
      folha(tela, um(hera), L / 2 + Math.cos(g) * d, L * 0.5 + Math.sin(g) * d, -Math.PI / 2 + entre(-1.1, 1.1), entre(0.09, 0.15) * L, { tom: tons([[0.7, 0.78, 0.55], [0.86, 0.92, 0.6], [0.58, 0.68, 0.5]]).map((v) => v * f), sombra: 0.35 });
    }
    return tela;
  },
  // 8 caídas no chão: flor de ipê na metade de cima, folha seca na de baixo
  () => {
    const tela = nova();
    const pintar = (c) => { const l = 0.45 + cinza(c) * 1.05; return [l, l, l]; };
    for (let i = 0; i < 46; i++) {
      const [x, y, e, gira, tom] = [entre(0.05, 0.95) * L, entre(0.06, 0.44) * L, entre(0.02, 0.034) * L, r() * 6.283, tons([[1.0, 0.76, 0.08], [0.86, 0.6, 0.06]])];
      for (let k = 0; k < 5; k++) if (r() < 0.8) folha(tela, um(coracao), x, y, gira + (k / 5) * 6.283, e, { tom, largo: 1.2, pintar, sombra: 0.1 });
    }
    for (let i = 0; i < 46; i++) {
      folha(tela, um([...serrilha, ...larga]), entre(0.06, 0.94) * L, entre(0.56, 0.94) * L, r() * 6.283, entre(0.06, 0.1) * L, { tom: tons([[1.25, 0.72, 0.42], [1.5, 1.0, 0.45], [0.85, 0.5, 0.35], [1, 0.95, 0.6]]), sombra: 0.5 });
    }
    return tela;
  },
  // 9 folha de bananeira: lâmina larga, rasgada de vento
  () => {
    const tela = nova();
    for (let k = 0; k < 74; k++) {
      const t = k / 74, y = L * (0.93 - 0.86 * t), c = Math.pow(Math.sin(Math.min(1, t * 0.93 + 0.07) * Math.PI), 0.55) * 0.3;
      if (r() < 0.1) continue;
      for (const lado of [1, -1]) folha(tela, um(fita), L / 2, y, Math.PI / 2 + lado * (1.25 - t * 0.35), c * L * entre(0.9, 1.05), { tom: tons([[0.95, 1.12, 0.62], [0.88, 1.05, 0.6]], 0.06), largo: 2.3, curva: lado * 0.12, sombra: 0.1 });
    }
    risco(tela, L / 2, L * 0.995, L / 2, L * 0.07, 11, 3, [0.62, 0.68, 0.34]);
    return tela;
  },
  // 10 canteiro florido
  () => {
    const tela = nova();
    for (let i = 0; i < 120; i++) {
      const x = L / 2 + entre(-0.42, 0.42) * L, y = L * entre(0.35, 0.98), f = 0.5 + 0.5 * (i / 120);
      folha(tela, um(miuda), x, y, Math.PI / 2 + entre(-1.4, 1.4), entre(0.1, 0.17) * L, { tom: tons([[0.72, 0.86, 0.55], [0.85, 0.98, 0.62]]).map((v) => v * f) });
    }
    const pintar = (c) => { const l = 0.45 + cinza(c) * 1.05; return [l, l, l]; };
    for (let i = 0; i < 26; i++) {
      const [x, y] = [L / 2 + entre(-0.4, 0.4) * L, L * entre(0.1, 0.72)], tom = tons([[0.95, 0.2, 0.3], [0.96, 0.92, 0.9], [0.92, 0.45, 0.68], [0.95, 0.2, 0.3]]), e = entre(0.045, 0.065) * L;
      risco(tela, x, y, x + entre(-20, 20), L * 0.97, 3, 4, [0.22, 0.32, 0.12]);
      for (let k = 0; k < 5; k++) folha(tela, um(coracao), x, y, (k / 5) * 6.283 + i, e, { tom, largo: 1.25, pintar, sombra: 0.1 });
      risco(tela, x, y, x + 1, y, e * 0.2, e * 0.2, [0.9, 0.7, 0.15]);
    }
    return tela;
  },
  // 11 samambaia e folhagem de vaso
  () => {
    const tela = nova();
    for (let i = 0; i < 17; i++) {
      const a = Math.PI / 2 + entre(-1.5, 1.5), f = 0.6 + 0.4 * (i / 17);
      folha(tela, um(cipreste), L / 2 + entre(-0.05, 0.05) * L, L * 0.86, a, entre(0.5, 0.78) * L, { tom: tons([[1.25, 1.35, 0.8], [1.05, 1.2, 0.72]]).map((v) => v * f), largo: 0.8, curva: (a > Math.PI / 2 ? -1 : 1) * entre(0.1, 0.45), sombra: 0.3 });
    }
    return tela;
  },
];

const M = L / 2, [colunas, linhas] = [4, 3];
const atlas = Buffer.alloc(M * colunas * M * linhas * 4);
CELULAS.forEach((fazer, n) => {
  const t = fazer();
  const media = [0, 0, 0];
  let peso = 0;
  for (let i = 0; i < t.length; i += 4) { for (let k = 0; k < 3; k++) media[k] += t[i + k]; peso += t[i + 3]; }
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    let [a, c] = [0, [0, 0, 0]];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((y * 2 + dy) * L + x * 2 + dx) * 4; a += t[i + 3] / 4; for (let k = 0; k < 3; k++) c[k] += t[i + k] / 4; }
    // uma beirada vazia em volta: as versões reduzidas não puxam a célula vizinha
    if (x < 3 || y < 3 || x > M - 4 || y > M - 4) a = 0;
    const i = ((Math.floor(n / colunas) * M + y) * M * colunas + (n % colunas) * M + x) * 4;
    // onde não há folha fica a cor média: a beira do recorte não puxa para o preto
    const f = Math.min(1, a * 4);
    oliva(c.map((v, k) => (a > 0.01 ? v / a : 0) * f + (media[k] / peso) * (1 - f))).forEach((v, k) => { atlas[i + k] = Math.max(0, Math.min(255, v * 255)); });
    atlas[i + 3] = a * 255;
  }
  console.log('célula', n, `cheia ${((peso / (L * L)) * 100).toFixed(0)}%`);
});
const tmp = join(tmpdir(), `folhas-${process.pid}.png`);
execFileSync('magick', ['-size', `${M * colunas}x${M * linhas}`, '-depth', '8', 'rgba:-', `png32:${tmp}`], { input: atlas });
execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '78', '-exact', '-alpha_q', '70', tmp, '-o', fileURLToPath(new URL('../public/texturas/folhas.webp', import.meta.url))]);
if (process.env.IMONT_VER) execFileSync('magick', [tmp, '-background', '#8fa3b8', '-flatten', process.env.IMONT_VER]);
rmSync(tmp);
