import { type Acabamento, type Cor, acabamento, cor, misturarCor } from '../../camadas';
import type { TipoJanela } from '../aberturas';
import { NOVA, type Paleta, type Sorte, TIJOLO, chance, entre, escolher } from '../paleta';
import { type TelhadoVisto, chapaVista, luzDe, telhaDeCimento } from '../telhados';

/*
 * De que jeito é cada casa. A cor da parede e o acabamento saem do lugar no mapa, e não de sorteio: a cidade é dividida em
 * quadradinhos de 6 m e, num quadrado de 18 por 18 deles (108 m), nenhum par de cor e acabamento se repete. Duas casas
 * iguais ficam assim a oito lotes ou mais uma da outra, sem ninguém precisar olhar a vizinha.
 */
const CASA = 6;
const N = 18;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export interface Modelo {
  /** Cor da parede, de 0 a 17. */
  parede: number;
  /** Telha, barrado, esquadria e ferro, de 0 a 17. */
  acabado: number;
  /** De 0 a 1, bem espalhado entre vizinhos: escolhe o tipo da construção. */
  jeito: number;
  /** De que época é o pedaço de bairro: 0 é de antes dos anos 90, 1 é loteamento novo. */
  epoca: number;
}

/** O determinante da conta (5, 7; 1, 6) é 23, sem divisor comum com 18: cada quadradinho tem um par só dele. */
export function modeloEm(x: number, z: number): Modelo {
  const [cx, cz] = [Math.floor(x / CASA), Math.floor(z / CASA)];
  return { parede: mod(5 * cx + 7 * cz, N), acabado: mod(cx + 6 * cz, N), jeito: (mod(9 * cx + 13 * cz, 40) + 0.5) / 40, epoca: epocaEm(x, z) };
}

/** Bairro velho e loteamento novo mudam de quadra em quadra, sem fronteira marcada. */
function epocaEm(x: number, z: number): number {
  const h = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const [u, v] = [x / 330 + 100, z / 330 + 100];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const s = (t: number) => t * t * (3 - 2 * t);
  const [fx, fz] = [s(u - i), s(v - j)];
  const base = (h(i, j) * (1 - fx) + h(i + 1, j) * fx) * (1 - fz) + (h(i, j + 1) * (1 - fx) + h(i + 1, j + 1) * fx) * fz;
  // o centro é mais velho que as beiradas
  return Math.min(1, Math.max(0, base * 0.85 + Math.min(1, Math.hypot(x, z) / 3500) * 0.3 - 0.08));
}

/** Branco, gelo, areia e creme são quase metade; depois amarelo, verde-água, salmão, cinza e uma ou outra cor forte. */
const PAREDES = ['#efece2', '#d9c49a', '#a9b9a2', '#e4e6e3', '#d49f83', '#e8dcc0', '#8f9698', '#e9cf86', '#f1eee6', '#b7674a', '#a8c0cc', '#dcd6c8', '#c3ad8b', '#b9cba6', '#ece3cd', '#6f7577', '#d9b7a4', '#c98b45'] as const;
/** Tábua pintada: verde, azul e ocre das casas de colono, ou a madeira envernizada. */
const TABUAS = ['#6f8f74', '#d8cba4', '#8a5a3b', '#7d9aa8', '#e7e2d3', '#a5543f', '#5d7f6b', '#c79a55', '#93806a', '#5a7f9a', '#b9ab8c', '#7a4a32', '#9db093', '#d9b36c', '#8b9a9c', '#a8703f', '#e2d6b8', '#6b6f5f'] as const;

