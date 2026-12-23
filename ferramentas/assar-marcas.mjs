/*
 * Desenha public/texturas/marcas.webp, o que o tempo faz no chão e na parede, por conta própria (nenhuma imagem de fora):
 *   vermelho: trinca em malha fina, o "couro de jacaré" do asfalto cansado
 *   verde: trinca comprida, que corre metros; as linhas vêm com um halo, para o material escolher entre o risco e a trinca tapada com piche
 *   azul: pingo e poça de óleo
 * Tudo emenda nas beiradas. Precisa de cwebp.
 *
 *   node ferramentas/assar-marcas.mjs [pasta de saída]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const N = 1024;
const saida = process.argv[2] ?? new URL('../public/texturas/', import.meta.url).pathname;

const acaso = (...ns) => {
  let h = 0x9e3779b9;
  for (const n of ns) h = Math.imul(h ^ (n | 0), 0x85ebca6b) ^ (h >>> 13);
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const mod = (a, n) => ((a % n) + n) % n;
const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Nuvem de 0 a 1 com `n` nós por lado, que emenda. */
const nuvem = (u, v, n, k) => {
  const [x, y] = [u * n, v * n];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [f, g] = [suave(0, 1, x - i), suave(0, 1, y - j)];
  const no = (a, b) => acaso(mod(i + a, n), mod(j + b, n), k);
  return (no(0, 0) * (1 - f) + no(1, 0) * f) * (1 - g) + (no(0, 1) * (1 - f) + no(1, 1) * f) * g;
};
const torto = (u, v, k, ns) => ns.reduce((s, [n, a], q) => s + a * (nuvem(u, v, n, k + q) - 0.5), 0);

/** Distância até a beira mais perto entre células de uma grade sorteada, em partes da imagem. `some` é a parte das beiras que não rachou. */
function beira(u, v, n, k, some) {
  const [x, y] = [u * n, v * n];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [qi, qj, qx, qy, menor] = [0, 0, 0, 0, 9];
  const no = (a, b) => [a + 0.5 + (acaso(mod(a, n), mod(b, n), k) - 0.5) * 0.86, b + 0.5 + (acaso(mod(a, n), mod(b, n), k + 1) - 0.5) * 0.86];
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const [px, py] = no(a, b);
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < menor) [menor, qi, qj, qx, qy] = [d, a, b, px, py];
  }
  let perto = 9;
  for (let b = qj - 2; b <= qj + 2; b++) for (let a = qi - 2; a <= qi + 2; a++) {
    if (a === qi && b === qj) continue;
    if (some > 0) {
      // a beira é das duas células: o sorteio não depende de que lado se está
      const [p, q] = [mod(a, n) * n + mod(b, n), mod(qi, n) * n + mod(qj, n)];
      if (acaso(Math.min(p, q), Math.max(p, q), k + 7) < some) continue;
    }
    const [px, py] = no(a, b);
    const l = Math.hypot(px - qx, py - qy) || 1;
    perto = Math.min(perto, ((px + qx) / 2 - x) * ((px - qx) / l) + ((py + qy) / 2 - y) * ((py - qy) / l));
  }
  return perto / n;
}

const dados = Buffer.alloc(N * N * 3);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const [u, v] = [(x + 0.5) / N, (y + 0.5) / N];
  const px = 1 / N;
  // malha: placas de um palmo com placas menores dentro de parte delas
  const [a, b] = [u + torto(u, v, 11, [[24, 0.012], [90, 0.005], [240, 0.002]]), v + torto(u, v, 21, [[24, 0.012], [90, 0.005], [240, 0.002]])];
  const grande = 1 - suave(0.5 * px, 2.4 * px, beira(a, b, 26, 31, 0.12));
  const miuda = (1 - suave(0.2 * px, 1.7 * px, beira(a, b, 58, 41, 0.25))) * suave(0.5, 0.66, nuvem(u, v, 9, 51));
  // comprida: poucas linhas que atravessam a imagem, tremidas
  const [c, d] = [u + torto(u, v, 61, [[6, 0.07], [22, 0.026], [70, 0.009], [230, 0.003]]), v + torto(u, v, 71, [[6, 0.07], [22, 0.026], [70, 0.009], [230, 0.003]])];
  const longe = beira(c, d, 4, 81, 0.5);
  const galho = beira(c + 0.31, d + 0.17, 9, 91, 0.86);
  const halo = Math.max(Math.exp(-longe / (6.5 * px)), 0.8 * Math.exp(-galho / (4 * px)));
  // óleo: poça de beira torta com pingos em volta
  let oleo = 0;
  for (const [n, raio, k, cheias] of [[5, 0.05, 101, 0.42], [17, 0.012, 111, 0.4], [44, 0.0042, 121, 0.35]]) {
    const [i, j] = [Math.floor(u * n), Math.floor(v * n)];
    for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
      const [s, t] = [mod(p, n), mod(q, n)];
      if (acaso(s, t, k) > cheias) continue;
      const [ox, oy] = [(p + 0.2 + 0.6 * acaso(s, t, k + 1)) / n, (q + 0.2 + 0.6 * acaso(s, t, k + 2)) / n];
      const r = raio * (0.45 + 0.75 * acaso(s, t, k + 3));
      const borda = Math.hypot(u - ox, v - oy) / r + torto(u, v, k + 4, [[30, 0.9], [110, 0.5]]);
      oleo = Math.max(oleo, (1 - suave(0.35, 1.05, borda)) * (0.55 + 0.45 * acaso(s, t, k + 5)));
    }
  }
  dados.set([Math.max(grande, miuda * 0.75) * 255, halo * 255, oleo * 255].map((q) => Math.min(255, Math.max(0, Math.round(q)))), (y * N + x) * 3);
}
const pasta = mkdtempSync(join(tmpdir(), 'marcas-'));
try {
  writeFileSync(join(pasta, 'm.ppm'), Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), dados]));
  execFileSync('cwebp', ['-quiet', '-q', '62', '-m', '6', '-sharp_yuv', join(pasta, 'm.ppm'), '-o', join(saida, 'marcas.webp')]);
} finally {
  rmSync(pasta, { recursive: true, force: true });
}
