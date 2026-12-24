/*
 * Resumo da cidade inteira para ver de longe, tirado dos blocos já gravados. Rode de novo sempre que eles mudarem:
 *   node ferramentas/cidade/horizonte.mjs [onde guardar uma cópia em PNG]
 * Quem lê é src/real/paisagem.ts. Sai em dois arquivos de public/cidade:
 *   horizonte.bin  uint32 com a quantidade de prédios; 8 bytes por prédio, na ordem dos blocos: x e z (int16, em quintos de metro), frente e
 *                  fundura (uint8, em meios metros), rumo (uint8, meia volta em 256), andares mais o jeito (uint8: 0 casa, 64 prédio,
 *                  128 laje ou galpão; fora do prédio os andares vão até 7 e os três bits do meio dizem o telhado visto do satélite,
 *                  como em src/real/telhado-de-longe.ts); e um mapa de bits da área do relevo, um por quadrado de 20 m, ligado onde há rua ou prédio.
 *   chao.webp      a mesma área vista de cima, 10 m por ponto: mata, pasto, lavoura, telhados e ruas. Precisa do cwebp na máquina.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { COR_DA_COBERTURA, cobertura, onda, sorte } from '../../src/real/cobertura.ts';
import { codigoDoTelhado, corDoAlto, telhadoCru } from '../../src/real/telhado-de-longe.ts';

const PASTA = join(import.meta.dirname, '../../public/cidade');
const { lado, relevo } = JSON.parse(readFileSync(join(PASTA, 'indice.json'), 'utf8'));
const CASAS = new Set(['casa', 'sobrado', 'edicula']);
const PREDIOS = new Set(['predio', 'hotel', 'escritorio', 'saude']);
const { x0, z0 } = relevo;
const [LARGO, FUNDO] = [(relevo.nx - 1) * relevo.passo, (relevo.nz - 1) * relevo.passo];

const PONTO = 10;
const [W, H] = [LARGO / PONTO, FUNDO / PONTO];
/** Soma das cores do que foi construído em cada ponto, e quanto do ponto isso cobre. */
const soma = new Float32Array(W * H * 3);
const cobre = new Float32Array(W * H);
const QUADRO = 20;
const [OW, OH] = [Math.ceil(LARGO / QUADRO), Math.ceil(FUNDO / QUADRO)];
const ocupado = Buffer.alloc(Math.ceil((OW * OH) / 8));
const casasPerto = new Uint8Array(OW * OH);

function pintar(x, z, cor, area) {
  const [a, b] = [Math.floor((x - x0) / PONTO), Math.floor((z - z0) / PONTO)];
  if (a < 0 || b < 0 || a >= W || b >= H) return;
  const k = b * W + a;
  for (let q = 0; q < 3; q++) soma[k * 3 + q] += cor[q] * area;
  cobre[k] += area;
}
function ocupar(x, z) {
  const [a, b] = [Math.floor((x - x0) / QUADRO), Math.floor((z - z0) / QUADRO)];
  if (a < 0 || b < 0 || a >= OW || b >= OH) return -1;
  const k = b * OW + a;
  ocupado[k >> 3] |= 1 << (k & 7);
  return k;
}

const TELHAS = [[158, 92, 62], [140, 78, 56], [170, 108, 76], [120, 84, 68], [128, 134, 138], [176, 178, 176], [150, 96, 70]];
const LAJES = [[172, 170, 164], [150, 150, 146], [188, 190, 190]];
const ASFALTO = [128, 126, 122];
const PASSO = 2.5;

