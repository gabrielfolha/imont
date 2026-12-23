// Prepara o corpo das pessoas do jogo: node ferramentas/corpo/preparar.mjs <pasta com o corpo base>
// Corpo base: MakeHuman (malha, variações, esqueleto e pesos), CC0 1.0. Os créditos estão em public/pessoas/CREDITOS.txt.
// Sai public/pessoas/corpo.bin (metade da malha, três níveis, 16 campos de forma) e src/pessoas/corpo/juntas.ts.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { PONTOS_DA_PELE as N, formas, lerCorpo, moldar } from './ler.mjs';
import { luzDoCeu } from './luz.mjs';
import { OSSOS, juntasDe, pesosDoJogo, soltarDedos } from './ossos.mjs';
import { reduzir } from './reduzir.mjs';

const pasta = process.argv[2];
if (!pasta) throw new Error('uso: node ferramentas/corpo/preparar.mjs <pasta com o corpo base>');
const raiz = new URL('../../', import.meta.url);
const corpo = lerCorpo(pasta);
const campos = formas(corpo);
soltarDedos(corpo, campos);
const pesos = pesosDoJogo(corpo);

/** Triângulos por região (na metade do corpo) em cada nível. */
const METAS = [
  { cabeca: 1350, tronco: 680, braco: 470, mao: 430, perna: 460, pe: 200 },
  { cabeca: 320, tronco: 210, braco: 120, mao: 76, perna: 130, pe: 40 },
  { cabeca: 150, tronco: 130, braco: 70, mao: 24, perna: 85, pe: 20 },
];
const regiaoDoOsso = (n) => (/^(cabeca|boca|sobrancelha|palpebra|pescoco)/.test(n) ? 'cabeca' : /^(braco|antebraco)/.test(n) ? 'braco' : /^(mao|dedos|falanges|polegar)/.test(n) ? 'mao' : /^(coxa|canela)/.test(n) ? 'perna' : /^(pe|ponta)[ED]/.test(n) ? 'pe' : 'tronco');

// a malha é igual dos dois lados: guarda só o esquerdo
const v = corpo.v;
const quadros = corpo.faces.filter(([g, f]) => g === 'body' && f.every((i) => v[i * 3] > -0.002)).map((x) => x[1]);
let tri = quadros.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
const homem = campos.hBase;
const mulher = moldar(campos, 'm', {});
const olhos = corpo.faces.filter(([g]) => /^helper-[lr]-eye$/.test(g)).flatMap(([, [a, b, c, d]]) => [a, b, c, a, c, d]);
const inteira = corpo.faces.filter(([g]) => g === 'body').flatMap(([, [a, b, c, d]]) => [a, b, c, a, c, d]).concat(olhos);

