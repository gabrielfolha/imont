// Transforma as fontes abertas em blocos compactos para o jogo: public/cidade/.
// Uso: node ferramentas/cidade/preparar.mjs <pasta das fontes> <i0> <j0> <i1> <j1>
//   os quatro números são os blocos a gravar (lado de 200 m, bloco i,j cobre x de i*200 a (i+1)*200 e z de j*200 a (j+1)*200)
// O que sai: indice.json, relevo.bin e um b_<i>_<j>.json por bloco. O formato está descrito em src/real/formato.ts.
// Dos dados do OpenStreetMap ficam só a forma, o nome da rua e o TIPO de cada ponto: nome de comércio, telefone,
// site e qualquer dado de pessoa são descartados aqui e nunca chegam ao repositório.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAIXA, LADO, ORIGEM, grausDe, projetar } from './lugar.mjs';
import { lerGeoTiff } from './tiff.mjs';

const [pasta, ...numeros] = process.argv.slice(2);
if (!pasta || numeros.length !== 4) throw new Error('uso: preparar.mjs <pasta> <i0> <j0> <i1> <j1>');
const [I0, J0, I1, J1] = numeros.map(Number);
const saida = fileURLToPath(new URL('../../public/cidade/', import.meta.url));
const lerJson = async (nome) => JSON.parse(await readFile(join(pasta, nome), 'utf8')).elements;

/** Sorteio com semente (o mesmo do jogo). */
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
const misturar = (a, b) => (Math.imul(Math.round(a * 10) | 0, 73856093) ^ Math.imul(Math.round(b * 10) | 0, 19349663)) >>> 0;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

// ───────────────────────────── relevo ─────────────────────────────

const PASSO_RELEVO = 25;
const relevo = await (async () => {
  const t = lerGeoTiff(await readFile(join(pasta, 'dem', 'glo30.tif')));
  const noTiff = (lat, lon) => {
    const fx = limitar((lon - t.origem[0]) / t.passo[0] - 0.5, 0, t.largura - 1.001);
    const fy = limitar((lat - t.origem[1]) / t.passo[1] - 0.5, 0, t.altura - 1.001);
    const [x, y] = [Math.floor(fx), Math.floor(fy)];
    const [a, b] = [fx - x, fy - y];
    const v = (i, j) => t.dados[(y + j) * t.largura + x + i];
    return (v(0, 0) * (1 - a) + v(1, 0) * a) * (1 - b) + (v(0, 1) * (1 - a) + v(1, 1) * a) * b;
  };
  const [xa, za] = projetar(CAIXA.norte, CAIXA.oeste);
  const [xb, zb] = projetar(CAIXA.sul, CAIXA.leste);
  const x0 = Math.floor(xa / PASSO_RELEVO) * PASSO_RELEVO;
  const z0 = Math.floor(za / PASSO_RELEVO) * PASSO_RELEVO;
  const nx = Math.ceil((xb - x0) / PASSO_RELEVO) + 1;
  const nz = Math.ceil((zb - z0) / PASSO_RELEVO) + 1;
  let g = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = noTiff(...grausDe(x0 + i * PASSO_RELEVO, z0 + j * PASSO_RELEVO));
  // o Copernicus é um modelo de SUPERFÍCIE: prédio e copa entram na conta. Abertura (mínimo e depois máximo) tira o que
  // é mais estreito que uns 75 m sem mexer nas rampas; a média seguinte desfaz os degraus que sobram.
  const vizinhanca = (f, raio, inicial) => {
    const r = new Float32Array(g.length);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        let m = inicial;
        for (let b = -raio; b <= raio; b++) for (let a = -raio; a <= raio; a++) m = f(m, g[limitar(j + b, 0, nz - 1) * nx + limitar(i + a, 0, nx - 1)]);
        r[j * nx + i] = m;
      }
    }
    g = r;
  };
  vizinhanca(Math.min, 1, Infinity);
  vizinhanca(Math.max, 1, -Infinity);
  const borrar = () => {
    const r = new Float32Array(g.length);
    const P = [1, 2, 1];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        let s = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += P[a + 1] * P[b + 1] * g[limitar(j + b, 0, nz - 1) * nx + limitar(i + a, 0, nx - 1)];
        r[j * nx + i] = s / 16;
      }
    }
    g = r;
  };
  borrar();
  borrar();
  borrar();
  let base = Infinity;
  for (const v of g) base = Math.min(base, v);
  base = Math.floor(base);
  // grava em centímetros acima da base; a conta daqui para a frente usa o que foi gravado, como o jogo
  const cm = new Int16Array(g.length);
  for (let k = 0; k < g.length; k++) cm[k] = Math.round((g[k] - base) * 100);
  const em = (i, j) => cm[limitar(j, 0, nz - 1) * nx + limitar(i, 0, nx - 1)] / 100;
  /** Interpolação cúbica (Catmull-Rom): o morro não fica em facetas de 25 m. Igual a src/real/relevo.ts. */
  const altura = (x, z) => {
    const [fx, fz] = [(x - x0) / PASSO_RELEVO, (z - z0) / PASSO_RELEVO];
    const [i, j] = [Math.floor(fx), Math.floor(fz)];
    const [a, b] = [fx - i, fz - j];
    const cub = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    const linha = (jj) => cub(em(i - 1, jj), em(i, jj), em(i + 1, jj), em(i + 2, jj), a);
    return cub(linha(j - 1), linha(j), linha(j + 1), linha(j + 2), b);
  };
  return { x0, z0, nx, nz, base, cm, altura };
})();

// ───────────────────────────── ruas ─────────────────────────────

