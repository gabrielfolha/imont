// Prepara public/texturas a partir de mapas CC0 de 1K já baixados e de padrões gerados aqui mesmo.
// Uso: node ferramentas/assar-texturas.mjs <pasta das fontes> [camada...]
//   <fontes>/ph/<id>/{Diffuse,nor_gl,Rough,AO}.jpg e <fontes>/acg/<id>/<id>_1K-JPG_{Color,Opacity,...}.jpg
//   Cada camada vira duas imagens: c-nome (cor com a oclusão junto, 1024) e n-nome (normal em R e G, aspereza em B, 512).
// Precisa de ImageMagick e cwebp na máquina. A lista e as licenças estão em public/texturas/CREDITOS.txt.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [fontes, ...so] = process.argv.slice(2);
const saida = fileURLToPath(new URL('../public/texturas/', import.meta.url));
mkdirSync(saida, { recursive: true });
const LADO = 1024;

const ler = (arquivo, lado = LADO, alto = lado) => execFileSync('magick', [arquivo, '-resize', `${lado}x${alto}!`, '-depth', '8', 'rgb:-'], { maxBuffer: 1 << 28 });
function gravar(nome, dados, l, a, canais, qualidade) {
  const tmp = join(tmpdir(), `assar-${process.pid}.png`);
  execFileSync('magick', ['-size', `${l}x${a}`, '-depth', '8', `${canais === 4 ? 'rgba' : 'rgb'}:-`, `png${canais === 4 ? 32 : 24}:${tmp}`], { input: dados });
  execFileSync('cwebp', ['-quiet', '-m', '6', '-q', String(qualidade), '-sharp_yuv', ...(canais === 4 ? ['-exact', '-alpha_q', '90'] : []), tmp, '-o', join(saida, `${nome}.webp`)]);
  rmSync(tmp);
}

// ---------- ruído e sorteio, iguais aos do jogo ----------
const mistura = (a, b, t) => a + (b - a) * t;
const degrau = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function sorteio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function ruido(n, semente) {
  const r = sorteio(semente);
  const g = new Float32Array(n * n).map(() => r());
  const c = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = (u - Math.floor(u)) * n, y = (v - Math.floor(v)) * n;
    const x0 = Math.floor(x) % n, y0 = Math.floor(y) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
    const tx = c(x - Math.floor(x)), ty = c(y - Math.floor(y));
    return mistura(mistura(g[y0 * n + x0], g[y0 * n + x1], tx), mistura(g[y1 * n + x0], g[y1 * n + x1], tx), ty);
  };
}
function nuvem(n, oitavas, semente) {
  const camadas = Array.from({ length: oitavas }, (_, i) => ruido(n << i, semente + i * 101));
  return (u, v) => { let s = 0, p = 0, f = 1; for (const c of camadas) { s += c(u, v) * f; p += f; f *= 0.5; } return s / p; };
}
/** Pontos sorteados numa grade: distância ao mais perto e ao segundo. */
function celulas(n, semente, tremor) {
  const r = sorteio(semente);
  const px = new Float32Array(n * n).map(() => 0.5 + (r() - 0.5) * tremor);
  const py = new Float32Array(n * n).map(() => 0.5 + (r() - 0.5) * tremor);
  const tom = new Float32Array(n * n).map(() => r());
  return (u, v) => {
    const x = u * n, y = v * n, cx = Math.floor(x), cy = Math.floor(y);
    let d1 = 9, d2 = 9, dono = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((cy + j + n) % n) * n + ((cx + i + n) % n);
      const d = Math.hypot(cx + i + px[k] - x, cy + j + py[k] - y);
      if (d < d1) { d2 = d1; d1 = d; dono = k; } else if (d < d2) d2 = d;
    }
    return { d1, d2, tom: tom[dono], cu: ((dono % n) + px[dono]) / n, cv: (Math.floor(dono / n) + py[dono]) / n };
  };
}