type Barrado = 'nenhum' | 'tinta' | 'pedra' | 'tijolinho' | 'pastilha' | 'lajota';
interface Acabado {
  telha: string;
  barrado: Barrado;
  esquadria: 'aluminio' | 'branca' | 'preta' | 'bronze' | 'madeira' | 'ferro';
  ferro: string;
  /** Moldura, pilar e testeira: claros ou no tom escuro da parede. */
  claro: boolean;
  /** Terceira cor da casa de platibanda: painel de madeira, pedra, chumbo ou a própria cor. */
  painel: 'madeira' | 'pedra' | 'chumbo' | 'tijolinho' | 'cor';
}
const T = { nova: '#ffffff', velha: '#d9d2c6', clara: '#fff8ea', queimada: '#b0a89f', grafite: '#8d9195', vinho: '#f0d2c6' } as const;
const a = (telha: string, barrado: Barrado, esquadria: Acabado['esquadria'], ferro: string, claro: boolean, painel: Acabado['painel']): Acabado => ({ telha, barrado, esquadria, ferro, claro, painel });
const ACABADOS: readonly Acabado[] = [
  a(T.velha, 'pedra', 'ferro', '#2b2d2e', true, 'madeira'), a(T.nova, 'nenhum', 'branca', '#dad7cd', true, 'chumbo'), a(T.queimada, 'lajota', 'madeira', '#5c3b2e', false, 'pedra'),
  a(T.grafite, 'nenhum', 'preta', '#2b2d2e', true, 'madeira'), a(T.clara, 'tinta', 'aluminio', '#7d8284', false, 'cor'), a(T.velha, 'tijolinho', 'ferro', '#3d4a45', true, 'tijolinho'),
  a(T.nova, 'pedra', 'bronze', '#4a3a2e', false, 'pedra'), a(T.vinho, 'nenhum', 'aluminio', '#dad7cd', true, 'madeira'), a(T.queimada, 'tinta', 'ferro', '#7d8284', true, 'chumbo'),
  a(T.clara, 'pastilha', 'branca', '#2b2d2e', true, 'cor'), a(T.grafite, 'pedra', 'preta', '#3a3d3f', false, 'pedra'), a(T.velha, 'nenhum', 'madeira', '#2b2d2e', true, 'madeira'),
  a(T.nova, 'tinta', 'branca', '#5b6a70', false, 'tijolinho'), a(T.vinho, 'lajota', 'ferro', '#2f4a3d', true, 'chumbo'), a(T.queimada, 'nenhum', 'bronze', '#dad7cd', false, 'madeira'),
  a(T.clara, 'pedra', 'aluminio', '#2b2d2e', true, 'pedra'), a(T.velha, 'pastilha', 'branca', '#6b2f2a', true, 'cor'), a(T.grafite, 'tinta', 'aluminio', '#2b2d2e', true, 'tijolinho'),
];

const ESQUADRIAS: Record<Acabado['esquadria'], Acabamento> = {
  aluminio: acabamento('liso', '#b4b8ba', { aspereza: 0.5, metal: true }), branca: acabamento('liso', '#e4e2da', { aspereza: 0.55 }), preta: acabamento('liso', '#232526', { aspereza: 0.55 }),
  bronze: acabamento('liso', '#4d3d2f', { aspereza: 0.5, metal: true }), madeira: acabamento('madeira', '#6b4a32'), ferro: acabamento('liso', '#8b9190', { aspereza: 0.75, sujeira: 0.3 }),
};

export interface Pintura extends Paleta {
  acabado: Acabado;
  /** Faixa do pé da parede da frente, e a altura dela. Nula quando a casa não tem. */
  barrado: Acabamento | null;
  altoBarrado: number;
  painel: Acabamento;
  janela: TipoJanela;
  /** Reboco sem tinta, do lado que não dá para a rua. */
  cru: Acabamento;
}

