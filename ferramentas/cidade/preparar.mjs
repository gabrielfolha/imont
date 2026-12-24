// Transforma as fontes abertas em blocos compactos para o jogo: public/cidade/.
// Uso: node ferramentas/cidade/preparar.mjs <pasta das fontes> <i0> <j0> <i1> <j1>
//   os quatro números são os blocos a gravar (lado de 200 m, bloco i,j cobre x de i*200 a (i+1)*200 e z de j*200 a (j+1)*200)
// O que sai: indice.json, relevo.bin e um b_<i>_<j>.json por bloco. O formato está descrito em src/real/formato.ts.
// Dos dados do OpenStreetMap ficam só a forma, o nome da rua, o TIPO de cada ponto e o nome do lugar aberto ao público, que passa
// antes por letreiros.mjs: telefone, site e qualquer dado de pessoa são descartados aqui e nunca chegam ao repositório.
// IMONT_CADASTRO=<arquivo .csv> liga o Cadastro Nacional de Endereços (enderecos.mjs): andares, tipo do comércio e obras de
// verdade. O arquivo fica fora do repositório; sem a variável a cidade sai só com os contornos.
// IMONT_MEDIDO=<pasta> liga o que foi medido de cima (medido.mjs, em-pe.mjs): contorno de cada telhado e altura de cada prédio.
// Também fica fora do repositório; sem ela os contornos são só os do OpenStreetMap e da Microsoft e a altura é por regra.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAIXA, LADO, ORIGEM, grausDe, projetar } from './lugar.mjs';
import { donoDe, noCampus, siglaDe } from './donos.mjs';
import { casar, lerCadastro, noTrecho, repartir, tipoDoNome } from './enderecos.mjs';
import { geminadas } from './geminadas.mjs';
import { chapa as chapaDe, forma, pintar, restos, torres as torresDe } from './em-pe.mjs';
import { abrirMedidas, andaresPela, coberto, fundir, metros, telhadoDe } from './medido.mjs';
import { area as areaDe, caixaDe, casco, cortarEm, dentro, finura, limpar, tirarCaixa } from './recorte.mjs';
import { semAcento } from './letreiros.mjs';
import { lerGeoTiff } from './tiff.mjs';
import './ler-jogo.mjs';

const { tipoDoMapa } = await import('../../src/marcos/ramo.ts');
const { MARCOS } = await import('../../src/marcos/index.ts');
const { meioDaCaixa, vistoEm } = await import('../../src/real/vistos.ts');

const [pasta, ...numeros] = process.argv.slice(2);
if (!pasta || numeros.length !== 4) throw new Error('uso: preparar.mjs <pasta> <i0> <j0> <i1> <j1>');
const [I0, J0, I1, J1] = numeros.map(Number);
const saida = process.env.IMONT_SAIDA ?? fileURLToPath(new URL('../../public/cidade/', import.meta.url));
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
// Largura de guia a guia de cidade do interior, em metros: [mão dupla, mão única]. Faixa de rolamento de 2,75 m e vaga
// junto à guia de 2,1 m: numa residencial de 7,2 m, com carro parado dos dois lados, passa um carro por vez.
const FAIXA = 2.75;
const VAGA = 2.1;
const CLASSES = {
  trunk: { tipo: 'rodovia', calcada: 0 },
  trunk_link: { tipo: 'rodovia', calcada: 0 },
  primary: { tipo: 'avenida', calcada: 2.5, largura: [9.6, 7.6] },
  primary_link: { tipo: 'avenida', calcada: 2, largura: [7, 4.5] },
  secondary: { tipo: 'avenida', calcada: 2.5, largura: [9.6, 7.6] },
  secondary_link: { tipo: 'avenida', calcada: 2, largura: [7, 4.5] },
  tertiary: { tipo: 'coletora', calcada: 2.2, largura: [8.8, 7.6] },
  tertiary_link: { tipo: 'coletora', calcada: 2, largura: [7, 4.5] },
  unclassified: { tipo: 'rua', calcada: 2, largura: [7.2, 6.2] },
  residential: { tipo: 'rua', calcada: 2, largura: [7.2, 6.2] },
  living_street: { tipo: 'rua', calcada: 1.8, largura: [6, 5] },
  service: { tipo: 'servico', calcada: 0 },
  track: { tipo: 'servico', calcada: 0 },
};
/** Importância da via, para preferencial e valeta. */
const PESO = { rodovia: 4, avenida: 3, coletora: 2, rua: 1, servico: 0 };

/** `longe`: a quantos metros do marco zero a via começa. */
function parametros(tags, longe = 1e9) {
  let c = CLASSES[tags.highway];
  if (!c || tags.area === 'yes' || tags.access === 'no') return null;
  // rodovia é rodovia, chame o mapa de primary, secondary ou o que for: tem número de estrada (BR-, PR-, PRC-) ou
  // "Rodovia" no nome. Sai com acostamento, sem calçada, sem vaga e sem carro parado. A via lateral dela continua rua,
  // mas também sem vaga: ali ninguém estaciona.
  const nomeDaVia = typeof tags.name === 'string' ? tags.name : '';
  const estrada = /\b(BR|PRC?|PRT)-? ?\d/.test(String(tags.ref ?? '')) || /^Rodovia\b/i.test(nomeDaVia);
  const lateral = /\bVia Lateral\b/i.test(nomeDaVia);
  if (estrada && c.tipo !== 'servico') c = CLASSES.trunk;
  const rotatoria = tags.junction === 'roundabout' || tags.junction === 'circular';
  const mao = rotatoria || tags.oneway === 'yes' || tags.oneway === '-1' ? 1 : 0;
  // faixas que a regra supõe quando o mapa não diz: duas, ou uma na rua de mão única
  // (na avenida e na coletora de mão única do centro, até 1,5 km, também uma só: uma faixa larga com estacionamento
  // é mais fiel do que duas sem vaga; longe do centro, duas)
  const supostas = c.tipo === 'servico' ? 1 : mao && (c.tipo === 'rua' || (longe < 1500 && (c.tipo === 'avenida' || c.tipo === 'coletora'))) ? 1 : 2;
  const faixas = limitar(Number(tags.lanes) || supostas, 1, 4);
  let largura;
  // rodovia: faixas de 3,6 m e acostamento asfaltado, de 2,5 m de cada lado na pista simples; na alça e na pista de
  // mão única, 1,6 m à direita e 0,6 m à esquerda (as mesmas medidas que o jogo usa para pintar a linha de bordo)
  if (c.tipo === 'rodovia') largura = faixas * 3.6 + (mao ? 2.2 : 5);
  else if (c.tipo === 'servico') largura = tags.service === 'alley' || tags.service === 'driveway' ? 3.2 : 4.5;
  else if (rotatoria) largura = 6.5;
  else {
    // o que o mapa diz manda: largura medida, número de faixas e onde se pode parar
    const alca = tags.highway.endsWith('_link');
    if (alca) largura = c.largura[mao];
    // mão única: uma faixa e vaga dos dois lados (6,2 m) ou as faixas e uma fila de vagas; mão dupla: a tabela, mais as faixas além de duas
    // mão única de uma faixa só (Ivaí, Paraná, Iguaçu): uma faixa de 3,3 m e vaga de um lado, não dos dois. Com 6,2 m
    // a rua parecia de mão dupla e ninguém sabia qual era a contramão.
    else if (mao) largura = faixas === 1 ? (c.tipo === 'rua' ? 3.3 : 3.6) + VAGA : faixas * FAIXA + VAGA;
    // mão dupla com quatro faixas ou mais é avenida de passagem: faixas de 3,1 m e nada de fila de vagas na conta
    else largura = faixas >= 4 ? faixas * 3.1 + 0.6 : c.largura[0] + Math.max(0, faixas - 2) * FAIXA;
    const parar = (lado) => tags[`parking:${lado}`] ?? tags['parking:both'] ?? tags[`parking:lane:${lado}`] ?? tags['parking:lane:both'];
    const lados = ['left', 'right'].map(parar);
    if (lados.every((v) => v !== undefined)) largura = faixas * FAIXA + 0.5 + lados.filter((v) => v !== 'no' && v !== 'separate').length * VAGA;
    largura = Math.max(largura, faixas * FAIXA + 0.5);
    if (lateral) largura = faixas * 3.1 + 0.6;
  }
  const medida = Number.parseFloat(tags.width);
  if (medida > 2.5 && medida < 25) largura = medida;
  const piso = PISOS[tags.surface] ?? (tags.highway === 'track' ? 'terra' : 'asfalto');
  const calcada = tags.sidewalk === 'no' || piso === 'terra' ? 0 : c.calcada;
  // no anel de rotatória a ilha fica à esquerda de quem roda: guia e grama, sem calçada
  return { tipo: c.tipo, g: Math.round(largura * 50) / 100, cE: rotatoria ? 0.3 : calcada, cD: calcada, mao, faixas, piso, nome: typeof tags.name === 'string' ? tags.name : '', inverter: tags.oneway === '-1', ponte: tags.bridge ? 1 : 0, rot: rotatoria ? 1 : 0, semVaga: lateral || rotatoria || tags.highway.endsWith('_link') || c.tipo === 'rodovia' ? 1 : 0 };
}
const assinatura = (p) => [p.tipo, p.g, p.cE, p.cD, p.mao, p.faixas, p.piso, p.nome, p.ponte, p.rot, p.semVaga].join('|');