/** Pinta ponto a ponto: cor 0..1, altura e aspereza. `relevo` é a altura máxima dividida pelo lado. v = 0 embaixo. */
function pintar(relevo, amostra) {
  const cor = Buffer.alloc(LADO * LADO * 3), alt = new Float32Array(LADO * LADO), asp = new Float32Array(LADO * LADO);
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const i = y * LADO + x;
    const a = amostra((x + 0.5) / LADO, 1 - (y + 0.5) / LADO);
    alt[i] = a.altura; asp[i] = a.aspereza;
    for (let k = 0; k < 3; k++) cor[i * 3 + k] = Math.max(0, Math.min(255, a.cor[k] * 255));
  }
  const m = LADO / 2, nr = Buffer.alloc(m * m * 3), e = relevo * LADO * 0.25;
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    const h = (dx, dy) => alt[((y * 2 + dy + LADO) % LADO) * LADO + ((x * 2 + dx + LADO) % LADO)];
    const nx = (h(-2, 0) - h(2, 0)) * e, ny = (h(0, 2) - h(0, -2)) * e, n = Math.hypot(nx, ny, 1), i = (y * m + x) * 3;
    nr[i] = (nx / n) * 127 + 128; nr[i + 1] = (ny / n) * 127 + 128; nr[i + 2] = Math.min(255, asp[y * 2 * LADO + x * 2] * 255);
  }
  return { cor, nr };
}

/** Tira da foto a mancha maior que um palmo, que é o que denuncia o ladrilho quando se vê vinte deles juntos: cada ponto é dividido pela média do pedaço dele. */
function nivelar(cor, quanto, n = 14) {
  const soma = new Float64Array(n * n * 3), quantos = new Float64Array(n * n), geral = [0, 0, 0];
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const c = Math.floor((y * n) / LADO) * n + Math.floor((x * n) / LADO), i = (y * LADO + x) * 3;
    quantos[c]++;
    for (let k = 0; k < 3; k++) { soma[c * 3 + k] += cor[i + k]; geral[k] += cor[i + k] / (LADO * LADO); }
  }
  const saida = Buffer.alloc(cor.length);
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const [u, v] = [(x / LADO) * n - 0.5 + n, (y / LADO) * n - 0.5 + n], [a, b] = [Math.floor(u), Math.floor(v)], i = (y * LADO + x) * 3;
    const em = (p, q, k) => { const c = (q % n) * n + (p % n); return soma[c * 3 + k] / quantos[c]; };
    for (let k = 0; k < 3; k++) {
      const ali = mistura(mistura(em(a, b, k), em(a + 1, b, k), u - a), mistura(em(a, b + 1, k), em(a + 1, b + 1, k), u - a), v - b);
      saida[i + k] = Math.min(255, cor[i + k] * mistura(1, geral[k] / ali, quanto));
    }
  }
  return saida;
}

/** Junta os mapas de uma textura baixada. `claro` leva a média a esse tom e `cinza` tira a cor, para a tinta vir do jogo. */
function juntar(pasta, { claro, cinza = 0, ao = 0.7, contraste = 1, tinta = [1, 1, 1], forca = 1, nivela = 0 } = {}) {
  const nomes = readdirSync(pasta);
  const achar = (re) => join(pasta, nomes.find((n) => re.test(n)));
  const foto = Buffer.from(ler(achar(/Diffuse|_Color/)));
  const cor = nivela ? nivelar(foto, nivela) : foto;
  const oc = nomes.some((n) => /^AO|Occlusion/.test(n)) ? ler(achar(/^AO|Occlusion/)) : null;
  let soma = 0;
  for (let i = 0; i < cor.length; i++) soma += cor[i];
  const media = soma / cor.length;
  const alvo = claro === undefined ? media : claro * 255;
  for (let i = 0; i < cor.length; i += 3) {
    const l = cor[i] * 0.3 + cor[i + 1] * 0.59 + cor[i + 2] * 0.11;
    const sombra = oc ? mistura(1, oc[i] / 255, ao) : 1;
    for (let k = 0; k < 3; k++) {
      const c = mistura(cor[i + k], l, cinza);
      cor[i + k] = Math.max(0, Math.min(255, ((c - media) * contraste + media) * (alvo / media) * sombra * tinta[k]));
    }
  }
  const m = LADO / 2, nor = ler(achar(/nor_gl|NormalGL/), m), asp = ler(achar(/Rough/), m), nr = Buffer.alloc(m * m * 3);
  for (let i = 0; i < nr.length; i += 3) {
    nr[i] = 128 + (nor[i] - 128) * forca; nr[i + 1] = 128 + (nor[i + 1] - 128) * forca; nr[i + 2] = asp[i];
  }
  return { cor, nr };
}
const ph = (id, o) => () => juntar(join(fontes, 'ph', id), o);
const acg = (id, o) => () => juntar(join(fontes, 'acg', id), o);

