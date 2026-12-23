/**
 * Desenha, sem navegador, a vista de cima de todas as rotatórias da cidade como o jogo as gera (as mesmas malhas),
 * numa folha só: ferramentas/saida/rotatorias.png. Serve para conferir uma a uma.
 * Uso: node ferramentas/cidade/folha-rotatorias.mjs [--so=3,7] [--lado=90] [--ponto=x,z]
 *   --so     só estas, pelo número da folha        --lado  metros de cada quadro
 *   --ponto  em vez das rotatórias, um quadro em volta deste lugar (para conferir trevo, avenida ou rodovia)
 *   --invasoes  lista os cruzamentos em que guia, calçada ou canteiro de esquina entra na faixa de uma rua que chega
 *   --furos  em vez de desenhar, conta na cidade inteira os pontos em que não há malha nenhuma vista de cima (buraco no
 *            chão), bloco a bloco, a 4 pontos por metro; --furos=centro olha só os 49 blocos do meio
 * Cores: asfalto cinza, guia clara, calçada bege, grama verde, tinta branca e amarela, prédio (colisão) marrom.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '../..');
const saida = join(raiz, 'ferramentas/saida');
mkdirSync(saida, { recursive: true });
const op = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
let LADO = Number(op.lado ?? 90);
let PX = Number(op.px ?? 6);
let N = LADO * PX;

const vite = await createServer({ root: raiz, configFile: false, logLevel: 'error', appType: 'custom', cacheDir: join(saida, '.vite-folha'), server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
const { gerarBloco } = await vite.ssrLoadModule('/src/real/gerar.ts');
const { lerBloco } = await vite.ssrLoadModule('/src/real/formato.ts');
const { Relevo } = await vite.ssrLoadModule('/src/real/relevo.ts');
const { lerRuas } = await vite.ssrLoadModule('/src/real/ruas.ts');

// IMONT_CIDADE aponta para outra pasta de blocos (uma gravação de conferência, fora do repositório)
const pasta = process.env.IMONT_CIDADE ? `${process.env.IMONT_CIDADE.replace(/\/$/, '')}/` : join(raiz, 'public/cidade/');
const indice = JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8'));
const bin = readFileSync(`${pasta}relevo.bin`);
const relevo = new Relevo(indice.relevo, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const ruas = lerRuas(JSON.parse(readFileSync(`${pasta}ruas.json`, 'utf8')));
const gravados = new Set(indice.blocos);
const lidos = new Map();
const bloco = (i, j) => {
  const k = `${i}_${j}`;
  if (!gravados.has(k)) return null;
  if (!lidos.has(k)) lidos.set(k, lerBloco(JSON.parse(readFileSync(`${pasta}b_${k}.json`, 'utf8')), indice.lado));
  return lidos.get(k);
};

// cada rotatória é um grupo de pistas de rotatória ligadas pelos nós
const grupos = [];
{
  const visto = new Set();
  for (const v of ruas.vias) {
    if (!v.rotatoria || visto.has(v.trecho)) continue;
    const grupo = [];
    const fila = [v];
    visto.add(v.trecho);
    while (fila.length) {
      const q = fila.pop();
      grupo.push(q);
      for (const no of [q.a, q.b]) for (const t of ruas.nos[no].vias) if (ruas.vias[t].rotatoria && !visto.has(t)) fila.push(ruas.vias[t]) && visto.add(t);
    }
    const pts = grupo.flatMap((q) => q.pontos);
    const [x, z] = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
    const nomes = new Set(grupo.flatMap((q) => [q.a, q.b]).flatMap((no) => ruas.nos[no].vias.map((t) => ruas.vias[t].nome)).filter(Boolean));
    grupos.push({ x, z, raio: Math.max(...pts.map((p) => Math.hypot(p[0] - x, p[1] - z))), pistas: grupo.length, bracos: new Set(grupo.flatMap((q) => [q.a, q.b]).flatMap((no) => ruas.nos[no].vias.filter((t) => !ruas.vias[t].rotatoria))).size, nomes: [...nomes] });
  }
  // as pequenas são um nó só, redondo, com a ilha no meio
  for (const no of ruas.nos) if (no.tipo === 2) grupos.push({ x: no.x, z: no.z, raio: no.raio, pistas: 0, bracos: no.vias.length, nomes: [...new Set(no.vias.map((t) => ruas.vias[t].nome).filter(Boolean))] });
  grupos.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
}
let quadros = grupos.map((g, k) => ({ ...g, numero: k + 1 }));
if (op.so) quadros = quadros.filter((g) => op.so.split(',').map(Number).includes(g.numero));
if (op.ponto) quadros = [{ numero: 0, x: Number(op.ponto.split(',')[0]), z: Number(op.ponto.split(',')[1]), raio: 0, pistas: 0, bracos: 0, nomes: [] }];

const COR = {
  asfalto: [86, 88, 92], paralelepipedo: [120, 112, 104], bloquete: [140, 120, 110], terra: [150, 118, 84], sarjeta: [112, 112, 112], guia: [214, 214, 206],
  calcada: [186, 176, 160], canteiro: [96, 150, 78], grama: [108, 142, 84], sobMarco: [150, 150, 140],
  tintaBranca: [250, 250, 250], tintaAmarela: [246, 200, 40], remendo: [66, 66, 70], tampa: [50, 50, 54], colisao: [128, 96, 80], poste: [20, 20, 20], tronco: [90, 60, 40], copa: null, saia: [150, 148, 140], placa: [40, 110, 50], parede: [128, 96, 80], telhado: [150, 90, 70], laje: [170, 170, 170],
};
const DIGITOS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

/** Um quadro: os blocos que o cobrem, gerados como no jogo, vistos de cima (vence o triângulo mais alto). */
function desenhar(q, liso = false) {
  const cor = new Uint8Array(N * N * 3).fill(40);
  const alto = new Float32Array(N * N).fill(-1e9);
  const [x0, z0] = [q.x - LADO / 2, q.z - LADO / 2];
  const L = indice.lado;
  for (let j = Math.floor(z0 / L); j <= Math.floor((z0 + LADO - 0.01) / L); j++) {
    for (let i = Math.floor(x0 / L); i <= Math.floor((x0 + LADO - 0.01) / L); i++) {
      const vizinhos = [];
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (bloco(a, b)) vizinhos.push(bloco(a, b));
      const g = gerarBloco(i, j, L, vizinhos, relevo.altura, Object.values(indice.lotes ?? {}));
      for (const m of g.malhas) {
        const c = COR[m.nome];
        if (!c) continue;
        const p = m.posicoes;
        for (let t = 0; t < m.indices.length; t += 3) {
          const v = [0, 1, 2].map((n) => {
            const k = m.indices[t + n] * 3;
            return [(p[k] + g.x0 - x0) * PX, (p[k + 2] + g.z0 - z0) * PX, p[k + 1]];
          });
          const [ax, az, ay] = v[0], [bx, bz, by] = v[1], [cx, cz, cy] = v[2];
          const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
          if (Math.abs(area) < 1e-9) continue;
          const [u0, u1] = [Math.max(0, Math.floor(Math.min(ax, bx, cx))), Math.min(N - 1, Math.ceil(Math.max(ax, bx, cx)))];
          const [w0, w1] = [Math.max(0, Math.floor(Math.min(az, bz, cz))), Math.min(N - 1, Math.ceil(Math.max(az, bz, cz)))];
          for (let w = w0; w <= w1; w++) {
            for (let u = u0; u <= u1; u++) {
              const [px, pz] = [u + 0.5, w + 0.5];
              const l1 = ((bx - px) * (cz - pz) - (cx - px) * (bz - pz)) / area;
              const l2 = ((cx - px) * (az - pz) - (ax - px) * (cz - pz)) / area;
              const l3 = 1 - l1 - l2;
              if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
              const y = l1 * ay + l2 * by + l3 * cy + (m.nome.startsWith('tinta') ? 0.05 : 0);
              const k = w * N + u;
              if (y <= alto[k]) continue;
              alto[k] = y;
              cor.set(c, k * 3);
            }
          }
        }
      }
    }
  }
  if (liso) return cor;
  // o número no canto e uma régua de 10 m
  const ponto = (u, w, c) => u >= 0 && w >= 0 && u < N && w < N && cor.set(c, (w * N + u) * 3);
  [...String(q.numero)].forEach((d, n) => {
    for (let k = 0; k < 15; k++) if (DIGITOS[Number(d)][k] === '1') for (let a = 0; a < 25; a++) ponto(8 + n * 20 + (k % 3) * 5 + (a % 5), 8 + Math.floor(k / 3) * 5 + Math.floor(a / 5), [255, 255, 0]);
  });
  for (let u = 0; u < 10 * PX; u++) for (let w = 0; w < 3; w++) ponto(8 + u, N - 10 + w, [255, 255, 0]);
  return cor;
}