const brutas = [...(await lerJson('ruas.json')), ...(await lerJson('extras.json')).filter((e) => e.type === 'way' && e.tags?.highway)];
const chave = (p) => `${p.lat},${p.lon}`;
const uso = new Map();
const vias = [];
for (const w of brutas) {
  const comeco = w.geometry?.[0] && projetar(w.geometry[0].lat, w.geometry[0].lon);
  const par = w.tags && parametros(w.tags, comeco ? Math.hypot(comeco[0], comeco[1]) : 1e9);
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

// ── rotatórias pequenas: o anel inteiro vira um nó só, redondo, com a ilha no meio ──
// No mapa a rotatória é um anel de mão única (junction=roundabout) com as ruas chegando em pontos diferentes dele.
// Quando o anel é fechado e pequeno (raio do eixo até 14 m) ele não cabe como rua: cada chegada comeria um pedaço.
// Então o anel some e todas as ruas dele passam a chegar a um nó no centro, que o jogo desenha como praça redonda de
// asfalto com ilha de guia e grama. As rotatórias grandes continuam sendo rua em anel, sem calçada por dentro.
const rotatorias = new Map();
{
  const doAnel = new Map();
  for (const t of trechos) if (t.par.rot) for (const k of [t.a, t.b]) (doAnel.get(k) ?? doAnel.set(k, []).get(k)).push(t);
  const visto = new Set();
  let juntadas = 0;
  for (const semente of trechos) {
    if (!semente.par.rot || visto.has(semente)) continue;
    const grupo = [];
    const fila = [semente];
    visto.add(semente);
    while (fila.length) {
      const t = fila.pop();
      grupo.push(t);
      for (const k of [t.a, t.b]) for (const q of doAnel.get(k)) if (!visto.has(q)) fila.push(q) && visto.add(q);
    }
    const chaves = new Set(grupo.flatMap((t) => [t.a, t.b]));
    const fechado = [...chaves].every((k) => doAnel.get(k).length === 2);
    const pts = grupo.flatMap((t) => t.pts.slice(1));
    const [x, z] = [pts.reduce((m, q) => m + q[0], 0) / pts.length, pts.reduce((m, q) => m + q[1], 0) / pts.length];
    const raios = pts.map((q) => Math.hypot(q[0] - x, q[1] - z));
    const raio = raios.reduce((m, r) => m + r, 0) / raios.length;
    // tem de ser redonda de verdade: o anel oval ou comprido continua sendo rua
    if (!fechado || raio > 14 || Math.max(...raios) - Math.min(...raios) > 3.5) continue;
    const meia = Math.min(3.4, Math.max(2.9, raio * 0.42));
    const no = { k: `rotatoria ${rotatorias.size}`, x, z, raio: raio + meia, ilha: Math.max(1.8, raio - meia) };
    rotatorias.set(no.k, no);
    // os nós colados na praça (a ilha de canalização da entrada, a ligação curta logo antes do anel) entram nela: um
    // cruzamento a menos de 5 m do asfalto da rotatória punha guia e canteiro dentro da pista de quem roda
    for (const t of trechos) {
      for (const [k, p] of [[t.a, t.pts[0]], [t.b, t.pts.at(-1)]]) if (!chaves.has(k) && !rotatorias.has(k) && Math.hypot(p[0] - x, p[1] - z) < no.raio + 5) chaves.add(k);
    }
    for (const t of trechos) {
      if (chaves.has(t.a)) t.a = no.k;
      if (chaves.has(t.b)) t.b = no.k;
    }
    juntadas++;
  }
  // o anel some; quem ligava dois pontos do mesmo anel (um retorno curto) some junto
  trechos = trechos.filter((t) => !(t.par.rot && rotatorias.has(t.a)) && !(t.a === t.b && rotatorias.has(t.a)));
  console.log(`rotatórias: ${juntadas} pequenas viraram praça redonda com ilha; as outras continuam em anel`);
}

// ── a chegada do trevo não tem vaga ──
// A alça que o mapa não marca como alça é a avenida de mão única sem nome. A entrada e a saída do anel e da rodovia, quando são uma
// pista só de menos de 100 m, também: quem para ali tranca o trevo. Vale trecho a trecho, depois de emendados, para a rua não mudar.
{
  const passagem = new Set(trechos.filter((t) => t.par.rot || t.par.tipo === 'rodovia').flatMap((t) => [t.a, t.b]));
  const metros = (t) => t.pts.reduce((m, p, i) => (i ? m + Math.hypot(p[0] - t.pts[i - 1][0], p[1] - t.pts[i - 1][1]) : 0), 0);
  let alcas = 0;
  for (const t of trechos) {
    const p = t.par;
    if (!p.mao || p.semVaga || p.tipo === 'servico') continue;
    const chega = passagem.has(t.a) || passagem.has(t.b);
    if (!(!p.nome && ['avenida', 'coletora'].includes(p.tipo)) && !(chega && (!p.nome || (p.faixas === 1 && metros(t) < 100)))) continue;
    t.par = { ...p, semVaga: 1 };
    alcas++;
  }
  console.log(`alças e chegadas de trevo sem vaga: ${alcas}`);
}

// ── cruzamentos largos: dois nós colados viram um só ──
// Onde uma rua cruza uma avenida de duas pistas (ou uma avenida larga com a marginal ao lado), o mapa tem um nó em cada
// pista e uma ligação de poucos metros entre eles. Essa ligação é mais curta que a largura das ruas que ela corta: as
// bocas cairiam dentro do asfalto da outra e as esquinas se atropelariam. Então os nós se juntam num só, no meio, e a
// ligação some: fica um cruzamento largo, com as ruas chegando cada uma no seu lugar e o asfalto cobrindo o miolo.
const largos = new Map();
{
  const comprimento = (t) => t.pts.reduce((m, p, i) => (i ? m + Math.hypot(p[0] - t.pts[i - 1][0], p[1] - t.pts[i - 1][1]) : 0), 0);
  const doNo = new Map();
  for (const t of trechos) for (const k of [t.a, t.b]) (doNo.get(k) ?? doNo.set(k, []).get(k)).push(t);
  const lugar = (k) => {
    const t = doNo.get(k)[0];
    return t.a === k ? t.pts[0] : t.pts.at(-1);
  };
  // a maior meia largura (com a calçada) do que chega ao nó, sem contar a ligação
  const largura = (k, menos) => Math.max(0, ...doNo.get(k).filter((t) => t !== menos && t.par.tipo !== 'servico').map((t) => t.par.g + Math.max(t.par.cE, t.par.cD, 1)));
  const dono = new Map();
  const raiz = (k) => {
    while (dono.has(k)) k = dono.get(k);
    return k;
  };
  const membros = new Map();
  const curtas = trechos.filter((t) => !t.par.rot && t.par.tipo !== 'servico' && !rotatorias.has(t.a) && !rotatorias.has(t.b) && t.a !== t.b && doNo.get(t.a).length >= 3 && doNo.get(t.b).length >= 3)
    .map((t) => ({ t, l: comprimento(t) })).filter(({ t, l }) => l < 30 && l < largura(t.a, t) + largura(t.b, t) + 2.5).sort((p, q) => p.l - q.l);
  for (const { t } of curtas) {
    const [ra, rb] = [raiz(t.a), raiz(t.b)];
    if (ra === rb) continue;
    const junto = [...(membros.get(ra) ?? [ra]), ...(membros.get(rb) ?? [rb])];
    // o cruzamento largo não passa de 34 m de ponta a ponta
    if (junto.some((p) => junto.some((q) => Math.hypot(lugar(p)[0] - lugar(q)[0], lugar(p)[1] - lugar(q)[1]) > 34))) continue;
    dono.set(rb, ra);
    membros.set(ra, junto);
    membros.delete(rb);
  }
  let n = 0;
  const novo = new Map();
  for (const [, lista] of membros) {
    const k = `largo ${n++}`;
    largos.set(k, { x: lista.reduce((m, p) => m + lugar(p)[0], 0) / lista.length, z: lista.reduce((m, p) => m + lugar(p)[1], 0) / lista.length });
    for (const p of lista) novo.set(p, k);
  }
  for (const t of trechos) {
    t.a = novo.get(t.a) ?? t.a;
    t.b = novo.get(t.b) ?? t.b;
  }
  const antes = trechos.length;
  trechos = trechos.filter((t) => !(t.a === t.b && largos.has(t.a)));
  // a alça de conversão curta, sem nome e de mão única, que sai de um cruzamento largo e volta para a rua ali ao lado:
  // o mapa a desenha a poucos metros da avenida, e com a largura das duas ela caía por cima da pista. Quem vira, vira
  // pelo próprio cruzamento.
  {
    const total = trechos.length;
    trechos = trechos.filter((t) => {
      if (t.par.nome || !t.par.mao || t.par.tipo === 'servico' || t.par.rot || comprimento(t) >= 60) return true;
      const [la, lb] = [largos.get(t.a), largos.get(t.b)];
      if (!la === !lb) return true;
      const [meio, ponta] = la ? [la, t.pts.at(-1)] : [lb, t.pts[0]];
      return Math.hypot(ponta[0] - meio.x, ponta[1] - meio.z) > 45;
    });
    console.log(`alças curtas engolidas por cruzamento largo: ${total - trechos.length}`);
  }
  console.log(`cruzamentos largos: ${largos.size} (nós colados que viraram um só); ${antes - trechos.length} ligações curtas sumiram dentro deles`);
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

// ── a rua nunca é mais larga que o vão entre as fachadas de verdade ──
// Em cada trecho mede-se, de um lado e do outro do eixo, até onde está o prédio mais perto (contornos reais das duas
// fontes). A mediana desses vãos, menos as duas calçadas, é o teto da largura: quem passa dele encolhe, primeiro a
// pista (até o mínimo de passar) e depois as calçadas.
{
  const amostras = new Map();
  const por = (x, z) => {
    const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
    (amostras.get(k) ?? amostras.set(k, []).get(k)).push(x, z);
  };
  const aneis = [
    ...(await lerJson('predios_osm.json')).filter((e) => e.geometry?.length > 3).map((e) => e.geometry.map((q) => projetar(q.lat, q.lon))),
    ...(await readFile(join(pasta, 'predios_ms.geojsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l).geometry.coordinates[0].map(([lon, lat]) => projetar(lat, lon))),
  ];
  for (const anel of aneis) {
    for (let i = 0; i + 1 < anel.length; i++) {
      const [a, b] = [anel[i], anel[i + 1]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
      for (let k = 0; k < n; k++) por(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n);
    }
  }
  const ateFachada = (x, z, dx, dz, lado) => {
    let menor = Infinity;
    const [ci, cj] = [Math.floor(x / 20), Math.floor(z / 20)];
    for (let j = cj - 2; j <= cj + 2; j++) {
      for (let i = ci - 2; i <= ci + 2; i++) {
        const l = amostras.get(`${i},${j}`);
        if (!l) continue;
        for (let k = 0; k < l.length; k += 2) {
          const [ex, ez] = [l[k] - x, l[k + 1] - z];
          if (Math.abs(ex * dx + ez * dz) > 3) continue;
          const fora = (ex * dz - ez * dx) * lado;
          if (fora > 1 && fora < menor) menor = fora;
        }
      }
    }
    return menor;
  };
  // cada trecho passa a ter as suas medidas
  for (const t of trechos) t.par = { ...t.par, regra: t.par.g * 2, calcadaRegra: t.par.cE || t.par.cD };

  // ── a rua inteira tem uma largura só ──
  // O número de faixas muda de quadra em quadra no mapa, e a regra faria a rua abrir e fechar. Trechos ligados e com
  // o mesmo nome ficam com a largura mais comum entre eles (pesada pelo comprimento); só um pedaço de mais de uma
  // quadra (180 m) com outra medida fica com a dele.
  const porNo = new Map();
  for (const t of trechos) for (const k of [t.a, t.b]) (porNo.get(k) ?? porNo.set(k, []).get(k)).push(t);
  const espalhar = (inicio, igual, visto) => {
    const grupo = [];
    const fila = [inicio];
    visto.add(inicio);
    while (fila.length) {
      const t = fila.pop();
      grupo.push(t);
      for (const o of [t.a, t.b].flatMap((k) => porNo.get(k))) if (o !== t && igual(o) && !visto.has(o)) fila.push((visto.add(o), o));
    }
    return grupo;
  };
  /** Iguala uma medida (`ler`/`por`) ao longo de cada rua. */
  const igualar = (ler, por) => {
    const vistos = new Set();
    for (const t of trechos) {
      const p = t.par;
      if (vistos.has(t) || !p.nome || p.tipo === 'servico' || p.tipo === 'rodovia') continue;
      const rua = espalhar(t, (o) => o.par.nome === p.nome && o.par.mao === p.mao && o.par.tipo !== 'servico', vistos);
      const peso = new Map();
      for (const o of rua) peso.set(ler(o.par), (peso.get(ler(o.par)) ?? 0) + o.fino.comprimento);
      const comum = [...peso].sort((x, y) => y[1] - x[1])[0][0];
      const dentro = new Set();
      for (const o of rua) {
        if (dentro.has(o) || ler(o.par) === comum) continue;
        const pedaco = espalhar(o, (q) => rua.includes(q) && ler(q.par) === ler(o.par), dentro);
        if (pedaco.reduce((m, q) => m + q.fino.comprimento, 0) < 180) for (const q of pedaco) por(q.par, comum);
      }
    }
  };
  const acertarFaixas = () => {
    for (const t of trechos) if (t.par.tipo !== 'servico' && t.par.tipo !== 'rodovia') t.par.faixas = Math.max(1, Math.min(t.par.faixas, Math.floor((t.par.g * 2 - 0.5) / FAIXA)));
  };
  igualar((p) => p.g, (p, v) => (p.g = v));
  acertarFaixas();

  /** Encolhe a rua para caber no vão dela: a calçada volta à medida da regra, depois a pista perde até 1,5 m e por fim a calçada vai até 1,5 m. */
  const apertar = (p) => {
    const por = (c) => {
      if (p.cE) p.cE = Math.round(c * 100) / 100;
      if (p.cD) p.cD = Math.round(c * 100) / 100;
    };
    const atual = p.cE || p.cD;
    if (!atual) return;
    por(Math.max(p.calcadaRegra, Math.min(atual, (p.vao - p.g * 2) / 2)));
    if (p.g * 2 + p.cE + p.cD <= p.vao) return;
    const minima = Math.max(p.faixas * FAIXA + (p.mao ? 1.6 : 0.5), p.regra - 1.5);
    p.g = Math.round(Math.min(p.g * 2, Math.max(minima, p.vao - p.calcadaRegra * 2)) * 50) / 100;
    por(Math.max(1.5, Math.min(p.calcadaRegra, (p.vao - p.g * 2) / 2)));
  };
  let [medidos, apertados, alargados] = [0, 0, 0];
  for (const t of trechos) {
    t.par.antes = t.par.g * 2;
    const p = t.par;
    if (p.tipo === 'servico' || p.tipo === 'rodovia') continue;
    const vaos = [];
    for (let s = 8; s < t.fino.comprimento - 8; s += 6) {
      const q = noTracado(t, s);
      const [e, d] = [ateFachada(q.x, q.z, q.dx, q.dz, 1), ateFachada(q.x, q.z, q.dx, q.dz, -1)];
      if (e < 22 && d < 22) vaos.push(e + d);
    }
    if (vaos.length < 3) continue;
    medidos++;
    vaos.sort((a, b) => a - b);
    // a fachada mais avançada de cada quadra manda: usa-se o vão do quarto mais apertado, não o do meio
    const livre = vaos[vaos.length >> 2] - 0.3;
    p.vao = livre;
    const meio = noTracado(t, t.fino.comprimento / 2);
    const centro = Math.hypot(meio.x, meio.z) < 800;
    if (p.g * 2 + p.cE + p.cD <= livre) {
      // sobra espaço até a fachada. No centro ele é da calçada (até 3,8 m de cada lado) e, se ainda sobrar numa rua de
      // mão única, de uma segunda fila de vagas. No bairro a sobra é o quintal da frente das casas e fica como está.
      if (!centro || !p.cE || !p.cD) continue;
      let sobra = livre - (p.g * 2 + p.cE + p.cD);
      const mais = Math.min(3.8 - p.cE, sobra / 2);
      if (mais > 0.05) {
        p.cE = p.cD = Math.round((p.cE + mais) * 100) / 100;
        sobra -= mais * 2;
        alargados++;
      }
      const comDuasFilas = p.faixas * FAIXA + VAGA * 2;
      if (p.mao && p.g * 2 < comDuasFilas && sobra >= comDuasFilas - p.g * 2) p.g = Math.round(comDuasFilas * 50) / 100;
      continue;
    }
    apertados++;
    apertar(p);
  }
  // a calçada alargada e a segunda fila de vagas também valem para a rua inteira; depois, quem não cabe no próprio vão aperta
  igualar((p) => p.g, (p, v) => (p.g = v));
  igualar((p) => p.cE, (p, v) => {
    if (p.cE) p.cE = v;
    if (p.cD) p.cD = v;
  });
  for (const t of trechos) if (t.par.vao !== undefined && t.par.g * 2 + t.par.cE + t.par.cD > t.par.vao) apertar(t.par);
  acertarFaixas();
  // ── avenida de duas pistas: o canteiro do meio é um só ──
  // No mapa cada pista é uma via de mão única. A calçada de dentro de cada uma é metade do que sobra entre as duas
  // pistas (o canteiro central); sem isto ela cairia em cima do asfalto da outra.
  let canteiros = 0;
  {
    const pontos = new Map();
    for (const t of trechos) {
      if (t.par.tipo === 'servico') continue;
      for (let d = 2; d < t.fino.comprimento; d += 5) {
        const q = noTracado(t, d);
        const k = `${Math.floor(q.x / 20)},${Math.floor(q.z / 20)}`;
        (pontos.get(k) ?? pontos.set(k, []).get(k)).push({ t, ...q });
      }
    }
    for (const t of trechos) {
      const p = t.par;
      if (p.tipo === 'servico') continue;
      for (const lado of [1, -1]) {
        const achados = [];
        let amostras = 0;
        for (let d = 4; d < t.fino.comprimento - 2; d += 8) {
          const q = noTracado(t, d);
          amostras++;
          let menor = null;
          const [ci, cj] = [Math.floor(q.x / 20), Math.floor(q.z / 20)];
          for (let j = cj - 1; j <= cj + 1; j++) {
            for (let i = ci - 1; i <= ci + 1; i++) {
              for (const o of pontos.get(`${i},${j}`) ?? []) {
                if (o.t === t) continue;
                // duas ruas que saem do mesmo nó só contam como pistas lado a lado longe dele (perto, é a esquina)
                if ((o.t.a === t.a || o.t.b === t.a) && d < 14) continue;
                if ((o.t.a === t.b || o.t.b === t.b) && t.fino.comprimento - d < 14) continue;
                if (Math.abs(o.dx * q.dx + o.dz * q.dz) < 0.85 || Math.abs((o.x - q.x) * q.dx + (o.z - q.z) * q.dz) > 4) continue;
                const fora = ((o.x - q.x) * q.dz - (o.z - q.z) * q.dx) * lado;
                if (fora > 2 && fora < 16 && (!menor || fora < menor.fora) && (p.mao || o.t.par.mao || fora < p.g + o.t.par.g + 1)) menor = { fora, g: o.t.par.g, t: o.t };
              }
            }
          }
          if (menor) achados.push(menor);
        }
        // a avenida de mão dupla com outra rua colada: bastam dois pontos de medida (16 m lado a lado) para ela ceder
        // a largura que o mapa lhe dá a mais; as duas pistas de mão única continuam pedindo a metade do trecho
        const colada = !p.mao && achados.length >= 2 && achados.every((q) => q.fora < p.g + q.g + 0.5);
        if (!colada && (achados.length < 2 || achados.length < amostras * 0.5)) continue;
        achados.sort((x, y) => x.fora - y.fora);
        // a outra pista da mesma avenida: a que mais aparece ao lado; o canteiro fica deste lado
        if (!p.rot && !achados[0].t.par.rot) {
          const votos = new Map();
          for (const q of achados) votos.set(q.t, (votos.get(q.t) ?? 0) + 1);
          t.outra = [...votos].sort((x, y) => y[1] - x[1])[0][0];
          t.canteiro = lado;
        }
        const { fora, g } = achados[achados.length >> 1];
        const calcada = lado > 0 ? 'cE' : 'cD';
        if (p.g + p[calcada] + g <= fora) continue;
        if (!p.mao || !achados[0].t.par.mao) {
          // uma das duas é de mão dupla (a avenida larga com a marginal colada): o mapa dá mais largura do que cabe entre
          // os dois eixos. Cada uma fica com a sua parte do vão, com meio metro de guia entre elas, e sem calçada ali.
          t.par = { ...p };
          const sobra = fora - 0.5;
          t.par.g = Math.round(Math.max(Math.min(p.g, (sobra * p.g) / (p.g + g)), Math.max(2.4, p.faixas * 1.3)) * 100) / 100;
          t.par[calcada] = 0.25;
          canteiros++;
          continue;
        }
        // meio canteiro para cada pista, com pelo menos 80 cm (o canteiro inteiro tem de 1,6 m para cima: cabe grama e
        // árvore, e de longe se vê que são duas pistas); se a pista não deixa, é ela que cede, até 5,4 m
        const meio = Math.max(0.8, (fora - p.g - g) / 2);
        p[calcada] = Math.round(Math.min(p[calcada], meio) * 100) / 100;
        if (p.g + meio > fora / 2) p.g = Math.round(Math.max(2.7, fora / 2 - 0.8) * 100) / 100;
        canteiros++;
      }
    }
  }
  console.log(`avenidas de duas pistas: ${canteiros} lados de trecho com canteiro central no lugar da calçada de dentro`);
  console.log(`vão entre fachadas: ${medidos} trechos medidos, ${apertados} estreitados, ${alargados} com a calçada alargada no centro`);
}

// ── ligação curta entre dois cruzamentos (o lado de uma ilha de canalização): sem calçada, só a guia ──
// Num trecho de menos de 24 m entre dois cruzamentos as duas calçadas não cabem: as esquinas dos dois lados se
// encontram e a calçada acabava atravessando a pista. Fica a guia com um palmo de canteiro, como nas ilhas de verdade.
{
  const grau = new Map();
  for (const t of trechos) for (const k of [t.a, t.b]) grau.set(k, (grau.get(k) ?? 0) + 1);
  let curtas = 0;
  for (const t of trechos) {
    if (t.fino.comprimento >= 24 || t.par.tipo === 'servico' || t.par.tipo === 'rodovia' || t.par.rot) continue;
    if (grau.get(t.a) < 3 || grau.get(t.b) < 3 || (!t.par.cE && !t.par.cD)) continue;
    t.par = { ...t.par, cE: Math.min(t.par.cE, 0.5), cD: Math.min(t.par.cD, 0.5) };
    curtas++;
  }
  console.log(`ligações curtas entre cruzamentos: ${curtas} ficaram só com a guia`);
}

// nós com os braços em volta
const nos = new Map();
for (const t of trechos) {
  for (const ponta of ['a', 'b']) {
    const k = t[ponta];
    const rot = rotatorias.get(k);
    const largo = largos.get(k);
    const fim = ponta === 'a' ? t.pts[0] : t.pts.at(-1);
    const [x, z] = rot ? [rot.x, rot.z] : largo ? [largo.x, largo.z] : fim;
    const no = nos.get(k) ?? nos.set(k, { k, x, z, bracos: [], sinal: 0, ...(rot && { rot }), ...(largo && { largo: 1 }) }).get(k);
    const longe = noTracado(t, ponta === 'a' ? Math.min(6, t.fino.comprimento / 2) : t.fino.comprimento - Math.min(6, t.fino.comprimento / 2));
    // no cruzamento largo a rua não acaba no meio do nó: a direção é a dela, a partir de onde ela acaba
    const [ox, oz] = largo ? fim : [x, z];
    const n = Math.hypot(longe.x - ox, longe.z - oz) || 1;
    no.bracos.push({ t, sai: ponta === 'a' ? 1 : 0, dx: (longe.x - ox) / n, dz: (longe.z - oz) / n, ex: ox, ez: oz, corte: 0, faixa: 0, pare: 0 });
  }
}
[...nos.values()].forEach((n, i) => (n.id = i));

// ── altura: amostra o relevo em cada ponto e alisa ao longo do eixo das ruas, com os nós em comum ──
{
  const amostras = [];
  const nova = (x, z) => amostras.push({ d: relevo.altura(x, z), h: 0, viz: [] }) - 1;
  for (const n of nos.values()) n.amostra = nova(n.x, n.z);
  /** Os passos ao longo de cada rua: de que ponto a que ponto e quantos metros. */
  const elos = [];
  /** As amarras entre ruas vizinhas que passam coladas: de que ponto a que ponto e a quantos metros um do outro. */
  const colas = [];
  const ligar = (a, b) => {
    amostras[a].viz.push(b);
    amostras[b].viz.push(a);
  };
  for (const t of trechos) {
    const n = Math.max(1, Math.round(t.fino.comprimento / PASSO_VIA));
    t.alt = { passo: t.fino.comprimento / n, ids: [nos.get(t.a).amostra] };
    for (let i = 1; i < n; i++) {
      const p = noTracado(t, i * t.alt.passo);
      const id = nova(p.x, p.z);
      Object.assign(amostras[id], { x: p.x, z: p.z, t, s: i * t.alt.passo });
      t.alt.ids.push(id);
    }
    t.alt.ids.push(nos.get(t.b).amostra);
    for (let i = 1; i < t.alt.ids.length; i++) {
      ligar(t.alt.ids[i - 1], t.alt.ids[i]);
      // a que distância este passo fica de um cruzamento de verdade (três ruas ou mais) numa das pontas do trecho
      const meio = (i - 0.5) * t.alt.passo;
      const ate = Math.min(nos.get(t.a).bracos.length >= 3 ? meio : Infinity, nos.get(t.b).bracos.length >= 3 ? t.fino.comprimento - meio : Infinity);
      elos.push([t.alt.ids[i - 1], t.alt.ids[i], t.alt.passo, ate]);
    }
  }
  // ── ruas vizinhas dividem a mesma altura ──
  // Duas ruas que passam coladas sem se encontrar ali (as duas pistas de uma avenida, a marginal ao lado da rodovia, a
  // rua que encosta noutra sem nó no mapa) eram alisadas cada uma por sua conta, e o relevo de 30 m punha uma até
  // metros acima da outra: no jogo virava uma barreira, um piso por cima do outro. Cada ponto de rua fica amarrado ao
  // ponto mais perto de cada rua vizinha que esteja a menos de 6 m de asfalto a asfalto, como se fossem a mesma rua.
  {
    const CELULA_ALT = 16;
    // a ponta de uma rua (o nó) também conta: duas ruas sem saída que acabam uma de frente para a outra, ou a rua que
    // morre encostada noutra, são o caso mais feio
    for (const n of nos.values()) {
      const ruas = n.bracos.map((q) => q.t).filter((t) => t.par.tipo !== 'servico');
      if (ruas.length) Object.assign(amostras[n.amostra], { x: n.x, z: n.z, ruas, g: Math.max(...ruas.map((t) => t.par.g)) });
    }
    for (const a of amostras) if (a.t && a.t.par.tipo !== 'servico') Object.assign(a, { ruas: [a.t], g: a.t.par.g });
    const grade = new Map();
    amostras.forEach((a, i) => {
      if (!a.ruas) return;
      const k = `${Math.floor(a.x / CELULA_ALT)},${Math.floor(a.z / CELULA_ALT)}`;
      (grade.get(k) ?? grade.set(k, []).get(k)).push(i);
    });
    // longe do nó em que as duas se encontram (ali a esquina já as une)
    const longeDoNo = (a, outro) => !a.t || !outro.t || [[a.t.a, a.s], [a.t.b, a.t.fino.comprimento - a.s]].every(([no, d]) => (no !== outro.t.a && no !== outro.t.b) || d > 20);
    const feitos = new Set();
    let amarras = 0;
    amostras.forEach((a, i) => {
      if (!a.ruas) return;
      const perto = new Map();
      const [ci, cj] = [Math.floor(a.x / CELULA_ALT), Math.floor(a.z / CELULA_ALT)];
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (let k = ci - 1; k <= ci + 1; k++) {
          for (const o of grade.get(`${k},${j}`) ?? []) {
            const b = amostras[o];
            // a mesma rua, ou a rua que chega neste nó, já está ligada pelo próprio eixo
            if (o === i || a.ruas.some((t) => b.ruas.includes(t))) continue;
            const d = Math.hypot(a.x - b.x, a.z - b.z);
            if (d > a.g + b.g + 6 || !longeDoNo(a, b) || !longeDoNo(b, a)) continue;
            const dono = b.t ?? o;
            if (!perto.has(dono) || d < perto.get(dono).d) perto.set(dono, { d, o });
          }
        }
      }
      for (const { o } of perto.values()) {
        const chave = i < o ? i * amostras.length + o : o * amostras.length + i;
        if (feitos.has(chave)) continue;
        feitos.add(chave);
        ligar(i, o);
        colas.push([i, o, Math.hypot(a.x - amostras[o].x, a.z - amostras[o].z)]);
        amarras++;
      }
    });
    console.log(`ruas vizinhas: ${amarras} amarras de altura entre ruas que passam coladas sem se encontrar`);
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
  // ── ladeira tem limite ──
  // O relevo de 30 m, alisado, ainda deixava rampas de 25 a 30% em alguns pontos, quase sempre na chegada de um
  // cruzamento: carro nenhum sobe aquilo e de longe parece um degrau. Onde um passo da rua passa de 20%, os dois pontos
  // cedem metade cada um, e a correção se espalha pelos vizinhos até a rua inteira caber no limite.
  {
    const MAXIMA = 0.2;
    const NA_BOCA = 0.06;
    let cortes = 0;
    for (let volta = 0; volta < 900; volta++) {
      let mexeu = 0;
      for (const [a, b, metros, ate] of elos) {
        const sobe = amostras[b].h - amostras[a].h;
        // chegando a um cruzamento a rua deita: 6% na boca, voltando aos 20% em 22 m. Cada boca fica na altura do eixo
        // da rua dela, e com as ruas chegando a 20% a quina entre duas bocas vizinhas resolvia 2 a 3 m de altura em 4
        // a 8 m (40 a 50% de rampa: o carro baixo raspava o bico). Deitadas, a quina fica perto dos 20%.
        const maxima = ate < 22 ? NA_BOCA + ((MAXIMA - NA_BOCA) * ate) / 22 : MAXIMA;
        const sobra = Math.abs(sobe) - maxima * metros;
        if (sobra <= 0.002) continue;
        const cede = (Math.sign(sobe) * sobra) / 2;
        amostras[a].h += cede;
        amostras[b].h -= cede;
        mexeu++;
      }
      // e as ruas coladas continuam na mesma altura enquanto as ladeiras se acertam: 10 cm, mais 4 cm por metro entre elas
      for (const [a, b, metros] of colas) {
        const sobe = amostras[b].h - amostras[a].h;
        const sobra = Math.abs(sobe) - 0.1 - 0.04 * metros;
        if (sobra <= 0.002) continue;
        const cede = (Math.sign(sobe) * sobra) / 2;
        amostras[a].h += cede;
        amostras[b].h -= cede;
        mexeu++;
      }
      if (volta === 0) cortes = mexeu;
      if (!mexeu) break;
    }
    console.log(`ladeiras: ${cortes} passos de rua passavam de ${MAXIMA * 100}% e foram suavizados`);
  }
  if (process.env.IMONT_ALTURA) {
    // para conferir um lugar: IMONT_ALTURA=x,z mostra os pontos de rua a menos de 25 m, com a altura e as amarras
    const [px, pz] = process.env.IMONT_ALTURA.split(',').map(Number);
    amostras.forEach((q, i) => {
      if (q.t && Math.hypot(q.x - px, q.z - pz) < 25) console.log(`  ${q.t.par.nome || 'sem nome'} (${q.t.par.tipo}) s ${q.s.toFixed(0)} de ${q.t.fino.comprimento.toFixed(0)}: relevo ${q.d.toFixed(2)}, rua ${q.h.toFixed(2)}, ligado a ${q.viz.length}: ${q.viz.map((v) => amostras[v].t?.par.nome ?? 'nó').join(', ')} [${i}]`);
    });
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
/**
 * A praça redonda de uma rotatória pequena: cada rua para onde as duas guias dela já estão fora do círculo do asfalto,
 * chegando na direção em que vinha (quase sempre de lado, na tangente), e os braços ficam em ordem pela posição da boca.
 */
function praca(no) {
  const { x, z, raio } = no.rot;
  const angulo = (px, pz) => Math.atan2(px - x, pz - z);
  const boca = (b, d) => {
    const q = noTracado(b.t, b.sai ? d : b.t.fino.comprimento - d);
    // para fora do nó, e a esquerda de quem olha para fora
    const [dx, dz] = b.sai ? [q.dx, q.dz] : [-q.dx, -q.dz];
    return { x: q.x, z: q.z, dx, dz, e: [q.x + dz * b.fora.e, q.z - dx * b.fora.e], d: [q.x - dz * b.fora.d, q.z + dx * b.fora.d], ge: [q.x + dz * b.t.par.g, q.z - dx * b.t.par.g], gd: [q.x - dz * b.t.par.g, q.z + dx * b.t.par.g] };
  };
  for (const b of no.bracos) {
    const { g, cE, cD } = b.t.par;
    b.fora = { e: g + (b.sai ? cE : cD), d: g + (b.sai ? cD : cE) };
    b.teto = Math.min(0.45 * b.t.fino.comprimento, 34);
    b.corte = 0.5;
    for (; b.corte < b.teto; b.corte += 0.5) {
      const q = boca(b, b.corte);
      if (Math.min(Math.hypot(q.ge[0] - x, q.ge[1] - z), Math.hypot(q.gd[0] - x, q.gd[1] - z)) >= raio + 2.6) break;
    }
    b.minimo = b.corte;
  }
  const ordenar = () => no.bracos.sort((p, q) => angulo(boca(p, p.corte).x, boca(p, p.corte).z) - angulo(boca(q, q.corte).x, boca(q, q.corte).z));
  ordenar();
  // entrada e saída vizinhas (a ilha divisora): recuam juntas até as calçadas de dentro não se cruzarem
  for (let vez = 0; vez < 40; vez++) {
    let mexeu = false;
    no.bracos.forEach((bi, i) => {
      const bj = no.bracos[(i + 1) % no.bracos.length];
      if (bi === bj) return;
      const [qi, qj] = [boca(bi, bi.corte), boca(bj, bj.corte)];
      let abre = angulo(qj.d[0], qj.d[1]) - angulo(qi.e[0], qi.e[1]);
      abre = Math.atan2(Math.sin(abre), Math.cos(abre));
      // as duas pistas de uma avenida chegam encostadas (o canteiro é metade de cada uma): encostar pode, cruzar não
      if (abre > -0.012) return;
      for (const b of [bi, bj]) {
        if (b.corte + 1 > b.teto || b.corte + 1 > b.minimo + 9) continue;
        b.corte += 1;
        mexeu = true;
      }
    });
    if (!mexeu) break;
  }
  ordenar();
  for (const b of no.bracos) {
    const q = boca(b, b.corte);
    [b.dx, b.dz] = [q.dx, q.dz];
  }
}
for (const no of nos.values()) {
  const bs = no.bracos;
  if (no.rot) {
    praca(no);
    continue;
  }
  // em volta do nó: pela direção; no cruzamento largo, pelo lugar de onde cada rua chega (um ponto dela 10 m adiante)
  const volta = (b) => (no.largo ? Math.atan2(b.ex + b.dx * 10 - no.x, b.ez + b.dz * 10 - no.z) : Math.atan2(b.dx, b.dz));
  bs.sort((p, q) => volta(p) - volta(q));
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
      // (as bordas passam por onde cada rua acaba: no nó, ou, no cruzamento largo, no lugar dela)
      const c = cruzar(bi.ex + bi.dz * bi.fora.e, bi.ez - bi.dx * bi.fora.e, bi.dx, bi.dz, bj.ex - bj.dz * bj.fora.d, bj.ez + bj.dx * bj.fora.d, bj.dx, bj.dz);
      if (!c) return;
      // a boca fica uns metros antes do canto de fora da calçada: é esse recuo que dá o raio da esquina. Com 60 cm a
      // guia dobrava em 2,5 m de raio e o carro que fechava a curva encalhava na quina; com 3 m ela dobra em uns 5 m,
      // como esquina de rua de verdade. Rua de serviço e beco continuam com o canto curto.
      // Em bico (menos de 70 graus entre as duas ruas) e em quadra curta o recuo grande não cabe: a boca iria parar no
      // meio da quadra e a esquina entraria na faixa de quem cruza; ali o recuo encolhe até caber.
      const curta = Math.min(bi.t.fino.comprimento, bj.t.fino.comprimento);
      // E onde só duas ruas se encontram (a rua que dobra) o lado de fora fecha reto de boca a boca: com a boca recuada
      // esse fecho cortava o canto da pista, então a dobra fica com o recuo curto.
      const folga = bs.length < 3 || bi.t.par.tipo === 'servico' || bj.t.par.tipo === 'servico' || abre < (70 * Math.PI) / 180 ? 0.6 : limitar(curta * 0.1, 0.6, 3);
      bi.quer = Math.max(bi.quer, (c[0] - bi.ex) * bi.dx + (c[1] - bi.ez) * bi.dz + folga);
      bj.quer = Math.max(bj.quer, (c[0] - bj.ex) * bj.dx + (c[1] - bj.ez) * bj.dz + folga);
    });
  }
  if (no.largo) {
    // no cruzamento largo as ruas chegam intercaladas (a pista, a alça, a marginal): cada boca fica para fora das
    // bordas de TODAS as ruas que a cruzam, não só das vizinhas
    for (const bi of bs) {
      for (const bj of bs) {
        const cruza = Math.abs(bi.dx * bj.dx + bi.dz * bj.dz);
        if (bi === bj || cruza > 0.82) continue;
        for (const li of [bi.fora.e, -bi.fora.d]) {
          for (const lj of [bj.fora.e, -bj.fora.d]) {
            const c = cruzar(bi.ex + bi.dz * li, bi.ez - bi.dx * li, bi.dx, bi.dz, bj.ex + bj.dz * lj, bj.ez - bj.dx * lj, bj.dx, bj.dz);
            if (!c || Math.hypot(c[0] - no.x, c[1] - no.z) > 30) continue;
            const adiante = (c[0] - bi.ex) * bi.dx + (c[1] - bi.ez) * bi.dz;
            if (adiante > 0 && adiante < 30) bi.quer = Math.max(bi.quer, adiante + 0.6);
          }
        }
      }
    }
  }
  for (const b of bs) b.corte = limitar(b.quer, 0.3, Math.min(0.45 * b.t.fino.comprimento, no.largo ? 32 : 26));
  if (no.largo) {
    // duas ruas que chegam quase lado a lado (a avenida e a alça que entra nela): enquanto a calçada de uma ainda
    // passa por cima da outra na boca, as duas recuam juntas, metro a metro, até se separarem. Sem isto a alça e a
    // avenida saíam uma por cima da outra nos últimos metros antes do cruzamento.
    const angulo = (px, pz) => Math.atan2(px - no.x, pz - no.z);
    const boca = (b, d) => {
      const q = noTracado(b.t, b.sai ? d : b.t.fino.comprimento - d);
      const [dx, dz] = b.sai ? [q.dx, q.dz] : [-q.dx, -q.dz];
      return { x: q.x, z: q.z, dx, dz, e: [q.x + dz * b.fora.e, q.z - dx * b.fora.e], d: [q.x - dz * b.fora.d, q.z + dx * b.fora.d] };
    };
    // no máximo 12 m além do corte que a esquina já pedia: as duas pistas de uma avenida encostam uma na outra o
    // trecho inteiro, e sem este teto recuariam até o meio da quadra
    for (const b of bs) b.teto = Math.min(0.45 * b.t.fino.comprimento, b.corte + 12);
    for (let vez = 0; vez < 30; vez++) {
      let mexeu = false;
      bs.forEach((bi, i) => {
        const bj = bs[(i + 1) % bs.length];
        if (bi === bj) return;
        const [qi, qj] = [boca(bi, bi.corte), boca(bj, bj.corte)];
        // as duas pistas da mesma avenida dividem o canteiro de propósito: não é para separá-las
        // (nem as que são pista de ida e pista de volta lado a lado, mesmo sem o canteiro ter sido reconhecido ali)
        if (bi.t.outra === bj.t || bj.t.outra === bi.t || (bi.t.par.mao && bj.t.par.mao && bi.sai !== bj.sai)) return;
        // só as que andam juntas: quem cruza já foi cortado para fora da outra
        if (qi.dx * qj.dx + qi.dz * qj.dz < 0.6) return;
        let abre = angulo(qj.d[0], qj.d[1]) - angulo(qi.e[0], qi.e[1]);
        abre = Math.atan2(Math.sin(abre), Math.cos(abre));
        // encostar pode, e passar meio metro por cima também (as guias de duas pistas vizinhas se confundem): só recua
        // quando uma entra mais de 60 cm na outra
        if (abre * Math.hypot(qi.e[0] - no.x, qi.e[1] - no.z) > -0.6) return;
        for (const b of [bi, bj]) {
          if (b.corte + 1 > b.teto) continue;
          b.corte += 1;
          mexeu = true;
        }
      });
      if (!mexeu) break;
    }
    // a boca olha para onde a rua vai dali, não para o meio do nó
    for (const b of bs) {
      const q = boca(b, b.corte);
      [b.dx, b.dz] = [q.dx, q.dz];
    }
  }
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
  // rotatória: sem semáforo, sem faixa atravessando a praça e sem pare; quem entra dá a preferência a quem já roda
  // (linha tracejada e placa). No anel grande, que continua rua, vale o mesmo para quem chega a ele.
  for (const n of lista) {
    const anel = n.bracos.some((b) => b.t.par.rot);
    if (!n.rot && !anel) continue;
    n.sinal = 0;
    for (const b of n.bracos) {
      b.faixa = 0;
      b.pare = 0;
      b.cede = b.t.par.rot || (b.sai && b.t.par.mao) || b.t.par.tipo === 'servico' ? 0 : 1;
    }
  }
  // quem chega por uma via menor para; quem só sai do cruzamento (mão única) não tem linha
  for (const n of lista) {
    if (n.rot || n.bracos.some((b) => b.t.par.rot)) continue;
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
/** Lugares com nome, para casar com os do cadastro: o nome só vai adiante se passar por letreiros.mjs. */
const comNome = [];
/** Devolve o lugar que entrou na lista, para quem quiser dizer em que contorno ele fica. */
function lugarComNome(tags, x, z) {
  if (!tags?.name) return null;
  // prédio com nome e sem categoria só entra quando o próprio nome diz o ramo ("Auto Elétrica", "Café")
  const mudo = !['amenity', 'shop', 'office', 'tourism', 'leisure', 'healthcare', 'craft'].some((k) => tags[k]);
  if (/^(park|pitch|playground|stadium|garden|track|artwork|viewpoint|attraction|taxi|bus_station|townhall|theatre|police|prison|social_facility|childcare|grave_yard|fountain|bench)$/.test(tags.leisure ?? tags.tourism ?? tags.amenity ?? '')) return null;
  const doNome = tipoDoNome(6, tags.name);
  if (mudo && (!['yes', 'commercial', 'retail', 'office'].includes(tags.building) || ['loja', 'escritorio', 'comum', 'nada', 'galpao', 'escola', 'apartamentos', 'galeria', 'escritorios'].includes(doNome))) return null;
  const tipo = tags.amenity === 'car_wash' ? 'lavacar' : tags.amenity === 'parking' ? 'estacionamento' : tags.office || tags.amenity === 'driving_school' || tags.amenity === 'post_office' ? 'escritorio' : tags.shop && doNome !== 'loja' ? doNome : tipoDoMapa(tags) ?? doNome;
  comNome.push({ x, z, tipo: ['apartamentos', 'galeria', 'escritorios'].includes(tipo) ? 'loja' : tipo, nome: tags.name, rua: tags['addr:street'] ?? '', numero: Number.parseInt(tags['addr:housenumber'], 10) || 0 });
  return comNome.at(-1);
}
/** Do objeto do mapa para o lugar com nome que ele é (ou nulo), para não entrar duas vezes. */
const lugares = new Map();
const campi = [];
for (const e of await lerJson('poi.json')) {
  lugares.set(`${e.type} ${e.id}`, null);
  const onde = e.type === 'node' ? e : e.center;
  if (!onde || !e.tags) continue;
  const [x, z] = projetar(onde.lat, onde.lon);
  if (e.tags.natural === 'tree') arvores.push([x, z]);
  const uso = usoDoPonto(e.tags);
  if (uso) pontos.push({ x, z, uso });
  if (siglaDe(e.tags)) campi.push({ x, z, sigla: siglaDe(e.tags) });
  lugares.set(`${e.type} ${e.id}`, lugarComNome(e.tags, x, z));
}

const DO_MAPA = { school: 'escola', university: 'escola', church: 'igreja', chapel: 'igreja', industrial: 'galpao', hangar: 'galpao', farm_auxiliary: 'galpao', stable: 'galpao', shed: 'edicula', commercial: 'comercio', office: 'comercio', apartments: 'predio', hotel: 'hotel', house: 'casa', residential: 'casa' };
/** Contornos de duas fontes: os desenhados à mão no OpenStreetMap valem mais; os da Microsoft entram onde não há outro. */
const contornos = [];
for (const e of await lerJson('predios_osm.json')) {
  if (!e.geometry || e.geometry.length < 4 || e.tags.building === 'no' || e.tags.building === 'roof') continue;
  const cantos = e.geometry.slice(0, -1).map((p) => projetar(p.lat, p.lon));
  const [mx, mz] = [cantos.reduce((s, p) => s + p[0], 0) / cantos.length, cantos.reduce((s, p) => s + p[1], 0) / cantos.length];
  const id = `${e.type} ${e.id}`;
  const lugar = lugares.has(id) ? lugares.get(id) : lugarComNome(e.tags, mx, mz);
  // o nome é deste contorno, e não do que estiver mais perto do ponto
  if (lugar) lugar.contorno = contornos.length;
  contornos.push({ pts: cantos, dono: noCampus(e.tags, mx, mz, campi) ?? donoDe(e.tags, areaDe(cantos)), uso: DO_MAPA[e.tags.building] ?? null, andares: Number(e.tags['building:levels']) || Math.round(Number.parseFloat(e.tags.height) / 3) || 0 });
}
const doMapa = contornos.length;
const daMicrosoft = (await readFile(join(pasta, 'predios_ms.geojsonl'), 'utf8')).split('\n').filter(Boolean).map((linha) => JSON.parse(linha).geometry.coordinates[0].slice(0, -1).map(([lon, lat]) => projetar(lat, lon)));
/** Os lugares da história já têm lote marcado (mais abaixo): nada do que vem das fontes os toma. Meio da frente, rumo, frente e fundo. */
const DA_HISTORIA = [[128.56, 248.91, -1.6487, 34, 29.2], [106.15, 103.82, -1.1049, 26, 22], [-243.37, 656.78, 2.065, 28, 30]].map(([x, z, rumo, frente, fundo]) => {
  const [sen, cos] = [Math.sin(rumo), Math.cos(rumo)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const [a, b] = [u * (frente / 2 + 0.8), v < 0 ? -0.8 : fundo + 0.8]; return [x + a * cos + b * sen, z - a * sen + b * cos]; });
});
/** Em volta da casa do personagem os contornos e as alturas são os de sempre: aquele pedaço de rua é feito à parte. */
const DA_CASA = [-1056.5, -1424.2, 45];
const naCasa = (x, z) => Math.hypot(x - DA_CASA[0], z - DA_CASA[1]) < DA_CASA[2];
/** O que se mediu de cima: contornos do Google, a cidade em casas de 1 m com altura e presença, e as torres que aparecem nela. */
const medidas = process.env.IMONT_MEDIDO ? await abrirMedidas(process.env.IMONT_MEDIDO) : null;
const chapa = medidas && chapaDe(medidas, I0 * LADO - 100, J0 * LADO - 100, (I1 - I0 + 1) * LADO + 200, (J1 - J0 + 1) * LADO + 200);
/** Daqui para cima (metros na malha) a mancha é uma torre, com contorno próprio, e não a altura do telhado que a contém. */
const TORRE = 14.5;
const emPe = chapa && torresDe(chapa, TORRE);
/** A direção da rua mais perto: é a da quadra, e a dos prédios dela. */
const giroEm = (x, z) => { const v = viaPerto(x, z, (t) => t.par.tipo !== 'servico') ?? viaPerto(x, z); if (!v) return 0; const q = noTracado(v.t, v.s); return Math.atan2(q.dz, q.dx); };
if (medidas) {
  const f = fundir([...contornos, ...DA_HISTORIA.map((pts) => ({ pts }))], daMicrosoft.map((pts) => ({ pts })), medidas, naCasa);
  for (const o of f.contornos) contornos.push({ pts: o.pts, uso: null, andares: 0, fonte: o.fonte, medido: !o.antigo });
  // o que está em pé e ninguém desenhou: fora as torres, que ganham contorno próprio depois do cadastro
  const tomado = pintar(chapa, [...contornos.map((o) => o.pts), ...DA_HISTORIA], 1);
  for (let k = 0; k < tomado.length; k++) if (emPe.dono[k]) tomado[k] = 1;
  const novos = restos(chapa, tomado, giroEm);
  for (const o of novos) if (!naCasa(...o.pts[0])) contornos.push({ pts: o.pts, uso: null, andares: 0, fonte: 'altura', medido: true });
  for (const o of f.sobras) contornos.push({ pts: o.pts, uso: null, andares: 0, fonte: o.fonte, medido: true, sobra: 1 });
  console.log(`contornos: ${JSON.stringify(f.conta)}; só no mapa de alturas ${novos.length}; sobras ${f.sobras.length}; torres na malha ${emPe.lista.filter((t) => t.casas.length >= 60).length}`);
} else for (const pts of daMicrosoft) contornos.push({ pts, uso: null, andares: 0 });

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
/** O pior ponto em cima da rua, olhando a parede de 4 em 4 metros. */
const invasaoFina = (pts) => invasao(pts.flatMap((p, i) => {
  const q = pts[(i + 1) % pts.length];
  const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8));
  return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
}));
/** A parede `i` dá de cara para uma rua a menos de `ate` metros dela. */
const naCalcada = (pts, i, ate) => {
  const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
  const [ex, ez, c] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]) || 1];
  const v = viaPerto(ex, ez, (t) => t.par.tipo !== 'servico');
  return !!v && v.d - v.t.par.g - (v.lado > 0 ? v.t.par.cE : v.t.par.cD) < ate && ((v.px - ex) * (p[1] - q[1]) + (v.pz - ez) * (q[0] - p[0])) / c / (v.d || 1) > 0.8;
};
/** A frente: a aresta virada para a rua e mais perto dela. O prédio grande não fica de costas: se a escolhida não dá na rua, vai a maior que dá. */
function frenteDe(pts, rua, comprido = false) {
  let frente = 0;
  let nota = -Infinity;
  // no prédio grande a frente é uma parede grande, e não o canto chanfrado que ficou mais perto da rua
  const m2 = areaDe(pts);
  const [curta, longa] = m2 > 260 ? [Math.max(12, Math.sqrt(m2) * 0.45), Math.max(12, Math.sqrt(m2) * 0.6)] : [0, 12];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
    const c = Math.hypot(dx, dz);
    if (c < 1.5) return;
    const [ex, ez] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const para = Math.hypot(rua.px - ex, rua.pz - ez) || 1;
    const virada = ((-dz / c) * (rua.px - ex) + (dx / c) * (rua.pz - ez)) / para;
    const n = virada * 10 - para * (comprido ? 0.04 : 0.25) + Math.min(c, longa) * 0.1 - (c < curta ? (comprido ? 12 : 4) : 0);
    if (n > nota) [frente, nota] = [i, n];
  });
  if (m2 < 700 || naCalcada(pts, frente, 16)) return frente;
  nota = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const c = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (c < 12 || !naCalcada(pts, i, 12)) return;
    const n = Math.min(c, longa) - Math.hypot(rua.px - (p[0] + q[0]) / 2, rua.pz - (p[1] + q[1]) / 2) * 0.1;
    if (n > nota) [frente, nota] = [i, n];
  });
  return frente;
}
/** Corta o que passa da linha da calçada. Nulo se sobraria menos de 70% do prédio, ou uma tira. */
function aparar(pts) {
  const inteiro = areaDe(pts);
  let q = pts;
  for (let vez = 0; vez < 6; vez++) {
    const pior = invasaoFina(q);
    if (!pior) return vez ? limpar(q) : pts;
    const { t, s, lado } = pior.v;
    const e = noTracado(t, s);
    const borda = t.par.g + (lado > 0 ? t.par.cE : t.par.cD) + 0.12;
    const [nx, nz] = [e.dz * lado, -e.dx * lado];
    q = cortarEm(q, e.x + nx * borda, e.z + nz * borda, nx, nz).reduce((m, k) => (!m || areaDe(k) > areaDe(m) ? k : m), null);
    if (!q || areaDe(q) < inteiro * 0.7 || finura(q) < 2.5) return null;
  }
  return null;
}
const contagem = { doMapa, lidos: 0, naPista: 0, empurrados: 0, semRua: 0, repetidos: 0, porRegra: 0 };
/** Põe um contorno na cidade. Devolve o motivo quando ele não entra. */
function aceitar(contorno, ordem, pts) {
  // sentido anti-horário visto de cima: área com sinal negativa em (x, z)
  let area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    area += p[0] * q[1] - q[0] * p[1];
  });
  if (area > 0) pts.reverse();
  area = Math.abs(area) / 2;
  if (area < 12) return;
  if (ordem >= doMapa && ocupado(pts)) return 'repetidos';
  // contorno medido não sai do lugar: a beirada que cai na calçada do jogo é aparada na linha dela, e a fachada fica rente
  if (contorno.medido) pts = aparar(pts) ?? pts;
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
  if (pior) return 'naPista';
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const rua = viaPerto(mx, mz, (t) => t.par.tipo !== 'servico') ?? viaPerto(mx, mz);
  if (!rua) return 'semRua';
  // o bloco de escola e o hospital têm a frente na parede comprida, mesmo de ponta para a rua
  const frente = frenteDe(pts, rua, ['escola', 'hospital'].includes(contorno.dono?.tipo));
  const s = sorteio(misturar(mx, mz));
  const centro = Math.hypot(mx, mz);
  const embaixo = pontos.find((p) => dentro(p.x, p.z, pts));
  const ponto = embaixo ?? pontos.find((p) => Math.hypot(p.x - mx, p.z - mz) < 9);
  const importante = PESO[rua.t.par.tipo] >= 2;
  let uso = ponto?.uso ?? contorno.uso;
  let andares = 1;
  if (uso) andares = ['hotel', 'saude', 'escritorio'].includes(uso) ? 2 + Math.floor(s() * 5) : ['loja', 'banco', 'farmacia', 'restaurante', 'escola', 'publico', 'comercio'].includes(uso) ? 1 + Math.floor(s() * 2) : 1;
  else if (area < 45) uso = 'edicula';
  else if (area > 900) uso = centro < 1400 && s() < 0.5 ? 'predio' : 'galpao';
  // prédio alto só no centro e ao longo das avenidas (os eixos): o bairro fica baixo, como na cidade de verdade
  else if ((centro < 1100 || (PESO[rua.t.par.tipo] >= 3 && centro < 2400)) && area > 240 && s() < (centro < 600 ? 0.6 : 0.3)) uso = 'predio';
  else if ((importante && centro < 1600 && s() < 0.75) || (centro < 500 && s() < 0.45)) uso = 'comercio';
  else uso = s() < 0.28 ? 'sobrado' : 'casa';
  // torres de até 18 andares no miolo; de até 11 na beira das avenidas e no anel do centro; no resto, 3 ou 4
  if (uso === 'predio') andares = centro < 700 ? 4 + Math.floor(s() ** 2 * 15) : PESO[rua.t.par.tipo] >= 3 || centro < 1000 ? 4 + Math.floor(s() ** 2 * 8) : 3 + Math.floor(s() * 2);
  if (uso === 'sobrado') andares = 2;
  if (contorno.andares) andares = Math.min(contorno.andares, 30);
  const guia = rua.lado > 0 ? rua.t.par.cE : rua.t.par.cD;
  guardar({ pts, frente, y: rua.y + (guia ? 0.165 : 0), uso, andares, semente: misturar(mx, mz) % 65536, mx, mz, rua, area, doMapa: embaixo?.uso ?? contorno.uso, andaresDoMapa: contorno.andares, ...(ordem < doMapa && { ref: ordem }), ...(contorno.dono && { dono: contorno.dono }) });
  return null;
}

