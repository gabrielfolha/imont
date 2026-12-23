import { sorteio } from '../cenario/ruido';

export type Silhueta = 'm' | 'f';
export type Idade = 'jovem' | 'adulto' | 'idoso';
export type EstiloCabelo = 'curto' | 'raspado' | 'careca' | 'cacheado' | 'black' | 'coque' | 'rabo' | 'longo' | 'chanel';
export type Barba = 'nenhuma' | 'cheia' | 'bigode' | 'rala';
export type PecaDeCima = 'camiseta' | 'regata' | 'polo' | 'social' | 'manga-longa';
export type PecaDeBaixo = 'calca' | 'bermuda' | 'short' | 'saia' | 'vestido';
export type Calcado = 'chinelo' | 'tenis' | 'sapato' | 'bota';
/** Desenho do pano, feito no shader. `pele` e `fios` são do corpo, não da roupa. */
export const ESTAMPAS = ['lisa', 'listras', 'xadrez', 'flores', 'jeans', 'faixa', 'refletiva', 'fios', 'pele'] as const;
export type Estampa = (typeof ESTAMPAS)[number];

export interface Aparencia {
  /** Metros, só adultos: de 1,55 a 1,95. */
  altura: number;
  silhueta: Silhueta;
  /** -1 bem magro, 0 comum, 1 bem gordo. */
  peso: number;
  /** -1 sem músculo nenhum, 0 comum, 1 forte. */
  musculo: number;
  /** Traços do rosto e do corpo: quanto puxa para o africano e para o asiático ou indígena; o resto é europeu. */
  tracos: readonly [afro: number, asia: number];
  idade: Idade;
  pele: string;
  cabelo: EstiloCabelo;
  corCabelo: string;
  barba: Barba;
  cima: PecaDeCima;
  corCima: string;
  /** Segunda cor da estampa e dos detalhes. */
  corDetalhe: string;
  estampa: Estampa;
  baixo: PecaDeBaixo;
  corBaixo: string;
  estampaBaixo: Estampa;
  calcado: Calcado;
  corCalcado: string;
  oculos: 'nenhum' | 'grau' | 'sol';
  /** Boné ou chapéu de palha. */
  chapeu: 'nenhum' | 'bone' | 'palha';
  corChapeu: string;
  /** Peças por cima da roupa: a cor, ou nulo se não usa. */
  mochila: string | null;
  bolsa: string | null;
  avental: string | null;
  colete: string | null;
  gravata: string | null;
  sacola: string;
}

const PELES = ['#e8bf9d', '#deae87', '#d39f76', '#cd9168', '#b97d53', '#a0663f', '#845030', '#643b25'] as const;
const CABELOS = ['#17110e', '#1f1511', '#2b1b13', '#3b2416', '#54351f', '#7a4f2a', '#a87b45'] as const;
const GRISALHOS = ['#8d8a86', '#b9b6b0', '#dcd9d2', '#6f6a66'] as const;
const VIVAS = ['#d8453a', '#f0b429', '#2f9e63', '#2b6fc2', '#e86f2c', '#7d4fb3', '#d95f8d', '#23a5a5', '#f4f1e8', '#f4f1e8', '#2a2d33', '#8fbf4d'] as const;
const SOBRIAS = ['#f4f1e8', '#cfd8e3', '#8aa4c4', '#5b6673', '#3b4351', '#c9b79a', '#7f9b86', '#a75b4f'] as const;
const CALCAS = ['#2f4569', '#3c5580', '#223048', '#4a4a4d', '#28292c', '#8a7657', '#6b6a55'] as const;
const BERMUDAS = ['#3f5f8c', '#b7a27a', '#5d6b4a', '#2c2e33', '#7c4a3a', '#d2cdbf', '#2d6e8e'] as const;
const JEANS: readonly string[] = ['#2f4569', '#3c5580', '#223048', '#3f5f8c'];

const SEM_EXTRAS = { mochila: null, bolsa: null, avental: null, colete: null, gravata: null } as const;

