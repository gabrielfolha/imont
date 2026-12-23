/**
 * Varre a cidade gravada atrás de degrau e barreira entre pisos: lugares em que duas ruas se encostam (ou uma passa
 * por cima da outra) com alturas diferentes, ladeira impossível dentro do asfalto e boca de cruzamento fora do nível.
 * Lê só os blocos e o grafo (public/cidade), sem gerar malha: roda em poucos segundos.
 * Uso: node ferramentas/cidade/degraus.mjs [--todos]
 *   A  duas ruas que não são a mesma nem se encontram ali: asfalto encostado ou sobreposto com mais de 20 cm de
 *      diferença ("uma por cima da outra"), ou vizinhas a poucos metros com mais desnível do que um talude de 50% vence
 *   B  dentro do asfalto de uma rua: mais de 25% de subida entre duas estações seguidas
 *   C  no cruzamento: boca de rua a mais de 22% do meio do nó
 * Sai uma lista por gravidade, com coordenada, e o total de cada tipo.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// IMONT_CIDADE aponta para outra pasta de blocos (uma gravação de conferência, fora do repositório)
const pasta = process.env.IMONT_CIDADE ? `${process.env.IMONT_CIDADE.replace(/\/$/, '')}/` : fileURLToPath(new URL('../../public/cidade/', import.meta.url));
const todos = process.argv.includes('--todos');
const indice = JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8'));
const grafo = JSON.parse(readFileSync(`${pasta}ruas.json`, 'utf8'));
const L = indice.lado;

// peças de rua da cidade inteira, em metros
const pecas = [];
const bocas = [];
for (const k of indice.blocos) {
  const b = JSON.parse(readFileSync(`${pasta}b_${k}.json`, 'utf8'));
  const [ox, oz] = [b.i * L, b.j * L];
  for (const v of b.vias) {
    const est = [];
    for (let q = 0; q < v.e.length; q += 4) est.push({ x: v.e[q] / 100 + ox, z: v.e[q + 1] / 100 + oz, y: v.e[q + 2] / 100 });
    pecas.push({ t: v.t, nome: b.nomes[v.n], tipo: v.k, g: v.g / 100, c: Math.max(v.c[0], v.c[1]) / 100, est });
  }
  for (const c of b.cruzamentos) {
    const [x, z, y] = [c.x / 100 + ox, c.z / 100 + oz, c.y / 100];
    for (const q of c.b) bocas.push({ x, z, y, bx: q.e[0] / 100 + ox, bz: q.e[1] / 100 + oz, by: q.e[2] / 100, nome: b.nomes[q.n], redonda: Boolean(c.rt), largo: Boolean(c.lg) });
  }
}

// de que nós cada trecho sai, e onde eles ficam: perto do nó em comum duas ruas se encontram de propósito
const noDe = (t) => [grafo.vias[t].a, grafo.vias[t].b];
const lugarDoNo = (n) => [grafo.nos[n * 2] / 10, grafo.nos[n * 2 + 1] / 10];

const CELULA = 16;
const grade = new Map();
pecas.forEach((p, i) => {
  for (let k = 1; k < p.est.length; k++) {
    const [a, b] = [p.est[k - 1], p.est[k]];
    const chave = `${Math.floor((a.x + b.x) / 2 / CELULA)},${Math.floor((a.z + b.z) / 2 / CELULA)}`;
    (grade.get(chave) ?? grade.set(chave, []).get(chave)).push({ i, a, b });
  }
});

const achados = [];
// A: ruas encostadas ou vizinhas em alturas diferentes
const pares = new Map();
pecas.forEach((p, i) => {
  if (p.tipo === 'servico') return;
  for (const e of p.est) {
    const [ci, cj] = [Math.floor(e.x / CELULA), Math.floor(e.z / CELULA)];
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (let ii = ci - 1; ii <= ci + 1; ii++) {
        for (const s of grade.get(`${ii},${j}`) ?? []) {
          const o = pecas[s.i];
          if (o.t === p.t || o.tipo === 'servico') continue;
          const [dx, dz] = [s.b.x - s.a.x, s.b.z - s.a.z];
          const f = Math.min(1, Math.max(0, ((e.x - s.a.x) * dx + (e.z - s.a.z) * dz) / (dx * dx + dz * dz || 1)));
          const d = Math.hypot(e.x - s.a.x - dx * f, e.z - s.a.z - dz * f);
          const vao = d - p.g - o.g;
          if (vao > 6) continue;
          const dh = Math.abs(e.y - (s.a.y + (s.b.y - s.a.y) * f));
          const sobra = dh - 0.2 - 0.5 * Math.max(0, vao);
          if (sobra <= 0) continue;
          // perto do nó em que as duas se encontram não conta
          const comum = noDe(p.t).filter((n) => noDe(o.t).includes(n));
          if (comum.some((n) => Math.hypot(e.x - lugarDoNo(n)[0], e.z - lugarDoNo(n)[1]) < 36)) continue;
          const chave = p.t < o.t ? `${p.t}-${o.t}` : `${o.t}-${p.t}`;
          const antes = pares.get(chave);
          if (!antes || sobra > antes.sobra) pares.set(chave, { tipo: vao < 0.3 ? 'A por cima' : 'A vizinhas', sobra, dh, vao, x: e.x, z: e.z, nomes: `${p.nome || 'sem nome'} / ${o.nome || 'sem nome'}` });
        }
      }
    }
  }
});
achados.push(...pares.values());
// B: ladeira impossível dentro do asfalto
for (const p of pecas) {
  if (p.tipo === 'servico') continue;
  let pior = null;
  for (let k = 1; k < p.est.length; k++) {
    const [a, b] = [p.est[k - 1], p.est[k]];
    const rampa = Math.abs(b.y - a.y) / (Math.hypot(b.x - a.x, b.z - a.z) || 1);
    if (rampa > 0.25 && (!pior || rampa > pior.sobra)) pior = { tipo: 'B ladeira', sobra: rampa, dh: Math.abs(b.y - a.y), vao: 0, x: a.x, z: a.z, nomes: p.nome || 'sem nome' };
  }
  if (pior) achados.push(pior);
}
// C: boca de cruzamento fora do nível do nó
for (const q of bocas) {
  const longe = Math.hypot(q.bx - q.x, q.bz - q.z);
  const rampa = Math.abs(q.by - q.y) / Math.max(longe, 3);
  if (rampa > 0.22 && Math.abs(q.by - q.y) > 0.2) achados.push({ tipo: `C boca${q.redonda ? ' de rotatória' : q.largo ? ' de cruzamento largo' : ''}`, sobra: rampa, dh: Math.abs(q.by - q.y), vao: longe, x: q.bx, z: q.bz, nomes: q.nome || 'sem nome' });
}

const peso = (a) => (a.tipo.startsWith('A') ? a.dh : a.dh * 0.8);
achados.sort((a, b) => peso(b) - peso(a));
const conta = {};
for (const a of achados) conta[a.tipo.slice(0, 1) + (a.tipo.startsWith('A') ? a.tipo.slice(1) : '')] = (conta[a.tipo.slice(0, 1) + (a.tipo.startsWith('A') ? a.tipo.slice(1) : '')] ?? 0) + 1;
console.log(`degraus: ${achados.length} em ${pecas.length} peças de rua e ${bocas.length} bocas de cruzamento`, JSON.stringify(conta));
console.log(`acima de 1 m: ${achados.filter((a) => a.dh > 1).length}; de 50 cm a 1 m: ${achados.filter((a) => a.dh > 0.5 && a.dh <= 1).length}; de 20 a 50 cm: ${achados.filter((a) => a.dh <= 0.5).length}`);
for (const a of achados.slice(0, todos ? achados.length : 30)) console.log(`  ${a.tipo}: ${a.dh.toFixed(2)} m de diferença${a.tipo.startsWith('A') ? `, ${a.vao < 0 ? `asfaltos ${(-a.vao).toFixed(1)} m um dentro do outro` : `a ${a.vao.toFixed(1)} m um do outro`}` : a.tipo.startsWith('B') ? ` (${(a.sobra * 100).toFixed(0)}%)` : ` em ${a.vao.toFixed(1)} m (${(a.sobra * 100).toFixed(0)}%)`} em (${a.x.toFixed(0)}, ${a.z.toFixed(0)}) ${a.nomes}`);