// A foto de cima junta num contorno só a quadra inteira, com a rua estreita ou com um prédio que já entrou por outra fonte no meio.
// Esse contorno não some: tira-se dele o que já está ocupado e a faixa da rua, e o que sobrar com tamanho de prédio é telhado de verdade.
const centroDe = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
/** Encosta no lugar de um ponto conhecido, que o jogo desenha à parte? */
const emMarco = (pts) => {
  const meu = [...meios(pts), centroDe(pts)];
  return MARCOS.some((k) => Math.hypot(meu.at(-1)[0] - k.centro[0], meu.at(-1)[1] - k.centro[1]) < k.raio + 90 && [...k.ocupa, ...k.pisos, ...k.paredes].some((o) => meu.some(([x, z]) => dentro(x, z, o)) || meios(o).some(([x, z]) => dentro(x, z, pts))));
};
const [PEDACO, FINO] = [60, 5];
function aproveitar(pts) {
  const perto = [...new Set(celulasDe(pts).flatMap((k) => gradePredios.get(k) ?? []))].map((o) => o.pts);
  let livres = [pts];
  for (const c of [...perto, ...DA_HISTORIA, ...MARCOS.flatMap((k) => k.ocupa)]) {
    const caixa = caixaDe(c);
    livres = livres.flatMap((q) => tirarCaixa(q, caixa, 0.15)).filter((q) => areaDe(q) > PEDACO / 2);
  }
  const sobra = livres.reduce((s, q) => s + areaDe(q), 0);
  // quase tudo dele já está na cidade: é o mesmo prédio visto por outra fonte
  if (sobra < 300 && sobra < areaDe(pts) / 2) return [];
  const prontos = [];
  for (let voltas = 0; livres.length && voltas < 60; voltas++) {
    const q = livres.pop();
    if (areaDe(q) < PEDACO) continue;
    const pior = invasaoFina(q);
    if (!pior) { prontos.push(limpar(q)); continue; }
    const { t, s } = pior.v;
    const e = noTracado(t, s);
    for (const lado of [1, -1]) {
      const borda = t.par.g + (lado > 0 ? t.par.cE : t.par.cD) + 0.12;
      const [nx, nz] = [e.dz * lado, -e.dx * lado];
      livres.push(...cortarEm(q, e.x + nx * borda, e.z + nz * borda, nx, nz));
    }
  }
  return prontos.filter((q) => q.length > 2 && areaDe(q) >= PEDACO && finura(q) >= FINO && !emMarco(q)).sort((a, b) => areaDe(b) - areaDe(a));
}
contagem.recuperados = 0;
contagem.m2 = 0;
for (const [de, ate] of [[0, doMapa], [doMapa, contornos.length]]) {
  const sobras = [];
  for (let ordem = de; ordem < ate; ordem++) {
    const { pts } = contornos[ordem];
    if (pts.length < 3) continue;
    contagem.lidos++;
    const motivo = contornos[ordem].sobra ? 'repetidos' : aceitar(contornos[ordem], ordem, pts);
    if (!motivo) continue;
    contagem[motivo]++;
    if (motivo !== 'semRua' && areaDe(pts) >= PEDACO) sobras.push(ordem);
  }
  for (const ordem of sobras) {
    // o nome e o dono ficam com o pedaço maior
    aproveitar(contornos[ordem].pts).forEach((q, i) => {
      // pedaço de contorno medido só fica se há mesmo um telhado nele
      if (chapa && contornos[ordem].medido && telhadoDe(chapa, q).presenca < 0.45) return;
      const { dono: _, ...semDono } = contornos[ordem];
      if (aceitar(i ? semDono : contornos[ordem], i ? contornos.length : ordem, q)) return;
      contagem.recuperados++;
      contagem.m2 += Math.round(areaDe(q));
    });
  }
}