/** As cores de uma casa a partir do modelo do lugar. `idade` vai de 0 (pintada agora) a 1. */
export function pintar(mo: Modelo, idade: number, madeira: boolean, r: Sorte): Pintura {
  const q = ACABADOS[mo.acabado]!;
  const nova = idade < NOVA;
  const pura = cor((madeira ? TABUAS : PAREDES)[mo.parede]!);
  const tinta = misturarCor(pura, cor('#8f8a80'), nova ? 0 : idade * 0.2);
  const escuro = misturarCor(tinta, cor(['#5a4a3e', '#4d5350', '#6b5a48'][mo.acabado % 3]!), 0.5);
  const suja = nova ? 0.05 : 0.12 + idade * 0.65;
  const reboco = (t: string | typeof tinta, s = suja): Acabamento => acabamento('reboco', t, { sujeira: s, baixo: mo.acabado % 2 ? 'mofo' : 'concreto', falha: idade < 0.5 ? 0 : (idade - 0.4) * 0.45 });
  const claro = nova ? '#f6f4ec' : '#e2ded2';
  const barrados: Record<Barrado, Acabamento | null> = {
    nenhum: null, tinta: reboco(escuro), pedra: acabamento('pedra', '#fff8ec', { sujeira: 0.3 }), tijolinho: acabamento('tijolinho', '#ffffff', { sujeira: 0.3 }),
    pastilha: acabamento('pastilha', misturarCor(tinta, cor('#6b8a8e'), 0.5), { aspereza: 0.5, sujeira: 0.3 }), lajota: acabamento('lajota', '#e8b090', { aspereza: 0.6, sujeira: 0.3 }),
  };
  const paineis: Record<Acabado['painel'], Acabamento> = {
    madeira: acabamento('madeira', '#9c6d47', { sujeira: suja * 0.4 }), pedra: acabamento('pedra', '#fffaf0', { sujeira: suja * 0.5 }), chumbo: reboco('#4c5154', suja * 0.6),
    tijolinho: acabamento('tijolinho', '#ffffff', { sujeira: suja * 0.4 }), cor: reboco(misturarCor(pura, cor('#7c4a34'), 0.55), suja * 0.7),
  };
  // o ferro e a veneziana de tábua são da casa antiga; a nova tem folha de correr
  const janela: TipoJanela = q.esquadria === 'madeira' ? 'madeira' : q.esquadria === 'aluminio' || q.esquadria === 'ferro' ? 'veneziana' : 'correr';
  return {
    parede: madeira ? acabamento('madeira', tinta, { sujeira: suja }) : reboco(tinta),
    detalhe: madeira ? acabamento('madeira', q.claro ? '#ece8da' : escuro, { sujeira: suja * 0.6 }) : reboco(q.claro ? claro : escuro),
    esquadria: ESQUADRIAS[madeira ? 'madeira' : q.esquadria], ferro: acabamento('liso', q.ferro, { aspereza: 0.65, sujeira: suja * 0.6 }),
    telha: acabamento('telha', q.telha, { baixo: 'mofo', falha: nova ? 0 : 0.05 + idade * 0.42 }),
    porta: escolher(r, [acabamento('madeira', '#6b4429'), acabamento('madeira', '#7f5a3a'), acabamento('liso', '#dcd9cf', { aspereza: 0.6 }), acabamento('liso', '#46525a', { aspereza: 0.6 })]),
    acabado: q, barrado: madeira ? null : barrados[q.barrado], altoBarrado: q.barrado === 'tinta' ? entre(r, 0.4, 0.9) : entre(r, 0.75, 1.15), painel: paineis[q.painel], janela: madeira ? 'madeira' : janela,
    cru: chance(r, 0.5) ? TIJOLO : acabamento('reboco', '#b3ada0', { sujeira: 0.7, baixo: 'mofo', falha: 0.3 }),
  };
}

export type Tipo =
  /** Uma laje só: as de telha de barro dos anos 70 e 80, a de tábua, a de platibanda, a de garagem debaixo do telhado. */
  | 'antiga' | 'madeira' | 'caixote' | 'garagem' | 'meia' | 'simples'
  /** Dois andares: platibanda e sacada de vidro, telhado e sacada, alvenaria embaixo e tábua em cima, loja embaixo. */
  | 'novo' | 'telhado' | 'mista' | 'armazem'
  | 'geminada' | 'reforma' | 'obra' | 'edicula';

/** Peso de cada tipo no bairro velho e no loteamento novo. */
const TERREAS: readonly (readonly [Tipo, number, number])[] = [
  ['antiga', 27, 6], ['garagem', 18, 24], ['madeira', 22, 4], ['caixote', 4, 34], ['meia', 7, 3], ['simples', 11, 7], ['geminada', 2, 11], ['reforma', 6, 5], ['obra', 3, 6],
];
const SOBRADOS: readonly (readonly [Tipo, number, number])[] = [
  ['telhado', 38, 18], ['novo', 14, 50], ['mista', 16, 4], ['armazem', 15, 6], ['geminada', 5, 10], ['reforma', 7, 5], ['obra', 5, 7],
];