/** Sorteia uma pessoa comum da rua. A mesma semente dá sempre a mesma pessoa. */
export function sortearAparencia(semente: number): Aparencia {
  const r = sorteio(semente * 7919 + 13);
  for (let i = 0; i < 3; i++) r();
  const um = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const chance = (p: number) => r() < p;
  const silhueta: Silhueta = chance(0.5) ? 'f' : 'm';
  const m = silhueta === 'm';
  const idade: Idade = chance(0.22) ? 'idoso' : chance(0.4) ? 'jovem' : 'adulto';
  const tom = Math.floor(r() * PELES.length);
  const pele = PELES[tom]!;
  // pele mais escura, cabelo quase sempre escuro
  const corCabelo = idade === 'idoso' ? um(GRISALHOS) : CABELOS[Math.min(CABELOS.length - 1, Math.floor(r() * (tom > 3 ? 3 : CABELOS.length)))]!;
  const cabelo = m
    ? um<EstiloCabelo>(idade === 'idoso' ? ['curto', 'careca', 'curto', 'raspado'] : ['curto', 'curto', 'raspado', 'cacheado', 'black', 'careca'])
    : um<EstiloCabelo>(idade === 'idoso' ? ['chanel', 'coque', 'curto', 'cacheado'] : ['longo', 'rabo', 'longo', 'cacheado', 'black', 'longo', 'chanel']);
  const calor = chance(0.5);
  const vestido = !m && chance(0.3);
  const cima = vestido ? 'regata' : um<PecaDeCima>(m ? (calor ? ['camiseta', 'camiseta', 'regata', 'polo'] : ['camiseta', 'polo', 'social', 'manga-longa']) : calor ? ['regata', 'camiseta', 'camiseta', 'camiseta'] : ['camiseta', 'social', 'manga-longa']);
  const baixo = vestido ? 'vestido' : m ? (calor ? um<PecaDeBaixo>(['bermuda', 'calca']) : 'calca') : calor ? um<PecaDeBaixo>(['short', 'saia', 'calca', 'calca']) : um<PecaDeBaixo>(['calca', 'calca', 'saia']);
  const calcado = baixo === 'calca' ? um<Calcado>(['tenis', 'tenis', 'sapato', 'tenis', 'sapato', 'tenis', 'chinelo']) : um<Calcado>(['chinelo', 'tenis']);
  const corCima = um<string>(cima === 'social' ? SOBRIAS : VIVAS);
  const estampa: Estampa = vestido ? um(['flores', 'flores', 'lisa', 'listras']) : cima === 'social' ? um(['lisa', 'xadrez', 'lisa']) : um(['lisa', 'lisa', 'lisa', 'listras', 'faixa']);
  const corBaixo = vestido ? corCima : um<string>(baixo === 'calca' ? CALCAS : BERMUDAS);
  const chapeu = chance(m ? 0.24 : 0.06) ? (idade === 'idoso' && chance(0.6) ? 'palha' : 'bone') : 'nenhum';
  return {
    altura: (m ? 1.67 : 1.58) + r() * (m ? 0.23 : 0.18) - (idade === 'idoso' ? 0.02 : 0),
    silhueta,
    peso: Math.max(-0.8, Math.min(1, (r() + r() + r()) * 0.9 - 1.15 + (idade === 'jovem' ? -0.15 : 0.12))),
    idade, pele, cabelo, corCabelo,
    barba: m && chance(idade === 'jovem' ? 0.8 : 0.45) ? um<Barba>(['cheia', 'bigode', 'rala']) : 'nenhuma',
    cima, corCima, corDetalhe: um(VIVAS.filter((c) => c !== corCima)), estampa,
    baixo, corBaixo, estampaBaixo: vestido ? estampa : JEANS.includes(corBaixo) ? 'jeans' : 'lisa',
    calcado, corCalcado: calcado === 'chinelo' ? um(['#2b6fc2', '#f4f1e8', '#1d1e21', '#d8453a', '#2f9e63', '#f0b429']) : calcado === 'tenis' ? um(['#f4f1e8', '#2a2d33', '#f4f1e8', '#5b6673', '#2a2d33', '#d8453a']) : um(['#3a261a', '#17181a']),
    oculos: chance(idade === 'idoso' ? 0.5 : 0.14) ? 'grau' : chance(0.08) ? 'sol' : 'nenhum',
    chapeu, corChapeu: chapeu === 'palha' ? '#d9bd7c' : um(VIVAS),
    ...SEM_EXTRAS,
    // de mochila e calça comprida ninguém passa por estudante de escola
    mochila: chance(0.24) && baixo === 'calca' ? um(['#2a2d33', '#3b4351', '#7c4a3a', '#5d6b4a']) : null,
    bolsa: !m && chance(0.45) ? um(['#7c4a3a', '#1d1e21', '#c98f4e', '#a3352c']) : null,
    sacola: um(['#f4f1e8', '#e9d9a8', '#8fbf4d', '#f0b429']),
    ...misturar(tom / (PELES.length - 1), r),
  };
}

/** Traços e músculo de brasileiro comum: a pele diz um pouco, a sorte diz o resto. */
function misturar(escura: number, r: () => number): Pick<Aparencia, 'tracos' | 'musculo'> {
  const afro = Math.min(1, Math.max(0, escura * 0.85 + r() * 0.4 - 0.12));
  return { tracos: [afro, (1 - afro) * (r() < 0.14 ? 0.55 + r() * 0.45 : r() * 0.35)], musculo: r() + r() - 1.15 };
}