const normais = (p, t) => {
  const n = new Float64Array(p.length);
  for (let k = 0; k < t.length; k += 3) {
    const [a, b, c] = [t[k] * 3, t[k + 1] * 3, t[k + 2] * 3];
    const [ux, uy, uz, wx, wy, wz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const m = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    for (const i of [a, b, c]) for (let q = 0; q < 3; q++) n[i + q] += m[q];
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let q = 0; q < 3; q++) n[i + q] /= l; }
  return n;
};
// peito liso por baixo da roupa: o bico some em todas as formas, com a mesma conta em cada campo
{
  const viz = Array.from({ length: N }, () => new Set());
  for (const [g, f] of corpo.faces) if (g === 'body') f.forEach((i, k) => { viz[i].add(f[(k + 1) % 4]).add(f[(k + 3) % 4]); });
  let bico = -1;
  for (let i = 0; i < N; i++) { const [x, y, z] = [mulher[i * 3], mulher[i * 3 + 1], mulher[i * 3 + 2]]; if (x > 0.5 && x < 1.4 && y > 3.2 && y < 5 && (bico < 0 || z > mulher[bico * 3 + 2])) bico = i; }
  const longe = (i) => Math.hypot(Math.abs(mulher[i * 3]) - mulher[bico * 3], mulher[i * 3 + 1] - mulher[bico * 3 + 1], mulher[i * 3 + 2] - mulher[bico * 3 + 2]);
  const quem = Array.from({ length: N }, (_, i) => i).filter((i) => longe(i) < 0.72);
  const solta = quem.map((i) => { const t = Math.min(1, Math.max(0, (0.72 - longe(i)) / 0.5)); return t * t * (3 - 2 * t); });
  for (const c of Object.values(campos)) for (let volta = 0; volta < 70; volta++) {
    const novo = quem.map((i) => [0, 1, 2].map((k) => [...viz[i]].reduce((t, j) => t + c[j * 3 + k], 0) / viz[i].size));
    quem.forEach((i, q) => { for (let k = 0; k < 3; k++) c[i * 3 + k] += (novo[q][k] - c[i * 3 + k]) * solta[q]; });
  }
  // canto da boca um tiquinho para cima: parada, a pessoa parece tranquila e não zangada
  const canto = corpo.juntas[corpo.ossos.oris05.head].reduce((t, i, _, l) => t.map((x, k) => x + homem[i * 3 + k] / l.length), [0, 0, 0]);
  const antes = homem.slice();
  for (let i = 0; i < N; i++) {
    const d = Math.hypot((Math.abs(antes[i * 3]) - 0.255) * 0.9, antes[i * 3 + 1] - canto[1], (antes[i * 3 + 2] - canto[2]) * 0.6);
    const w = Math.exp(-((d / 0.11) ** 2));
    homem[i * 3 + 1] += 0.044 * w;
    homem[i * 3] += Math.sign(antes[i * 3]) * 0.012 * w;
  }
  moldar(campos, 'm', {}).forEach((x, i) => { mulher[i] = x; });
}
// o rosto médio da mulher fica perto demais do rosto do homem: aumenta só a diferença de feição, sem mexer no lugar nem no tamanho da cabeça
{
  const FEICAO = 0.42;
  const d = campos.mBase;
  const daCabeca = Array.from({ length: N }, (_, i) => i).filter((i) => homem[i * 3 + 1] > 7);
  const reta = [0, 1, 2].map((k) => {
    const [mx, my] = [homem, d].map((c) => daCabeca.reduce((t, i) => t + c[i * 3 + k], 0) / daCabeca.length);
    const [a, b] = daCabeca.reduce(([p, q], i) => { const x = homem[i * 3 + k] - mx; return [p + x * (d[i * 3 + k] - my), q + x * x]; }, [0, 0]);
    return { mx, my, a: a / b };
  });
  for (let i = 0; i < d.length / 3; i++) {
    const u = Math.min(1, Math.max(0, (homem[i * 3 + 1] - 6.55) / 0.6));
    const w = FEICAO * u * u * (3 - 2 * u);
    if (w) reta.forEach(({ mx, my, a }, k) => { d[i * 3 + k] += w * (d[i * 3 + k] - my - a * (homem[i * 3 + k] - mx)); });
  }
  moldar(campos, 'm', {}).forEach((x, i) => { mulher[i] = x; });
}
const usados = homem.length / 3;
const luz = luzDoCeu(homem.subarray(0, usados * 3), inteira, normais(homem, inteira), N);
// por dentro da boca e do nariz ninguém vê
const antes = tri.length / 3;
{ const r = []; for (let t = 0; t < tri.length; t += 3) if (Math.max(luz[tri[t]], luz[tri[t + 1]], luz[tri[t + 2]]) > 0.012) r.push(tri[t], tri[t + 1], tri[t + 2]); tri = r; }

const dono = pesos.map((l) => regiaoDoOsso(l[0][0]));
const regiao = [];
for (let t = 0; t < tri.length; t += 3) { const l = [0, 1, 2].map((k) => dono[tri[t + k]]); regiao.push(l[0] === l[1] || l[0] === l[2] ? l[0] : l[1]); }

