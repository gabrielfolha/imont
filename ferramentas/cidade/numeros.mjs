// Faz public/cidade/numeros.json: quanto a numeração marca, de 10 em 10, no começo e no fim de cada trecho reto de rua.
// Uso: node ferramentas/cidade/numeros.mjs <cadastro.csv>
//   Lê o ruas.json da cidade já gravada e põe o numeros.json do lado dele; IMONT_SAIDA troca a pasta, como em preparar.mjs.
//   O arquivo é o do município no Cadastro Nacional de Endereços do Censo 2022 (IBGE), que é público. Ele fica FORA do
//   repositório. Nenhum endereço passa daqui: não vai para o arquivo gerado nem para a tela, que só mostra contas.
//   Quadra com menos de 3 endereços não usa os dela, e rua com menos de 3 não entra.
// O erro é medido com endereços que a conta não viu: um em cada cinco fica de fora, o resto acha os números, e se mede
// quantos metros há entre o ponto que o jogo marca e o lugar do cadastro. Depois a tabela é feita com todos.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import './ler-jogo.mjs';
import { projetar } from './lugar.mjs';

const { lerRuas } = await import('../../src/real/ruas.ts');
const { cidadeInteira } = await import('../../src/historia/malha.ts');
const { letrasErradas, palavras } = await import('../../src/historia/busca.ts');
const { lerNumeros } = await import('../../src/historia/numeros.ts');

const [arquivo] = process.argv.slice(2);
if (!arquivo) throw new Error('uso: numeros.mjs <cadastro.csv>');
const pasta = join(process.env.IMONT_SAIDA ?? fileURLToPath(new URL('../../public/cidade/', import.meta.url)), '/');
const MINIMO = 3;
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const parte = (l, f) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * f))];
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

const semMapa = { relevo: { altura: () => 0 }, lotes: {}, blocosProntos: [], prediosPerto: () => [], aoTrocarBlocos() {} };
const { ruas, enderecos } = cidadeInteira(lerRuas(JSON.parse(readFileSync(`${pasta}ruas.json`, 'utf8'))), semMapa);

// ───────────────────────── o cadastro ─────────────────────────

const MIUDAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o']);
const util = (s) => palavras(s).filter((p) => !MIUDAS.has(p));

/** Os endereços com número e com lugar medido, por rua. */
function lerCadastro() {
  const [nomes, ...linhas] = readFileSync(arquivo, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split(';'));
  const c = Object.fromEntries(nomes.map((n, i) => [n, i]));
  const saida = new Map();
  for (const l of linhas) {
    const n = Number(l[c.NUM_ENDERECO]);
    if (!['1', '2'].includes(l[c.NV_GEO_COORD]) || !(n > 0) || n > 99_999) continue;
    const [x, z] = projetar(Number(l[c.LATITUDE]), Number(l[c.LONGITUDE]));
    const rua = util([l[c.NOM_TIPO_SEGLOGR], l[c.NOM_TITULO_SEGLOGR], l[c.NOM_SEGLOGR]].join(' ')).join(' ');
    if (!saida.has(rua)) saida.set(rua, new Map());
    // vinte apartamentos no mesmo número são um endereço só
    saida.get(rua).set(`${n} ${Math.round(x / 8)} ${Math.round(z / 8)}`, { x, z, n });
  }
  return new Map([...saida].map(([rua, l]) => [rua, [...l.values()]]));
}

/** De 0 a 1, quanto dois nomes de rua são o mesmo escrito de outro jeito: letra trocada, nome do meio a mais, só a inicial. */
function parecidas(a, b) {
  const [p, q] = [a.split(' ').slice(1), b.split(' ').slice(1)];
  const igual = (x, y) => {
    if (x === y) return 1;
    const [curta, longa] = [x, y].map((w) => w.length).sort((u, v) => u - v);
    if (curta === 1) return x[0] === y[0] ? 0.3 : 0;
    return Number(letrasErradas(x, y).inteira <= (longa >= 8 ? 2 : longa >= 4 ? 1 : 0));
  };
  const [curta, longa] = p.length <= q.length ? [p, q] : [q, p];
  const letras = curta.reduce((s, w) => s + w.length, 0);
  const porPalavra = letras ? curta.reduce((s, w) => s + w.length * Math.max(...longa.map((y) => igual(w, y))), 0) / letras : 0;
  const [pj, qj] = [p.join(''), q.join('')];
  return Math.max(porPalavra, 1 - (2 * letrasErradas(pj, qj).inteira) / Math.max(pj.length, qj.length, 1));
}