// ---------- padrões daqui ----------
/** Tijolo de seis furos deitado, com as estrias e a massa espremida na junta. Ladrilho de 1,2 m. */
function tijolo() {
  const mancha = nuvem(5, 5, 11), fino = ruido(256, 12), massa = nuvem(24, 3, 13), r = sorteio(14);
  const tons = Array.from({ length: 64 }, () => [r(), r()]);
  return pintar(0.012, (u, v) => {
    const fiada = Math.floor(v * 6), desvio = (fiada % 2) * 0.125 + (tons[fiada + 40][0] - 0.5) * 0.02;
    const x = ((u + desvio) % 1) * 4, col = Math.floor(x);
    const [tom, quente] = tons[(fiada * 4 + col) % 40];
    const du = Math.min(x % 1, 1 - (x % 1)) * 0.3, dv = Math.min((v * 6) % 1, 1 - ((v * 6) % 1)) * 0.2;
    const m = massa(u, v), borda = Math.min(du, dv) - (0.006 + (m - 0.5) * 0.02);
    const t = degrau(0, 0.004, borda), estria = 0.5 + 0.5 * Math.cos(((v * 6) % 1) * Math.PI * 2 * 7);
    const s = 0.78 + tom * 0.24 + (mancha(u, v) - 0.5) * 0.35 + (fino(u, v) - 0.5) * 0.08 - (1 - estria) * 0.1;
    const barro = [0.72 * s, (0.4 + quente * 0.07) * s, (0.27 + quente * 0.06) * s], c = 0.56 + (m - 0.5) * 0.3 + (fino(u, v) - 0.5) * 0.08;
    return { cor: barro.map((b, k) => mistura(c * [1.02, 0.98, 0.92][k], b, t)), altura: mistura(0.75 + m * 0.5, 0.8 + estria * 0.16, t), aspereza: 0.93 };
  });
}
/** Mosaico de pedrinha preta e branca com losangos, comum nas calçadas do Paraná. Ladrilho de 2,4 m. */
function petitPave() {
  const pedras = celulas(56, 41, 0.62), sujeira = nuvem(3, 4, 43), fino = ruido(256, 44);
  return pintar(0.004, (u, v) => {
    const p = pedras(u, v), a = Math.abs(((p.cu * 2) % 1) - 0.5) * 2, b = Math.abs(((p.cv * 2) % 1) - 0.5) * 2;
    const losango = a + b, preta = (losango < 0.78 && losango > 0.42) || losango < 0.16 || (losango > 1.55 && losango < 1.85);
    const borda = degrau(0.02, 0.17, p.d2 - p.d1), s = sujeira(u, v);
    const tom = preta ? 0.2 + p.tom * 0.08 : 0.64 + p.tom * 0.13, t = mistura(0.33, tom, borda) * (0.9 + (s - 0.5) * 0.5) + (fino(u, v) - 0.5) * 0.05;
    return { cor: preta ? [t, t, t * 1.03] : [t * 1.02, t * 0.985, t * 0.92], altura: borda * (0.75 + p.tom * 0.25), aspereza: mistura(0.95, preta ? 0.6 : 0.7, borda) };
  });
}
/** Calçamento de pedra irregular de basalto com terra na junta. Ladrilho de 3 m. */
function pedraIrregular() {
  const pedras = celulas(13, 61, 0.95), torto = nuvem(8, 3, 62), sujeira = nuvem(4, 5, 63), fino = nuvem(64, 3, 64), mato = nuvem(9, 4, 65);
  return pintar(0.02, (u, v) => {
    const t1 = (torto(u, v) - 0.5) * 0.02, t2 = (torto(u + 0.37, v + 0.71) - 0.5) * 0.02, p = pedras((u + t1 + 1) % 1, (v + t2 + 1) % 1);
    const borda = degrau(0.05, 0.2, p.d2 - p.d1), f = fino(u, v) - 0.5, s = sujeira(u, v) - 0.5, verde = degrau(0.56, 0.7, mato(u, v)) * (1 - borda);
    const tom = 0.36 + p.tom * 0.14 + f * 0.2 + s * 0.14, junta = [0.36 + f * 0.2, 0.25 + f * 0.16, 0.18 + f * 0.12];
    const pedra = [tom * (1 + p.tom * 0.05), tom * 0.98, tom * 0.95];
    return { cor: pedra.map((c, k) => mistura(mistura(junta[k], [0.27, 0.34, 0.15][k] + f * 0.15, verde), c, borda)), altura: borda * (0.65 + p.tom * 0.35) + f * 0.12, aspereza: mistura(0.97, 0.74, borda) };
  });
}
/** Pastilha de 2,5 cm; a cor vem do jogo. Ladrilho de 0,6 m. */
function pastilha() {
  const r = sorteio(67), tons = Array.from({ length: 576 }, () => r()), suja = nuvem(4, 4, 68);
  return pintar(0.004, (u, v) => {
    const fu = (u * 24) % 1, fv = (v * 24) % 1, t = degrau(0.05, 0.11, Math.min(fu, 1 - fu, fv, 1 - fv)), s = (suja(u, v) - 0.5) * 0.12;
    const c = mistura(0.66, 0.78 + tons[Math.floor(v * 24) * 24 + Math.floor(u * 24)] * 0.18, t) + s;
    return { cor: [c, c, c], altura: t, aspereza: mistura(0.9, 0.3, t) };
  });
}
/** Ladrilho hidráulico de 20 cm com nove quadradinhos saltados, o de calçada de comércio; a cor vem do jogo. Ladrilho de 1,6 m. */
function ladrilho() {
  const r = sorteio(91), tons = Array.from({ length: 64 }, () => r()), suja = nuvem(6, 5, 92), fino = ruido(256, 93), poro = nuvem(48, 3, 94);
  const beira = (x) => Math.min(x, 1 - x);
  return pintar(0.004, (u, v) => {
    const [x, y] = [u * 8, v * 8], tom = tons[Math.floor(y) * 8 + Math.floor(x)];
    // a massa entre as peças e o sulco entre os quadradinhos
    const massa = degrau(0.012, 0.03, Math.min(beira(x % 1), beira(y % 1)));
    const quadro = degrau(0.035, 0.1, Math.min(beira(((x % 1) * 3) % 1), beira(((y % 1) * 3) % 1)));
    const s = (suja(u, v) - 0.5) * 0.12 + (fino(u, v) - 0.5) * 0.06 + (poro(u, v) - 0.5) * 0.1;
    const c = mistura(0.44, mistura(0.5, 0.66 + tom * 0.07, quadro), massa) + s;
    return { cor: [c, c, c], altura: massa * (0.55 + quadro * 0.45), aspereza: mistura(0.95, 0.8, massa * quadro) };
  });
}
function liso() {
  const f = nuvem(32, 4, 71), g = nuvem(4, 4, 72);
  return pintar(0.0004, (u, v) => { const t = 0.94 + (f(u, v) - 0.5) * 0.08 + (g(u, v) - 0.5) * 0.08; return { cor: [t, t, t], altura: f(u, v), aspereza: 0.86 + (g(u, v) - 0.5) * 0.24 }; });
}