const PISOS = { asphalt: 'asfalto', paved: 'asfalto', concrete: 'asfalto', cobblestone: 'paralelepipedo', sett: 'paralelepipedo', paving_stones: 'bloquete', unpaved: 'terra', ground: 'terra', dirt: 'terra', gravel: 'terra', compacted: 'terra' };
const CLASSES = {
  trunk: { tipo: 'rodovia', calcada: 0, vagas: 2.0 },
  trunk_link: { tipo: 'rodovia', calcada: 0, vagas: 1.2 },
  primary: { tipo: 'avenida', calcada: 3.0, vagas: 4.4 },
  primary_link: { tipo: 'avenida', calcada: 2.4, vagas: 1 },
  secondary: { tipo: 'avenida', calcada: 3.0, vagas: 4.4 },
  secondary_link: { tipo: 'avenida', calcada: 2.4, vagas: 1 },
  tertiary: { tipo: 'coletora', calcada: 2.6, vagas: 4.4 },
  tertiary_link: { tipo: 'coletora', calcada: 2.4, vagas: 1 },
  unclassified: { tipo: 'rua', calcada: 2.2, vagas: 2.8 },
  residential: { tipo: 'rua', calcada: 2.4, vagas: 2.8 },
  living_street: { tipo: 'rua', calcada: 1.6, vagas: 1.4 },
  service: { tipo: 'servico', calcada: 0, vagas: 0 },
  track: { tipo: 'servico', calcada: 0, vagas: 0 },
};
/** Importância da via, para preferencial e valeta. */
const PESO = { rodovia: 4, avenida: 3, coletora: 2, rua: 1, servico: 0 };

function parametros(tags) {
  const c = CLASSES[tags.highway];
  if (!c || tags.area === 'yes' || tags.access === 'no') return null;
  const rotatoria = tags.junction === 'roundabout' || tags.junction === 'circular';
  const mao = rotatoria || tags.oneway === 'yes' || tags.oneway === '-1' ? 1 : 0;
  const faixas = limitar(Number(tags.lanes) || (c.tipo === 'servico' ? 1 : 2), 1, 4);
  let largura = faixas * 3.1 + c.vagas;
  if (c.tipo === 'rodovia') largura = faixas * 3.5 + c.vagas;
  if (c.tipo === 'servico') largura = tags.service === 'alley' || tags.service === 'driveway' ? 3.6 : 5;
  if (rotatoria) largura = 7.4;
  largura = Math.max(largura, c.tipo === 'servico' ? 3.6 : 7);
  const piso = PISOS[tags.surface] ?? (tags.highway === 'track' ? 'terra' : 'asfalto');
  const calcada = tags.sidewalk === 'no' || piso === 'terra' ? 0 : c.calcada;
  return { tipo: c.tipo, g: Math.round(largura * 50) / 100, cE: calcada, cD: calcada, mao, faixas, piso, nome: typeof tags.name === 'string' ? tags.name : '', inverter: tags.oneway === '-1', ponte: tags.bridge ? 1 : 0 };
}
const assinatura = (p) => [p.tipo, p.g, p.cE, p.cD, p.mao, p.faixas, p.piso, p.nome, p.ponte].join('|');

const brutas = [...(await lerJson('ruas.json')), ...(await lerJson('extras.json')).filter((e) => e.type === 'way' && e.tags?.highway)];
const chave = (p) => `${p.lat},${p.lon}`;
const uso = new Map();
const vias = [];
for (const w of brutas) {
  const par = w.tags && parametros(w.tags);
  if (!par || !w.geometry || w.geometry.length < 2) continue;
  const g = par.inverter ? [...w.geometry].reverse() : w.geometry;
  vias.push({ g, par });
  g.forEach((p) => uso.set(chave(p), (uso.get(chave(p)) ?? 0) + 1));
}

/** Trechos entre nós: cada um vai de `a` a `b` (chaves de nó) com os pontos no meio. */
let trechos = [];
for (const { g, par } of vias) {
  let inicio = 0;
  for (let i = 1; i < g.length; i++) {
    if (i < g.length - 1 && uso.get(chave(g[i])) < 2) continue;
    const pts = g.slice(inicio, i + 1).map((p) => projetar(p.lat, p.lon));
    if (chave(g[inicio]) !== chave(g[i])) trechos.push({ a: chave(g[inicio]), b: chave(g[i]), pts, par });
    inicio = i;
  }
}

// emenda trechos iguais que só se encontram num nó de duas pontas (a via mudou de pedaço no mapa, não de forma)
{
  const pontas = new Map();
  const anotar = (k, t) => (pontas.get(k) ?? pontas.set(k, []).get(k)).push(t);
  for (const t of trechos) {
    anotar(t.a, t);
    anotar(t.b, t);
  }
  const morto = new Set();
  for (const [k, lista] of pontas) {
    if (lista.length !== 2) continue;
    let [p, q] = lista;
    if (p === q || morto.has(p) || morto.has(q) || assinatura(p.par) !== assinatura(q.par)) continue;
    // p termina em k e q começa em k; com mão dupla pode virar o que estiver ao contrário
    if (p.b !== k && q.b === k) [p, q] = [q, p];
    if (p.b !== k) {
      if (p.par.mao) continue;
      [p.a, p.b] = [p.b, p.a];
      p.pts.reverse();
    }
    if (q.a !== k) {
      if (q.par.mao) continue;
      [q.a, q.b] = [q.b, q.a];
      q.pts.reverse();
    }
    if (p.a === q.b) continue;
    p.pts.push(...q.pts.slice(1));
    p.b = q.b;
    morto.add(q);
    const l = pontas.get(q.b);
    l[l.indexOf(q)] = p;
  }
  trechos = trechos.filter((t) => !morto.has(t));
}

/** Arredonda as quinas do traçado (Chaikin) e marca pontos a cada ~4 m com a distância percorrida. */
const PASSO_VIA = 4;
function afinar(pts) {
  let p = pts;
  for (let v = 0; v < 2; v++) {
    if (p.length < 3) break;
    const q = [p[0]];
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]];
      if (i > 0) q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      if (i + 2 < p.length) q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    q.push(p.at(-1));
    p = q;
  }
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { p, s, comprimento: s.at(-1) };
}
/** Ponto do traçado na distância `d`, com a direção (unitária) ali. */
function noTracado(t, d) {
  const { p, s } = t.fino;
  let i = 1;
  while (i < p.length - 1 && s[i] < d) i++;
  const f = limitar((d - s[i - 1]) / (s[i] - s[i - 1] || 1), 0, 1);
  const [a, b] = [p[i - 1], p[i]];
  const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / n, dz: (b[1] - a[1]) / n };
}

trechos = trechos.filter((t) => {
  t.fino = afinar(t.pts);
  return t.fino.comprimento > 2;
});
trechos.forEach((t, i) => (t.id = i));