/** Casa cada rua do cadastro com a do mapa e põe cada endereço na quadra dele. */
function casar(cadastro) {
  const doMapa = new Map();
  for (const n of enderecos.nomes) {
    const k = util(n).join(' ');
    doMapa.set(k, [...(doMapa.get(k) ?? []), n]);
  }
  const conta = { ruas: cadastro.size, iguais: 0, parecidas: 0, enderecos: 0, casados: 0 };
  const saida = [];
  for (const [rua, l] of cadastro) {
    conta.enderecos += l.length;
    let nomes = doMapa.get(rua);
    if (nomes) conta.iguais++;
    else {
      // escrita de outro jeito: só vale um nome parecido que passe na frente de pelo menos três casas dela, e de um terço delas
      const votos = new Map();
      for (const { x, z } of l) {
        const r = ruas.perto(x, z, (i) => ruas.via(i).nome && parecidas(rua, util(ruas.via(i).nome).join(' ')) >= 0.6);
        if (r) votos.set(ruas.nome(r.peca), (votos.get(ruas.nome(r.peca)) ?? 0) + 1);
      }
      const [melhor] = [...votos].map(([n, v]) => ({ n, v, nota: v * parecidas(rua, util(n).join(' ')) })).sort((a, b) => b.nota - a.nota);
      if (!melhor || melhor.v < MINIMO || melhor.v < l.length / 3) continue;
      nomes = [melhor.n];
      conta.parecidas++;
    }
    for (const a of l) {
      const r = ruas.perto(a.x, a.z, (i) => nomes.includes(ruas.via(i).nome));
      if (!r) continue;
      conta.casados++;
      saida.push({ ...a, peca: r.peca, s: r.s, fora: r.fora });
    }
  }
  return { conta, enderecos: saida };
}

// ───────────────────────── a conta ─────────────────────────

/** Quanto o número anda por metro, pela mediana de todos os pares; nulo se estão todos no mesmo lugar. */
function inclinacao(l) {
  const v = [];
  // numa rua muito comprida bastam uns 200 deles
  const p = l.length > 200 ? l.filter((_, i) => i % Math.ceil(l.length / 200) === 0) : l;
  for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) if (Math.abs(p[i].m - p[j].m) > 15) v.push((p[i].n - p[j].n) / (p[i].m - p[j].m));
  return v.length ? mediana(v) : null;
}

const ponta = (q, k) => { const e = ruas.via(q.peca).estacoes; return k === 'n0' ? e[0] : e.at(-1); };