const todos = [];
const nomes = readdirSync(PASTA).filter((n) => n.startsWith('b_')).sort();
for (const nome of nomes) {
  const b = JSON.parse(readFileSync(join(PASTA, nome), 'utf8'));
  const [ox, oz] = [b.i * lado, b.j * lado];
  for (const { e, g, c } of b.vias) {
    const fora = (g + Math.max(...c)) / 100;
    for (let k = 4; k < e.length; k += 4) {
      const [ax, az, bx, bz] = [e[k - 4] / 100 + ox, e[k - 3] / 100 + oz, e[k] / 100 + ox, e[k + 1] / 100 + oz];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const [n, m] = [Math.max(1, Math.round(l / PASSO)), Math.max(1, Math.round((2 * fora) / PASSO))];
      for (let q = 0; q < n; q++) for (let w = 0; w < m; w++) {
        const [f, d] = [((q + 0.5) / n) * l, ((w + 0.5) / m - 0.5) * 2 * fora];
        const [x, z] = [ax + ((bx - ax) * f - (bz - az) * d) / l, az + ((bz - az) * f + (bx - ax) * d) / l];
        pintar(x, z, ASFALTO, (l / n) * ((2 * fora) / m));
        ocupar(x, z);
      }
    }
  }
  for (const { p, f, u, a, s, tl } of b.predios) {
    if (u === 'terreno') continue;
    const c = Array.from({ length: p.length / 2 }, (_, k) => [ox + p[k * 2] / 100, oz + p[k * 2 + 1] / 100]);
    const [q0, q1] = [c[f], c[(f + 1) % c.length]];
    const l = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1;
    const [ux, uz] = [(q1[0] - q0[0]) / l, (q1[1] - q0[1]) / l];
    const [us, vs] = [c.map(([x, z]) => x * ux + z * uz), c.map(([x, z]) => z * ux - x * uz)];
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    if ((u1 - u0) * (v1 - v0) < 28) continue;
    const jeito = CASAS.has(u) ? 0 : (PREDIOS.has(u) && a >= 3) || a > 7 ? 64 : 128;
    const visto = tl && telhadoCru(tl);
    const cor = visto ? corDoAlto(visto) : jeito === 0 ? TELHAS[s % TELHAS.length] : LAJES[s % LAJES.length];
    const [n, m] = [Math.max(1, Math.round((u1 - u0) / PASSO)), Math.max(1, Math.round((v1 - v0) / PASSO))];
    for (let q = 0; q < n; q++) for (let w = 0; w < m; w++) {
      const [pu, pv] = [u0 + ((q + 0.5) / n) * (u1 - u0), v0 + ((w + 0.5) / m) * (v1 - v0)];
      pintar(pu * ux - pv * uz, pu * uz + pv * ux, cor, ((u1 - u0) * (v1 - v0)) / (n * m));
      const k = ocupar(pu * ux - pv * uz, pu * uz + pv * ux);
      if (k >= 0) for (const d of [0, 1, -1, OW, -OW, OW + 1, OW - 1, 1 - OW, -1 - OW]) if (k + d >= 0 && k + d < casasPerto.length) casasPerto[k + d] = 1;
    }
    // o lado comprido fica sendo a frente: a cumeeira corre por ele
    const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
    let [largo, fundo, rumo] = [u1 - u0, v1 - v0, Math.atan2(uz, ux)];
    if (fundo > largo) [largo, fundo, rumo] = [fundo, largo, rumo + Math.PI / 2];
    rumo = ((rumo % Math.PI) + Math.PI) % Math.PI;
    todos.push([Math.round((mu * ux - mv * uz) * 5), Math.round((mu * uz + mv * ux) * 5), Math.min(255, Math.round(largo * 2)), Math.min(255, Math.round(fundo * 2)), Math.round((rumo / Math.PI) * 256) % 256, Math.min(jeito === 64 ? 63 : 7, a) + (jeito === 64 ? 0 : codigoDoTelhado(visto) << 3) + jeito]);
  }
}

const saida = Buffer.alloc(4 + todos.length * 8 + ocupado.length);
saida.writeUInt32LE(todos.length, 0);
todos.forEach(([x, z, w, d, r, k], i) => {
  saida.writeInt16LE(x, 4 + i * 8);
  saida.writeInt16LE(z, 6 + i * 8);
  saida.set([w, d, r, k], 8 + i * 8);
});
ocupado.copy(saida, 4 + todos.length * 8);
writeFileSync(join(PASTA, 'horizonte.bin'), saida);