// nós com os braços em volta
const nos = new Map();
for (const t of trechos) {
  for (const ponta of ['a', 'b']) {
    const k = t[ponta];
    const [x, z] = ponta === 'a' ? t.pts[0] : t.pts.at(-1);
    const no = nos.get(k) ?? nos.set(k, { k, x, z, bracos: [], sinal: 0 }).get(k);
    const longe = noTracado(t, ponta === 'a' ? Math.min(6, t.fino.comprimento / 2) : t.fino.comprimento - Math.min(6, t.fino.comprimento / 2));
    const n = Math.hypot(longe.x - x, longe.z - z) || 1;
    no.bracos.push({ t, sai: ponta === 'a' ? 1 : 0, dx: (longe.x - x) / n, dz: (longe.z - z) / n, corte: 0, faixa: 0, pare: 0 });
  }
}
[...nos.values()].forEach((n, i) => (n.id = i));

// ── altura: amostra o relevo em cada ponto e alisa ao longo do eixo das ruas, com os nós em comum ──
{
  const amostras = [];
  const nova = (x, z) => amostras.push({ d: relevo.altura(x, z), h: 0, viz: [] }) - 1;
  for (const n of nos.values()) n.amostra = nova(n.x, n.z);
  const ligar = (a, b) => {
    amostras[a].viz.push(b);
    amostras[b].viz.push(a);
  };
  for (const t of trechos) {
    const n = Math.max(1, Math.round(t.fino.comprimento / PASSO_VIA));
    t.alt = { passo: t.fino.comprimento / n, ids: [nos.get(t.a).amostra] };
    for (let i = 1; i < n; i++) {
      const p = noTracado(t, i * t.alt.passo);
      t.alt.ids.push(nova(p.x, p.z));
    }
    t.alt.ids.push(nos.get(t.b).amostra);
    for (let i = 1; i < t.alt.ids.length; i++) ligar(t.alt.ids[i - 1], t.alt.ids[i]);
  }
  for (const a of amostras) a.h = a.d;
  const FORCA = 40;
  const proximo = new Float64Array(amostras.length);
  for (let volta = 0; volta < 600; volta++) {
    for (let i = 0; i < amostras.length; i++) {
      const a = amostras[i];
      let s = 0;
      for (const v of a.viz) s += amostras[v].h;
      proximo[i] = (a.d + FORCA * s) / (1 + FORCA * a.viz.length);
    }
    for (let i = 0; i < amostras.length; i++) amostras[i].h = proximo[i];
  }
  for (const n of nos.values()) n.y = amostras[n.amostra].h;
  for (const t of trechos) t.alt.h = t.alt.ids.map((i) => amostras[i].h);
}
const alturaNoTrecho = (t, d) => {
  const f = limitar(d / t.alt.passo, 0, t.alt.h.length - 1);
  const i = Math.min(Math.floor(f), t.alt.h.length - 2);
  return t.alt.h[i] + (t.alt.h[i + 1] - t.alt.h[i]) * (f - i);
};

// ── cruzamentos: quanto cada braço recua para caber a esquina ──
const cruzar = (px, pz, dx, dz, qx, qz, ex, ez) => {
  const det = dx * ez - dz * ex;
  if (Math.abs(det) < 1e-6) return null;
  const u = ((qx - px) * ez - (qz - pz) * ex) / det;
  return [px + dx * u, pz + dz * u];
};
for (const no of nos.values()) {
  const bs = no.bracos;
  bs.sort((p, q) => Math.atan2(p.dx, p.dz) - Math.atan2(q.dx, q.dz));
  // largura à esquerda e à direita de quem olha para fora do cruzamento
  for (const b of bs) {
    const { g, cE, cD } = b.t.par;
    b.fora = { e: g + (b.sai ? cE : cD), d: g + (b.sai ? cD : cE) };
    b.quer = bs.length === 1 ? 0.6 : 1.5;
  }
  if (bs.length > 1) {
    bs.forEach((bi, i) => {
      const bj = bs[(i + 1) % bs.length];
      let abre = Math.atan2(bj.dx, bj.dz) - Math.atan2(bi.dx, bi.dz);
      if (abre <= 0) abre += Math.PI * 2;
      if (abre > (150 * Math.PI) / 180) return;
      // canto de fora da calçada: a borda esquerda de um braço com a direita do seguinte
      const c = cruzar(no.x + bi.dz * bi.fora.e, no.z - bi.dx * bi.fora.e, bi.dx, bi.dz, no.x - bj.dz * bj.fora.d, no.z + bj.dx * bj.fora.d, bj.dx, bj.dz);
      if (!c) return;
      bi.quer = Math.max(bi.quer, (c[0] - no.x) * bi.dx + (c[1] - no.z) * bi.dz + 0.6);
      bj.quer = Math.max(bj.quer, (c[0] - no.x) * bj.dx + (c[1] - no.z) * bj.dz + 0.6);
    });
  }
  for (const b of bs) b.corte = limitar(b.quer, 0.3, Math.min(0.45 * b.t.fino.comprimento, 26));
}

// semáforos, faixas e placas de pare vêm de pontos do mapa: valem para o nó mais perto
const extras = await lerJson('extras.json');
{
  const lista = [...nos.values()];
  const perto = (x, z, raio) => {
    let melhor = null;
    let d = raio;
    for (const n of lista) {
      const q = Math.hypot(n.x - x, n.z - z);
      if (q < d) [melhor, d] = [n, q];
    }
    return melhor;
  };
  const bracoPara = (no, x, z) => no.bracos.reduce((m, b) => ((x - no.x) * b.dx + (z - no.z) * b.dz > (x - no.x) * m.dx + (z - no.z) * m.dz ? b : m));
  for (const e of extras) {
    if (e.type !== 'node') continue;
    const [x, z] = projetar(e.lat, e.lon);
    const h = e.tags?.highway;
    if (h === 'traffic_signals') {
      const n = perto(x, z, 22);
      if (n && n.bracos.length > 2) n.sinal = 1;
    } else if (h === 'crossing' || h === 'stop') {
      const n = perto(x, z, 28);
      if (!n || n.bracos.length < 3) continue;
      const b = Math.hypot(n.x - x, n.z - z) < 2 ? null : bracoPara(n, x, z);
      for (const q of b ? [b] : n.bracos) q[h === 'stop' ? 'pare' : 'faixa'] = 1;
    }
  }
  for (const n of lista) {
    if (!n.sinal) continue;
    for (const b of n.bracos) {
      if (b.t.par.tipo === 'servico') continue;
      b.faixa = 1;
      b.pare = 1;
    }
  }
  // quem chega por uma via menor para; quem só sai do cruzamento (mão única) não tem linha
  for (const n of lista) {
    const maior = Math.max(...n.bracos.map((b) => PESO[b.t.par.tipo]));
    for (const b of n.bracos) {
      if (n.bracos.length > 2 && !n.sinal && PESO[b.t.par.tipo] < maior && b.t.par.tipo !== 'servico') b.pare = 1;
      if (b.sai && b.t.par.mao) b.pare = 0;
    }
  }
}