if (op.invasoes) {
  // varre todos os cruzamentos atrás de guia, calçada ou canteiro de esquina dentro da faixa de uma rua que chega
  const { invasao } = await vite.ssrLoadModule('/src/real/cruzamentos.ts');
  const achados = [];
  let vistos = 0;
  for (const k of indice.blocos) {
    const b = bloco(...k.split('_').map(Number));
    for (const c of b.cruzamentos) {
      vistos++;
      const q = invasao(c);
      if (q.metros > 0.15) achados.push({ ...q, ruas: [...new Set(c.bracos.map((r) => r.nome).filter(Boolean))].join(' x '), tipo: c.tipo });
    }
    if (lidos.size > 120) lidos.clear();
  }
  achados.sort((a, b) => b.metros - a.metros);
  console.log(`invasões: ${achados.length} de ${vistos} cruzamentos têm esquina entrando mais de 15 cm na faixa`);
  // no caminho de casa ao trabalho (da casa do personagem ao restaurante, pelo grafo): a menos de 25 m dele
  if (indice.lotes?.casa && indice.lotes?.restaurante) {
    const { lerGrafo, caminho } = await import('../roteiros-cidade.mjs');
    const { linha } = caminho(lerGrafo(), [indice.lotes.casa.x, indice.lotes.casa.z], [indice.lotes.restaurante.x, indice.lotes.restaurante.z]);
    const noCaminho = achados.filter((q) => linha.some(([x, z]) => Math.hypot(x - q.x, z - q.z) < 25));
    console.log(`no caminho de casa ao trabalho: ${noCaminho.length}`);
    for (const q of noCaminho) console.log(`  CAMINHO ${q.metros.toFixed(2)} m em (${q.x.toFixed(0)}, ${q.z.toFixed(0)}) ${q.tipo === 2 ? 'rotatória ' : ''}${q.ruas || 'sem nome'}`);
  }
  for (const q of achados.slice(0, op.todos ? achados.length : 40)) console.log(`  ${q.metros.toFixed(2)} m em (${q.x.toFixed(0)}, ${q.z.toFixed(0)}) ${q.tipo === 2 ? 'rotatória ' : ''}${q.ruas || 'sem nome'}`);
  await vite.close();
  process.exit(0);
}

