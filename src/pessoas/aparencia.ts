import { sorteio } from '../cenario/ruido';

export type Silhueta = 'm' | 'f';
export type Idade = 'jovem' | 'adulto' | 'idoso';
export type EstiloCabelo = 'curto' | 'raspado' | 'careca' | 'cacheado' | 'black' | 'coque' | 'rabo' | 'longo' | 'chanel';
export type Barba = 'nenhuma' | 'cheia' | 'bigode' | 'rala';
export type PecaDeCima = 'camiseta' | 'regata' | 'polo' | 'social' | 'manga-longa' | 'moletom';
export type PecaDeBaixo = 'calca' | 'bermuda' | 'short' | 'saia' | 'vestido';
export type Calcado = 'chinelo' | 'tenis' | 'sapato' | 'bota';
/** Desenho do pano, feito no shader. `pele` e `fios` são do corpo, não da roupa. */
export const ESTAMPAS = ['lisa', 'listras', 'xadrez', 'flores', 'jeans', 'faixa', 'refletiva', 'fios', 'pele', 'peito', 'time'] as const;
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
  /** Qual dos desenhos de `peito` ou de `time`, de 0 a 3. */
  desenho: number;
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

export const PELES = ['#e0b092', '#d8a684', '#d39f79', '#cd9168', '#b97d53', '#a0663f', '#845030', '#643b25'] as const;
/** Quanto de cada tom na rua: a maioria de pele clara, um quarto parda, uma em dez preta. */
const TONS = [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 5, 6, 7] as const;
const CABELOS = ['#17110e', '#1f1511', '#2b1b13', '#3b2416', '#54351f', '#684a30', '#9a7f58'] as const;
const GRISALHOS = ['#8d8a86', '#b9b6b0', '#dcd9d2', '#6f6a66'] as const;
/** O que quase todo mundo veste: preto, branco, cinza, marinho, bege e uns tons lavados. */
const NEUTRAS = ['#f1eee6', '#f1eee6', '#26272a', '#26272a', '#3d3f44', '#8d9095', '#b4b6b8', '#1f2b44', '#1f2b44', '#c4b294', '#66705f', '#56697f', '#5e2f36'] as const;
/** Cor forte é a exceção: uma pessoa em cada sete. */
const VIVAS = ['#b8413a', '#d9a63a', '#3f7f5b', '#3a68a6', '#c4693a', '#74548f', '#b96a86', '#3b8a8c'] as const;
const SOBRIAS = ['#f1eee6', '#f1eee6', '#c9d3df', '#8398b3', '#26272a', '#3b4351', '#c4b294', '#8d9095'] as const;
const AZUIS = ['#36465e', '#4a5d7a', '#28313f', '#5a6c86'] as const;
const CALCAS = ['#26272a', '#26272a', '#3d3f44', '#1f2b44', '#8a7657', '#6b6a55', '#a79a80'] as const;
const BERMUDAS = ['#26272a', '#a8997a', '#5d6b4a', '#3d3f44', '#1f2b44', '#8d9095'] as const;
/** Xadrez de flanela e de algodão: fundo e faixa. */
const XADREZ = [['#5e2f36', '#1c1d20'], ['#1f2b44', '#8d9095'], ['#3d3f44', '#c9cbcd'], ['#f1eee6', '#56697f'], ['#8a5a3c', '#26272a'], ['#66705f', '#23302a']] as const;
/** Camisa de time de bairro: fundo e detalhe, sem ser a de nenhum clube. */
const TIMES = [['#1f2b44', '#d9a63a'], ['#5e2f36', '#d8cbb0'], ['#f1eee6', '#3b8a8c'], ['#3a68a6', '#f1eee6'], ['#c4693a', '#26272a'], ['#3b5f52', '#f1eee6']] as const;

const SEM_EXTRAS = { mochila: null, bolsa: null, avental: null, colete: null, gravata: null } as const;

