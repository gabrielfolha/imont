import type { V3 } from '../fisica/matematica';
import type { Aparencia } from './aparencia';
import { juntasDaForma, receita } from './corpo/forma';
import type { Junta } from './corpo/juntas';

/**
 * Convenção igual à dos carros: metros, Y para cima, +Z é a frente da pessoa e +X é o lado ESQUERDO dela.
 * Em repouso os braços ficam soltos ao lado do corpo e todo osso tem os eixos do mundo.
 */
export const OSSOS = [
  'quadril', 'cintura', 'peito', 'pescoco', 'cabeca', 'boca', 'sobrancelha', 'palpebra', 'olhos',
  'ombroE', 'bracoE', 'antebracoE', 'maoE', 'dedosE', 'falangesE', 'polegarE', 'sacolaE',
  'ombroD', 'bracoD', 'antebracoD', 'maoD', 'dedosD', 'falangesD', 'polegarD', 'sacolaD', 'celular', 'chave', 'nota',
  'coxaE', 'canelaE', 'peE', 'pontaE',
  'coxaD', 'canelaD', 'peD', 'pontaD',
  'chineloE', 'chineloPontaE', 'chineloD', 'chineloPontaD',
] as const;
export type Osso = (typeof OSSOS)[number];
export const TOTAL_OSSOS = OSSOS.length;
export const O = Object.fromEntries(OSSOS.map((n, i) => [n, i])) as Record<Osso, number>;

const PAIS: Record<Osso, Osso | null> = {
  quadril: null, cintura: 'quadril', peito: 'cintura', pescoco: 'peito', cabeca: 'pescoco', boca: 'cabeca', sobrancelha: 'cabeca', palpebra: 'cabeca', olhos: 'cabeca',
  ombroE: 'peito', bracoE: 'ombroE', antebracoE: 'bracoE', maoE: 'antebracoE', dedosE: 'maoE', falangesE: 'dedosE', polegarE: 'maoE', sacolaE: 'maoE',
  ombroD: 'peito', bracoD: 'ombroD', antebracoD: 'bracoD', maoD: 'antebracoD', dedosD: 'maoD', falangesD: 'dedosD', polegarD: 'maoD', sacolaD: 'maoD', celular: 'maoD', chave: 'maoD', nota: 'maoD',
  coxaE: 'quadril', canelaE: 'coxaE', peE: 'canelaE', pontaE: 'peE',
  coxaD: 'quadril', canelaD: 'coxaD', peD: 'canelaD', pontaD: 'peD',
  chineloE: 'peE', chineloPontaE: 'pontaE', chineloD: 'peD', chineloPontaD: 'pontaD',
};
/** Pai de cada osso (-1 na raiz). Todo pai vem antes do filho na lista. */
export const PAI: readonly number[] = OSSOS.map((n) => (PAIS[n] ? O[PAIS[n]!] : -1));

/** Medidas do corpo, de onde saem os ossos e a pele. */
export interface Medidas {
  /** Escala em relação a uma pessoa de 1,70 m. */
  k: number;
  m: boolean;
  gordo: number;
  magro: number;
  /** Tamanho da cabeça, que não cresce tanto quanto o corpo. */
  cabeca: number;
  solado: number;
  /** Meia distância entre os ombros e entre os quadris. */
  ombro: number;
  bacia: number;
  braco: number;
  antebraco: number;
  coxa: number;
  canela: number;
  /** Do chão ao tornozelo, já com o solado. */
  tornozelo: number;
}

export interface Esqueleto {
  medidas: Medidas;
  /** Posição de cada osso em repouso, no espaço da pessoa (origem no chão), com os braços caídos. */
  lugar: V3[];
  /** Distância do osso ao pai. */
  desvio: V3[];
  /** A pele é guardada com os braços e as pernas abertos: a junta de cada osso ali, e o giro (por linhas) que a leva ao repouso. */
  aberto: { junta: V3[]; giro: (Matriz | null)[] };
  /** Do corpo guardado (metros, forma média) para o espaço da pele aberta: escala e a junta da coxa, que fica em `yCoxa`. */
  escala: number;
  coxa: V3;
  yCoxa: number;
  /** Juntas do corpo na pele aberta, do lado esquerdo. */
  juntas: Record<Junta, V3>;
}