// ── o cadastro de endereços diz o que é cada contorno ──
const altos = () => predios.filter((q) => q.andares >= 4 && q.uso !== 'obra').length;
/** O que o comércio leva para o bloco: tipo, letreiro e, no prédio alto, as lojas do térreo. */
const doComercio = (j) => ({ tipo: j.tipo, nome: j.nome === undefined ? '' : j.nome, real: j.real ?? 0, terreo: j.terreo ?? [] });
/** O ramo de quem só o mapa diz para que serve. Sem ele o jogo sortearia um nome para um prédio de verdade. */
const PELO_USO = { comercio: 'loja', loja: 'loja', escritorio: 'escritorio', igreja: 'igreja', restaurante: 'restaurante', mercado: 'mercado', saude: 'clinica', posto: 'posto', hotel: 'hotel', banco: 'banco', farmacia: 'farmacia', predio: 'apartamentos', esporte: 'ginasio', escola: 'escola' };
const ANDARES_DO_USO = { hotel: 3, predio: 4, sobrado: 2 };
/** Destes ninguém faz o segundo andar por acaso: só com o cadastro ou o mapa dizendo. */
const SO_TERREO = new Set(['mercado', 'posto', 'ginasio', 'igreja', 'concessionaria', 'oficina', 'borracharia', 'lavacar', 'galpao', 'estacionamento']);
/** Salinha de escola menor que isto (m²) é prédio comum. */
const ANEXO = 220;
/** Loja num prédio de três andares ou mais é o térreo dele. */
const naTorre = (q) => {
  if (q.andares < 3 || !q.tipo || ['predio', 'hotel', 'obra', 'publico', 'saude', 'escola', 'esporte', 'igreja', 'posto', 'mercado', 'galpao'].includes(q.uso)) return q;
  return Object.assign(q, { uso: 'predio', terreo: [[q.tipo, q.nome, q.real]], tipo: 'galeria', nome: '', real: 0 });
};
const tirar = (fora) => {
  for (const q of fora) for (const k of celulasDe(q.pts)) gradePredios.set(k, gradePredios.get(k).filter((o) => o !== q));
  predios.splice(0, predios.length, ...predios.filter((q) => !fora.has(q)));
};
let semContorno = [];
/** Quantas moradias o cadastro tem a uns 150 m dali. Sem cadastro não se sabe, e vale como se houvesse. */
let moradiasPerto = () => Infinity;
if (process.env.IMONT_CADASTRO) {
  const antes = { total: predios.length, altos: altos() };
  const cadastro = lerCadastro(process.env.IMONT_CADASTRO, comNome);
  {
    const porCasa = new Map();
    for (const r of cadastro) if (r.especie === 1) { const k = `${Math.floor(r.x / 50)},${Math.floor(r.z / 50)}`; porCasa.set(k, (porCasa.get(k) ?? 0) + 1); }
    moradiasPerto = (x, z) => { let n = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) n += porCasa.get(`${Math.floor(x / 50) + i},${Math.floor(z / 50) + j}`) ?? 0; return n; };
  }
  const ruas = trechos.map((t) => ({ nome: t.par.nome, tipo: t.par.tipo, g: t.par.g, cE: t.par.cE, cD: t.par.cD, p: t.fino.p, s: t.fino.s }));
  const alvos = predios.map((q) => ({ pts: q.pts, via: q.rua.t.id, lado: q.rua.lado, s: q.rua.s, ref: q.ref, dono: q.dono }));
  casar(cadastro, ruas, alvos);
  const { noContorno, semContorno: soltos } = repartir(cadastro, ruas, alvos);
  // o contorno pequeno demais para o que o endereço diz continua sendo candidato: guarda-se o prédio, que o índice vai mudar
  semContorno = soltos.map((j) => ({ ...j, no: j.no === undefined ? null : predios[j.no] }));
  /** Em que ponto da rua o cadastro põe a porta do comércio: quem recorta um contorno ao meio sabe de que lado ele fica. */
  const portaDe = (j) => (ruas[j.via] && Number.isFinite(j.s) ? noTrecho(ruas[j.via], j.s) : null);
  const fora = new Set();
  const novos = [];
  const conta = { comEndereco: 0, altos: 0, fatiados: 0, semEndereco: 0, atras: 0, longeDaRua: 0, galpoes: 0 };
  /** Atrás de outro contorno, de quem olha da rua? */
  const atras = (q) => {
    const [a, b] = [q.pts[q.frente], q.pts[(q.frente + 1) % q.pts.length]];
    const [ex, ez] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = Math.hypot(q.rua.px - ex, q.rua.pz - ez) || 1;
    for (let k = 1.5; k < d - q.rua.t.par.g; k += 1.5) {
      const [x, z] = [ex + ((q.rua.px - ex) / d) * k, ez + ((q.rua.pz - ez) / d) * k];
      if ((gradePredios.get(`${Math.floor(x / CELULA)},${Math.floor(z / CELULA)}`) ?? []).some((o) => o !== q && dentro(x, z, o.pts))) return true;
    }
    return false;
  };
  /** O mapa conta três andares ou mais num prédio de que o cadastro nada diz: é prédio de apartamentos, e não um barracão alto. */
  const torreDoMapa = (q) => q.andaresDoMapa >= 3 && Object.assign(q, { uso: 'predio', tipo: 'apartamentos', nome: '', real: 0, terreo: [], andares: Math.min(q.andaresDoMapa, 30) });
  predios.forEach((q, i) => {
    const s = sorteio(q.semente ^ 0x3c1d);
    const daqui = noContorno.get(i);
    const morar = (area) => (area < 45 ? 'edicula' : s() < 0.28 ? 'sobrado' : 'casa');
    if (daqui) conta.comEndereco++;
    if (daqui?.partes) {
      fora.add(q);
      conta.fatiados++;
      for (const parte of daqui.partes) {
        const mx = parte.pts.reduce((v, p) => v + p[0], 0) / parte.pts.length;
        const mz = parte.pts.reduce((v, p) => v + p[1], 0) / parte.pts.length;
        const rua = viaPerto(mx, mz, (t) => t.id === parte.via) ?? q.rua;
        // o que sobra entre uma loja e outra: casa, se alguém mora ali, ou sala fechada
        const uso = !parte.resto ? parte.uso : parte.miolo ? 'galpao' : daqui.moradias ? (s() < 0.4 ? 'sobrado' : 'casa') : 'comercio';
        const guia = rua.lado > 0 ? rua.t.par.cE : rua.t.par.cD;
        novos.push(naTorre({
          pts: parte.pts, frente: frenteDe(parte.pts, rua), y: rua.y + (guia ? 0.165 : 0), uso, andares: uso === 'sobrado' ? 2 : parte.andares || (s() < 0.3 && !parte.resto && !SO_TERREO.has(parte.tipo) ? 2 : 1), semente: misturar(mx, mz) % 65536, mx, mz, rua, doCadastro: 1, alto: !parte.resto && parte.alto ? parte.andares : 0, unidades: parte.unidades,
          // fechada e sem placa: o cadastro não diz que há comércio ali
          ...doComercio(parte.resto ? { tipo: uso === 'comercio' ? 'vago' : uso === 'galpao' ? 'galpao' : '' } : parte), ...(parte.resto ? { nome: null } : { porta: portaDe(parte) }),
        }));
      }
      return;
    }
    const j = daqui?.janela;
    if (j && !(q.doMapa && !j.tipo && !j.alto)) {
      // o tipo sai do cadastro; a altura, do maior entre os dois
      naTorre(Object.assign(q, { uso: j.uso, andares: Math.max(j.andares || (!SO_TERREO.has(j.tipo) && !j.eDono && s() < 0.3 ? 2 : 1), Math.min(q.andaresDoMapa, 30)), doCadastro: 1, alto: j.alto ? j.andares : 0, unidades: j.unidades, porta: portaDe(j), ...doComercio(j) }));
      if (j.tipo === 'escola' && !j.nome && q.area < ANEXO) Object.assign(q, { uso: 'publico', tipo: '' });
      // a frente dá para a rua do endereço, que nem sempre é a mais perto do meio do prédio
      const via = q.porta && ruas[j.via].chave !== ruas[q.rua.t.id].chave && viaPerto(q.porta.x, q.porta.z, (t) => t.id === j.via);
      if (via) Object.assign(q, { rua: via, frente: frenteDe(q.pts, { ...via, px: q.porta.x, pz: q.porta.z }, ['escola', 'hospital'].includes(q.dono?.tipo)), y: via.y + ((via.lado > 0 ? via.t.par.cE : via.t.par.cD) ? 0.165 : 0) });
    } else if (q.doMapa) {
      Object.assign(q, { tipo: PELO_USO[q.uso] ?? '', nome: q.uso === 'escola' ? null : '', real: 0, terreo: [], andares: q.andaresDoMapa || (ANDARES_DO_USO[q.uso] ?? 1) });
      if (q.uso === 'escola' && q.area < ANEXO) Object.assign(q, { uso: 'publico', tipo: '' });
    }
    else if (daqui) {
      if (daqui.obra && daqui.unidades >= 6 && q.area > 110) return void Object.assign(q, { uso: 'obra', tipo: 'obra', andares: Math.min(8, Math.ceil(daqui.unidades / 4) + 1) });
      // só moradia, ou obra de 2022 que já tem telhado na foto de cima: casa. Nunca loja
      if (torreDoMapa(q)) return;
      q.uso = morar(q.area);
      q.moradias = daqui.moradias;
      q.andares = q.andaresDoMapa || (q.uso === 'sobrado' ? 2 : 1);
    } else {
      // Nenhum endereço aqui. O contorno vem da foto de cima, então telhado há; o que não há é porta. Atrás de outro, ou longe
      // da rua, é puxado, garagem ou barracão de fundos; na beira da rua é uma casa cujo ponto caiu no vizinho. Nunca loja.
      conta.semEndereco++;
      if (torreDoMapa(q)) return;
      q.semEndereco = 1;
      const [a, b] = [q.pts[q.frente], q.pts[(q.frente + 1) % q.pts.length]];
      const recuo = Math.hypot(q.rua.px - (a[0] + b[0]) / 2, q.rua.pz - (a[1] + b[1]) / 2) - q.rua.t.par.g;
      const escondido = atras(q);
      if (escondido) conta.atras++;
      else if (recuo > 24) conta.longeDaRua++;
      q.uso = q.area >= 280 ? 'galpao' : escondido || recuo > 24 ? 'edicula' : morar(q.area);
      if (q.uso === 'galpao') conta.galpoes++;
      // barracão de fundos não tem frente de oficina
      if (q.uso === 'galpao' && escondido) q.tipo = 'galpao';
      q.andares = q.andaresDoMapa || (q.uso === 'sobrado' ? 2 : 1);
    }
  });
  tirar(fora);
  novos.forEach(guardar);
  console.log(`cadastro: ${JSON.stringify(conta)}; lugares do mapa ${JSON.stringify(cadastro.conta)}; prédios de 4 ou mais andares ${antes.altos} -> ${altos()} só nos contornos; sem contorno ${semContorno.length}`);
}