// ---- o chão visto de cima
const bruto = readFileSync(join(PASTA, 'relevo.bin'));
const cm = new Int16Array(bruto.buffer.slice(bruto.byteOffset, bruto.byteOffset + bruto.byteLength));
const altura = (a, b) => cm[Math.min(relevo.nz - 1, Math.max(0, b)) * relevo.nx + Math.min(relevo.nx - 1, Math.max(0, a))] / 100;
const linhas = Buffer.alloc(H * (W * 3 + 1));
for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
  const k = b * W + a;
  const cor = [0, 0, 0];
  // quatro amostras por ponto: a divisa dos talhões não fica em escada
  for (const [da, db] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
    const [x, z] = [x0 + (a + da) * PONTO, z0 + (b + db) * PONTO];
    const [i, j] = [Math.round((x - x0) / relevo.passo), Math.round((z - z0) / relevo.passo)];
    const inclina = Math.hypot(altura(i + 1, j) - altura(i - 1, j), altura(i, j + 1) - altura(i, j - 1)) / (2 * relevo.passo);
    COR_DA_COBERTURA[cobertura(x, z, inclina)].forEach((v, q) => (cor[q] += v / 4));
  }
  const naCidade = casasPerto[Math.floor(b / 2) * OW + Math.floor(a / 2)];
  if (naCidade) {
    // quintal, árvore de quintal ou terra
    const s = sorte(a, b, 3);
    const quintal = s < 0.3 ? [62, 82, 44] : s < 0.42 ? [150, 92, 62] : [122, 126, 84];
    quintal.forEach((v, q) => (cor[q] = v));
  }
  const t = Math.min(1, cobre[k] / (PONTO * PONTO));
  const manchado = 0.94 + 0.12 * onda(a / 9, b / 9);
  for (let q = 0; q < 3; q++) linhas[b * (W * 3 + 1) + 1 + a * 3 + q] = Math.max(0, Math.min(255, Math.round((cor[q] * (1 - t) + (cobre[k] ? (soma[k * 3 + q] / cobre[k]) * t : 0)) * manchado)));
}
// filtro 1 do PNG: cada ponto guarda a diferença para o da esquerda
for (let b = 0; b < H; b++) {
  const l = linhas.subarray(b * (W * 3 + 1), (b + 1) * (W * 3 + 1));
  l[0] = 1;
  for (let q = W * 3; q > 3; q--) l[q] = (l[q] - l[q - 3]) & 255;
}
const pedaco = (nome, dados) => {
  const corpo = Buffer.concat([Buffer.from(nome, 'latin1'), dados]);
  const [n, c] = [Buffer.alloc(4), Buffer.alloc(4)];
  n.writeUInt32BE(dados.length);
  c.writeUInt32BE(crc32(corpo));
  return Buffer.concat([n, corpo, c]);
};
const cabeca = Buffer.alloc(13);
cabeca.writeUInt32BE(W, 0);
cabeca.writeUInt32BE(H, 4);
cabeca.set([8, 2, 0, 0, 0], 8);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pedaco('IHDR', cabeca), pedaco('IDAT', deflateSync(linhas, { level: 9 })), pedaco('IEND', Buffer.alloc(0))]);
const rascunho = mkdtempSync(join(tmpdir(), 'chao-'));
writeFileSync(join(rascunho, 'chao.png'), png);
execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '72', '-sharp_yuv', join(rascunho, 'chao.png'), '-o', join(PASTA, 'chao.webp')]);
if (process.argv[2]) writeFileSync(process.argv[2], png);
rmSync(rascunho, { recursive: true });
console.log(`${todos.length} prédios em ${nomes.length} blocos; horizonte.bin ${(saida.length / 1024).toFixed(0)} KB, chao.webp ${W}x${H} ${(statSync(join(PASTA, 'chao.webp')).size / 1024).toFixed(0)} KB`);