export type Matriz = readonly [number, number, number, number, number, number, number, number, number];

const SOLADO: Record<Aparencia['calcado'], number> = { chinelo: 0.016, tenis: 0.03, sapato: 0.024, bota: 0.032 };

const menos = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unidade = (a: V3): V3 => {
  const t = Math.hypot(...a) || 1;
  return [a[0] / t, a[1] / t, a[2] / t];
};
export const girarM = (m: Matriz, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
/** O mesmo giro ao contrário. */
export const voltarM = (m: Matriz, v: V3): V3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
/** Leva a direção `cima` para -Y e deixa `frente` no plano que olha para +Z. */
function deitar(baixo: V3, frente: V3): Matriz {
  const y = unidade([-baixo[0], -baixo[1], -baixo[2]]);
  const x = unidade(cruz(y, frente));
  const z = cruz(x, y);
  return [...x, ...y, ...z] as unknown as Matriz;
}

export function criarEsqueleto(a: Aparencia): Esqueleto {
  const m = a.silhueta === 'm';
  const k = a.altura / 1.7;
  const solado = SOLADO[a.calcado];
  const j = juntasDaForma(receita(a));
  const entre = (p: Junta, q: Junta) => Math.hypot(...menos(j[p], j[q]));
  // em pé as pernas ficam retas: a altura é a soma dos ossos
  const escala = a.altura / (j.topo[1] - j.coxa[1] + entre('coxa', 'canela') + entre('canela', 'pe') + j.pe[1] - j.chao[1]);
  const [coxa, canela] = [entre('coxa', 'canela') * escala, entre('canela', 'pe') * escala];
  const tornozelo = solado + (j.pe[1] - j.chao[1]) * escala;
  const yCoxa = tornozelo + canela + coxa;
  const abrir = (p: V3): V3 => [p[0] * escala, (p[1] - j.coxa[1]) * escala + yCoxa, (p[2] - j.coxa[2]) * escala];
  const J = Object.fromEntries(Object.entries(j).map(([n, p]) => [n, abrir(p)])) as Record<Junta, V3>;

  // o cotovelo dobra para a frente e a palma olha para a perna
  const reto = menos(J.antebraco, J.braco);
  const giroBraco = deitar(reto, menos(J.mao, J.antebraco));
  const giroAntebraco = deitar(menos(J.mao, J.antebraco), voltarM(giroBraco, [0, 0, 1]));
  const daMao = unidade(menos(J.dedos, J.mao));
  // do mindinho para o indicador é a frente da mão caída
  const giroMao = deitar(daMao, menos(J.indicador, J.mindinho));
  const giroCoxa = deitar(menos(J.canela, J.coxa), [0, 0, 1]);
  const giroCanela = deitar(menos(J.pe, J.canela), [0, 0, 1]);
  const pontaDoPe = menos(J.ponta, J.pe);
  const giroPe = deitar([0, -1, 0], [pontaDoPe[0], 0, pontaDoPe[2]]);

  const lugar: Partial<Record<Osso, V3>> = {
    quadril: [0, yCoxa + 0.03 * k, 0], cintura: J.cintura, peito: J.peito, pescoco: J.pescoco, cabeca: J.cabeca, boca: J.boca,
    sobrancelha: [0, J.sobrancelha[1], J.sobrancelha[2]], palpebra: [0, J.globo[1], J.globo[2]], olhos: [0, J.globo[1], J.globo[2]],
  };
  const junta: Partial<Record<Osso, V3>> = { ...lugar };
  const giro: Partial<Record<Osso, Matriz>> = {};
  const soma = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
  const ombro = J.braco;
  const medidas: Medidas = {
    k, m, gordo: Math.max(0, a.peso), magro: Math.max(0, -a.peso), solado, cabeca: (J.topo[1] - J.cabeca[1]) / 0.205,
    ombro: ombro[0], bacia: J.coxa[0], braco: entre('braco', 'antebraco') * escala, antebraco: entre('antebraco', 'mao') * escala, coxa, canela, tornozelo,
  };
  const cotovelo: V3 = [ombro[0], ombro[1] - medidas.braco, ombro[2]];
  const punho: V3 = [ombro[0], cotovelo[1] - medidas.antebraco, ombro[2]];
  const naMao = (p: V3) => soma(punho, girarM(giroMao, menos(p, J.mao)));
  const joelho: V3 = [J.coxa[0], yCoxa - coxa, 0];
  const pe: V3 = [J.coxa[0], tornozelo, 0];
  const ponta = soma(pe, girarM(giroPe, pontaDoPe));
  const palma = naMao([0, 1, 2].map((i) => J.mao[i]! * 0.3 + J.dedos[i]! * 0.7) as unknown as V3);
  const esquerdo: [string, V3, V3, Matriz | null][] = [
    ['ombro', J.ombro, J.ombro, null], ['braco', ombro, J.braco, giroBraco], ['antebraco', cotovelo, J.antebraco, giroAntebraco], ['mao', punho, J.mao, giroMao],
    ['dedos', naMao(J.dedos), J.dedos, giroMao], ['falanges', naMao(J.falanges), J.falanges, giroMao], ['polegar', naMao(J.polegar), J.polegar, giroMao],
    ['coxa', J.coxa, J.coxa, giroCoxa], ['canela', joelho, J.canela, giroCanela], ['pe', pe, J.pe, giroPe], ['ponta', ponta, J.ponta, giroPe],
    ['chinelo', pe, J.pe, giroPe], ['chineloPonta', ponta, J.ponta, giroPe],
  ];
  const outro = (p: V3): V3 => [-p[0], p[1], p[2]];
  for (const [n, l, q, g] of esquerdo) {
    lugar[`${n}E` as Osso] = l;
    lugar[`${n}D` as Osso] = outro(l);
    junta[`${n}E` as Osso] = q;
    junta[`${n}D` as Osso] = outro(q);
    if (!g) continue;
    giro[`${n}E` as Osso] = g;
    giro[`${n}D` as Osso] = [g[0], -g[1], -g[2], -g[3], g[4], g[5], -g[6], g[7], g[8]];
  }
  // o que a mão segura não faz parte da pele: é tecido já com o braço caído
  const nosDedos: V3 = [naMao(J.dedos)[0] - 0.006 * k, (naMao(J.dedos)[1] + naMao(J.falanges)[1]) / 2 - 0.008 * k, naMao(J.dedos)[2]];
  const coisas: [Osso, V3][] = [['sacolaE', nosDedos], ['sacolaD', outro(nosDedos)], ...(['celular', 'chave', 'nota'] as const).map((o): [Osso, V3] => [o, [-(palma[0] - 0.026 * k), palma[1] - 0.012 * k, palma[2]]])];
  for (const [o, p] of coisas) lugar[o] = junta[o] = p;
  const lista = OSSOS.map((o) => lugar[o]!);
  const desvio = lista.map((p, i): V3 => (PAI[i]! < 0 ? p : menos(p, lista[PAI[i]!]!)));
  return { medidas, lugar: lista, desvio, aberto: { junta: OSSOS.map((o) => junta[o]!), giro: OSSOS.map((o) => giro[o] ?? null) }, escala, coxa: j.coxa, yCoxa, juntas: J };
}

export const medir = (a: Aparencia): Medidas => criarEsqueleto(a).medidas;