// rosto: olho, boca, nariz e orelha pedem mais triângulos que o cocuruto
const fino = new Float64Array(N).fill(1);
const perto = (i, [x, y, z], r) => Math.exp(-(((Math.abs(homem[i * 3]) - x) ** 2 + (homem[i * 3 + 1] - y) ** 2 + (homem[i * 3 + 2] - z) ** 2) / (r * r)));
const J = juntasDe(corpo, homem);
const olho = J.olhos;
const boca = corpo.juntas[corpo.ossos.oris05.head].reduce((s, i, _, l) => s.map((x, k) => x + homem[i * 3 + k] / l.length), [0, 0, 0]);
for (let i = 0; i < N; i++) {
  if (dono[i] !== 'cabeca') { fino[i] = dono[i] === 'mao' ? 1.3 : 1; continue; }
  fino[i] = 1 + 9 * perto(i, [olho[0], olho[1], olho[2] + 0.15], 0.2) + 6 * perto(i, [0.1, boca[1] - 0.12, boca[2]], 0.24) + 3 * perto(i, [0.08, boca[1] + 0.2, boca[2]], 0.18);
  // no cocuruto fica o cabelo
  if (homem[i * 3 + 1] > olho[1] + 0.75 || homem[i * 3 + 2] < -0.1) fino[i] *= 0.5;
}
const prova = [homem, mulher, moldar(campos, 'h', { Velho: 0.6, Gordo: 0.8, Afro: 1 }), moldar(campos, 'm', { Velho: 1, Magro: 0.6, Asia: 1 })].map((p) => p.subarray(0, N * 3));
const { niveis, quantos } = reduzir({ formas: prova, tri, regiao, noMeio: Array.from({ length: N }, (_, i) => Math.abs(v[i * 3]) < 0.002), fino, metas: METAS, regular: 0.004 });

// ordem dos pontos: primeiro os do nível de longe, depois os que o do meio soma, depois os de perto; dentro de cada, vizinho com vizinho
const conjuntos = niveis.map((f) => new Set(f.flat()));
const ordem = [];
const posto = new Int32Array(N).fill(-1);
const cortes = [];
for (const c of [...conjuntos].reverse()) {
  const falta = new Set([...c].filter((i) => posto[i] < 0));
  let atual = [...falta].sort((a, b) => homem[b * 3 + 1] - homem[a * 3 + 1])[0];
  while (falta.size) {
    falta.delete(atual);
    posto[atual] = ordem.length;
    ordem.push(atual);
    let [m, q] = [Infinity, -1];
    for (const i of falta) { const d = (homem[i * 3] - homem[atual * 3]) ** 2 + (homem[i * 3 + 1] - homem[atual * 3 + 1]) ** 2 + (homem[i * 3 + 2] - homem[atual * 3 + 2]) ** 2; if (d < m) [m, q] = [d, i]; }
    atual = q;
  }
  cortes.push(ordem.length);
}