// ── a altura de cada prédio e as torres no lugar delas, pela malha medida de cima ──
if (chapa) {
  const conta = { torres: 0, noContorno: 0, comEndereco: 0, semEndereco: 0, engolidos: 0, recortados: 0, pedacos: 0, foraDeLugar: 0, sobrados: 0, tresOuMais: 0, obrasProntas: 0, obrasSemNada: 0, juntados: 0 };
  const semProva = { barracao: 0, pequena: 0, encostada: 0, poucoFirme: 0, noContorno: 0 };
  /** Um pedaço de `q`, ou outro prédio no lugar dele, com a frente para a rua mais perto. */
  const novoDe = (q, pts, mudar) => {
    const [mx, mz] = centroDe(pts);
    const rua = (q.rua && Math.hypot(q.mx - mx, q.mz - mz) < 12 ? q.rua : null) ?? viaPerto(mx, mz, (t) => t.par.tipo !== 'servico') ?? viaPerto(mx, mz) ?? q.rua;
    return { ...q, pts, mx, mz, rua, area: areaDe(pts), frente: frenteDe(pts, rua), y: rua.y + ((rua.lado > 0 ? rua.t.par.cE : rua.t.par.cD) ? 0.165 : 0), semente: misturar(mx, mz) % 65536, ...mudar };
  };
  const antiHorario = (pts) => (pts.reduce((v, a, i) => { const b = pts[(i + 1) % pts.length]; return v + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? [...pts].reverse() : pts);
  const daqui = (pts) => [...new Set(celulasDe(pts).flatMap((k) => gradePredios.get(k) ?? []))];
  const ateParede = (x, z, pts) => (dentro(x, z, pts) ? 0 : Math.min(...pts.map((a, i) => { const b = pts[(i + 1) % pts.length]; const [ux, uz] = [b[0] - a[0], b[1] - a[1]]; const f = limitar(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1), 0, 1); return Math.hypot(a[0] + ux * f - x, a[1] + uz * f - z); })));
  /** A rua do jogo passa da de verdade em alguns pontos: a torre que pega na calçada é aparada na linha dela e, se for muito, anda até 7 m para dentro do lote. */
  const paraDentro = (pts) => {
    for (let vez = 0; vez < 6; vez++) {
      const pronto = aparar(pts);
      if (pronto) return pronto;
      const pior = invasaoFina(pts);
      const [cx, cz] = centroDe(pts);
      const e = noTracado(pior.v.t, pior.v.s);
      const lado = (cx - e.x) * e.dz - (cz - e.z) * e.dx > 0 ? 1 : -1;
      const passo = Math.min(1.2, 0.1 + Math.abs(pior.livre));
      pts = pts.map(([x, z]) => [x + e.dz * lado * passo, z - e.dx * lado * passo]);
    }
    return null;
  };
  /** Pega num lugar da história, que não sai de onde está? Com a folga que a escolha do lote pede. */
  const naHistoria = (pts) => DA_HISTORIA.some((h) => coberto({ pts }, { pts: h }) || coberto({ pts: h }, { pts }) || meios(h).some(([x, z]) => ateParede(x, z, pts) < 0.3));
  // 1. a forma de cada torre, aparada na linha da calçada
  const torres = [];
  emPe.lista.forEach((t, i) => {
    if (t.casas.length < 60) return;
    const casas = t.casas.map((k) => [chapa.x0 + (k % chapa.w) + 0.5, chapa.z0 + Math.floor(k / chapa.w) + 0.5]);
    const [cx, cz] = centroDe(casas);
    if (naCasa(cx, cz) || !viaPerto(cx, cz) || DA_HISTORIA.some((h) => dentro(cx, cz, h))) return;
    const f = forma(casas, [giroEm(cx, cz)]);
    const pts = antiHorario(limpar(f.pts));
    let certo = pts;
    for (const h of [...DA_HISTORIA, ...MARCOS.flatMap((k) => k.ocupa)]) if (certo.length > 2 && (coberto({ pts: certo }, { pts: h }) || coberto({ pts: h }, { pts: certo }))) certo = tirarCaixa(certo, caixaDe(h), 0.05).sort((a, b) => areaDe(b) - areaDe(a))[0] ?? [];
    if (certo.length < 3 || areaDe(certo) < areaDe(pts) * 0.45 || emMarco(certo)) return;
    certo = paraDentro(antiHorario(limpar(certo)));
    if (!certo || areaDe(certo) < 60 || finura(certo) < 4 || invasao(certo) || emMarco(certo) || naHistoria(certo)) return;
    const m = telhadoDe(chapa, certo);
    torres.push({ no: i + 1, pts: certo, andares: andaresPela(m.p50), firme: m.firme, m2: areaDe(certo), x: cx, z: cz });
  });
  /**
   * A altura medida e a porta mais alta que o cadastro anotou, juntas. O prédio tem um andar além dessa porta (o térreo ou a
   * cobertura), e com oito unidades ou mais ela pesa o dobro da medida: em 22 prédios contados numa foto que não entrou em nenhuma
   * das duas, o erro do meio cai de 1,3 para 0,8 andar e nenhum passa de 2. Muito diferentes, são de prédios diferentes, e vale o que se vê em pé.
   */
  const comAPorta = (medido, porta, unidades) => {
    if (porta >= 4 && unidades >= 8 && medido >= 3 && Math.abs(porta + 1 - medido) <= 5) return Math.round((2 * (porta + 1) + medido) / 3);
    return porta === medido + 1 ? porta : medido;
  };
  /**
   * O que impede uma altura vista de cima, sem endereço nem mapa que a confirme, de virar prédio de quatro andares ou mais. Nenhum dos
   * 325 confirmados está onde não mora ninguém, e só 7 têm mais de 900 m²: baixo e desse tamanho é barracão ou mercado; alto e
   * longe de tudo, silo.
   */
  const contra = (pts, m2, andares, firme, x, z) =>
    moradiasPerto(x, z) < 4 || (m2 > 900 && andares < 6) ? 'barracao'
      : m2 < 100 ? 'pequena'
        : m2 < 160 && torres.some((o) => o.andares >= andares + 3 && Math.hypot(o.x - x, o.z - z) < 60 && Math.min(...pts.map((p) => ateParede(p[0], p[1], o.pts)), ...o.pts.map((p) => ateParede(p[0], p[1], pts))) < 2.5) ? 'encostada'
          : firme < 0.7 ? 'poucoFirme' : '';
  // 2. de quem é cada uma: o prédio alto do cadastro com a porta mais perto dela e a altura mais parecida
  const deQuem = [];
  const portaNaRua = (j) => { const t = trechos[j.via]; const q = noTracado(t, j.s); const d = t.par.g + (j.lado > 0 ? t.par.cE : t.par.cD) + 3; return { x: q.x + q.dz * j.lado * d, z: q.z - q.dx * j.lado * d }; };
  const comPorta = [...predios.filter((q) => q.alto).map((q) => ({ q, andares: q.alto, unidades: q.unidades ?? 0, porta: q.porta ?? { x: q.mx, z: q.mz } })), ...semContorno.filter((j) => j.alto).map((j) => ({ j, andares: j.andares, unidades: j.unidades ?? 0, porta: portaNaRua(j) }))];
  for (const t of torres) for (const e of comPorta) {
    const d = Math.min(ateParede(e.porta.x, e.porta.z, t.pts), e.q ? (coberto({ pts: t.pts }, e.q) > 0.4 ? 4 : 99) : 99);
    if (d < 34) deQuem.push({ t, e, d, nota: d + Math.abs(t.andares - e.andares - 1) * 2.5 });
  }
  for (const { t, e, d } of deQuem.sort((a, b) => a.nota - b.nota)) if (!t.e && !e.t) { t.e = e; t.longe = d; e.t = t; }
  for (const t of torres) if (t.e) t.andares = comAPorta(t.andares, t.e.andares, t.longe <= 20 ? t.e.unidades : 0);
  // sem endereço e sem mapa, só fica a que passa em `contra`. A outra volta a ser o telhado que os contornos já diziam
  for (const t of [...torres]) {
    if (t.e || daqui(t.pts).some((q) => q.andaresDoMapa >= 4 && coberto({ pts: t.pts }, q) > 0.4)) continue;
    const porque = contra(t.pts, t.m2, t.andares, t.firme, t.x, t.z);
    if (!porque) continue;
    semProva[porque]++;
    torres.splice(torres.indexOf(t), 1);
    for (const l of [emPe.lista[t.no - 1].casas, emPe.lista[t.no - 1].encosta]) for (const k of l) if (Math.abs(emPe.dono[k]) === t.no) emPe.dono[k] = 0;
    const jaTem = daqui(t.pts).reduce((s, q) => s + coberto({ pts: t.pts }, q), 0);
    if (jaTem < 0.35 && t.m2 >= 100 && porque !== 'encostada') guardar(novoDe({ doMapa: null, andaresDoMapa: 0 }, t.pts, { uso: porque === 'barracao' ? 'galpao' : 'predio', tipo: porque === 'barracao' ? 'galpao' : 'apartamentos', nome: '', real: 0, terreo: [], andares: 1, semEndereco: 1 }));
  }
  // 3. cada torre entra; o que estava no lugar dela sai, ou é recortado em volta
  const LOJINHA = (q) => q.tipo && !['vago', 'galpao', 'apartamentos', 'escritorios', 'galeria', 'obra'].includes(q.tipo);
  for (const t of torres) {
    const dono = t.e?.q ?? t.e?.j;
    const debaixo = daqui(t.pts).filter((q) => !q.torre && (coberto({ pts: t.pts }, q) > 0 || coberto({ pts: q.pts }, t) > 0));
    conta.torres++;
    conta[dono ? 'comEndereco' : 'semEndereco']++;
    const igual = debaixo.find((q) => { const c = coberto({ pts: t.pts }, q) * t.m2; return c / (t.m2 + areaDe(q.pts) - c) > 0.62; });
    // o contorno já é o da torre: fica ele
    const identidade = dono ? { uso: dono.uso === 'hotel' ? 'hotel' : 'predio', tipo: dono.tipo, nome: dono.nome ?? '', real: dono.real ?? 0, terreo: dono.terreo ?? [] } : null;
    const lojas = debaixo.filter((q) => LOJINHA(q) && !SO_TERREO.has(q.tipo) && q !== dono && (q === igual || coberto({ pts: q.pts }, t) > 0.6)).map((q) => [q.tipo, q.nome ?? '', q.real ?? 0]);
    const comum = identidade ?? (igual && ['hotel', 'saude', 'escola', 'publico', 'igreja', 'escritorio'].includes(igual.uso) ? { uso: igual.uso, tipo: igual.tipo, nome: igual.nome, real: igual.real, terreo: [] } : { uso: 'predio', tipo: 'apartamentos', nome: '', real: 0, terreo: [] });
    if (comum.uso === 'predio') comum.terreo = [...(comum.terreo ?? []), ...lojas].slice(0, 4);
    const daTorre = { ...comum, andares: Math.min(30, t.andares), torre: 1, doCadastro: dono ? 1 : 0, semEndereco: 0, medido: 1 };
    if (igual) {
      conta.noContorno++;
      Object.assign(igual, daTorre);
      continue;
    }
    const caixa = caixaDe(t.pts);
    const outros = [];
    for (const q of debaixo) {
      const quanto = coberto({ pts: q.pts }, t);
      if (quanto > 0.6) { conta.engolidos++; continue; }
      conta.recortados++;
      const pedacos = tirarCaixa(q.pts, caixa, 0.03).map(limpar).filter((p) => p.length > 2 && areaDe(p) >= 22 && finura(p) >= 2.6).sort((a, b) => (q.porta ? ateParede(q.porta.x, q.porta.z, a) - ateParede(q.porta.x, q.porta.z, b) : 0) || areaDe(b) - areaDe(a));
      pedacos.forEach((p, k) => {
        conta.pedacos++;
        const eDaTorre = q === dono;
        // o primeiro pedaço fica com o que o contorno era; os outros são o resto do mesmo telhado, sem letreiro
        outros.push(novoDe(q, antiHorario(p), k || eDaTorre ? { alto: 0, uso: ['casa', 'sobrado', 'edicula', 'galpao'].includes(q.uso) ? q.uso : 'comercio', tipo: ['casa', 'sobrado', 'edicula', 'galpao'].includes(q.uso) ? q.tipo : 'vago', nome: null, real: 0, terreo: [], ref: undefined, dono: undefined } : { alto: 0 }));
      });
    }
    // pedaço que ainda encosta noutra torre sai na vez dela
    tirar(new Set(debaixo));
    const base = dono && t.e.q ? t.e.q : debaixo[0] ?? { doMapa: null, andaresDoMapa: 0 };
    guardar(novoDe({ ...base, rua: t.e?.j ? undefined : base.rua, porta: undefined, ref: undefined, dono: undefined, doMapa: null, andaresDoMapa: 0 }, t.pts, daTorre));
    outros.forEach(guardar);
  }
  const usados = new Set(comPorta.filter((e) => e.t && e.j).map((e) => e.j));
  semContorno = semContorno.filter((j) => !usados.has(j));
  // 4. a altura dos outros: o telhado medido sem a encosta das torres
  const FIXOS = new Set(['terreno', 'posto']);
  const SALAO = new Set(['galpao', 'esporte', 'igreja', 'mercado']);
  for (const q of [...predios]) {
    if (q.torre || q.regra || FIXOS.has(q.uso) || naCasa(q.mx, q.mz)) continue;
    const m = telhadoDe(chapa, q.pts, emPe.dono);
    const confere = m.limpo > 0.25;
    const h = confere ? m.p50 : Math.min(telhadoDe(chapa, q.pts).p25, 9);
    let n = m.presenca < 0.2 ? 1 : andaresPela(h);
    if (q.alto) n = comAPorta(n, q.alto, q.unidades ?? 0);
    if (n >= 4 && !(q.alto >= 4) && !(q.andaresDoMapa >= 4)) {
      const porque = contra(q.pts, q.area, n, m.firme, q.mx, q.mz);
      if (porque) { semProva.noContorno++; n = 3; }
      // alto e sem ninguém morando em volta: é barracão ou silo, na altura que tem
      if (porque === 'barracao' && ['predio', 'comercio', 'obra'].includes(q.uso) && ['', 'vago', 'apartamentos', 'obra', undefined].includes(q.tipo)) Object.assign(q, { uso: 'galpao', tipo: 'galpao', nome: '', real: 0, terreo: [], andares: 1, alto: 0 });
    }
    q.medido = 1;
    if (q.uso === 'obra') {
      // em obra no cadastro de 2022: em 2023 já tinha telhado (virou prédio), ou ainda não havia nada em pé
      if (m.presenca < 0.2) { conta.obrasSemNada++; q.andares = Math.min(q.andares, 2); }
      else if (n >= 2) { conta.obrasProntas++; Object.assign(q, { uso: n >= 3 ? 'predio' : 'sobrado', tipo: n >= 3 ? 'apartamentos' : '', nome: '', andares: n }); }
      continue;
    }
    if (SALAO.has(q.uso)) { if (m.presenca > 0.4 && confere) q.altura = metros(m.p50); continue; }
    if (q.alto && !['hotel', 'predio'].includes(q.uso)) q.alto = 0;
    if (q.uso === 'edicula') { q.andares = 1; continue; }
    if (['casa', 'sobrado'].includes(q.uso)) {
      q.andares = Math.min(n, 3);
      q.uso = q.andares > 1 ? 'sobrado' : 'casa';
      if (q.andares > 1) conta.sobrados++;
      continue;
    }
    if (q.uso === 'predio' || q.uso === 'hotel') {
      // apartamento numerado no cadastro garante três andares; mais do que isso, só o que se vê em pé
      if (q.andares > n + 1) conta.foraDeLugar++;
      q.andares = Math.max(n, q.andaresDoMapa >= 3 ? q.andaresDoMapa : Math.min(3, q.andares));
      if (q.uso === 'predio' && q.andares < 3) q.andares = 3;
      continue;
    }
    if (SO_TERREO.has(q.tipo)) { q.andares = 1; if (m.presenca > 0.4 && confere) q.altura = metros(m.p50); continue; }
    q.andares = Math.min(Math.max(n, Math.min(q.andaresDoMapa || 0, 30)), 9);
    if (q.andares >= 3) { conta.tresOuMais++; naTorre(q); }
  }
  // 5. o prédio que as fontes de contorno, ou as portas das lojas dele, partiram em pedaços colados da mesma altura volta a ser um só
  const encosta = (a, b) => Math.min(...a.map((p) => ateParede(p[0], p[1], b)), ...b.map((p) => ateParede(p[0], p[1], a))) < 1;
  for (const q of predios.filter((o) => o.andares >= 4 && !o.regra)) {
    let eu = q;
    for (let vez = 0; vez < 6 && predios.includes(eu); vez++) {
      const perto = eu.pts.map(([x, z]) => [x + Math.sign(x - eu.mx) * 2, z + Math.sign(z - eu.mz) * 2]);
      let feito = null;
      for (const o of daqui(perto)) {
        const m2 = areaDe(eu.pts) + areaDe(o.pts);
        if (o === eu || o.regra || o.uso !== eu.uso || o.andares < 4 || Math.abs(o.andares - eu.andares) > 1 || (o.alto && eu.alto) || m2 > 1100 || !encosta(eu.pts, o.pts)) continue;
        const pts = antiHorario(limpar(casco([...eu.pts, ...o.pts])));
        if (areaDe(pts) > m2 * 1.1 || invasao(pts) || emMarco(pts) || naHistoria(pts) || daqui(pts).some((k) => k !== eu && k !== o && coberto({ pts }, k) > 0)) continue;
        const [fica, sai] = o.alto || (!eu.alto && areaDe(o.pts) > areaDe(eu.pts)) ? [o, eu] : [eu, o];
        tirar(new Set([fica, sai]));
        feito = novoDe(fica, pts, { andares: Math.max(eu.andares, o.andares), terreo: [...(fica.terreo ?? []), ...(sai.terreo ?? [])].slice(0, 4), porta: fica.porta ?? sai.porta });
        guardar(feito);
        conta.juntados++;
        break;
      }
      if (!feito) break;
      eu = feito;
    }
  }
  // 6. os andares contados na foto, um por um
  for (const q of predios) {
    const visto = q.andares >= 4 && !q.regra && vistoEm(...meioDaCaixa(q.pts, q.frente));
    if (visto && visto.andares) { q.andares = visto.andares; conta.pelaFoto = (conta.pelaFoto ?? 0) + 1; }
  }
  console.log(`altura medida: ${JSON.stringify(conta)}; altura sem confirmação que não virou prédio alto: ${JSON.stringify(semProva)}; prédios de 4 ou mais andares agora ${altos()}`);
}

// ── lotes reservados: o restaurante perto do centro e a casa do personagem num bairro ──
// São lugares inventados, escolhidos por regra onde NÃO há contorno de prédio de verdade. O preparo guarda a pose
// (meio da frente, na divisa com a calçada; +Z entra no lote e +X corre no sentido em que os carros passam, com o lote
// à direita de quem dirige), não deixa prédio por regra cair ali, rebaixa a guia nos portões e deixa livre a frente.
// O jogo assenta o terreno na altura do piso do lote. A casa que o jogador escolher para morar não passa por aqui.
const lotes = {};
{
  const PEDIDOS = [
    // portões: meio de cada guia rebaixada, em metros a partir do meio da frente; livre: trecho da frente sem carro parado nem poste
    // o restaurante fica nas quadras do miolo, as primeiras gravadas: [x0, z0, x1, z1]
    { id: 'restaurante', frente: 34, fundo: 29.2, longe: [150, 700], miolo: [-396, -196, 196, 396], ancora: [128.56, 248.91], calcada: 2.2, pista: [7, 5.2], sobe: [-0.05, 1.0], ideal: 0.55, portoes: [[-12.75, 4.2], [9.95, 4.2]], livre: [-17, 17], piso: -0.125 },
    // a casa do personagem mudou de lote: sobrado geminado, estreito, colado nos vizinhos dos dois lados, com lugar
    // marcado (a âncora) como o restaurante. O prédio que os contornos trazem ali sai e os vizinhos ficam. Uma entrada
    // de carro só, à direita de quem olha da rua, e a guia livre em frente a ela.
    // `geminadas`: são três sobrados iguais, parede com parede, e ela é o do meio. Os dois do lado têm a planta virada
    // (a entrada de carro à esquerda de quem olha da rua), a mesma medida e o piso na altura da calçada do portão deles,
    // que é como as três acompanham a ladeira. O que os contornos trazem nos três lotes sai. `carros` é o que dorme em
    // cada garagem do lado: o ponto do lote, a semente dele e 1 se passa o dia fora.
    { id: 'casa', geminadas: ['geminadaDireita', 'geminadaEsquerda'], carros: [[1.8, 9, 5107, 0], [1.8, 9, 5122, 1]], frente: 7.2, fundo: 22, longe: [0, 1e9], ancora: [-1056.5, -1424.2], sobreContorno: 1, calcada: 1.5, pista: [5.5, 4.5], sobe: [-0.5, 0.5], ideal: 0, portoes: [[-1.92, 3.1]], livre: [-3.7, -0.2], piso: 0.02 },
    // o posto e o mercado da história, também inventados e com lugar marcado: um só de cada na cidade, sempre no mesmo
    // lote, com a rua da frente no próprio trecho, as entradas de carro já rebaixadas e a guia inteira livre. Cada um
    // tenta primeiro o tamanho cheio e, se não couber ali, os menores. `predio` grava no bloco o prédio de que quem
    // desenha precisa (uso, um andar, por regra), começando `recuo` metros para dentro da divisa.
    ...[[26, 22, [[-8, 6], [8, 6]]], [22, 20, [[-6.5, 6], [6.5, 6]]], [18, 18, [[0, 9]]]].map(([frente, fundo, portoes]) => (
      { id: 'posto', frente, fundo, longe: [0, 1e9], ancora: [101.2, 94.4], perto: 280, ladeira: 1, esquina: 10, calcada: 1.5, pista: [5.5, 4.5], sobe: [-0.5, 0.5], ideal: 0, portoes, livre: [-frente / 2 - 3, frente / 2 + 3], piso: 0, predio: { uso: 'posto', recuo: 0, semente: 4001 } })),
    ...[[28, 30, 20], [24, 26, 16], [20, 24, 14]].map(([frente, fundo, entrada]) => (
      { id: 'mercado', frente, fundo, longe: [0, 1e9], ancora: [-243.8, 655.7], perto: 300, ladeira: 1, esquina: 10, calcada: 1.5, pista: [5.5, 4.5], sobe: [-0.5, 0.5], ideal: 0, portoes: [[0, entrada]], livre: [-frente / 2 - 3, frente / 2 + 3], piso: 0, predio: { uso: 'mercado', recuo: 6, semente: 4002 } })),
  ];
  const dentroDaArea = (x, z) => x > I0 * LADO + 4 && x < (I1 + 1) * LADO - 4 && z > J0 * LADO + 4 && z < (J1 + 1) * LADO - 4;
  for (const pedido of PEDIDOS) {
    // já achou lugar num tamanho maior
    if (lotes[pedido.id]) continue;
    let melhor = null;
    for (const t of trechos) {
      const p = t.par;
      if (p.tipo === 'servico' || p.tipo === 'rodovia' || p.ponte || (pedido.tipo && p.tipo !== pedido.tipo) || (pedido.comNome && !p.nome)) continue;
      // posto e mercado: rua de asfalto, que não seja de rotatória nem lateral de rodovia
      if (pedido.predio && (p.piso !== 'asfalto' || p.rot || p.semVaga)) continue;
      if (p.g * 2 < pedido.pista[p.mao]) continue;
      // o lote fica à direita de quem dirige: na mão única, à direita das estações; na mão dupla, de qualquer lado
      for (const sentido of p.mao ? [1] : [1, -1]) {
        const lado = -sentido;
        const calcada = lado > 0 ? p.cE : p.cD;
        if (calcada < pedido.calcada) continue;
        const meia = pedido.frente / 2;
        // quem tem lugar marcado é procurado de palmo em palmo, e só perto dele
        if (pedido.ancora && Math.min(...t.pts.map((q) => Math.hypot(q[0] - pedido.ancora[0], q[1] - pedido.ancora[1]))) > (pedido.perto ?? 400)) continue;
        // a ponta do lote fica a `esquina` metros da boca do cruzamento (6, ou mais para quem tem entrada larga)
        const daEsquina = pedido.esquina ?? 6;
        for (let s = t.est[0].s + meia + daEsquina; s < t.est.at(-1).s - meia - daEsquina; s += pedido.ancora ? 0.25 : 3) {
          const [a, m, b] = [noTracado(t, s - meia), noTracado(t, s), noTracado(t, s + meia)];
          if (a.dx * b.dx + a.dz * b.dz < 0.9985) continue;
          // sentido do trânsito na frente do lote e o lado de dentro dele
          const [tx, tz] = [m.dx * sentido, m.dz * sentido];
          const [nx, nz] = [-tz, tx];
          const borda = p.g + calcada + 0.02;
          const [fx, fz] = [m.x + nx * borda, m.z + nz * borda];
          const canto = (u, v) => [fx + tx * u + nx * v, fz + tz * u + nz * v];
          const pts = [canto(-meia, 0), canto(meia, 0), canto(meia, pedido.fundo), canto(-meia, pedido.fundo)];
          if (!pts.every(([x, z]) => dentroDaArea(x, z))) continue;
          if (pedido.miolo && !pts.every(([x, z]) => x > pedido.miolo[0] && z > pedido.miolo[1] && x < pedido.miolo[2] && z < pedido.miolo[3])) continue;
          const longe = Math.hypot(fx, fz);
          if (longe < pedido.longe[0] || longe > pedido.longe[1]) continue;
          if (lotes.restaurante && pedido.id === 'casa' && Math.hypot(fx - lotes.restaurante.x, fz - lotes.restaurante.z) < 120) continue;
          // nenhuma outra rua por dentro e nenhum prédio de verdade em cima (com meio metro de folga)
          let livre = true;
          for (let u = -meia; u <= meia && livre; u += meia / 3) {
            for (let v = 1; v <= pedido.fundo && livre; v += pedido.fundo / 5) {
              const [x, z] = canto(u, v);
              const r = viaPerto(x, z);
              if (r && r.d - r.t.par.g - (r.lado > 0 ? r.t.par.cE : r.t.par.cD) < 0.5) livre = false;
            }
          }
          const comFolga = [canto(-meia - 0.5, -0.4), canto(meia + 0.5, -0.4), canto(meia + 0.5, pedido.fundo + 0.5), canto(-meia - 0.5, pedido.fundo + 0.5)];
          if (!livre || (!pedido.sobreContorno && ocupado(comFolga))) continue;
          // altura da calçada em cada portão, no sentido do trânsito
          const naFrente = (u) => alturaNoTrecho(t, s + u * sentido) + 0.165;
          const us = pedido.portoes.map((q) => q[0]);
          const sobe = naFrente(Math.max(...us, meia * 0.6)) - naFrente(Math.min(...us, -meia * 0.6));
          // quem tem lugar marcado fica nele com a ladeira que a rua tiver ali (os portões vencem a diferença)
          if ((!pedido.ancora || pedido.ladeira) && (sobe < pedido.sobe[0] || sobe > pedido.sobe[1])) continue;
          if (pedido.perto && Math.hypot(fx - pedido.ancora[0], fz - pedido.ancora[1]) > pedido.perto) continue;
          // o restaurante tem lugar marcado desde a primeira versão (a âncora): acertos de altura ou de largura nas ruas
          // não podem mudá-lo de quadra; a regra só escolhe o melhor ponto ali perto
          const nota = Math.abs(sobe - pedido.ideal) * 2 + Math.abs(longe - (pedido.id === 'restaurante' ? 320 : 2000)) / 150 + (pedido.ancora ? Math.hypot(fx - pedido.ancora[0], fz - pedido.ancora[1]) * 4 : 0);
          if (melhor && nota >= melhor.nota) continue;
          const alturas = us.map(naFrente);
          const y = (Math.min(...alturas) + Math.max(...alturas)) / 2 + pedido.piso;
          melhor = { nota, t, s, sentido, lado, pts, x: fx, z: fz, y, rumo: Math.atan2(nx, nz), sobe, alturas: alturas.map((h) => h - y) };
        }
      }
    }
    if (!melhor) {
      console.log(`lote ${pedido.id}: nenhum lugar serve nesta área`);
      continue;
    }
    const { t, s, sentido, lado, pts } = melhor;
    const arred = (v, casas = 100) => Math.round(v * casas) / casas;
    lotes[pedido.id] = { x: arred(melhor.x), y: arred(melhor.y), z: arred(melhor.z), rumo: arred(melhor.rumo, 1e4), frente: pedido.frente, fundo: pedido.fundo };
    // a casa do personagem não leva nem o nome da rua para o arquivo: quem quiser mostrar a rua pergunta ao grafo
    if (pedido.id !== 'casa') lotes[pedido.id].rua = t.par.nome;
    // o prédio que os contornos de verdade põem em cima do lote marcado sai (os vizinhos, que só encostam, ficam)
    // (os contornos de verdade costumam juntar casas geminadas numa peça só: essa não some inteira, é recortada. Fica
    // o pedaço de cada lado do lote, colado na divisa com 2 cm de folga, com o mesmo uso e os mesmos andares, e some só
    // a faixa do lote. Pedaço com menos de 2 m de largura sai.)
    if (pedido.sobreContorno) {
      const meia = (pedido.frente / 2) * (pedido.geminadas ? 3 : 1);
      const [sen, cos] = [Math.sin(melhor.rumo), Math.cos(melhor.rumo)];
      // no quadro do lote: u ao longo da frente, v para dentro
      const noLote = ([x, z]) => [(x - melhor.x) * cos - (z - melhor.z) * sen, (x - melhor.x) * sen + (z - melhor.z) * cos];
      const noMundo = ([u, v]) => [melhor.x + u * cos + v * sen, melhor.z - u * sen + v * cos];
      /** O que sobra do polígono do lado de fora de u = limite (sinal 1: u maior; -1: u menor). */
      const cortar = (pol, limite, sinal) => {
        const saida = [];
        pol.forEach((a, i) => {
          const b = pol[(i + 1) % pol.length];
          const [da, db] = [(a[0] - limite) * sinal, (b[0] - limite) * sinal];
          if (da >= 0) saida.push(a);
          if (da >= 0 !== db >= 0) {
            const f = da / (da - db);
            saida.push([limite, a[1] + (b[1] - a[1]) * f]);
          }
        });
        return saida;
      };
      for (const q of [...predios]) {
        if (q.regra || q.saiu) continue;
        const pol = q.pts.map(noLote);
        // toca o lote? algum canto dele dentro, ou algum ponto do lote dentro dele
        let toca = pol.some(([u, v]) => Math.abs(u) < meia && v > 0 && v < pedido.fundo);
        for (let u = -meia + 0.25; u < meia && !toca; u += 0.5) for (let v = 0.25; v < pedido.fundo && !toca; v += 0.5) toca = dentro(...noMundo([u, v]), q.pts);
        if (!toca) continue;
        q.saiu = 1;
        for (const sinal of [-1, 1]) {
          const resto = cortar(pol, sinal * (meia + 0.02), sinal);
          if (resto.length < 3) continue;
          const us = resto.map((r) => r[0]);
          let area = 0;
          resto.forEach((r, i) => {
            const t2 = resto[(i + 1) % resto.length];
            area += r[0] * t2[1] - t2[0] * r[1];
          });
          if (Math.max(...us) - Math.min(...us) < 2 || Math.abs(area) / 2 < 12) continue;
          // a frente do pedaço: o lado mais deitado ao longo da rua e mais perto dela
          let [frente, nota] = [0, -Infinity];
          resto.forEach((r, i) => {
            const t2 = resto[(i + 1) % resto.length];
            const longo = Math.hypot(t2[0] - r[0], t2[1] - r[1]) || 1;
            const n = (Math.abs(t2[0] - r[0]) / longo) * 10 - ((r[1] + t2[1]) / 2) * 0.25 + Math.min(longo, 12) * 0.1;
            if (n > nota) [frente, nota] = [i, n];
          });
          const ptsNovos = resto.map(noMundo);
          // os lados que ficaram em cima da divisa do lote são parede de divisa: sem beiral nem janela para o vizinho
          const limite = sinal * (meia + 0.02);
          const divisas = resto.flatMap((r, i) => (Math.abs(r[0] - limite) < 0.01 && Math.abs(resto[(i + 1) % resto.length][0] - limite) < 0.01 ? [i] : []));
          // o comércio do contorno é um só: fica no pedaço do lado da porta dele, e o outro pedaço é casa
          const semLoja = q.porta && noLote([q.porta.x, q.porta.z])[0] * sinal < 0 && { uso: 'casa', andares: Math.min(q.andares, 2), tipo: '', nome: '', terreo: [] };
          guardar({ ...q, ...semLoja, saiu: 0, pts: ptsNovos, frente, divisas, semente: (q.semente + (sinal > 0 ? 7 : 13)) % 65536, mx: ptsNovos.reduce((m, r) => m + r[0], 0) / ptsNovos.length, mz: ptsNovos.reduce((m, r) => m + r[1], 0) / ptsNovos.length });
        }
      }
    }
    // o prédio que a história ergue ali vai no bloco como qualquer outro, por regra, com a frente na divisa (ou
    // recuada) e virado para a rua: é por ele que quem desenha sabe que ali é o posto ou o mercado
    if (pedido.predio) {
      const [a, b, c, d] = pts;
      const para = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      const f = pedido.predio.recuo / pedido.fundo;
      // frente recuada: os cantos da frente andam para dentro ao longo dos lados
      let contorno = [para(a, d, f), para(b, c, f), c, d];
      let area = 0;
      contorno.forEach((p, i) => {
        const q = contorno[(i + 1) % 4];
        area += p[0] * q[1] - q[0] * p[1];
      });
      // sentido anti-horário visto de cima (área negativa em x, z), com a frente no primeiro lado
      if (area > 0) contorno = [contorno[1], contorno[0], contorno[3], contorno[2]];
      guardar({ pts: contorno, frente: 0, y: melhor.y, uso: pedido.predio.uso, andares: 1, semente: pedido.predio.semente, mx: (pts[0][0] + pts[2][0]) / 2, mz: (pts[0][1] + pts[2][1]) / 2, regra: 1, rua: { t, lado, y: melhor.y, s } });
    }
    // nada de prédio por regra ali dentro
    const reserva = { pts, regra: 1, mx: (pts[0][0] + pts[2][0]) / 2, mz: (pts[0][1] + pts[2][1]) / 2 };
    for (const k of celulasDe(pts)) (gradePredios.get(k) ?? gradePredios.set(k, []).get(k)).push(reserva);
    // no portão a calçada chega à divisa na altura do piso do lote: o carro entra sem degrau
    for (const [u, largura] of pedido.portoes) t.reb.push({ s: s + u * sentido, largura, lado, nivel: lotes[pedido.id].y });
    const livrar = (a, b) => (t.livres ??= []).push({ s0: s + Math.min(a * sentido, b * sentido), s1: s + Math.max(a * sentido, b * sentido), lado });
    livrar(...pedido.livre);
    // as duas casas coladas: o mesmo lote, um para cada lado, com tudo trocado de lado e a altura do portão de cada uma
    for (const [k, id] of (pedido.geminadas ?? []).entries()) {
      const meio = (k ? 1 : -1) * pedido.frente;
      const [sen, cos] = [Math.sin(melhor.rumo), Math.cos(melhor.rumo)];
      const canto = (u, v) => [melhor.x + (meio + u) * cos + v * sen, melhor.z - (meio + u) * sen + v * cos];
      const [x, z] = canto(0, 0);
      const portoes = pedido.portoes.map(([u, largura]) => [meio - u, largura]);
      const y = portoes.reduce((h, [u]) => h + alturaNoTrecho(t, s + u * sentido) + 0.165, 0) / portoes.length + pedido.piso;
      lotes[id] = { x: arred(x), y: arred(y), z: arred(z), rumo: lotes[pedido.id].rumo, frente: pedido.frente, fundo: pedido.fundo, carro: pedido.carros[k] };
      const quadra = [canto(-pedido.frente / 2, 0), canto(pedido.frente / 2, 0), canto(pedido.frente / 2, pedido.fundo), canto(-pedido.frente / 2, pedido.fundo)];
      const ali = { pts: quadra, regra: 1, mx: (quadra[0][0] + quadra[2][0]) / 2, mz: (quadra[0][1] + quadra[2][1]) / 2 };
      for (const c of celulasDe(quadra)) (gradePredios.get(c) ?? gradePredios.set(c, []).get(c)).push(ali);
      for (const [u, largura] of portoes) t.reb.push({ s: s + u * sentido, largura, lado, nivel: lotes[id].y });
      livrar(meio - pedido.livre[1], meio - pedido.livre[0]);
      console.log(`lote ${id}: piso a ${((lotes[id].y - lotes[pedido.id].y) * 100).toFixed(0)} cm do da casa`);
    }
    console.log(`lote ${pedido.id}: ${pedido.id === 'casa' ? 'rua residencial' : t.par.nome || 'rua sem nome'} (${t.par.tipo}, pista ${(t.par.g * 2).toFixed(1)} m, calçada ${(lado > 0 ? t.par.cE : t.par.cD).toFixed(1)} m), a ${Math.hypot(melhor.x, melhor.z).toFixed(0)} m do centro; a rua sobe ${(melhor.sobe * 100).toFixed(0)} cm entre os portões; calçada nos portões a ${melhor.alturas.map((h) => `${(h * 100).toFixed(0)} cm`).join(' e ')} do piso do lote`);
  }
}

// ── o que o cadastro tem e o mapa não: prédio, comércio e obra na beira da rua, no lugar do endereço ──
{
  const conta = {};
  const faltou = {};
  const reaproveitados = {};
  /** Quem está no lugar destes pontos. */
  const quemOcupa = (pts) => {
    const meu = [...meios(pts), [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]];
    return new Set(celulasDe(pts).flatMap((k) => gradePredios.get(k) ?? []).filter((o) => meu.some(([x, z]) => dentro(x, z, o.pts)) || meios(o.pts).some(([x, z]) => dentro(x, z, pts))));
  };
  /**
   * A porta da torre está diante de lojas baixas que tomam a testada: são o térreo dela, que o cadastro numera à parte. Os pedaços
   * encostados viram um prédio só, até dar a laje dos andares. Loja debaixo de moradia fica só com o ramo.
   */
  const juntarNaTorre = (j, porta) => {
    const serve = (q) => !q.regra && !q.doMapa && !q.dono && !q.torre && ['comercio', 'loja', 'escritorio', 'restaurante', 'farmacia', 'banco', 'saude', 'casa', 'sobrado', 'predio'].includes(q.uso) && !SO_TERREO.has(q.tipo) && q.tipo !== 'hospital';
    const longe = (q) => (dentro(porta[0], porta[1], q.pts) ? 0 : Math.min(...meios(q.pts).map(([x, z]) => Math.hypot(x - porta[0], z - porta[1]))));
    const daqui = [...new Set(celulasDe([porta]).flatMap((k) => gradePredios.get(k) ?? []))].filter(serve).map((q) => ({ q, d: longe(q) })).sort((a, b) => a.d - b.d);
    if (!daqui.length || daqui[0].d > 10) return false;
    const laje = Math.max(110, Math.min(j.andares * 14, j.w * j.d));
    const grupo = [daqui[0].q];
    let pts = grupo[0].pts;
    while (areaDe(pts) < laje) {
      const mais = daqui.map(({ q }) => ({ q, com: !grupo.includes(q) && q.uso !== 'predio' && casco([...pts, ...q.pts]) }))
        .find(({ q, com }) => com && areaDe(com) < (areaDe(pts) + areaDe(q.pts)) * 1.08 && areaDe(com) < 620);
      if (!mais) break;
      grupo.push(mais.q);
      pts = limpar(mais.com);
    }
    if (areaDe(pts) < 110 || (grupo.length > 1 && (invasao(pts) || [...quemOcupa(pts)].some((o) => !grupo.includes(o))))) return false;
    const [base] = grupo;
    const terreo = grupo.filter((q) => q.tipo && !['vago', 'galpao', 'apartamentos', 'escritorios', 'galeria'].includes(q.tipo)).map((q) => [q.tipo, '', 0]);
    tirar(new Set(grupo));
    guardar(naTorre({ ...base, pts, ...(grupo.length > 1 && { frente: frenteDe(pts, { ...base.rua, px: porta[0], pz: porta[1] }) }), uso: j.uso, andares: chapa ? Math.max(3, ...grupo.map((q) => q.andares)) : Math.max(base.uso === 'predio' ? base.andares : 0, Math.min(j.andares, Math.max(3, Math.floor(areaDe(pts) / 14)))), doCadastro: 1, semEndereco: 0, ...doComercio(j), terreo: [...(j.terreo ?? []), ...terreo].slice(0, 4) }));
    return true;
  };
  /**
   * A loja cujo endereço caiu num contorno que já tem dono: vai para o telhado sem ramo ali em frente, vira uma das lojas do térreo
   * do prédio alto ou divide a frente larga com a que já está nela, cada uma do lado da porta dela.
   */
  const encaixar = (j, porta) => {
    const ate = (q) => (dentro(porta[0], porta[1], q.pts) ? 0 : Math.min(...q.pts.map((a, i) => { const b = q.pts[(i + 1) % q.pts.length]; const [ux, uz] = [b[0] - a[0], b[1] - a[1]]; const f = limitar(((porta[0] - a[0]) * ux + (porta[1] - a[1]) * uz) / (ux * ux + uz * uz || 1), 0, 1); return Math.hypot(a[0] + ux * f - porta[0], a[1] + uz * f - porta[1]); })));
    const perto = [...new Set(celulasDe([[porta[0] - 18, porta[1] - 18], [porta[0] + 18, porta[1] + 18]]).flatMap((k) => gradePredios.get(k) ?? []))].filter((q) => !q.regra && q.uso !== 'terreno' && q.uso !== 'obra' && !q.dono && !naCasa(q.mx, q.mz)).map((q) => ({ q, d: ate(q) })).filter((k) => k.d < 18).sort((a, b) => a.d - b.d).map((k) => k.q);
    const minimoDele = { posto: 220, mercado: 160, galpao: 120, concessionaria: 120 }[j.tipo] ?? 36;
    const vago = perto.find((q) => (q.tipo === 'vago' || (q.semEndereco && !q.tipo && q.uso !== 'edicula')) && !q.doMapa && !q.torre && areaDe(q.pts) >= minimoDele);
    if (vago) return Object.assign(vago, { uso: j.uso, doCadastro: 1, semEndereco: 0, ...doComercio(j) }) && naTorre(vago) && 'vago';
    if (SO_TERREO.has(j.tipo) || ['escola', 'saude', 'hotel', 'publico', 'esporte'].includes(j.uso)) return null;
    const [q] = perto;
    if (!q) return null;
    if (q.uso === 'predio') {
      const [a, b] = [q.pts[q.frente], q.pts[(q.frente + 1) % q.pts.length]];
      if ((q.terreo ??= []).length >= limitar(Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.4), 2, q.andares > 3 ? 5 : 7)) return null;
      q.terreo = [...q.terreo, [j.tipo, j.nome ?? '', j.real ?? 0]];
      if (!q.tipo) q.tipo = 'apartamentos';
      return 'terreo';
    }
    if (!q.tipo || q.doMapa || SO_TERREO.has(q.tipo) || ['escola', 'saude', 'hotel', 'publico', 'esporte', 'igreja', 'galpao', 'mercado'].includes(q.uso)) return null;
    const [a, b] = [q.pts[q.frente], q.pts[(q.frente + 1) % q.pts.length]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 9.4) return null;
    const [ex, ez] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const no = (x, z) => (x - a[0]) * ex + (z - a[1]) * ez;
    const [meu, dele] = [no(...porta), q.porta ? no(q.porta.x, q.porta.z) : l / 2];
    const onde = limitar((meu + dele) / 2, 4.7, l - 4.7);
    const lado = meu >= dele ? 1 : -1;
    const maior = (s) => cortarEm(q.pts, a[0] + ex * onde, a[1] + ez * onde, ex * s, ez * s).map(limpar).sort((m, n) => areaDe(n) - areaDe(m))[0];
    const [novo, resto] = [maior(lado), maior(-lado)];
    if (!novo || !resto || areaDe(novo) < 36 || areaDe(resto) < 36 || finura(novo) < 3.5 || finura(resto) < 3.5) return null;
    tirar(new Set([q]));
    const pedaco = (pts, mudar) => { const [mx, mz] = centroDe(pts); return { ...q, pts, mx, mz, area: areaDe(pts), frente: frenteDe(pts, q.rua), semente: misturar(mx, mz) % 65536, ...mudar }; };
    guardar(pedaco(resto, {}));
    guardar(naTorre(pedaco(novo, { uso: j.uso, porta: { x: porta[0], z: porta[1] }, ...doComercio(j) })));
    return 'frenteDividida';
  };
  const TAMANHOS = [[1, 1], [0.8, 1], [0.8, 0.75], [0.62, 0.75], [0.62, 0.55], [0.45, 0.5]];
  const PASSOS = [0, 1.5, -1.5, 3, -3, 5, -5, 7.5, -7.5, 10, -10, 13, -13, 16, -16];
  const minimo = (j) => (j.alto ? 9 : 4.6);
  for (const j of semContorno) {
    const t = trechos[j.via];
    const rotulo = j.alto ? (j.andares >= 4 ? 'alto' : 'predio') : j.uso === 'obra' ? 'obra' : 'comercio';
    const p = t.par;
    const calcada = j.lado > 0 ? p.cE : p.cD;
    if (p.ponte) continue;
    const aqui = noTracado(t, j.s);
    const s = sorteio(misturar(aqui.x, aqui.z) ^ 0x6b1f);
    const centro = Math.hypot(aqui.x, aqui.z);
    const recuo = centro < 900 || !j.alto ? 0.15 : 2.5;
    // o prédio alto e o posto valem mais que o contorno miúdo em que caíram, ou que o vizinho em que ninguém mora nem trabalha
    const manda = j.alto || j.tipo === 'posto';
    const cede = (o) => !o.torre && ((o === j.no && j.sozinho) || (manda && o.semEndereco && !o.doMapa && Math.abs(o.area) < 260));
    // o endereço de um ponto conhecido é o próprio ponto, que o jogo desenha à parte
    const naPorta = [2, 8].map((v) => [aqui.x + aqui.dz * j.lado * (p.g + calcada + v), aqui.z - aqui.dx * j.lado * (p.g + calcada + v)]);
    if (emMarco([[-3, 0], [3, 0], [3, 1], [-3, 1]].map(([u, v]) => [naPorta[v][0] + aqui.dx * u, naPorta[v][1] + aqui.dz * u]))) { conta.noPontoConhecido = (conta.noPontoConhecido ?? 0) + 1; continue; }
    let feito = false;
    // do tamanho pedido para o menor, e do lugar certo para os lados
    busca: for (const [kw, kd] of TAMANHOS) {
      const w = Math.max(minimo(j), j.w * kw);
      const d = Math.max(j.alto ? 120 / w : 6, j.d * kd);
      for (const passo of PASSOS) {
        const [s0, s1] = [j.s + passo - w / 2, j.s + passo + w / 2];
        if (s0 < t.est[0].s || s1 > t.est.at(-1).s) continue;
        const [a, b] = [noTracado(t, s0), noTracado(t, s1)];
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [dx, dz] = [(b.x - a.x) / l, (b.z - a.z) / l];
        const [nx, nz] = [dz * j.lado, -dx * j.lado];
        const perto = p.g + calcada + recuo;
        let pts = [[a.x + nx * perto, a.z + nz * perto], [b.x + nx * perto, b.z + nz * perto], [b.x + nx * (perto + d), b.z + nz * (perto + d)], [a.x + nx * (perto + d), a.z + nz * (perto + d)]];
        // sentido anti-horário visto de cima, com a frente na primeira aresta
        if (pts.reduce((v, q, i) => v + q[0] * pts[(i + 1) % 4][1] - pts[(i + 1) % 4][0] * q[1], 0) > 0) pts = [pts[1], pts[0], pts[3], pts[2]];
        const [mx, mz] = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2];
        if (invasao(pts) || emMarco(pts)) continue;
        // só se ergue o que se vê em pé: endereço sem telhado na malha de alturas não vira prédio
        const visto = chapa && telhadoDe(chapa, pts, emPe.dono);
        if (visto && (visto.presenca < 0.4 || visto.limpo < 0.5)) continue;
        const no = quemOcupa(pts.map(([x, z]) => [mx + (x - mx) * 1.03, mz + (z - mz) * 1.03]));
        if ([...no].some((o) => !cede(o))) continue;
        if (no.size) tirar(no);
        guardar(naTorre({ pts, frente: 0, y: alturaNoTrecho(t, j.s + passo) + (calcada ? 0.165 : 0), uso: j.uso, andares: visto ? Math.max(j.alto ? 3 : 1, SO_TERREO.has(j.tipo) ? 1 : Math.min(j.alto ? 30 : 3, andaresPela(visto.p50))) : j.andares || (s() < 0.3 && !SO_TERREO.has(j.tipo) ? 2 : 1), semente: misturar(mx, mz) % 65536, mx, mz, rua: { t, lado: j.lado, s: j.s + passo }, doCadastro: 1, ...doComercio(j) }));
        feito = true;
        break busca;
      }
    }
    if (!feito && j.uso !== 'obra') {
      // não há testada livre: fica no contorno de onde veio, ou no vizinho sem endereço, na altura que ele aguenta
      const porta = [aqui.x + aqui.dz * j.lado * (p.g + calcada + 3), aqui.z - aqui.dx * j.lado * (p.g + calcada + 3)];
      const perto = [...new Set(celulasDe([porta]).flatMap((k) => gradePredios.get(k) ?? []))].filter((o) => o.semEndereco && !o.doMapa && o.area >= 40 && o.uso !== 'edicula' && o.pts.some((q) => Math.hypot(q[0] - porta[0], q[1] - porta[1]) < 12));
      // a torre com porta diante de um telhado sem ramo é esse telhado: quem anotou as casas dali anotou o vizinho
      const dela = !j.alto ? null : [...new Set(celulasDe([porta]).flatMap((k) => gradePredios.get(k) ?? []))].filter((q) => !q.regra && !q.doMapa && !q.tipo && !q.dono && !q.torre && areaDe(q.pts) >= 110)
        .map((q) => ({ q, d: Math.min(...meios(q.pts).map(([x, z]) => Math.hypot(x - porta[0], z - porta[1])), dentro(porta[0], porta[1], q.pts) ? 0 : 1e9) })).filter((k) => k.d < 14).sort((a, b) => a.d - b.d)[0]?.q;
      const o = j.no && predios.includes(j.no) && (j.sozinho || !j.no.tipo) ? j.no : perto[0] ?? dela;
      const area = o && areaDe(o.pts);
      if (o && !(j.tipo === 'posto' && area < 200)) {
        Object.assign(o, { uso: j.uso, andares: chapa ? Math.max(o.andares, j.alto ? 3 : 1) : j.alto ? Math.min(j.andares, Math.max(3, Math.floor(area / 14))) : j.andares || o.andares, doCadastro: 1, semEndereco: 0, ...doComercio(j) });
        naTorre(o);
        reaproveitados[rotulo] = (reaproveitados[rotulo] ?? 0) + 1;
        continue;
      }
      if (j.alto && juntarNaTorre(j, porta)) {
        reaproveitados.torreNoTerreo = (reaproveitados.torreNoTerreo ?? 0) + 1;
        continue;
      }
      const como = chapa && !j.alto && encaixar(j, porta);
      if (como) {
        reaproveitados[como] = (reaproveitados[como] ?? 0) + 1;
        continue;
      }
    }
    const onde = feito ? conta : faltou;
    onde[rotulo] = (onde[rotulo] ?? 0) + 1;
  }
  if (semContorno.length) console.log(`cadastro, fora dos contornos: erguidos ${JSON.stringify(conta)}, no contorno vizinho ${JSON.stringify(reaproveitados)}, sem lugar na testada ${JSON.stringify(faltou)}; prédios de 4 ou mais andares agora ${altos()}`);
}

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
          // NADA DE PRÉDIO INVENTADO: onde os contornos de verdade mostram vazio, a cidade fica vazia. No centro o lote
          // vira terreno murado (muro, tapume ou grade, sem construção), que também é o lugar onde a história pode pôr
          // os poucos lugares inventados dela (o posto, o mercado); fora do centro não se põe nada: é mato ou quintal.
          if (centro >= 1000) {
            s();
            pos += largura + 1.5 + s() * 3;
            continue;
          }
          // telhado à vista ou praça: ali não há terreno vazio que murar
          if (chapa && (telhadoDe(chapa, pts).presenca > 0.4 || emMarco(pts))) { pos += largura; continue; }
          const uso = 'terreno';
          const andares = 1;
          const y = alturaNoTrecho(t, pos + largura / 2) + 0.165;
          guardar({ pts, frente, y, uso, andares, semente: misturar(mx, mz) % 65536, mx, mz, regra: 1, rua: { t, lado, y, s: pos + largura / 2 } });
          contagem.porRegra++;
        }
      }
      pos += largura + (centro < 900 ? (s() < 0.8 ? 0 : 3 + s() * 3) : 1.5 + s() * 3);
    }
  }
}