const CAMADAS = {
  liso,
  reboco: ph('plastered_wall', { claro: 0.88, cinza: 1, contraste: 1.5, forca: 1.4 }),
  mofo: ph('worn_mossy_plasterwall', { contraste: 0.95 }),
  tijolo,
  tijolinho: ph('large_red_bricks', { claro: 0.42 }),
  concreto: ph('white_plaster_02', { claro: 0.74, cinza: 0.5, contraste: 1.3 }),
  madeira: ph('distressed_painted_planks', { claro: 0.82, cinza: 0.55, contraste: 1.15 }),
  telha: ph('ceramic_roof_01', { claro: 0.5, contraste: 1.05, tinta: [1.12, 0.94, 0.86], forca: 1.2 }),
  fibrocimento: ph('asbestos_sheet_02', { claro: 0.5, cinza: 0.4, forca: 1.2 }),
  enrolar: ph('painted_metal_shutter', { claro: 0.82, cinza: 0.9, contraste: 1.1 }),
  asfalto: ph('asphalt_04', { claro: 0.42, cinza: 0.5, contraste: 1.15 }),
  asfaltoVelho: acg('Asphalt026A', { claro: 0.36, contraste: 1.25 }),
  cimentado: ph('garage_floor', { claro: 0.52, cinza: 0.35 }),
  cimentadoVelho: ph('cracked_concrete_02', { claro: 0.47, cinza: 0.35 }),
  lajota: ph('hexagonal_concrete_paving', { claro: 0.52, cinza: 0.35 }),
  bloquete: ph('patterned_concrete_pavers', { claro: 0.5, cinza: 0.3 }),
  petitPave,
  paralelepipedo: ph('cobblestone_floor_08', { claro: 0.44, cinza: 0.3 }),
  pedraIrregular,
  // folha de gramado de beira de rua, com verde e palha misturados; por igual, para as manchas virem do material
  grama: acg('Grass004', { nivela: 0.9, claro: 0.45, contraste: 1.1, tinta: [1, 0.93, 0.9] }),
  terra: ph('red_laterite_soil_stones', { claro: 0.39, cinza: 0.32, tinta: [1.02, 1, 0.92] }),
  pedra: ph('stone_wall_05', { claro: 0.4, cinza: 0.2 }),
  casca: ph('bark_brown_02', { claro: 0.42, cinza: 0.35 }),
  pastilha,
  ladrilho,
};