/** O número nas pontas de cada quadra de uma rua inteira. `m` são os metros desde o começo dela. */
function numerar(rua, porPeca) {
  const quadras = rua.quadras.map(({ peca, de, ate }) => {
    const t = ruas.pecas[peca].tamanho;
    return { peca, de, ate, l: (porPeca.get(peca) ?? []).map((a) => ({ ...a, m: de + ((ate - de) * limitar(a.s, 0, t)) / t })) };
  });
  const todos = quadras.flatMap((q) => q.l);
  if (todos.length < MINIMO) return null;
  const geral = inclinacao(todos) || 1;
  for (const q of quadras) {
    if (new Set(q.l.map((a) => a.n)).size < MINIMO) continue;
    const ms = q.l.map((a) => a.m);
    const propria = q.l.length >= 5 && Math.max(...ms) - Math.min(...ms) >= 35 ? inclinacao(q.l) : null;
    // a numeração anda um por metro; quadra que diz outra coisa tem endereço demais num canto só
    q.b = propria && Math.abs(propria) > 0.6 && Math.abs(propria) < 1.6 ? propria : Math.sign(propria && Math.abs(propria) > 0.3 ? propria : geral);
    const a = mediana(q.l.map((v) => v.n - q.b * v.m));
    [q.n0, q.n1] = [a + q.b * q.de, a + q.b * q.ate];
  }
  const achadas = quadras.filter((q) => q.n0 !== undefined);
  if (!achadas.length) {
    // poucos em cada quadra: uma reta só para a rua toda
    const b = Math.sign(geral);
    const a = mediana(todos.map((v) => v.n - b * v.m));
    for (const q of quadras) [q.n0, q.n1] = [a + b * q.de, a + b * q.ate];
    return fechar(quadras, todos);
  }
  // de uma quadra para a seguinte a numeração continua: as pontas na mesma esquina se acertam, e vale mais a que tem mais casas
  const pontas = achadas.flatMap((q) => [['n0', q.de], ['n1', q.ate]].map(([k, m]) => ({ q, k, m, x: ponta(q, k).x, z: ponta(q, k).z })));
  const acertos = pontas.map((p) => {
    const sinal = Math.sign(p.q.b);
    const juntas = pontas.filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < 36 && Math.sign(o.q.b) === sinal)
      .map((o) => ({ v: o.q[o.k] + sinal * (p.m - o.m), peso: o.q.l.length })).filter(({ v }) => Math.abs(v - p.q[p.k]) < 60);
    return juntas.reduce((s, { v, peso }) => s + v * peso, 0) / juntas.reduce((s, { peso }) => s + peso, 0);
  });
  pontas.forEach(({ q, k }, i) => (q[k] = acertos[i]));
  // a quadra sem casas fica entre as duas mais perto, ou segue da última
  const marcos = pontas.map(({ q, k, m }) => ({ m, n: q[k], b: Math.sign(q.b) })).sort((a, b) => a.m - b.m);
  const em = (m) => {
    const antes = marcos.filter((p) => p.m <= m).at(-1);
    const depois = marcos.find((p) => p.m >= m);
    if (antes && depois) return antes.m === depois.m ? antes.n : antes.n + ((depois.n - antes.n) * (m - antes.m)) / (depois.m - antes.m);
    const p = antes ?? depois;
    return p.n + (m - p.m) * p.b;
  };
  for (const q of quadras) if (q.n0 === undefined) [q.n0, q.n1] = [em(q.de), em(q.ate)];
  return fechar(quadras, todos);
}

/** De que lado ficam os pares, e os fios: as quadras emendadas, só com os pontos em que a rua ou a numeração vira. */
function fechar(quadras, todos) {
  const daPeca = new Map(quadras.map((q) => [q.peca, q]));
  const comuns = todos.filter((a) => { const q = daPeca.get(a.peca); return (a.n % 2 === 0) === (q.n1 >= q.n0 ? a.fora < 0 : a.fora > 0); }).length;
  const trocado = todos.length >= 8 && comuns < todos.length * 0.35;
  const soltas = quadras.filter((q) => Math.abs(q.n1 - q.n0) >= 1).map((q) => {
    const e = ruas.via(q.peca).estacoes;
    const pontos = e.map(({ x, z, s }) => ({ x, z, n: q.n0 + ((q.n1 - q.n0) * (s - e[0].s)) / (e.at(-1).s - e[0].s) }));
    // todas no sentido em que os metros crescem
    return q.ate >= q.de ? pontos : pontos.reverse();
  });
  const emenda = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 36 && Math.abs(a.n - b.n) < 45;
  const fios = [];
  while (soltas.length) {
    const fio = soltas.shift();
    for (;;) {
      const k = soltas.findIndex((p) => emenda(p[0], fio.at(-1)));
      if (k >= 0) { fio.push(...soltas.splice(k, 1)[0]); continue; }
      const j = soltas.findIndex((p) => emenda(p.at(-1), fio[0]));
      if (j < 0) break;
      fio.unshift(...soltas.splice(j, 1)[0]);
    }
    fios.push([Number(trocado), ...encolher(fio)]);
  }
  return fios;
}