// ── no miolo do centro não sobra terreno aberto na beira da calçada ──
// Onde nem as fontes nem os lotes por regra puseram prédio, a testada é fechada por um terreno murado (uso 'terreno':
// muro, tapume ou grade com portão, quem desenha escolhe pela semente). Também é lote por regra, marcado com `r: 1`.
{
  let fechados = 0;
  const quadrado = (x, z) => [[x - 0.4, z - 0.4], [x + 0.4, z - 0.4], [x + 0.4, z + 0.4], [x - 0.4, z + 0.4]];
  for (const t of trechos) {
    const p = t.par;
    if (p.tipo === 'servico' || p.tipo === 'rodovia' || p.ponte) continue;
    const meio = noTracado(t, t.fino.comprimento / 2);
    if (Math.hypot(meio.x, meio.z) > 800) continue;
    for (const lado of [1, -1]) {
      const calcada = lado > 0 ? p.cE : p.cD;
      // canteiro central não tem lote
      if (calcada < 1.2) continue;
      const borda = p.g + calcada + 0.15;
      const naBeira = (d, fundo) => {
        const q = noTracado(t, d);
        return [q.x + q.dz * lado * (borda + fundo), q.z - q.dx * lado * (borda + fundo)];
      };
      const vazio = (d) => [2.5, 6].every((fundo) => {
        const [x, z] = naBeira(d, fundo);
        const r = viaPerto(x, z);
        return !ocupado(quadrado(x, z)) && (!r || r.d - r.t.par.g - (r.lado > 0 ? r.t.par.cE : r.t.par.cD) > 0.3);
      });
      const [ini, fim] = [t.est[0].s + 1, t.est.at(-1).s - 1];
      let comeco = null;
      for (let d = ini; d <= fim + 2; d += 2) {
        const livre = d <= fim && vazio(d);
        if (livre && comeco === null) comeco = d;
        const acabou = comeco !== null && (!livre || d - comeco >= 22);
        if (!acabou) continue;
        const [d0, d1] = [comeco, livre ? d : d - 2];
        comeco = livre ? d : null;
        if (d1 - d0 < 5) continue;
        for (const fundo of [10, 6, 3.5]) {
          let pts = [naBeira(d0, 0), naBeira(d1, 0), naBeira(d1, fundo), naBeira(d0, fundo)];
          let area = 0;
          pts.forEach((a, i) => {
            const b = pts[(i + 1) % 4];
            area += a[0] * b[1] - b[0] * a[1];
          });
          if (area > 0) pts = [pts[1], pts[0], pts[3], pts[2]];
          if (invasao(pts) || ocupado(pts)) continue;
          const [mx, mz] = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2];
          guardar({ pts, frente: 0, y: alturaNoTrecho(t, (d0 + d1) / 2) + 0.165, uso: 'terreno', andares: 1, semente: misturar(mx, mz) % 65536, mx, mz, regra: 1 });
          fechados++;
          break;
        }
      }
    }
  }
  console.log(`terrenos murados no centro: ${fechados}`);
}