/** Escolhido para o elenco de sempre sair variado na roupa, no cabelo e na idade. */
const SAL = 11286;
/** Sementes vizinhas não podem dar gente parecida: embaralha os bits antes de sortear. */
function espalhar(n: number): number {
  let x = Math.imul(n + SAL, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  return ((x ^ (x >>> 13)) >>> 0) % 2147483646 + 1;
}
/** Sorteia uma pessoa comum da rua. A mesma semente dá sempre a mesma pessoa. */
export function sortearAparencia(semente: number): Aparencia {
  const r = sorteio(espalhar(semente));
  for (let i = 0; i < 3; i++) r();
  const um = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const chance = (p: number) => r() < p;
  const silhueta: Silhueta = chance(0.5) ? 'f' : 'm';
  const m = silhueta === 'm';
  const idade: Idade = chance(0.22) ? 'idoso' : chance(0.4) ? 'jovem' : 'adulto';
  const tom = um<number>(TONS);
  const pele = PELES[tom]!;
  // pele mais escura, cabelo quase sempre escuro
  const corCabelo = idade === 'idoso' ? um(GRISALHOS) : CABELOS[Math.min(CABELOS.length - 1, Math.floor(r() * (tom > 3 ? 3 : CABELOS.length)))]!;
  const cabelo = m
    ? um<EstiloCabelo>(idade === 'idoso' ? ['curto', 'careca', 'curto', 'curto'] : ['curto', 'curto', 'curto', 'curto', 'raspado', 'cacheado', tom > 2 ? 'black' : 'curto', 'careca'])
    : um<EstiloCabelo>(idade === 'idoso' ? ['chanel', 'coque', 'curto', 'cacheado'] : ['longo', 'longo', 'longo', 'rabo', 'rabo', 'coque', 'chanel', 'chanel', 'curto', 'cacheado', tom > 2 ? 'black' : 'longo']);
  const calor = chance(0.5);
  const vestido = !m && chance(0.13);
  // capuz e cabelo comprido se atravessam
  const cobre = cabelo !== 'longo' && cabelo !== 'rabo' && cabelo !== 'chanel';
  const cima = vestido ? 'regata' : um<PecaDeCima>(m
    ? (calor ? ['camiseta', 'camiseta', 'camiseta', 'camiseta', 'camiseta', 'camiseta', 'regata', 'polo'] : ['camiseta', 'camiseta', 'camiseta', 'polo', 'social', 'social', 'social', 'moletom', 'moletom', 'manga-longa'])
    : (calor ? ['camiseta', 'camiseta', 'camiseta', 'camiseta', 'regata'] : ['camiseta', 'camiseta', 'camiseta', 'social', 'social', 'manga-longa', cobre ? 'moletom' : 'camiseta']));
  const baixo = vestido ? 'vestido' : um<PecaDeBaixo>(m ? (calor ? ['bermuda', 'bermuda', 'calca'] : ['calca']) : calor ? ['short', 'saia', 'calca', 'calca', 'calca'] : ['calca']);
  const calcado = baixo === 'calca' ? um<Calcado>(idade === 'idoso' ? ['sapato', 'tenis', 'tenis'] : ['tenis', 'tenis', 'tenis', 'tenis', 'sapato']) : um<Calcado>(['tenis', 'tenis', 'tenis', 'chinelo']);
  const estampa: Estampa = vestido ? um(['flores', 'flores', 'listras', 'lisa']) : cima === 'social' ? um(['lisa', 'xadrez']) : cima === 'camiseta' ? um(m ? ['lisa', 'lisa', 'peito', 'peito', 'peito', 'time', 'time', 'listras'] : ['lisa', 'lisa', 'lisa', 'peito', 'peito', 'peito', 'listras']) : cima === 'polo' || cima === 'regata' ? um(['lisa', 'lisa', 'lisa', 'listras']) : cima === 'moletom' ? um(['lisa', 'peito']) : 'lisa';
  const lisa = um<string>(chance(vestido ? 0 : cima === 'moletom' || cima === 'social' ? 0.05 : 0.16) ? VIVAS : cima === 'social' ? SOBRIAS : NEUTRAS);
  const [corCima, corDetalhe] = estampa === 'xadrez' ? um<readonly [string, string]>(XADREZ) : estampa === 'time' ? um<readonly [string, string]>(TIMES) : [lisa, detalhe(lisa, um<string>(chance(0.3) ? VIVAS : NEUTRAS))];
  const jeans = baixo !== 'vestido' && chance(baixo === 'calca' ? 0.66 : 0.4);
  const corBaixo = vestido ? corCima : um<string>(jeans ? AZUIS : baixo === 'calca' ? CALCAS : BERMUDAS);
  const chapeu = chance(m ? 0.3 : 0.07) ? (idade === 'idoso' && calor && chance(0.55) ? 'palha' : 'bone') : 'nenhum';
  // de mochila e calça comprida ninguém passa por estudante de escola
  const mochila = chance(0.2) && baixo === 'calca' ? um(['#2a2d33', '#3b4351', '#1d1e21', '#5d6b4a']) : null;
  return {
    altura: (m ? 1.67 : 1.58) + r() * (m ? 0.23 : 0.18) - (idade === 'idoso' ? 0.02 : 0),
    silhueta,
    peso: Math.max(-0.8, Math.min(1, (r() + r() + r()) * 0.9 - 1.15 + (idade === 'jovem' ? -0.15 : 0.12))),
    idade, pele, cabelo, corCabelo,
    barba: m && chance(idade === 'jovem' ? 0.8 : 0.45) ? um<Barba>(['cheia', 'bigode', 'rala']) : 'nenhuma',
    cima, corCima, corDetalhe, estampa, desenho: Math.floor(r() * 4),
    baixo, corBaixo, estampaBaixo: vestido ? estampa : jeans ? 'jeans' : 'lisa',
    calcado, corCalcado: calcado === 'chinelo' ? um(['#f4f1e8', '#1d1e21', '#1d1e21', '#2b4f86']) : calcado === 'tenis' ? um(['#f4f1e8', '#2a2d33', '#f4f1e8', '#5b6673', '#2a2d33', '#f4f1e8', '#a83a35']) : um(['#3a261a', '#17181a']),
    oculos: chance(idade === 'idoso' ? 0.5 : 0.14) ? 'grau' : chance(0.08) ? 'sol' : 'nenhum',
    chapeu, corChapeu: chapeu === 'palha' ? '#d9bd7c' : um<string>(chance(0.2) ? VIVAS : ['#26272a', '#26272a', '#1f2b44', '#c4b294', '#f1eee6', '#3d3f44']),
    ...SEM_EXTRAS,
    mochila,
    bolsa: !m && !mochila && chance(0.5) ? um(['#6e4335', '#1d1e21', '#1d1e21', '#b08a5c']) : null,
    sacola: um(['#f4f1e8', '#e9d9a8', '#8fbf4d', '#f0b429']),
    ...misturar(tom / (PELES.length - 1), r),
  };
}

const claridade = (c: string) => [1, 3, 5].reduce((s, i) => s + parseInt(c.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][(i - 1) / 2]!, 0);
/** A segunda cor precisa aparecer em cima da primeira. */
export const detalhe = (fundo: string, quer: string): string => (Math.abs(claridade(fundo) - claridade(quer)) > 60 ? quer : claridade(fundo) > 120 ? '#26272a' : '#e6e2d8');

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
  if (a.silhueta === 'f' && r() < 0.34) {
    const estampa = um<Estampa>(['flores', 'flores', 'lisa']);
    const cor = um(['#26272a', '#1f2b44', '#5e2f36', '#3b5f52', '#c4b294']);
    return { ...base, cima: 'regata', baixo: 'vestido', corCima: cor, corBaixo: cor, estampa, estampaBaixo: estampa, corDetalhe: cor === '#c4b294' ? '#5e2f36' : '#e8d9c0', bolsa: um(['#1d1e21', '#6e4335']) };
  }
  const xadrez = r() < 0.22;
  const [corCima, corDetalhe] = xadrez ? um(XADREZ) : [um(SOBRIAS), a.corDetalhe];
  const jeans = r() < 0.45;
  return { ...base, cima: xadrez ? 'social' : um<PecaDeCima>(['social', 'polo', 'social']), corCima, corDetalhe, estampa: xadrez ? 'xadrez' : 'lisa', baixo: 'calca', corBaixo: um<string>(jeans ? AZUIS : CALCAS), estampaBaixo: jeans ? 'jeans' : 'lisa' };
}

const BASE: Aparencia = {
  altura: 1.72, silhueta: 'm', peso: 0.1, musculo: -0.1, tracos: [0.35, 0.15], idade: 'adulto', pele: '#c08558', cabelo: 'curto', corCabelo: '#1f1511', barba: 'nenhuma',
  cima: 'camiseta', corCima: '#f4f1e8', corDetalhe: '#2b6fc2', estampa: 'lisa', desenho: 0, baixo: 'calca', corBaixo: '#2f4569', estampaBaixo: 'jeans',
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