/** Casas em que a telha de barro não aparece, porque há platibanda, laje ou folha de fibrocimento em cima. */
const SEM_BARRO: ReadonlySet<Tipo> = new Set(['caixote', 'novo', 'simples', 'obra']);
/** Quanto o telhado cinza ou de chapa, visto de cima, combina com cada tipo. O claro costuma ser de casa nova, de platibanda. */
const DE_CINZA: Partial<Record<Tipo, readonly [base: number, comClaro: number]>> = {
  caixote: [0.5, 2.6], novo: [0.5, 2.6], simples: [1.6, -0.6], armazem: [1.2, 0], obra: [0.5, 0.4], madeira: [1, -0.9], antiga: [0.9, -0.7], meia: [0.8, -0.8], mista: [0.9, -0.8], garagem: [1, -0.6], telhado: [1, -0.5],
};

/** O tipo da casa deste lugar. Com o telhado visto do satélite, só os que podem ter aquele telhado. */
export function tipoEm(mo: Modelo, andares: number, visto?: TelhadoVisto): Tipo {
  const lista = andares > 1 ? SOBRADOS : TERREAS;
  const combina = (t: Tipo): number => {
    if (!visto) return 1;
    if (visto.cor === 'barro') return SEM_BARRO.has(t) ? 0 : 1;
    const [base, claro] = DE_CINZA[t] ?? [1, 0];
    return Math.max(0.05, base + claro * visto.claro);
  };
  const pesos = lista.map(([t, velho, novo]) => (velho + (novo - velho) * mo.epoca) * combina(t));
  let resto = mo.jeito * pesos.reduce((s, p) => s + p, 0);
  return lista[pesos.findIndex((p) => (resto -= p) < 0)]?.[0] ?? lista[0]![0];
}

/** A telha da casa no tom que se vê de cima. Cinza é quase sempre fibrocimento, e às vezes telha de concreto, mais nas casas novas. */
export function telhaVista(v: TelhadoVisto | undefined, mo: Modelo, daCasa: Acabamento): Acabamento {
  if (!v) return daCasa;
  if (v.cor === 'barro') {
    const tinta = v.claro < 0.25 ? T.queimada : v.claro < 0.4 ? (mo.acabado % 3 ? T.velha : T.vinho) : v.claro < 0.6 ? T.nova : T.clara;
    return { ...daCasa, tinta: cor(tinta), falha: v.claro < 0.25 ? Math.max(0.35, daCasa.falha) : daCasa.falha * 0.7 };
  }
  const deConcreto = v.cor === 'cinza' && v.claro < 0.7 && mo.acabado % 9 < 2 + mo.epoca * 5;
  return deConcreto ? telhaDeCimento(luzDe(v), daCasa.falha * 0.6) : chapaVista(v);
}

/** As mesmas cores para a casa que é só um ponto no horizonte: parede, telhado e se ela é de platibanda, sem telha à vista. */
export function deLonge(x: number, z: number, andares: number, visto?: TelhadoVisto): { parede: Cor; telha: Cor; plana: boolean } {
  const mo = modeloEm(x, z);
  const tipo = tipoEm(mo, andares, visto);
  const t = cor(ACABADOS[mo.acabado]!.telha);
  const plana = tipo === 'caixote' || tipo === 'novo' || tipo === 'obra';
  const parede = cor((tipo === 'madeira' ? TABUAS : PAREDES)[mo.parede]!);
  if (visto && visto.cor !== 'barro') {
    const k = luzDe(visto) ** (1 / 2.2);
    return { parede, telha: visto.cor === 'pintado' ? [k * 0.78, k * 0.98, k] : [k, k * 0.99, k * 0.965], plana };
  }
  return { parede, telha: [t[0] * 0.6, t[1] * 0.42, t[2] * 0.29], plana };
}