// ── estações: os cortes transversais de cada trecho, do recuo de uma ponta ao da outra ──
const rumoDe = (dx, dz) => Math.atan2(dx, dz);
for (const t of trechos) {
  const [na, nb] = [nos.get(t.a), nos.get(t.b)];
  const ba = na.bracos.find((b) => b.t === t && b.sai === 1);
  const bb = nb.bracos.find((b) => b.t === t && b.sai === 0);
  const [s0, s1] = [ba.corte, t.fino.comprimento - bb.corte];
  const n = Math.max(1, Math.round((s1 - s0) / PASSO_VIA));
  t.est = [];
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    const p = noTracado(t, s);
    // direção pela diferença central: a calçada não quebra onde o traçado dobra
    const [antes, depois] = [noTracado(t, Math.max(s0, s - 2)), noTracado(t, Math.min(s1, s + 2))];
    let rumo = rumoDe(depois.x - antes.x, depois.z - antes.z);
    if (i === 0) rumo = rumoDe(ba.dx, ba.dz);
    if (i === n) rumo = rumoDe(-bb.dx, -bb.dz);
    t.est.push({ s, x: Math.round(p.x * 100), z: Math.round(p.z * 100), y: Math.round(alturaNoTrecho(t, s) * 100), r: Math.round(rumo * 1e4) });
  }
  t.reb = [];
  t.def = [];
  ba.est = t.est[0];
  bb.est = t.est.at(-1);
  // inclinação de quem sai do cruzamento por este braço, para o asfalto da esquina chegar na rua sem quebra
  ba.rampa = (t.est[1].y - t.est[0].y) / 100 / (t.est[1].s - t.est[0].s);
  bb.rampa = (t.est.at(-2).y - t.est.at(-1).y) / 100 / (t.est.at(-1).s - t.est.at(-2).s);
  t.ba = ba;
  t.bb = bb;
}

// índice de eixos para achar a rua mais perto de um ponto
const CELULA = 40;
const grade = new Map();
for (const t of trechos) {
  for (let i = 1; i < t.est.length; i++) {
    const [a, b] = [t.est[i - 1], t.est[i]];
    const k = `${Math.floor((a.x + b.x) / 200 / CELULA)},${Math.floor((a.z + b.z) / 200 / CELULA)}`;
    (grade.get(k) ?? grade.set(k, []).get(k)).push({ t, a, b });
  }
}
/** A via mais perto: distância ao eixo, lado (1 = esquerda de quem segue as estações), distância percorrida e altura. */
function viaPerto(x, z, filtro = () => true) {
  let melhor = null;
  const [ci, cj] = [Math.floor(x / CELULA), Math.floor(z / CELULA)];
  for (let j = cj - 1; j <= cj + 1; j++) {
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (const { t, a, b } of grade.get(`${i},${j}`) ?? []) {
        if (!filtro(t)) continue;
        const [ax, az, bx, bz] = [a.x / 100, a.z / 100, b.x / 100, b.z / 100];
        const [dx, dz] = [bx - ax, bz - az];
        const f = limitar(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const [px, pz] = [ax + dx * f, az + dz * f];
        const d = Math.hypot(x - px, z - pz);
        if (melhor && d >= melhor.d) continue;
        // esquerda de quem anda de a para b: (dz, -dx)
        const lado = (x - px) * dz - (z - pz) * dx >= 0 ? 1 : -1;
        melhor = { t, d, lado, s: a.s + (b.s - a.s) * f, y: (a.y + (b.y - a.y) * f) / 100, px, pz };
      }
    }
  }
  return melhor;
}

// ───────────────────────────── prédios ─────────────────────────────

const USOS = {
  school: 'escola', university: 'escola', college: 'escola', kindergarten: 'escola', place_of_worship: 'igreja', fuel: 'posto',
  supermarket: 'mercado', convenience: 'mercado', marketplace: 'mercado', pharmacy: 'farmacia', restaurant: 'restaurante', fast_food: 'restaurante',
  cafe: 'restaurante', bakery: 'restaurante', bank: 'banco', hospital: 'saude', clinic: 'saude', doctors: 'saude', hotel: 'hotel', motel: 'hotel',
  sports_hall: 'esporte', sports_centre: 'esporte', stadium: 'esporte', fitness_centre: 'esporte', townhall: 'publico', police: 'publico',
  fire_station: 'publico', library: 'publico', community_centre: 'publico', post_office: 'publico', bus_station: 'publico',
};
/** Só o tipo do lugar sai daqui; o resto das etiquetas fica para trás. */
function usoDoPonto(tags) {
  for (const k of ['amenity', 'shop', 'leisure', 'tourism', 'office']) {
    const v = tags[k];
    if (!v) continue;
    if (USOS[v]) return USOS[v];
    if (k === 'shop') return 'loja';
    if (k === 'office') return 'escritorio';
  }
  return null;
}
const pontos = [];
const arvores = [];
for (const e of await lerJson('poi.json')) {
  const onde = e.type === 'node' ? e : e.center;
  if (!onde || !e.tags) continue;
  const [x, z] = projetar(onde.lat, onde.lon);
  if (e.tags.natural === 'tree') arvores.push([x, z]);
  const uso = usoDoPonto(e.tags);
  if (uso) pontos.push({ x, z, uso });
}

const dentro = (x, z, pts) => {
  let sim = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = [pts[i], pts[j]];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) sim = !sim;
  }
  return sim;
};

