// Pregas da roupa: node ferramentas/corpo/roupas.mjs
// Cada peça é um tubo de tecido solto em volta do corpo (pano.mjs). Sai public/pessoas/pregas.bin: um relevo por peça, em décimos de milímetro.
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { cair, soPregas } from './pano.mjs';

const mix = (a, b, t) => a + (b - a) * t;
const degrau = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Morro de altura 1 em `c`, com largura `w`. */
const g = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
/** Distância em volta do tubo. */
const em = (u, c) => { const d = Math.abs(u - c) % 1; return Math.min(d, 1 - d); };
/** Passa pelos pares [v, valor]. */
const linha = (l) => (v) => { let i = 0; while (i < l.length - 2 && l[i + 1][0] < v) i++; return mix(l[i][1], l[i + 1][1], degrau(l[i][0], l[i + 1][0], v)); };

export const COLUNAS = 96;
export const FILEIRAS = 112;
const comum = { N: COLUNAS, M: FILEIRAS - 1, passos: 200, peso: 0.3, gruda: 0.06, dureza: [[2, 0.3], [3, 0.2], [5, 0.1]] };

/** u: 0 na frente, 0,25 do lado de fora (membros) ou à esquerda (tronco), 0,5 atrás. v: 0 em cima, 1 embaixo. */
export const PECAS = {
  // do ombro ao punho; o cotovelo fica no meio
  manga: { ...comum, longo: 0.545, semente: 3, raio: linha([[0, 0.07], [0.5, 0.058], [1, 0.05]]), fim: 0.036, corpo: linha([[0, 0.054], [0.5, 0.042], [1, 0.03]]),
    sobraV: (u, v) => 0.012 + 0.15 * g(v, 0.52, 0.09) * degrau(0.4, 0.1, em(u, 0)) + 0.05 * g(v, 0.62, 0.12) + 0.11 * g(v, 0.88, 0.08) + 0.05 * g(v, 0.08, 0.08) * degrau(0.35, 0.15, em(u, 0.75)), sobraU: (u, v) => 0.01 + 0.03 * g(v, 0.9, 0.08), torce: (u, v) => 0.05 * g(v, 0.35, 0.2) },
  // do pescoço ao quadril; o cinto passa em 0,8
  camisa: { ...comum, longo: 0.55, semente: 11, raio: linha([[0, 0.165], [0.55, 0.166], [0.78, 0.16], [1, 0.16]]), fim: 0.15, corpo: linha([[0, 0.158], [0.35, 0.155], [0.62, 0.142], [0.8, 0.148], [1, 0.15]]),
    sobraV: (u, v) => 0.006 + 0.13 * g(v, 0.7, 0.07) + 0.03 * g(v, 0.5, 0.12) * (degrau(0.12, 0.02, em(u, 0.25)) + degrau(0.12, 0.02, em(u, 0.75))), sobraU: (u, v) => 0.012 + 0.05 * g(em(u, 0.5), 0, 0.14) * g(v, 0.4, 0.3) + 0.03 * g(v, 0.75, 0.1),
    torce: (u, v) => 0.09 * g(v, 0.32, 0.18) * Math.sin(u * Math.PI * 4) },
  // solta embaixo
  camiseta: { ...comum, dureza: [[2, 0.35], [4, 0.3], [6, 0.12]], gruda: 0.03, longo: 0.55, semente: 21, raio: linha([[0, 0.165], [0.4, 0.17], [1, 0.172]]), fim: 0.17, corpo: linha([[0, 0.16], [0.35, 0.16], [0.62, 0.143], [0.85, 0.157], [1, 0.16]]),
    sobraV: (u, v) => 0.008 + 0.045 * g(v, 0.66, 0.14) * (0.4 + g(em(u, 0.25), 0, 0.1) + g(em(u, 0.75), 0, 0.1) + 0.8 * g(em(u, 0.5), 0, 0.12)), sobraU: (u, v) => 0.015 + 0.035 * v, torce: (u, v) => 0.12 * g(v, 0.35, 0.22) * Math.sin(u * Math.PI * 4) },
  // do cinto à barra, uma perna; a virilha fica em 0,17 e o joelho em 0,53
  calca: { ...comum, dureza: [[2, 0.35], [4, 0.25], [6, 0.12]], longo: 0.93, semente: 5, raio: linha([[0, 0.1], [0.2, 0.094], [0.53, 0.075], [1, 0.068]]), fim: 0.066, corpo: linha([[0, 0.094], [0.2, 0.084], [0.53, 0.056], [0.68, 0.056], [1, 0.04]]),
    sobraV: (u, v) => 0.004 + 0.07 * g(v, 0.56, 0.06) * degrau(0.32, 0.08, em(u, 0.5)) + 0.055 * g(v, 0.18, 0.05) * degrau(0.3, 0.1, em(u, 0.88)) + 0.05 * g(v, 0.2, 0.03) * degrau(0.2, 0.05, em(u, 0.5)) + 0.13 * g(v, 0.945, 0.035) * (0.5 + 0.5 * degrau(0.35, 0.05, em(u, 0))), sobraU: () => 0.006, torce: (u, v) => 0.03 * g(v, 0.4, 0.2) },
  jeans: { ...comum, dureza: [[2, 0.3], [3, 0.3], [5, 0.12]], longo: 0.93, semente: 8, raio: linha([[0, 0.1], [0.2, 0.092], [0.53, 0.07], [1, 0.064]]), fim: 0.06, corpo: linha([[0, 0.095], [0.2, 0.086], [0.53, 0.057], [0.68, 0.056], [1, 0.04]]),
    sobraV: (u, v) => 0.01 + 0.14 * g(v, 0.55, 0.07) * degrau(0.35, 0.05, em(u, 0.5)) + 0.04 * g(v, 0.5, 0.1) + 0.1 * g(v, 0.17, 0.05) * degrau(0.32, 0.1, em(u, 0.9)) + 0.2 * g(v, 0.93, 0.055), sobraU: () => 0.01, torce: (u, v) => 0.05 * g(v, 0.35, 0.2) },
  // justo: só rugas deitadas onde o corpo dobra
  colete: { ...comum, dureza: [[2, 0.5], [4, 0.4], [7, 0.2]], longo: 0.55, semente: 31, raio: linha([[0, 0.168], [0.6, 0.162], [1, 0.17]]), corpo: linha([[0, 0.165], [0.35, 0.162], [0.62, 0.156], [1, 0.166]]),
    sobraV: (u, v) => 0.002 + 0.035 * g(v, 0.62, 0.06) * (0.35 + g(em(u, 0.5), 0, 0.16) + 0.5 * g(em(u, 0.25), 0, 0.08) + 0.5 * g(em(u, 0.75), 0, 0.08)), sobraU: () => 0.002 },
  // roda de saia: sobra pano em volta e ele cai em gomos (feito na conta, sem soltar pano)
  saia: { feito: (u, v) => degrau(0.05, 0.95, v) * (0.0075 * Math.cos(2 * Math.PI * (9 * u + 0.22 * Math.sin(2 * Math.PI * (2 * u + 0.15 * v)))) + 0.003 * Math.cos(2 * Math.PI * (19 * u + 0.4 * Math.sin(2 * Math.PI * 3 * u) + 0.3))) },
};

