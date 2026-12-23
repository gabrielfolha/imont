// Passa o esqueleto do corpo base (163 ossos) para o do jogo e solta os dedos numa curva de mão relaxada.
import { PONTOS_DA_PELE } from './ler.mjs';

export const OSSOS = ['quadril', 'cintura', 'peito', 'pescoco', 'cabeca', 'boca', 'sobrancelha', 'palpebra', 'ombro', 'braco', 'antebraco', 'mao', 'dedos', 'falanges', 'polegar', 'coxa', 'canela', 'pe', 'ponta'];
const DOS_LADOS = new Set(OSSOS.slice(8));

/** De cada osso do corpo base para os do jogo, com o quanto. */
const PARA = (nome) => {
  const n = nome.replace(/\.[LR]$/, '');
  const tabela = {
    root: [['quadril', 1]], pelvis: [['quadril', 1]], spine05: [['quadril', 0.9], ['cintura', 0.1]], spine04: [['cintura', 0.8], ['quadril', 0.2]], spine03: [['cintura', 0.8], ['peito', 0.2]], spine02: [['peito', 0.85], ['cintura', 0.15]], spine01: [['peito', 1]],
    breast: [['peito', 1]], clavicle: [['ombro', 0.7], ['peito', 0.3]], shoulder01: [['ombro', 0.55], ['braco', 0.45]], upperarm01: [['braco', 1]], upperarm02: [['braco', 1]],
    lowerarm01: [['antebraco', 1]], lowerarm02: [['antebraco', 0.8], ['mao', 0.2]], wrist: [['mao', 1]],
    neck01: [['pescoco', 0.6], ['peito', 0.4]], neck02: [['pescoco', 1]], neck03: [['pescoco', 0.5], ['cabeca', 0.5]],
    jaw: [['boca', 1]], special04: [['boca', 1]], oris01: [['boca', 1]], oris07: [['boca', 0.85], ['cabeca', 0.15]], risorius03: [['cabeca', 0.75], ['boca', 0.25]],
    orbicularis03: [['palpebra', 1]], oculi01: [['sobrancelha', 0.8], ['cabeca', 0.2]],
    upperleg01: [['coxa', 0.92], ['quadril', 0.08]], upperleg02: [['coxa', 1]], lowerleg01: [['canela', 1]], lowerleg02: [['canela', 1]], foot: [['pe', 1]],
  };
  if (tabela[n]) return tabela[n];
  if (/^metacarpal/.test(n)) return [['mao', 1]];
  if (n === 'finger1-1') return [['mao', 0.65], ['polegar', 0.35]];
  if (/^finger1/.test(n)) return [['polegar', 1]];
  if (/^finger\d-1/.test(n)) return [['dedos', 1]];
  if (/^finger/.test(n)) return [['falanges', 1]];
  if (/^toe/.test(n)) return [['ponta', 1]];
  return [['cabeca', 1]];
};

/** Pesos por ponto da pele: lista de [osso do jogo com E ou D, quanto], no máximo quatro, somando 255. */
export function pesosDoJogo(corpo) {
  const soma = Array.from({ length: PONTOS_DA_PELE }, () => new Map());
  for (const [osso, lista] of Object.entries(corpo.pesos)) {
    const lado = /\.L$/.test(osso) ? 'E' : /\.R$/.test(osso) ? 'D' : '';
    for (const [para, w] of PARA(osso)) {
      const nome = DOS_LADOS.has(para) ? para + lado : para;
      for (const [i, x] of lista) if (i < PONTOS_DA_PELE) soma[i].set(nome, (soma[i].get(nome) ?? 0) + x * w);
    }
  }
  return soma.map((m) => {
    const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4).filter((x) => x[1] > 0.004);
    const t = l.reduce((a, x) => a + x[1], 0);
    let resto = 255;
    const r = l.map(([n, w], i) => { const q = i === l.length - 1 ? 0 : Math.min(resto, Math.round((w / t) * 255)); resto -= q; return [n, q]; });
    r[r.length - 1][1] += resto;
    return r.filter((x) => x[1] > 0);
  });
}

/** Média de pontos: a junta é uma conta linear dos pontos, então vale para qualquer variação. */
const juntaDe = (corpo, osso, ponta = 'head') => corpo.juntas[corpo.ossos[osso][ponta]];
const media = (campo, ids) => [0, 1, 2].map((k) => ids.reduce((t, i) => t + campo[i * 3 + k], 0) / ids.length);

/** Junta de cada osso do jogo, do lado esquerdo, num campo (posição ou diferença). Só o que tem forma própria. */
export function juntasDe(corpo, campo) {
  const j = (osso, ponta) => media(campo, juntaDe(corpo, osso, ponta));
  const m = (l) => [0, 1, 2].map((k) => l.reduce((t, x) => t + x[k], 0) / l.length);
  return {
    cintura: j('spine04'), peito: j('spine02'), pescoco: j('neck01'), cabeca: j('head'), boca: j('jaw'),
    sobrancelha: j('oculi01.L'), olhos: media(campo, corpo.juntas[corpo.ossos['eye.L'].head]),
    ombro: j('clavicle.L'), braco: j('upperarm01.L'), antebraco: j('lowerarm01.L'), mao: j('wrist.L'),
    dedos: m([2, 3, 4, 5].map((d) => j(`finger${d}-1.L`))), falanges: m([2, 3, 4, 5].map((d) => j(`finger${d}-2.L`))), polegar: j('finger1-2.L'),
    // só para saber para onde a mão aponta e onde fica a palma
    indicador: j('finger2-1.L'), mindinho: j('finger5-1.L'),
    coxa: j('upperleg01.L'), canela: j('lowerleg01.L'), pe: j('foot.L'), ponta: m([1, 2, 3, 4, 5].map((d) => j(`toe${d}-1.L`))),
  };
}