const DO_MAPA = { school: 'escola', university: 'escola', church: 'igreja', chapel: 'igreja', industrial: 'galpao', hangar: 'galpao', farm_auxiliary: 'galpao', stable: 'galpao', shed: 'edicula', commercial: 'comercio', office: 'comercio', apartments: 'predio', hotel: 'hotel', house: 'casa', residential: 'casa' };
/** Contornos de duas fontes: os desenhados à mão no OpenStreetMap valem mais; os da Microsoft entram onde não há outro. */
const contornos = [];
for (const e of await lerJson('predios_osm.json')) {
  if (!e.geometry || e.geometry.length < 4 || e.tags.building === 'no' || e.tags.building === 'roof') continue;
  contornos.push({ pts: e.geometry.slice(0, -1).map((p) => projetar(p.lat, p.lon)), uso: DO_MAPA[e.tags.building] ?? null, andares: Number(e.tags['building:levels']) || 0 });
}
const doMapa = contornos.length;
for (const linha of (await readFile(join(pasta, 'predios_ms.geojsonl'), 'utf8')).split('\n')) {
  if (linha) contornos.push({ pts: JSON.parse(linha).geometry.coordinates[0].slice(0, -1).map(([lon, lat]) => projetar(lat, lon)), uso: null, andares: 0 });
}

const predios = [];
const gradePredios = new Map();
const celulasDe = (pts) => {
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  const ks = [];
  for (let j = Math.floor(Math.min(...zs) / CELULA); j <= Math.floor(Math.max(...zs) / CELULA); j++) for (let i = Math.floor(Math.min(...xs) / CELULA); i <= Math.floor(Math.max(...xs) / CELULA); i++) ks.push(`${i},${j}`);
  return ks;
};
const meios = (pts) => pts.flatMap((p, i) => {
  const q = pts[(i + 1) % pts.length];
  return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]];
});
/** Algum prédio já guardado ocupa o lugar destes pontos? */
const ocupado = (pts) => {
  const meu = [...meios(pts), [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]];
  for (const k of celulasDe(pts)) {
    for (const o of gradePredios.get(k) ?? []) {
      if (meu.some(([x, z]) => dentro(x, z, o.pts)) || meios(o.pts).some(([x, z]) => dentro(x, z, pts))) return true;
    }
  }
  return false;
};
const guardar = (predio) => {
  predios.push(predio);
  for (const k of celulasDe(predio.pts)) (gradePredios.get(k) ?? gradePredios.set(k, []).get(k)).push(predio);
};
/** Não pode ficar em cima da pista nem da calçada: devolve o pior ponto, se houver. */
const invasao = (pts) => {
  let pior = null;
  for (const [x, z] of meios(pts)) {
    const v = viaPerto(x, z);
    if (!v) continue;
    const livre = v.d - v.t.par.g - (v.lado > 0 ? v.t.par.cE : v.t.par.cD) - 0.05;
    if (livre < 0 && (!pior || livre < pior.livre)) pior = { livre, x, z, v };
  }
  return pior;
};
const contagem = { doMapa, lidos: 0, naPista: 0, empurrados: 0, semRua: 0, repetidos: 0, porRegra: 0 };
contornos.forEach((contorno, ordem) => {
  let { pts } = contorno;
  if (pts.length < 3) return;
  contagem.lidos++;
  // sentido anti-horário visto de cima: área com sinal negativa em (x, z)
  let area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    area += p[0] * q[1] - q[0] * p[1];
  });
  if (area > 0) pts.reverse();
  area = Math.abs(area) / 2;
  if (area < 12) return;
  if (ordem >= doMapa && ocupado(pts)) return void contagem.repetidos++;
  // empurra para dentro do lote até 3,5 m; se não bastar, descarta
  let pior = invasao(pts);
  for (let vez = 0; pior && vez < 3; vez++) {
    const n = Math.hypot(pior.x - pior.v.px, pior.z - pior.v.pz) || 1;
    const passo = -pior.livre + 0.1;
    if (passo > 3.5) break;
    pts = pts.map(([x, z]) => [x + ((pior.x - pior.v.px) / n) * passo, z + ((pior.z - pior.v.pz) / n) * passo]);
    contagem.empurrados++;
    pior = invasao(pts);
  }
  if (pior) return void contagem.naPista++;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const rua = viaPerto(mx, mz, (t) => t.par.tipo !== 'servico') ?? viaPerto(mx, mz);
  if (!rua) return void contagem.semRua++;
  // a frente: a aresta virada para a rua e mais perto dela
  let frente = 0;
  let nota = -Infinity;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
    const c = Math.hypot(dx, dz);
    if (c < 1.5) return;
    const [ex, ez] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const para = Math.hypot(rua.px - ex, rua.pz - ez) || 1;
    const virada = ((-dz / c) * (rua.px - ex) + (dx / c) * (rua.pz - ez)) / para;
    const n = virada * 10 - para * 0.25 + Math.min(c, 12) * 0.1;
    if (n > nota) [frente, nota] = [i, n];
  });
  const s = sorteio(misturar(mx, mz));
  const centro = Math.hypot(mx, mz);
  const ponto = pontos.find((p) => dentro(p.x, p.z, pts)) ?? pontos.find((p) => Math.hypot(p.x - mx, p.z - mz) < 9);
  const importante = PESO[rua.t.par.tipo] >= 2;
  let uso = ponto?.uso ?? contorno.uso;
  let andares = 1;
  if (uso) andares = ['hotel', 'saude', 'escritorio'].includes(uso) ? 2 + Math.floor(s() * 5) : ['loja', 'banco', 'farmacia', 'restaurante', 'escola', 'publico', 'comercio'].includes(uso) ? 1 + Math.floor(s() * 2) : 1;
  else if (area < 45) uso = 'edicula';
  else if (area > 900) uso = centro < 1400 && s() < 0.5 ? 'predio' : 'galpao';
  else if (centro < 1100 && area > 240 && s() < (centro < 600 ? 0.6 : 0.3)) uso = 'predio';
  else if ((importante && centro < 1600 && s() < 0.75) || (centro < 500 && s() < 0.45)) uso = 'comercio';
  else uso = s() < 0.28 ? 'sobrado' : 'casa';
  if (uso === 'predio') andares = centro < 700 ? 4 + Math.floor(s() ** 2 * 15) : 3 + Math.floor(s() * 5);
  if (uso === 'sobrado') andares = 2;
  if (contorno.andares) andares = Math.min(contorno.andares, 30);
  const guia = rua.lado > 0 ? rua.t.par.cE : rua.t.par.cD;
  guardar({ pts, frente, y: rua.y + (guia ? 0.165 : 0), uso, andares, semente: misturar(mx, mz) % 65536, mx, mz, rua });
});