if (process.argv[1].endsWith('roupas.mjs')) {
  const nomes = Object.keys(PECAS);
  const dados = new Int8Array(nomes.length * COLUNAS * FILEIRAS);
  nomes.forEach((nome, k) => {
    const o = PECAS[nome];
    const h = o.feito ? Float64Array.from({ length: COLUNAS * FILEIRAS }, (_, i) => o.feito((i % COLUNAS) / COLUNAS, Math.floor(i / COLUNAS) / (FILEIRAS - 1))) : soPregas(cair(o), o.N, o.M, 24, 24);
    // no tronco a barra é lisa: a borda do tubo não é prega de verdade
    if (/camis|colete/.test(nome)) for (let i = 0; i < h.length; i++) h[i] *= degrau(1, 0.88, Math.floor(i / COLUNAS) / (FILEIRAS - 1));
    dados.set(h.map((x) => Math.max(-127, Math.min(127, Math.round(x * 10000)))), k * COLUNAS * FILEIRAS);
  });
  const cabeca = Buffer.from(JSON.stringify({ pecas: nomes, colunas: COLUNAS, fileiras: FILEIRAS }));
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32LE(cabeca.length);
  // diferença para o vizinho de cima comprime melhor
  const dif = new Uint8Array(dados.length);
  for (let i = 0; i < dados.length; i++) dif[i] = dados[i] - (i % (COLUNAS * FILEIRAS) >= COLUNAS ? dados[i - COLUNAS] : 0);
  const bin = gzipSync(Buffer.concat([tamanho, cabeca, dif]), { level: 9 });
  mkdirSync(new URL('../../public/pessoas/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../../public/pessoas/pregas.bin', import.meta.url), bin);
  console.log(nomes.join(' '), Math.round(bin.length / 102.4) / 10, 'KB');
}