/** Tira os pontos que a reta entre os vizinhos já diz, arredonda e escreve cada um pela diferença para o anterior. */
function encolher(fio) {
  const fica = new Set([0, fio.length - 1]);
  const olhar = (i, j) => {
    const [a, b] = [fio[i], fio[j]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    let pior = { k: -1, erro: 1 };
    for (let k = i + 1; k < j; k++) {
      const p = fio[k];
      const f = limitar(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const erro = Math.max(Math.hypot(p.x - a.x - dx * f, p.z - a.z - dz * f) / 4, Math.abs(p.n - a.n - (b.n - a.n) * f) / 6);
      if (erro > pior.erro) pior = { k, erro };
    }
    if (pior.k < 0) return;
    fica.add(pior.k);
    olhar(i, pior.k);
    olhar(pior.k, j);
  };
  olhar(0, fio.length - 1);
  let antes = [0, 0, 0];
  return [...fica].sort((a, b) => a - b).flatMap((k) => {
    const agora = [Math.round(fio[k].x), Math.round(fio[k].z), Math.max(0, Math.round(fio[k].n / 10))];
    const d = agora.map((v, i) => v - antes[i]);
    antes = agora;
    return d;
  });
}

function fazer(lista) {
  const porPeca = new Map();
  for (const a of lista) {
    if (!porPeca.has(a.peca)) porPeca.set(a.peca, []);
    porPeca.get(a.peca).push(a);
  }
  const saida = {};
  for (const nome of [...enderecos.nomes].sort()) {
    const fios = enderecos.comNome(nome).flatMap((rua) => numerar(rua, porPeca) ?? []);
    if (fios.length) saida[nome] = fios;
  }
  return { v: 1, fonte: 'IBGE, Cadastro Nacional de Endereços, Censo 2022', ruas: saida };
}

// ───────────────────────── a medida ─────────────────────────

/** Metros do ponto que o jogo marca até o lugar do cadastro: em linha reta, e só ao longo da rua. */
function medir(lista) {
  const [reta, beira] = [[], []];
  for (const a of lista) {
    const rua = enderecos.comNome(ruas.via(a.peca).nome).find((r) => r.quadras.some((q) => q.peca === a.peca));
    const la = ruas.ponto(enderecos.ponto(rua, a.n));
    const casa = ruas.ponto({ peca: a.peca, s: a.s, fora: Math.sign(a.fora) * ruas.via(a.peca).g });
    reta.push(Math.hypot(la.x - a.x, la.z - a.z));
    beira.push(Math.hypot(la.x - casa.x, la.z - casa.z));
  }
  const f = (l) => `mediana ${mediana(l).toFixed(0)} m, 90% até ${parte(l, 0.9).toFixed(0)} m`;
  return `${lista.length} endereços: até a casa, ${f(reta)}; até a frente dela na rua, ${f(beira)}`;
}

const { conta, enderecos: casados } = casar(lerCadastro());
console.log(`cadastro: ${conta.enderecos} endereços em ${conta.ruas} nomes de rua`);
console.log(`casaram: ${conta.iguais} nomes iguais e ${conta.parecidas} escritos de outro jeito, com ${conta.casados} endereços (${((100 * conta.casados) / conta.enderecos).toFixed(0)}%)`);

const [prova, resto] = [casados.filter((_, i) => i % 5 === 2), casados.filter((_, i) => i % 5 !== 2)];
console.log(`só com a regra, ${medir(prova)}`);
enderecos.usar(lerNumeros(fazer(resto)));
console.log(`com o cadastro, ${medir(prova)}`);

enderecos.usar(null);
const pronto = fazer(casados);
const texto = JSON.stringify(pronto);
writeFileSync(`${pasta}numeros.json`, texto);
console.log(`numeros.json: ${Object.keys(pronto.ruas).length} de ${[...enderecos.nomes].length} nomes do mapa, ${(texto.length / 1024).toFixed(0)} KB, ${(gzipSync(texto).length / 1024).toFixed(0)} KB comprimido`);