// onde as fontes não têm contorno (o miolo do centro), a testada da quadra é completada por regra: lotes de frente
// para a calçada, com semente fixa. Vão marcados com `r: 1`: não são prédios medidos.
for (const t of trechos) {
  const { tipo, g } = t.par;
  if (tipo === 'servico' || tipo === 'rodovia' || t.par.ponte) continue;
  const s = sorteio(misturar(t.est[0].x / 100, t.est[0].z / 100) ^ 0x2b7e);
  for (const lado of [1, -1]) {
    const calcada = lado > 0 ? t.par.cE : t.par.cD;
    if (!calcada) continue;
    let pos = t.est[0].s + 1 + s() * 3;
    const fim = t.est.at(-1).s - 1;
    while (pos < fim - 6) {
      const centro = Math.hypot(t.est[0].x, t.est[0].z) / 100;
      const largura = Math.min(fim - pos, centro < 900 ? 7 + s() * 11 : 8 + s() * 6);
      const fundo = centro < 900 ? 14 + s() * 14 : 9 + s() * 6;
      const recuo = centro < 900 || s() < 0.3 ? 0.15 : 3 + s() * 2.5;
      const [a, b] = [noTracado(t, pos), noTracado(t, pos + largura)];
      const [dx, dz] = [(b.x - a.x) / (Math.hypot(b.x - a.x, b.z - a.z) || 1), (b.z - a.z) / (Math.hypot(b.x - a.x, b.z - a.z) || 1)];
      // para fora da rua, do lado pedido: esquerda é (dz, -dx)
      const [nx, nz] = [dz * lado, -dx * lado];
      const perto = g + calcada + recuo;
      const canto = (p, d) => [p.x + nx * d, p.z + nz * d];
      let pts = [canto(a, perto), canto(b, perto), canto(b, perto + fundo), canto(a, perto + fundo)];
      // frente de a para b; garante o sentido anti-horário visto de cima
      let area = 0;
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        area += p[0] * q[1] - q[0] * p[1];
      });
      let frente = 0;
      if (area > 0) {
        pts = [pts[1], pts[0], pts[3], pts[2]];
        frente = 0;
      }
      const mx = (pts[0][0] + pts[2][0]) / 2;
      const mz = (pts[0][1] + pts[2][1]) / 2;
      const folga = pts.map(([x, z]) => [mx + (x - mx) * 1.12 + 0, mz + (z - mz) * 1.12]);
      const minha = viaPerto(mx, mz, (q) => q.par.tipo !== 'servico');
      if (b.x !== a.x || b.z !== a.z) {
        // fora do centro só completa vão entre casas de verdade: campo aberto continua campo
        const vizinhos = () => {
          let n = 0;
          const [ci, cj] = [Math.floor(mx / CELULA), Math.floor(mz / CELULA)];
          const vistos = new Set();
          for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) for (const o of gradePredios.get(`${i},${j}`) ?? []) if (!o.regra && !vistos.has(o) && Math.hypot(o.mx - mx, o.mz - mz) < 45) n += vistos.add(o) ? 1 : 0;
          return n;
        };
        if (minha && minha.t === t && !invasao(pts) && !ocupado(folga) && (centro < 1000 || vizinhos() >= 2)) {
          const r = s();
          const uso = centro < 700 ? (r < 0.45 ? 'predio' : r < 0.9 ? 'comercio' : 'sobrado') : centro < 1500 ? (r < 0.15 ? 'predio' : r < 0.45 ? 'comercio' : r < 0.7 ? 'sobrado' : 'casa') : r < 0.25 ? 'sobrado' : 'casa';
          const andares = uso === 'predio' ? (centro < 700 ? 4 + Math.floor(s() ** 2 * 14) : 3 + Math.floor(s() * 4)) : uso === 'comercio' ? 1 + Math.floor(s() * 2.6) : uso === 'sobrado' ? 2 : 1;
          const y = alturaNoTrecho(t, pos + largura / 2) + 0.165;
          guardar({ pts, frente, y, uso, andares, semente: misturar(mx, mz) % 65536, mx, mz, regra: 1, rua: { t, lado, y, s: pos + largura / 2 } });
          contagem.porRegra++;
        }
      }
      pos += largura + (centro < 900 ? (s() < 0.8 ? 0 : 3 + s() * 3) : 1.5 + s() * 3);
    }
  }
}

// entrada de carro: guia rebaixada em frente, onde a frente dá para a calçada
for (const predio of predios) {
  const { pts, frente, uso } = predio;
  const s = sorteio(predio.semente ^ 0x77aa);
  const chance = { casa: 0.75, sobrado: 0.8, predio: 1, comercio: 0.2, posto: 1, galpao: 0.8, mercado: 0.6 }[uso] ?? 0.15;
  const [p, q] = [pts[frente], pts[(frente + 1) % pts.length]];
  const f = 0.3 + s() * 0.4;
  const [ex, ez] = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  const v = viaPerto(ex, ez);
  if (!v || s() >= chance) continue;
  const guia = v.lado > 0 ? v.t.par.cE : v.t.par.cD;
  if (!guia || v.d - v.t.par.g - guia > 9) continue;
  const largura = uso === 'casa' || uso === 'sobrado' ? 3.2 : uso === 'posto' ? 7 : 4.2;
  const [ini, fim] = [v.t.est[0].s + 3 + largura / 2, v.t.est.at(-1).s - 3 - largura / 2];
  const livre = v.t.reb.every((r) => r.lado !== v.lado || Math.abs(r.s - v.s) > (r.largura + largura) / 2 + 1.2);
  if (v.s > ini && v.s < fim && livre) v.t.reb.push({ s: v.s, largura, lado: v.lado });
}