// ── o mesmo letreiro em dois prédios colados é um lugar só, que o cadastro e o mapa puseram em dois contornos ──
// Fica no que o mapa diz ser dele ou, sem isso, no maior; o outro segue com o ramo e sem letreiro.
{
  const JUNTO = 45;
  /** De parede a parede, pelos cantos e pelos meios. */
  const entre = (a, b) => Math.min(...meios(a.pts).flatMap(([x, z]) => meios(b.pts).map(([u, v]) => Math.hypot(x - u, z - v))));
  // nome de uma palavra só ou de duas pode ser o ramo ("Bar e Lanchonete" é de todo mundo)
  const proprio = (nome, real) => nome && (real || (nome.split(' ').length > 2 && !/ e /.test(nome)));
  const porNome = new Map();
  const anotar = (q, nome, peso, apagar) => {
    const k = semAcento(nome);
    (porNome.get(k) ?? porNome.set(k, []).get(k)).push({ q, peso, apagar });
  };
  for (const q of predios) {
    if (q.saiu) continue;
    const peso = areaDe(q.pts) + (q.dono ? 1e5 : 0);
    if (proprio(q.nome, q.real)) anotar(q, q.nome, peso, () => Object.assign(q, { nome: null, real: 0 }));
    for (const l of q.terreo ?? []) if (proprio(l[1], l[2])) anotar(q, l[1], peso / 10, () => { l[1] = ''; l[2] = 0; });
  }
  let apagados = 0;
  for (const l of porNome.values()) {
    const ficam = [];
    for (const o of l.sort((a, b) => b.peso - a.peso)) {
      if (!ficam.some((f) => f.q === o.q || entre(f.q, o.q) < JUNTO)) ficam.push(o);
      else { o.apagar(); apagados++; }
    }
  }
  console.log(`letreiros repetidos apagados: ${apagados}`);
}

// ── parede de verdade é reta ──
// Os contornos medidos trazem quina de dois ou três graus no meio de uma parede, ponta fina e lado de um palmo, que a foto de cima
// inventa e que o telhado e a calha não sabem contornar. Sai a quina, e a frente continua sendo a mesma parede.
if (chapa) {
  let quinas = 0;
  for (const q of predios) {
    if (q.saiu || q.regra || q.divisas?.length || naCasa(q.mx, q.mz)) continue;
    const inteiro = areaDe(q.pts);
    for (let mexeu = true; mexeu && q.pts.length > 3; ) {
      mexeu = false;
      const n = q.pts.length;
      let pior = null;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = [q.pts[(i + n - 1) % n], q.pts[i], q.pts[(i + 1) % n]];
        const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
        const [l, m] = [Math.hypot(ux, uz), Math.hypot(vx, vz)];
        const dobra = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
        const flecha = Math.abs(ux * vz - uz * vx) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-6);
        // quina que quase não dobra, ponta que volta por cima dela mesma, ou degrau de menos de 30 cm
        if (!(dobra < 0.14 || dobra > 2.75 || flecha < 0.22 || Math.min(l, m) < 0.3)) continue;
        if (!pior || flecha < pior.flecha) pior = { i, flecha };
      }
      if (!pior) break;
      const pts = q.pts.filter((_, i) => i !== pior.i);
      if (Math.abs(areaDe(pts) - inteiro) > inteiro * 0.08) break;
      q.frente = q.frente === pior.i ? (pior.i + n - 2) % (n - 1) : q.frente > pior.i ? q.frente - 1 : Math.min(q.frente, n - 2);
      q.pts = pts;
      quinas++;
      mexeu = true;
    }
  }
  console.log(`quinas falsas tiradas: ${quinas}`);
}