for (const [nome, fazer] of Object.entries(CAMADAS)) {
  if (so.length && !so.includes(nome)) continue;
  const { cor, nr } = fazer();
  // a folha do gramado é toda miúda: na qualidade das outras pesaria o dobro
  gravar(`c-${nome}`, cor, LADO, LADO, 3, nome === 'grama' ? 58 : 80);
  gravar(`n-${nome}`, nr, LADO / 2, LADO / 2, 3, 92);
  console.log(nome);
}

if (!so.length || so.includes('manchas')) {
  // R: escorrido de cima para baixo; G: umidade que sobe do chão; B: nuvem larga; todas repetem na horizontal
  const op = (id) => ler(join(fontes, 'acg', id, `${id}_1K-JPG_Opacity.jpg`), 1024, 512);
  const [desce, sobe] = [op('Leaking004'), op('Leaking009')], n = nuvem(4, 6, 81), d = Buffer.alloc(1024 * 512 * 3);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 1024; x++) {
    const i = (y * 1024 + x) * 3;
    d[i] = desce[i]; d[i + 1] = sobe[i]; d[i + 2] = Math.max(0, Math.min(255, (n(x / 1024, y / 512) - 0.5) * 420 + 128));
  }
  gravar('manchas', d, 1024, 512, 3, 80);
  console.log('manchas');
}