if (op.furos) {
  // cada bloco é gerado uma vez e os triângulos dele marcam o que cobrem, nele e nos vizinhos (a rua que começa num
  // bloco e acaba no outro é desenhada por um só); ponto de bloco gravado sem triângulo nenhum por cima é buraco
  [LADO, PX] = [indice.lado, 4];
  N = LADO * PX;
  const centro = ([i, j]) => op.furos !== 'centro' || (Math.abs(i + 0.5) < 3.6 && Math.abs(j + 0.5) < 3.6);
  const lista = indice.blocos.map((k) => k.split('_').map(Number)).filter(centro).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const contar = new Set(lista.map(([i, j]) => `${i}_${j}`));
  const cobertura = new Map();
  const tela = (k) => cobertura.get(k) ?? cobertura.set(k, new Uint8Array(N * N)).get(k);
  let total = 0;
  const piores = [];
  const fechar = (i, j) => {
    const k = `${i}_${j}`;
    const c = cobertura.get(k);
    if (!c) return;
    cobertura.delete(k);
    let furos = 0;
    let onde = null;
    for (let q = 0; q < N * N; q++) {
      if (c[q]) continue;
      furos++;
      onde ??= [i * LADO + (q % N) / PX, j * LADO + Math.floor(q / N) / PX];
    }
    if (furos) piores.push({ bloco: k, m2: furos / (PX * PX), onde });
    total += furos / (PX * PX);
  };
  let feitos = 0;
  for (const [i, j] of lista) {
    const vizinhos = [];
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (bloco(a, b)) vizinhos.push(bloco(a, b));
    const g = gerarBloco(i, j, LADO, vizinhos, relevo.altura, Object.values(indice.lotes ?? {}));
    tela(`${i}_${j}`);
    for (const m of g.malhas) {
      if (!COR[m.nome]) continue;
      const p = m.posicoes;
      for (let t = 0; t < m.indices.length; t += 3) {
        const [ka, kb, kc] = [m.indices[t] * 3, m.indices[t + 1] * 3, m.indices[t + 2] * 3];
        // em pontos da cidade inteira
        const [ax, az, bx, bz, cx, cz] = [(p[ka] + g.x0) * PX, (p[ka + 2] + g.z0) * PX, (p[kb] + g.x0) * PX, (p[kb + 2] + g.z0) * PX, (p[kc] + g.x0) * PX, (p[kc + 2] + g.z0) * PX];
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-9) continue;
        const [u0, u1, w0, w1] = [Math.floor(Math.min(ax, bx, cx)), Math.ceil(Math.max(ax, bx, cx)), Math.floor(Math.min(az, bz, cz)), Math.ceil(Math.max(az, bz, cz))];
        for (let bj = Math.floor(w0 / N); bj <= Math.floor(w1 / N); bj++) {
          for (let bi = Math.floor(u0 / N); bi <= Math.floor(u1 / N); bi++) {
            const k = `${bi}_${bj}`;
            if (!contar.has(k) || (bj < j - 1 || (bj === j - 1 && bi < i - 1))) continue;
            const c = tela(k);
            for (let w = Math.max(w0, bj * N); w <= Math.min(w1, bj * N + N - 1); w++) {
              for (let u = Math.max(u0, bi * N); u <= Math.min(u1, bi * N + N - 1); u++) {
                const [px, pz] = [u + 0.5, w + 0.5];
                const l1 = ((bx - px) * (cz - pz) - (cx - px) * (bz - pz)) / area;
                const l2 = ((cx - px) * (az - pz) - (ax - px) * (cz - pz)) / area;
                if (l1 < -1e-3 || l2 < -1e-3 || 1 - l1 - l2 < -1e-3) continue;
                c[(w - bj * N) * N + (u - bi * N)] = 1;
              }
            }
          }
        }
      }
    }
    // quem ficou para trás (uma linha e uma coluna antes) já recebeu todos os vizinhos
    for (const k of [...cobertura.keys()]) {
      const [a, b] = k.split('_').map(Number);
      if (b < j - 1 || (b === j - 1 && a < i - 1)) fechar(a, b);
    }
    if (lidos.size > 120) lidos.clear();
    if (++feitos % 200 === 0) console.log(`${feitos} de ${lista.length} blocos, ${total.toFixed(1)} m² de buraco até aqui`);
  }
  for (const k of [...cobertura.keys()]) fechar(...k.split('_').map(Number));
  piores.sort((a, b) => b.m2 - a.m2);
  console.log(`furos: ${total.toFixed(2)} m² em ${piores.length} de ${lista.length} blocos`);
  for (const q of piores.slice(0, 25)) console.log(`  bloco ${q.bloco}: ${q.m2.toFixed(2)} m², o primeiro em (${q.onde[0].toFixed(1)}, ${q.onde[1].toFixed(1)})`);
  await vite.close();
  process.exit(0);
}