// entrada de carro: guia rebaixada em frente, onde a frente dá para a calçada
for (const predio of predios) {
  const { pts, frente, uso } = predio;
  const s = sorteio(predio.semente ^ 0x77aa);
  const chance = { casa: 0.75, sobrado: 0.8, predio: 1, comercio: 0.2, posto: 1, galpao: 0.8, mercado: 0.6, terreno: 0.5 }[uso] ?? 0.15;
  const [p, q] = [pts[frente], pts[(frente + 1) % pts.length]];
  const meio = 0.3 + s() * 0.4;
  // prédio com loja na calçada: a frente é das lojas, e só metade deles tem portão de garagem nela
  if (s() >= (chapa && predio.terreo?.length ? chance * 0.45 : chance)) continue;
  // posto de verdade: entra-se por uma ponta e sai-se pela outra
  const daPonta = Math.hypot(q[0] - p[0], q[1] - p[1]) >= 12.5;
  const duas = uso === 'posto' && !predio.regra && daPonta;
  for (const f of duas ? [0.2, 0.8] : [meio]) {
    const [ex, ez] = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    const v = viaPerto(ex, ez);
    if (!v) continue;
    const guia = v.lado > 0 ? v.t.par.cE : v.t.par.cD;
    if (!guia || v.d - v.t.par.g - guia > 9) continue;
    const largura = uso === 'casa' || uso === 'sobrado' ? 3.2 : duas ? 6 : uso === 'posto' ? 7 : 4.2;
    // com a cidade medida há casa em todo lote de esquina: a entrada delas fica a oito metros do cruzamento
    const daEsquina = chapa && !naCasa(ex, ez) ? 8 : 3;
    const [ini, fim] = [v.t.est[0].s + daEsquina + largura / 2, v.t.est.at(-1).s - daEsquina - largura / 2];
    const livre = v.t.reb.every((r) => r.lado !== v.lado || Math.abs(r.s - v.s) > (r.largura + largura) / 2 + 1.2);
    if (v.s > ini && v.s < fim && livre) v.t.reb.push({ s: v.s, largura, lado: v.lado });
  }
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
const blocoDe = (x, z, naBorda = false) => {
  let [i, j] = [Math.floor(x / LADO), Math.floor(z / LADO)];
  // a rua que sai um pouco da área gravada fica com o bloco da borda: sem ela sobrava um buraco no fim do mundo
  if (naBorda && i >= I0 - 1 && i <= I1 + 1 && j >= J0 - 1 && j <= J1 + 1) [i, j] = [limitar(i, I0, I1), limitar(j, J0, J1)];
  if (i < I0 || i > I1 || j < J0 || j > J1) return null;
  const k = `${i}_${j}`;
  return blocos.get(k) ?? blocos.set(k, { i, j, nomes: [], vias: [], cruzamentos: [], predios: [], arvores: [], ...(process.env.IMONT_CADASTRO && { cad: 1 }) }).get(k);
};
const MAX_INTERVALOS = 12;
let pecas = 0;
for (const t of trechos) {
  for (let i0 = 0; i0 < t.est.length - 1; i0 += MAX_INTERVALOS) {
    const est = t.est.slice(i0, i0 + MAX_INTERVALOS + 1);
    const meio = est[est.length >> 1];
    const b = blocoDe(meio.x / 100, meio.z / 100, true);
    if (!b) continue;
    const [ox, oz] = [b.i * LADO * 100, b.j * LADO * 100];
    const [sa, sb] = [est[0].s, est.at(-1).s];
    let nome = b.nomes.indexOf(t.par.nome);
    if (nome < 0) nome = b.nomes.push(t.par.nome) - 1;
    const p = t.par;
    b.vias.push({
      t: t.id, k: p.tipo, g: Math.round(p.g * 100), c: [Math.round(p.cE * 100), Math.round(p.cD * 100)], m: p.mao, f: p.faixas, p: p.piso, n: nome,
      ...(p.rot && { ro: 1 }), ...(p.semVaga && { sv: 1 }), ...(t.canteiro && { ca: t.canteiro, pa: Math.min(t.id, t.outra.id) }),
      s: Math.round(sa * 100),
      // o que há em cada ponta: 1 cruzamento, 2 faixa de pedestre, 4 linha de pare, 8 dê a preferência (entrada de rotatória)
      x: [i0 === 0 ? 1 | (t.ba.faixa * 2) | (t.ba.pare * 4) | ((t.ba.cede ?? 0) * 8) : 0, i0 + MAX_INTERVALOS >= t.est.length - 1 ? 1 | (t.bb.faixa * 2) | (t.bb.pare * 4) | ((t.bb.cede ?? 0) * 8) : 0],
      // estações: x, z (cm dentro do bloco), y (cm acima da base do relevo) e rumo (décimos de milésimo de radiano)
      e: est.flatMap((q) => [q.x - ox, q.z - oz, q.y, q.r]),
      // diferença das distâncias já arredondadas: somadas, dão exatamente a distância da última estação, igual à da peça seguinte
      d: est.slice(1).map((q, i) => Math.round(q.s * 100) - Math.round(est[i].s * 100)),
      // altura (cm) a que a calçada chega na divisa em cada guia rebaixada da lista abaixo; -32768 é a rampa comum
      h: t.reb.filter((r) => r.s + r.largura / 2 + 0.7 > sa && r.s - r.largura / 2 - 0.7 < sb).map((r) => (r.nivel === undefined ? -32768 : Math.round(r.nivel * 100))),
      r: t.reb.filter((r) => r.s + r.largura / 2 + 0.7 > sa && r.s - r.largura / 2 - 0.7 < sb).flatMap((r) => [Math.round(r.s * 100), Math.round(r.largura * 100), r.lado]),
      // trechos da guia que ficam livres de carro parado, poste e árvore (frente de lote reservado): início, fim, lado
      z: (t.livres ?? []).filter((l) => l.s1 > sa && l.s0 < sb).flatMap((l) => [Math.round(l.s0 * 100), Math.round(l.s1 * 100), l.lado]),
      q: t.def.filter((d) => d.s - d.meia > sa + 0.3 && d.s + d.meia < sb - 0.3).flatMap((d) => [CODIGO_DEFEITO[d.tipo], Math.round(d.s * 100), d.lado, d.a, d.b, d.h]),
    });
    pecas++;
  }
}
for (const no of nos.values()) {
  const b = blocoDe(no.x, no.z, true);
  if (!b) continue;
  const [ox, oz] = [b.i * LADO * 100, b.j * LADO * 100];
  b.cruzamentos.push({
    x: Math.round(no.x * 100) - ox, z: Math.round(no.z * 100) - oz, y: Math.round(no.y * 100), s: no.sinal, no: no.id, ...(no.largo && { lg: 1 }), ...(no.rot && { rt: [Math.round(no.rot.raio * 100), Math.round(no.rot.ilha * 100)] }),
    b: no.bracos.map((q) => {
      const p = q.t.par;
      let nome = b.nomes.indexOf(p.nome);
      if (nome < 0) nome = b.nomes.push(p.nome) - 1;
      return { e: [q.est.x - ox, q.est.z - oz, q.est.y, q.est.r], sai: q.sai, k: p.tipo, g: Math.round(p.g * 100), c: [Math.round(p.cE * 100), Math.round(p.cD * 100)], m: p.mao, f: p.faixas, p: p.piso, n: nome, fx: q.faixa, pr: q.pare, ...(q.cede && { cd: 1 }), i: Math.round(q.rampa * 1e4), t: q.t.id, ...(p.rot && { ro: 1 }) };
    }),
  });
}
const letreiros = { comNome: 0, soRamo: 0, fechados: 0, noTerreoComNome: 0, noTerreoSoRamo: 0, centroEAvenidas: { comNome: 0, soRamo: 0 } };
/** O que vai ao bloco sobre o comércio: ramo, letreiro (só quando não é a palavra do ramo) e lojas do térreo. Nada do endereço. */
function comercioCru(p) {
  if (!p.tipo || p.tipo === 'comum' || p.tipo === 'obra') return {};
  const noCaminho = Math.hypot(p.mx, p.mz) < 700 || p.rua?.t.par.tipo === 'avenida';
  const anotar = (tipo, real, onde) => {
    if (tipo === 'vago') return void letreiros.fechados++;
    letreiros[onde ? onde + (real ? 'ComNome' : 'SoRamo') : real ? 'comNome' : 'soRamo']++;
    if (noCaminho) letreiros.centroEAvenidas[real ? 'comNome' : 'soRamo']++;
  };
  if (!['galpao', 'apartamentos', 'galeria', 'escritorios'].includes(p.tipo)) anotar(p.tipo, p.real, '');
  for (const [c, , real] of p.terreo ?? []) anotar(c, real, 'noTerreo');
  // no galpão não há letreiro que mostrar
  const nome = p.tipo === 'galpao' ? '' : p.nome;
  return { c: p.tipo, ...(nome ? { n: nome } : nome === null && { n: '' }), ...(p.terreo?.length && { t: p.terreo.map(([c, n]) => (n ? `${c}:${n}` : c)) }) };
}
console.log(`casas geminadas: ${JSON.stringify(geminadas(predios))}`);
for (const p of predios) {
  const b = blocoDe(p.mx, p.mz);
  if (!b || p.saiu) continue;
  const [ox, oz] = [b.i * LADO * 100, b.j * LADO * 100];
  b.predios.push({ p: p.pts.flatMap(([x, z]) => [Math.round(x * 100) - ox, Math.round(z * 100) - oz]), f: p.frente, y: Math.round(p.y * 100), u: p.uso, a: p.andares, s: p.semente, ...(p.altura && { h: Math.round(p.altura * 10) }), ...(p.regra && { r: 1 }), ...(p.divisas?.length && { dv: p.divisas }), ...(p.gemea && { gm: p.gemea === 1 ? 1 : [Math.round(p.gemea[0] * 10), Math.round(p.gemea[1] * 10)] }), ...comercioCru(p) });
}
// ── o miolo das rotatórias: árvore por regra ──
// Na praça pequena, uma no meio da ilha (quando cabe). No anel grande, fileiras para dentro da guia de dentro, a cada
// sete metros, enquanto o anel ainda for a rua mais perto: o meio fica arborizado e a beira fica livre para se ver quem vem.
{
  const s = sorteio(4242);
  let plantadas = 0;
  for (const no of nos.values()) {
    if (!no.rot || no.rot.ilha < 2.4) continue;
    arvores.push([no.x, no.z]);
    plantadas++;
  }
  const ocupada = new Set();
  for (const t of trechos) {
    if (!t.par.rot) continue;
    for (let d = 2; d < t.fino.comprimento; d += 7) {
      const q = noTracado(t, d);
      // a ilha fica à esquerda de quem roda: (dz, -dx)
      for (let k = 0; k < 9; k++) {
        const fora = t.par.g + 3.5 + k * 7 + s() * 2;
        const [x, z] = [q.x + q.dz * fora + (s() - 0.5) * 3, q.z - q.dx * fora + (s() - 0.5) * 3];
        const v = viaPerto(x, z);
        if (!v || !v.t.par.rot || v.lado < 0 || v.d < v.t.par.g + 3 || v.d < fora * 0.75) break;
        const casa = `${Math.round(x / 6)},${Math.round(z / 6)}`;
        if (ocupada.has(casa) || ocupado([[x - 1, z - 1], [x + 1, z - 1], [x + 1, z + 1], [x - 1, z + 1]])) continue;
        ocupada.add(casa);
        arvores.push([x, z]);
        plantadas++;
      }
    }
  }
  console.log(`rotatórias: ${plantadas} árvores por regra nas ilhas`);
}
for (const [x, z] of arvores) {
  const b = blocoDe(x, z);
  const v = viaPerto(x, z);
  if (b && (!v || v.d > v.t.par.g + 0.4)) b.arvores.push(Math.round(x * 100) - b.i * LADO * 100, Math.round(z * 100) - b.j * LADO * 100);
}

if (process.env.IMONT_LARGURAS) {
  // antes e depois, de guia a guia, das ruas pedidas (nomes separados por vírgula)
  for (const nome of process.env.IMONT_LARGURAS.split(',')) {
    const ts = trechos.filter((t) => t.par.nome === nome && Math.hypot(t.pts[0][0], t.pts[0][1]) < 700);
    if (!ts.length) continue;
    const faixa = (v) => `${Math.min(...v).toFixed(1)} a ${Math.max(...v).toFixed(1)}`;
    const p = ts[0].par;
    const soma = (f) => ts.reduce((m, t) => m + f(t) * t.fino.comprimento, 0) / ts.reduce((m, t) => m + t.fino.comprimento, 0);
    const comVao = ts.filter((t) => t.par.vao);
    const sobra = comVao.length ? comVao.reduce((m, t) => m + Math.max(0, t.par.vao - t.par.g * 2 - t.par.cE - t.par.cD) * t.fino.comprimento, 0) / comVao.reduce((m, t) => m + t.fino.comprimento, 0) : NaN;
    console.log(`${nome} (${p.tipo}, ${p.mao ? 'mão única' : 'mão dupla'}): só pela regra ${faixa(ts.map((t) => t.par.regra))} m; rua inteira igual ${faixa(ts.map((t) => t.par.antes))} m; final ${faixa(ts.map((t) => t.par.g * 2))} m de pista + calçadas de ${faixa(ts.map((t) => t.par.cE))} m; vão entre fachadas ${faixa(comVao.map((t) => t.par.vao))} m; sobra média até a fachada ${sobra.toFixed(1)} m (pista média ${soma((t) => t.par.g * 2).toFixed(1)} m)`);
  }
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

// ── ruas.json: o grafo de ruas da cidade inteira num arquivo só (mapa, caminho e trânsito) ──
// Formato (decímetros; x leste, z sul; mesma origem dos blocos):
//   nomes   lista de nomes de rua
//   nos     [x, z, x, z, ...] um par por nó; o índice do nó é o `no` do cruzamento nos blocos
//   sinais  um por nó: 0 nada, 1 semáforo, 2 rotatória pequena (praça redonda com ilha no meio do nó)
//   ilhas   [nó, raio da ilha, raio de fora do asfalto, ...] das rotatórias pequenas
//   largos  nós que são cruzamento largo (dois ou mais nós do mapa colados): como na rotatória pequena, cada rua
//           acaba no lugar dela, a alguns metros do meio do nó, e esse ponto vem em `p`
//   vias    uma por trecho entre dois nós; o ÍNDICE é o `t` das peças e dos braços dos blocos (PecaVia.trecho)
//     a, b  nós das pontas; as estações dos blocos correm de a para b
//     n     índice do nome; k tipo: 0 rodovia, 1 avenida, 2 coletora, 3 rua, 4 serviço; t 1 piso de terra
//     m     1 mão única de a para b; r 1 pista de rotatória (mão única, anti-horária); c 1 pista de avenida com canteiro
//     f     faixas da via inteira (nos dois sentidos, quando é mão dupla); g meia largura da pista; cal [esquerda, direita] largura das calçadas
//     v     vagas na guia: 1 à esquerda, 2 à direita de quem vai de a para b, 3 nas duas
//     pa, pb  1 quando quem CHEGA àquela ponta dá a preferência (pare, dê a preferência ou entrada de rotatória)
//     fa, fb  1 quando há faixa de pedestre naquela ponta; ba, bb distância do nó até a boca da rua (a estação da ponta)
//     p     [x, z, ...] pontos do meio, sem as pontas, simplificados a meio metro. Na ponta que toca uma rotatória
//           pequena o primeiro (ou o último) ponto é onde a rua acaba, na beira da pista da praça, e não o centro do
//           nó: as distâncias (ba, bb, e, e os s das peças) contam a partir dele
//     e     [s, lado, largura, ...] entradas de lote (guia rebaixada): distância desde a, lado 1 esquerda / -1 direita
//   proibido  [via, nó, via] conversões proibidas (os dados de hoje não trazem nenhuma)
//   usos, pontos  o meio da frente de cada prédio que não é moradia: [índice em usos, 1 se é lote por regra, x, z, ...]
// Só forma, nome de rua e tipo: nada de pessoa nem de comércio. Altura: a do relevo ou a das peças dos blocos.
const TIPOS_GRAFO = { rodovia: 0, avenida: 1, coletora: 2, rua: 3, servico: 4 };
function gravarGrafo() {
  const dm = (v) => Math.round(v * 10);
  const nomes = [];
  const lista = [...nos.values()];
  /** Tira os pontos que saem menos de `folga` da reta entre os vizinhos que ficam. */
  const simplificar = (pts, folga) => {
    const fica = new Uint8Array(pts.length);
    fica[0] = fica[pts.length - 1] = 1;
    const pilha = [[0, pts.length - 1]];
    while (pilha.length) {
      const [i, j] = pilha.pop();
      const [ax, az] = pts[i];
      const [dx, dz] = [pts[j][0] - ax, pts[j][1] - az];
      const n = Math.hypot(dx, dz) || 1;
      let [pior, k] = [folga, -1];
      for (let q = i + 1; q < j; q++) {
        const d = Math.abs((pts[q][0] - ax) * dz - (pts[q][1] - az) * dx) / n;
        if (d > pior) [pior, k] = [d, q];
      }
      if (k > 0) {
        fica[k] = 1;
        pilha.push([i, k], [k, j]);
      }
    }
    return pts.filter((_, i) => fica[i]);
  };
  const vias = trechos.map((t) => {
    const p = t.par;
    let n = nomes.indexOf(p.nome);
    if (n < 0) n = nomes.push(p.nome) - 1;
    const largura = p.g * 2;
    const passagem = !p.mao && p.faixas >= 4 ? p.faixas * 2.9 : (p.mao ? p.faixas : Math.max(1, p.faixas - 1)) * 2.7;
    // a mesma regra de quem estaciona os carros (ladosComVaga): primeiro a direita, depois a esquerda
    const v = p.tipo === 'servico' || p.tipo === 'rodovia' || p.rot || p.semVaga ? 0 : (p.cD > 0 && largura - 2.1 >= passagem ? 2 : 0) | (p.cE > 0 && largura - 4.2 >= Math.max(passagem, 3) ? 1 : 0);
    const cede = (b) => (b.pare || b.cede ? 1 : 0);
    const via = { a: nos.get(t.a).id, b: nos.get(t.b).id, n, k: TIPOS_GRAFO[p.tipo], f: p.faixas, g: dm(p.g), cal: [dm(p.cE), dm(p.cD)], ba: dm(t.ba.corte), bb: dm(t.bb.corte) };
    if (p.piso === 'terra') via.t = 1;
    if (p.mao) via.m = 1;
    if (p.rot) via.r = 1;
    if (t.canteiro) via.c = 1;
    if (v) via.v = v;
    if (!p.mao && cede(t.ba)) via.pa = 1;
    if (cede(t.bb)) via.pb = 1;
    if (t.ba.faixa) via.fa = 1;
    if (t.bb.faixa) via.fb = 1;
    // na ponta que dá numa rotatória pequena a rua acaba no anel antigo, não no centro do nó: esse ponto fica em `p`
    const inteiro = simplificar(t.fino.p, 0.5);
    const solta = (no) => no.rot || no.largo;
    const meio = inteiro.slice(solta(nos.get(t.a)) ? 0 : 1, solta(nos.get(t.b)) ? inteiro.length : -1);
    if (meio.length) via.p = meio.flatMap(([x, z]) => [dm(x), dm(z)]);
    if (t.reb.length) via.e = t.reb.flatMap((r) => [dm(r.s), r.lado, dm(r.largura)]);
    return via;
  });
  const usos = [];
  const pontos = [];
  for (const q of predios) {
    if (q.saiu) continue;
    // os terrenos murados por regra entram: é neles que a história pode inventar um lugar sem imitar o de ninguém
    if (['casa', 'sobrado', 'edicula', 'predio', 'obra'].includes(q.uso) || (q.uso === 'terreno' && !q.regra)) continue;
    // é destes pontos que a história tira o lugar das missões, e nela não entra ninguém de verdade
    if (q.real || q.nome || q.terreo?.some(([, n]) => n)) continue;
    let u = usos.indexOf(q.uso);
    if (u < 0) u = usos.push(q.uso) - 1;
    const [a, b] = [q.pts[q.frente], q.pts[(q.frente + 1) % q.pts.length]];
    pontos.push(u, q.regra ? 1 : 0, dm((a[0] + b[0]) / 2), dm((a[1] + b[1]) / 2));
  }
  return { v: 1, nomes, nos: lista.flatMap((n) => [dm(n.x), dm(n.z)]), sinais: lista.map((n) => (n.sinal ? 1 : n.rot ? 2 : 0)), largos: lista.flatMap((n, i) => (n.largo ? [i] : [])), ilhas: lista.flatMap((n, i) => (n.rot ? [i, dm(n.rot.ilha), dm(n.rot.raio)] : [])), vias, proibido: [], usos, pontos };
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
// ponto de partida: no meio de uma rua comum, perto do marco zero (não muda com o tamanho da área gravada)
const [cx, cz] = [0, 0];
const inicio = viaPerto(cx, cz, (t) => t.par.tipo === 'rua' || t.par.tipo === 'coletora') ?? viaPerto(cx, cz);
const indice = {
  v: 1,
  lado: LADO,
  origem: ORIGEM,
  convencao: 'metros; Y para cima; leste = +X; norte = -Z',
  blocos: [...blocos.keys()].sort(),
  relevo: { x0: relevo.x0, z0: relevo.z0, passo: PASSO_RELEVO, nx: relevo.nx, nz: relevo.nz, base: relevo.base },
  // lotes inventados, reservados por regra: pose do meio da frente (+Z entra no lote, +X no sentido do trânsito) e medidas
  lotes,
  creditos: ['© colaboradores do OpenStreetMap (ODbL)', ...(process.env.IMONT_CADASTRO ? ['Andares, comércio e obras: IBGE, Cadastro Nacional de Endereços, Censo 2022'] : []), 'Contornos de prédios: Microsoft Global ML Building Footprints (ODbL)', ...(process.env.IMONT_MEDIDO ? ['Contornos de prédios: Google Open Buildings v3 (ODbL)', 'Alturas: Google Open Buildings 2.5D Temporal, 2023 (CC BY 4.0)'] : []), 'Relevo: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018, cedido pela União Europeia e pela ESA'],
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
const grafo = JSON.stringify(gravarGrafo());
await writeFile(join(saida, 'ruas.json'), grafo);

const soma = (f) => [...blocos.values()].reduce((s, b) => s + f(b), 0);
if (process.env.IMONT_CADASTRO) console.log(`fachadas: ${JSON.stringify(letreiros)}`);
console.log(`trechos ${trechos.length}, nós ${nos.size}, peças gravadas ${pecas}, cruzamentos ${soma((b) => b.cruzamentos.length)}, prédios ${soma((b) => b.predios.length)}`);
console.log('prédios:', JSON.stringify(contagem));
console.log(`blocos ${blocos.size}: ${(bytes / 1024).toFixed(0)} KB; relevo ${(relevo.cm.byteLength / 1024).toFixed(0)} KB (${relevo.nx} x ${relevo.nz}, base ${relevo.base} m)`);
console.log(`ruas.json: ${(grafo.length / 1024).toFixed(0)} KB`);
console.log('partida:', JSON.stringify(indice.partida));