// ── defeitos da pista: buraco, remendo, tampa afundada, lombada e valeta, sorteados com semente fixa ──
const lombadasDoMapa = extras.filter((e) => e.type === 'node' && e.tags?.traffic_calming).map((e) => projetar(e.lat, e.lon));
for (const t of trechos) {
  const s = sorteio(misturar(t.est[0].x / 100, t.est[0].z / 100) ^ 0x51f3);
  const [ini, fim] = [t.est[0].s, t.est.at(-1).s];
  const { tipo, piso, g, faixas } = t.par;
  const comprimento = fim - ini;
  const livre = (pos, meia) => pos - meia > ini + 0.8 && pos + meia < fim - 0.8 && t.def.every((d) => Math.abs(d.s - pos) > d.meia + meia + 0.6);
  const por = (d) => livre(d.s, d.meia) && t.def.push(d);
  for (const [x, z] of lombadasDoMapa) {
    const v = viaPerto(x, z);
    if (v && v.t === t && v.d < 3) por({ tipo: 'lombada', s: v.s, lado: 0, a: 370, b: 0, h: 80, meia: 1.85 });
  }
  const na = nos.get(t.a);
  const nb = nos.get(t.b);
  if (tipo === 'rua' && piso === 'asfalto') {
    // valeta na boca da rua menor, atravessando-a, onde ela encontra uma via maior
    for (const [no, pos] of [[na, ini + 1.2], [nb, fim - 1.2]]) {
      if (no.bracos.length > 2 && no.bracos.some((b) => PESO[b.t.par.tipo] >= 2) && s() < 0.6 && comprimento > 12) t.def.push({ tipo: 'valeta', s: pos, lado: 0, a: 130, b: 0, h: 55, meia: 0.65 });
    }
    if (comprimento > 110 && s() < 0.3) por({ tipo: 'lombada', s: ini + comprimento * (0.3 + s() * 0.4), lado: 0, a: 370, b: 0, h: 80, meia: 1.85 });
  }
  if (tipo === 'rodovia') continue;
  const taxa = piso === 'terra' ? { buraco: 1.6, remendo: 0, tampa: 0 } : tipo === 'rua' ? { buraco: 0.35, remendo: 1.1, tampa: 0.7 } : tipo === 'servico' ? { buraco: 0.5, remendo: 0.5, tampa: 0.2 } : { buraco: 0.1, remendo: 0.8, tampa: 0.7 };
  const quantos = (porCem) => {
    const media = (porCem * comprimento) / 100;
    return Math.floor(media) + (s() < media % 1 ? 1 : 0);
  };
  const util = g - 0.9;
  for (let i = quantos(taxa.buraco); i > 0; i--) {
    const raio = 0.24 + s() * (piso === 'terra' ? 0.45 : 0.26);
    por({ tipo: 'buraco', s: ini + s() * comprimento, lado: Math.round((s() * 2 - 1) * (util - raio) * 100), a: Math.round(raio * 100), b: 0, h: Math.round(30 + s() * 45), meia: raio * 1.2 });
  }
  for (let i = quantos(taxa.remendo); i > 0; i--) {
    const atravessa = s() < 0.25;
    const [l, c] = atravessa ? [util * 2 - 0.4, 0.7 + s() * 0.5] : [1 + s() * 1.4, 1.2 + s() * 2.6];
    por({ tipo: 'remendo', s: ini + s() * comprimento, lado: atravessa ? 0 : Math.round((s() * 2 - 1) * (util - l / 2) * 100), a: Math.round(l * 100), b: Math.round(c * 100), h: Math.round((s() < 0.7 ? 1 : -1) * (7 + s() * 9)), meia: c / 2 });
  }
  for (let i = quantos(taxa.tampa); i > 0; i--) {
    por({ tipo: 'tampa', s: ini + s() * comprimento, lado: Math.round((faixas > 1 ? (s() < 0.5 ? -1 : 1) * (0.9 + s() * 1.2) : (s() - 0.5) * 2) * 100), a: 30, b: 0, h: Math.round(10 + s() * 18), meia: 0.4 });
  }
}

// ───────────────────────────── blocos ─────────────────────────────

const CODIGO_DEFEITO = { buraco: 0, remendo: 1, tampa: 2, lombada: 3, valeta: 4 };
const blocos = new Map();
const blocoDe = (x, z) => {
  const [i, j] = [Math.floor(x / LADO), Math.floor(z / LADO)];
  if (i < I0 || i > I1 || j < J0 || j > J1) return null;
  const k = `${i}_${j}`;
  return blocos.get(k) ?? blocos.set(k, { i, j, nomes: [], vias: [], cruzamentos: [], predios: [], arvores: [] }).get(k);
};
const MAX_INTERVALOS = 12;
let pecas = 0;
for (const t of trechos) {
  for (let i0 = 0; i0 < t.est.length - 1; i0 += MAX_INTERVALOS) {
    const est = t.est.slice(i0, i0 + MAX_INTERVALOS + 1);
    const meio = est[est.length >> 1];
    const b = blocoDe(meio.x / 100, meio.z / 100);
    if (!b) continue;
    const [ox, oz] = [b.i * LADO * 100, b.j * LADO * 100];
    const [sa, sb] = [est[0].s, est.at(-1).s];
    let nome = b.nomes.indexOf(t.par.nome);
    if (nome < 0) nome = b.nomes.push(t.par.nome) - 1;
    const p = t.par;
    b.vias.push({
      t: t.id, k: p.tipo, g: Math.round(p.g * 100), c: [Math.round(p.cE * 100), Math.round(p.cD * 100)], m: p.mao, f: p.faixas, p: p.piso, n: nome,
      s: Math.round(sa * 100),
      // o que há em cada ponta: 1 cruzamento, 2 faixa de pedestre, 4 linha de pare
      x: [i0 === 0 ? 1 | (t.ba.faixa * 2) | (t.ba.pare * 4) : 0, i0 + MAX_INTERVALOS >= t.est.length - 1 ? 1 | (t.bb.faixa * 2) | (t.bb.pare * 4) : 0],
      // estações: x, z (cm dentro do bloco), y (cm acima da base do relevo) e rumo (décimos de milésimo de radiano)
      e: est.flatMap((q) => [q.x - ox, q.z - oz, q.y, q.r]),
      d: est.slice(1).map((q, i) => Math.round((q.s - est[i].s) * 100)),
      r: t.reb.filter((r) => r.s + r.largura / 2 + 0.7 > sa && r.s - r.largura / 2 - 0.7 < sb).flatMap((r) => [Math.round(r.s * 100), Math.round(r.largura * 100), r.lado]),
      q: t.def.filter((d) => d.s - d.meia > sa + 0.3 && d.s + d.meia < sb - 0.3).flatMap((d) => [CODIGO_DEFEITO[d.tipo], Math.round(d.s * 100), d.lado, d.a, d.b, d.h]),
    });
    pecas++;
  }
}
for (const no of nos.values()) {
  const b = blocoDe(no.x, no.z);
  if (!b) continue;
  const [ox, oz] = [b.i * LADO * 100, b.j * LADO * 100];
  b.cruzamentos.push({
    x: Math.round(no.x * 100) - ox, z: Math.round(no.z * 100) - oz, y: Math.round(no.y * 100), s: no.sinal,
    b: no.bracos.map((q) => {
      const p = q.t.par;
      let nome = b.nomes.indexOf(p.nome);
      if (nome < 0) nome = b.nomes.push(p.nome) - 1;
      return { e: [q.est.x - ox, q.est.z - oz, q.est.y, q.est.r], sai: q.sai, k: p.tipo, g: Math.round(p.g * 100), c: [Math.round(p.cE * 100), Math.round(p.cD * 100)], m: p.mao, f: p.faixas, p: p.piso, n: nome, fx: q.faixa, pr: q.pare, i: Math.round(q.rampa * 1e4) };
    }),
  });
}
for (const p of predios) {
  const b = blocoDe(p.mx, p.mz);
  if (!b) continue;
  const [ox, oz] = [b.i * LADO * 100, b.j * LADO * 100];
  b.predios.push({ p: p.pts.flatMap(([x, z]) => [Math.round(x * 100) - ox, Math.round(z * 100) - oz]), f: p.frente, y: Math.round(p.y * 100), u: p.uso, a: p.andares, s: p.semente, ...(p.regra && { r: 1 }) });
}
for (const [x, z] of arvores) {
  const b = blocoDe(x, z);
  const v = viaPerto(x, z);
  if (b && (!v || v.d > v.t.par.g + 0.4)) b.arvores.push(Math.round(x * 100) - b.i * LADO * 100, Math.round(z * 100) - b.j * LADO * 100);
}