const menos = (a, b) => a.map((x, k) => x - b[k]);
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unidade = (a) => { const t = Math.hypot(...a); return a.map((x) => x / t); };
/** Giro de `a` radianos em volta de `e`: matriz por linhas. */
function girar(e, a) {
  const [x, y, z] = e; const [s, c] = [Math.sin(a), Math.cos(a)]; const t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
const vezes = (m, v) => [0, 1, 2].map((i) => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
const juntar = (a, b) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((k) => a[i * 3] * b[k] + a[i * 3 + 1] * b[3 + k] + a[i * 3 + 2] * b[6 + k]));

/** Quanto cada dedo dobra em repouso, em graus: junta da palma, do meio e da ponta. O mindinho dobra mais. */
const DOBRAS = { 2: [9, 15, 9], 3: [13, 19, 10], 4: [17, 21, 11], 5: [20, 22, 12], 1: [20, 10, 14] };
/** Quanto do leque dos dedos se fecha: na mão solta um dedo encosta no outro, e as pontas se juntam um pouco. */
const JUNTA = 1.12;

/**
 * Dobra os dedos. O giro é o mesmo para todas as variações (sai da forma do homem) e as juntas são contas lineares,
 * então a dobra também é linear e pode ser aplicada em cada variação à parte.
 */
export function soltarDedos(corpo, campos) {
  const base = campos.hBase;
  const j = (campo, osso, ponta) => media(campo, juntaDe(corpo, osso, ponta));
  for (const lado of ['L', 'R']) {
    const palma = unidade(cruz(menos(j(base, `finger2-1.${lado}`), j(base, `wrist.${lado}`)), menos(j(base, `finger5-1.${lado}`), j(base, `wrist.${lado}`))));
    // a palma fica para onde os dedos já dobram um pouco
    const reto = (n) => unidade(menos(j(base, n, 'tail'), j(base, n)));
    const curva = menos(reto(`finger3-3.${lado}`), reto(`finger3-1.${lado}`));
    if (curva[0] * palma[0] + curva[1] * palma[1] + curva[2] * palma[2] < 0) palma.forEach((x, k) => { palma[k] = -x; });
    for (const [d, graus] of Object.entries(DOBRAS)) {
      const nomes = [1, 2, 3].map((n) => `finger${d}-${n}.${lado}`);
      const giros = [];
      let acumulado = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      if (d !== '1') {
        const naPalma = (v) => { const ao = v[0] * palma[0] + v[1] * palma[1] + v[2] * palma[2]; return unidade(v.map((x, k) => x - palma[k] * ao)); };
        const [f, meio] = [naPalma(reto(`finger${d}-1.${lado}`)), naPalma(reto(`finger3-1.${lado}`))];
        const c = cruz(f, meio);
        acumulado = girar(palma, JUNTA * Math.atan2(c[0] * palma[0] + c[1] * palma[1] + c[2] * palma[2], f[0] * meio[0] + f[1] * meio[1] + f[2] * meio[2]));
      }
      const leque = acumulado;
      nomes.forEach((n, i) => {
        // a base do polegar encosta no indicador; o resto dobra para a palma
        const eixo = unidade(cruz(vezes(d === '1' ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : leque, reto(n)), d === '1' && i === 0 ? reto(`finger2-1.${lado}`) : palma));
        acumulado = juntar(girar(eixo, (graus[i] * Math.PI) / 180), acumulado);
        giros.push(acumulado);
      });
      const pesos = nomes.map((n) => new Map(corpo.pesos[n].filter(([i]) => i < PONTOS_DA_PELE)));
      const pontos = new Set(pesos.flatMap((m) => [...m.keys()]));
      for (const campo of Object.values(campos)) {
        // cada falange gira em volta da sua junta, já levada pelas de trás
        const js = nomes.map((n) => j(campo, n));
        const levado = [js[0]];
        for (let i = 1; i < 3; i++) levado.push(vezes(giros[i - 1], menos(js[i], js[i - 1])).map((x, k) => x + levado[i - 1][k]));
        const por = (p, w) => {
          const total = w.reduce((a, b) => a + b, 0);
          const r = p.map((x) => x * (1 - total));
          w.forEach((q, i) => { if (q) vezes(giros[i], menos(p, js[i])).forEach((x, k) => { r[k] += q * (x + levado[i][k]); }); });
          return r;
        };
        for (const i of pontos) campo.set(por([campo[i * 3], campo[i * 3 + 1], campo[i * 3 + 2]], pesos.map((m) => m.get(i) ?? 0)), i * 3);
        // as caixinhas que marcam as juntas vão com o osso a que pertencem
        const feito = new Set();
        nomes.forEach((n, i) => { for (const q of juntaDe(corpo, n)) if (!feito.has(q)) { feito.add(q); campo.set(por([campo[q * 3], campo[q * 3 + 1], campo[q * 3 + 2]], [0, 1, 2].map((k) => (k === i - 1 ? 1 : 0))), q * 3); } });
      }
    }
  }
}