// ---------------------------------------------------------------- gravação
/** Um passo é um décimo de milímetro. */
const PASSO = 0.001;
const nomes = Object.keys(campos);
const n = ordem.length;
const numeros = [];
for (const nome of nomes) for (let k = 0; k < 3; k++) {
  let antes = 0;
  for (const i of ordem) { const q = Math.round(campos[nome][i * 3 + k] / PASSO); numeros.push(q - antes); antes = q; }
}
const zigue = numeros.map((x) => (x < 0 ? -2 * x - 1 : 2 * x));
if (Math.max(...zigue.slice(0, 1e5)) > 65535) throw new Error('passo pequeno demais');
const baixo = Uint8Array.from(zigue, (x) => x & 255);
const alto = Uint8Array.from(zigue, (x) => x >> 8);
const nomesDosOssos = OSSOS.flatMap((o, i) => (i < 8 ? [o] : [`${o}E`, `${o}D`]));
const idOsso = new Map(nomesDosOssos.map((o, i) => [o, i]));
const quem = new Uint8Array(n * 4);
const quanto = new Uint8Array(n * 4);
ordem.forEach((i, j) => pesos[i].forEach(([o, w], q) => { quem[q * n + j] = idOsso.get(o); quanto[q * n + j] = w; }));
const brilho = Uint8Array.from(ordem, (i) => Math.round(luz[i] * 255));
const indices = niveis.map((f) => {
  // triângulos perto uns dos outros, começando pelo menor ponto: comprime melhor
  const g = f.map((x) => x.map((i) => posto[i])).map(([a, b, c]) => (a <= b && a <= c ? [a, b, c] : b <= c ? [b, c, a] : [c, a, b])).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const s = [];
  let ant = 0;
  for (const [a, b, c] of g) { s.push(a - ant, b - a, c - a); ant = a; }
  return s;
});
const zi = indices.flat().map((x) => (x < 0 ? -2 * x - 1 : 2 * x));
const cabecalho = Buffer.from(JSON.stringify({ campos: nomes, ossos: nomesDosOssos, passo: PASSO / 10, pontos: cortes, triangulos: indices.map((x) => x.length / 3), meio: ordem.map((i, j) => (Math.abs(v[i * 3]) < 0.002 ? j : -1)).filter((x) => x >= 0) }));
const tamanho = Buffer.alloc(4);
tamanho.writeUInt32LE(cabecalho.length);
const partes = [tamanho, cabecalho, baixo, alto, quem, quanto, brilho, Uint8Array.from(zi, (x) => x & 255), Uint8Array.from(zi, (x) => x >> 8)];
const bin = gzipSync(Buffer.concat(partes.map((p) => Buffer.from(p.buffer ?? p, p.byteOffset ?? 0, p.byteLength ?? p.length))), { level: 9 });
mkdirSync(new URL('public/pessoas/', raiz), { recursive: true });
writeFileSync(new URL('public/pessoas/corpo.bin', raiz), bin);

// juntas: uma tabela pequena que vai no código, para o esqueleto existir antes de a malha chegar
const sola = ordem.filter((i) => dono[i] === 'pe' && homem[i * 3 + 1] < -7.95);
const topo = [...ordem].sort((a, b) => homem[b * 3 + 1] - homem[a * 3 + 1])[0];
const globo = [...new Set(corpo.faces.filter(([g]) => g === 'helper-l-eye').flatMap((x) => x[1]))];
const tabela = Object.fromEntries(nomes.map((nome) => {
  const c = campos[nome];
  const j = juntasDe(corpo, c);
  const chao = Math.min(...sola.map((i) => homem[i * 3 + 1])) ;
  const pisa = sola.filter((i) => homem[i * 3 + 1] < chao + 0.06);
  const media = (ids, k) => ids.reduce((t, i) => t + c[i * 3 + k], 0) / ids.length;
  j.chao = [0, media(pisa, 1), 0];
  j.topo = [0, c[topo * 3 + 1], c[topo * 3 + 2]];
  // o globo do olho: centro das caixas dos pontos dele
  j.globo = [0, 1, 2].map((k) => media(globo, k));
  return [nome, j];
}));
const chaves = Object.keys(tabela.hBase);
const num = (x) => String(Math.round(x * 1000) / 10000).replace(/^(-?)0\./, '$1.').replace(/^-0$/, '0');
const linhas = nomes.map((nome) => `  ${nome}: [${chaves.map((k) => tabela[nome][k].map(num).join(', ')).join(', ')}],`);
writeFileSync(new URL('src/pessoas/corpo/juntas.ts', raiz), `/** Gerado por ferramentas/corpo/preparar.mjs. Corpo base: MakeHuman, CC0. Metros, lado esquerdo, corpo em pé com os braços abertos. */
export const JUNTAS = ['${chaves.join("', '")}'] as const;
export type Junta = (typeof JUNTAS)[number];
/** A forma do homem e o que cada variação soma: três números por junta, na ordem de JUNTAS. */
export const CAMPOS = {
${linhas.join('\n')}
} as const;
export type Campo = keyof typeof CAMPOS;
`);
console.log(JSON.stringify({ antes, depois: tri.length / 3, quantos, cortes, triangulos: niveis.map((f) => f.length * 2), kb: Math.round(bin.length / 102.4) / 10, partes: partes.map((p) => Math.round(gzipSync(Buffer.from(p.buffer ?? p, p.byteOffset ?? 0, p.byteLength ?? p.length), { level: 9 }).length / 102.4) / 10) }));
void fileURLToPath;