if (process.env.IMONT_DIAG) {
  // ajuda a escolher o recorte: desnível, ruas e semáforos em cada janela de 3 x 3 blocos perto do centro
  for (let j = -5; j <= 2; j++) {
    for (let i = -5; i <= 2; i++) {
      const dentroDe = (x, z) => x >= i * LADO && x < (i + 3) * LADO && z >= j * LADO && z < (j + 3) * LADO;
      const ns = [...nos.values()].filter((n) => dentroDe(n.x, n.z));
      const ys = ns.map((n) => n.y);
      let maior = 0;
      for (const t of trechos) for (let k = 1; k < t.est.length; k++) if (dentroDe(t.est[k].x / 100, t.est[k].z / 100)) maior = Math.max(maior, Math.abs(t.est[k].y - t.est[k - 1].y) / 100 / (t.est[k].s - t.est[k - 1].s));
      console.log(i, j, 'nós', ns.length, 'sinais', ns.filter((n) => n.sinal).length, 'mão única', new Set(trechos.filter((t) => t.par.mao && dentroDe(t.est[0].x / 100, t.est[0].z / 100)).map((t) => t.par.nome)).size, 'desnível', (Math.max(...ys) - Math.min(...ys)).toFixed(0), 'rampa máx', (maior * 100).toFixed(0) + '%', 'prédios', predios.filter((p) => dentroDe(p.mx, p.mz)).length);
    }
  }
}

await rm(saida, { recursive: true, force: true });
await mkdir(saida, { recursive: true });
let bytes = 0;
for (const [k, b] of blocos) {
  const texto = JSON.stringify({ v: 1, ...b });
  bytes += texto.length;
  await writeFile(join(saida, `b_${k}.json`), texto);
}
await writeFile(join(saida, 'relevo.bin'), Buffer.from(relevo.cm.buffer));
// ponto de partida: no meio de uma rua comum, perto do meio da área gravada
const [cx, cz] = [((I0 + I1 + 1) * LADO) / 2, ((J0 + J1 + 1) * LADO) / 2];
const inicio = viaPerto(cx, cz, (t) => t.par.tipo === 'rua' || t.par.tipo === 'coletora') ?? viaPerto(cx, cz);
const indice = {
  v: 1,
  lado: LADO,
  origem: ORIGEM,
  convencao: 'metros; Y para cima; leste = +X; norte = -Z',
  blocos: [...blocos.keys()].sort(),
  relevo: { x0: relevo.x0, z0: relevo.z0, passo: PASSO_RELEVO, nx: relevo.nx, nz: relevo.nz, base: relevo.base },
  creditos: ['© colaboradores do OpenStreetMap (ODbL)', 'Contornos de prédios: Microsoft Global ML Building Footprints (ODbL)', 'Relevo: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, cedido pela União Europeia e pela ESA'],
};
if (inicio) {
  const e = inicio.t.est;
  const k = e.findIndex((q) => q.s >= inicio.s);
  const [a, b] = [e[Math.max(0, k - 1)], e[Math.max(1, k)]];
  // na mão direita: meia faixa para a direita do eixo
  const rumo = Math.atan2(b.x - a.x, b.z - a.z);
  const fora = Math.min(inicio.t.par.g - 2.4, 1.6);
  indice.partida = { x: Math.round((inicio.px - Math.cos(rumo) * fora) * 100) / 100, z: Math.round((inicio.pz + Math.sin(rumo) * fora) * 100) / 100, rumo: Math.round(rumo * 1000) / 1000 };
}
await writeFile(join(saida, 'indice.json'), JSON.stringify(indice));

const soma = (f) => [...blocos.values()].reduce((s, b) => s + f(b), 0);
console.log(`trechos ${trechos.length}, nós ${nos.size}, peças gravadas ${pecas}, cruzamentos ${soma((b) => b.cruzamentos.length)}, prédios ${soma((b) => b.predios.length)}`);
console.log('prédios:', JSON.stringify(contagem));
console.log(`blocos ${blocos.size}: ${(bytes / 1024).toFixed(0)} KB; relevo ${(relevo.cm.byteLength / 1024).toFixed(0)} KB (${relevo.nx} x ${relevo.nz}, base ${relevo.base} m)`);
console.log('partida:', JSON.stringify(indice.partida));