/** Cliente de restaurante: a mesma gente, vestida para sair. */
export function sortearCliente(semente: number): Aparencia {
  const a = sortearAparencia(semente);
  const r = sorteio(semente * 104729 + 5);
  const um = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const base = { ...a, chapeu: 'nenhum', mochila: null, calcado: 'sapato', corCalcado: um(['#3a261a', '#17181a', '#5a3a26']) } satisfies Aparencia;
  if (a.silhueta === 'f' && r() < 0.6) {
    const cor = um(['#a3352c', '#1f3d5c', '#26272b', '#2d6e5a', '#8c3b63', '#c98f4e']);
    return { ...base, cima: 'regata', baixo: 'vestido', corCima: cor, corBaixo: cor, estampa: um(['lisa', 'flores']), estampaBaixo: 'lisa', corDetalhe: '#f4e3c8', bolsa: um(['#1d1e21', '#7c4a3a']) };
  }
  return { ...base, cima: um<PecaDeCima>(['social', 'polo', 'social']), corCima: um(SOBRIAS), estampa: um(['lisa', 'lisa', 'xadrez']), baixo: 'calca', corBaixo: um(CALCAS), estampaBaixo: 'lisa' };
}

const BASE: Aparencia = {
  altura: 1.72, silhueta: 'm', peso: 0.1, musculo: -0.1, tracos: [0.35, 0.15], idade: 'adulto', pele: '#c08558', cabelo: 'curto', corCabelo: '#1f1511', barba: 'nenhuma',
  cima: 'camiseta', corCima: '#f4f1e8', corDetalhe: '#2b6fc2', estampa: 'lisa', baixo: 'calca', corBaixo: '#2f4569', estampaBaixo: 'jeans',
  calcado: 'tenis', corCalcado: '#2a2d33', oculos: 'nenhum', chapeu: 'nenhum', corChapeu: '#d8453a', ...SEM_EXTRAS, sacola: '#f4f1e8',
};

/** Aparência feita à mão, a partir de uma pessoa comum. */
export const aparencia = (o: Partial<Aparencia>): Aparencia => ({ ...BASE, ...o });

const DE_TRABALHO = { estampaBaixo: 'lisa', calcado: 'bota', corCalcado: '#1b1c1e' } satisfies Partial<Aparencia>;
/** Gente que trabalha na rua e no comércio, para a cidade não ter só passante. */
export const UNIFORMES = {
  manobrista: aparencia({ altura: 1.74, peso: 0.2, tracos: [0.4, 0.12], cima: 'social', corCima: '#f4f1e8', colete: '#8f2430', gravata: '#1b1c1f', corDetalhe: '#d9a441', corBaixo: '#1f2024', estampaBaixo: 'lisa', calcado: 'sapato', corCalcado: '#17181a', pele: '#c08558', cabelo: 'curto' }),
  motorista: aparencia({ ...DE_TRABALHO, corCima: '#8fb4d8', cima: 'social', gravata: '#1f3d5c', corDetalhe: '#f4f1e8', corBaixo: '#1f2a3a', calcado: 'sapato', oculos: 'sol', cabelo: 'curto', barba: 'bigode', peso: 0.45, pele: '#a86f47' }),
  gari: aparencia({ ...DE_TRABALHO, corCima: '#ef6c1a', estampa: 'refletiva', corDetalhe: '#e9f0c8', cima: 'manga-longa', corBaixo: '#ef6c1a', estampaBaixo: 'refletiva', chapeu: 'bone', corChapeu: '#ef6c1a', pele: '#855132' }),
  frentista: aparencia({ ...DE_TRABALHO, corCima: '#1f7a4a', corDetalhe: '#f0b429', cima: 'polo', estampa: 'faixa', corBaixo: '#2a2d33', chapeu: 'bone', corChapeu: '#1f7a4a' }),
  mercado: aparencia({ ...DE_TRABALHO, silhueta: 'f', altura: 1.62, cabelo: 'coque', corCima: '#f4f1e8', corDetalhe: '#c23a2f', cima: 'polo', avental: '#c23a2f', corBaixo: '#2a2d33', calcado: 'tenis' }),
  borracheiro: aparencia({ ...DE_TRABALHO, corCima: '#4a5a72', corDetalhe: '#8a96a8', cima: 'social', corBaixo: '#3b475a', peso: 0.5, barba: 'bigode', altura: 1.7, pele: '#bd8156' }),
  carteiro: aparencia({ ...DE_TRABALHO, corCima: '#f2c230', corDetalhe: '#2b5fa8', cima: 'polo', estampa: 'faixa', corBaixo: '#2b5fa8', baixo: 'bermuda', calcado: 'tenis', chapeu: 'bone', corChapeu: '#2b5fa8', mochila: '#2b5fa8', pele: '#6a3e27' }),
} as const satisfies Record<string, Aparencia>;