const colunas = Math.min(quadros.length, 5);
const linhas = Math.ceil(quadros.length / colunas);
const [W, H] = [colunas * N, linhas * N];
const folha = new Uint8Array(W * H * 3);
quadros.forEach((q, n) => {
  const cor = desenhar(q);
  const [ox, oz] = [(n % colunas) * N, Math.floor(n / colunas) * N];
  for (let w = 0; w < N; w++) folha.set(cor.subarray(w * N * 3, (w + 1) * N * 3), ((oz + w) * W + ox) * 3);
  console.log(`${q.numero}: (${q.x.toFixed(0)}, ${q.z.toFixed(0)}) ${q.pistas ? `anel, raio do eixo ${q.raio.toFixed(1)} m` : `praça redonda, raio de fora ${q.raio.toFixed(1)} m`}, ${q.bracos} ruas chegam; ${q.nomes.join(', ') || 'sem nome'}`);
});

/** PNG sem biblioteca: cabeçalho, uma tira de pontos comprimida e fim. */
function png(largura, altura, rgb) {
  const tabela = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = tabela[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const pedaco = (tipo, dados) => {
    const corpo = Buffer.concat([Buffer.from(tipo), dados]);
    const b = Buffer.alloc(dados.length + 12);
    b.writeUInt32BE(dados.length, 0);
    corpo.copy(b, 4);
    b.writeUInt32BE(crc(corpo), dados.length + 8);
    return b;
  };
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(largura, 0);
  cab.writeUInt32BE(altura, 4);
  cab.set([8, 2, 0, 0, 0], 8);
  const linhasPng = Buffer.alloc((largura * 3 + 1) * altura);
  for (let w = 0; w < altura; w++) Buffer.from(rgb.buffer, w * largura * 3, largura * 3).copy(linhasPng, w * (largura * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pedaco('IHDR', cab), pedaco('IDAT', deflateSync(linhasPng)), pedaco('IEND', Buffer.alloc(0))]);
}
const arquivo = join(saida, op.ponto ? 'ponto.png' : op.so ? 'rotatorias-so.png' : 'rotatorias.png');
writeFileSync(arquivo, png(W, H, folha));
console.log(`${quadros.length} quadros de ${LADO} m em ${arquivo}`);
await vite.close();
