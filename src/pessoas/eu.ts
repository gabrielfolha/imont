import { gravar, ler } from '../jogo/ajustes';
import { type Aparencia, type Barba, type Calcado, type EstiloCabelo, PELES, type Silhueta, UNIFORMES, aparencia, detalhe } from './aparencia';

/** Onde fica guardado o jeito do personagem. É de quem joga, não da vida dele: começar do zero não apaga. */
const CHAVE = 'imont.eu';

/** Como o corpo é: o quanto pesa e o quanto tem de músculo. */
const PORTES = { magro: [-0.55, -0.25], comum: [0.2, -0.1], forte: [0.15, 0.8], cheio: [0.8, -0.1] } as const;
export type Porte = keyof typeof PORTES;
/** Traços do rosto; o primeiro é o de sempre. */
const ROSTOS = [[0.4, 0.12], [0.05, 0.05], [0.92, 0.02], [0.1, 0.85], [0.5, 0.5]] as const;

const DE_CIMA = {
  camiseta: { cima: 'camiseta', estampa: 'lisa' },
  estampada: { cima: 'camiseta', estampa: 'peito' },
  listrada: { cima: 'camiseta', estampa: 'listras' },
  regata: { cima: 'regata', estampa: 'lisa' },
  polo: { cima: 'polo', estampa: 'lisa' },
  camisa: { cima: 'social', estampa: 'lisa' },
  xadrez: { cima: 'social', estampa: 'xadrez' },
  comprida: { cima: 'manga-longa', estampa: 'lisa' },
  moletom: { cima: 'moletom', estampa: 'lisa' },
} as const satisfies Record<string, Partial<Aparencia>>;
export type DeCima = keyof typeof DE_CIMA;

const DE_BAIXO = {
  jeans: { baixo: 'calca', estampaBaixo: 'jeans' },
  calca: { baixo: 'calca', estampaBaixo: 'lisa' },
  bermuda: { baixo: 'bermuda', estampaBaixo: 'lisa' },
  short: { baixo: 'short', estampaBaixo: 'lisa' },
  saia: { baixo: 'saia', estampaBaixo: 'lisa' },
} as const satisfies Record<string, Partial<Aparencia>>;
export type DeBaixo = keyof typeof DE_BAIXO;

/** O personagem como quem joga o fez: o corpo, que é o mesmo sempre, e a roupa de fora do trabalho. */
export interface Eu {
  silhueta: Silhueta;
  porte: Porte;
  /** Qual dos rostos, a partir de 0. */
  rosto: number;
  pele: string;
  cabelo: EstiloCabelo;
  corCabelo: string;
  barba: Barba;
  oculos: Aparencia['oculos'];
  cima: DeCima;
  corCima: string;
  baixo: DeBaixo;
  corBaixo: string;
  calcado: Calcado;
  corCalcado: string;
  /** A cor do boné, ou nulo se anda sem. */
  bone: string | null;
}

/** O que os outros veem: ele de folga ou com o uniforme do trabalho. */
export interface Veste {
  eu: Eu;
  uniforme: boolean;
}

type Opcao<T> = { valor: T; nome: string };
const opcoes = <T extends string>(nomes: Record<T, string>): Opcao<T>[] => (Object.entries(nomes) as [T, string][]).map(([valor, nome]) => ({ valor, nome }));

/** Tudo que se escolhe por nome, na ordem em que aparece. */
export const OPCOES = {
  silhueta: opcoes<Silhueta>({ m: 'Masculino', f: 'Feminino' }),
  porte: opcoes<Porte>({ magro: 'Magro', comum: 'Comum', forte: 'Forte', cheio: 'Cheio' }),
  rosto: ROSTOS.map((_, i) => ({ valor: String(i), nome: `Rosto ${i + 1}` })),
  cabelo: opcoes<EstiloCabelo>({ curto: 'Curto', raspado: 'Raspado', careca: 'Careca', cacheado: 'Cacheado', black: 'Black', chanel: 'Chanel', longo: 'Longo', rabo: 'Rabo de cavalo', coque: 'Coque' }),
  barba: opcoes<Barba>({ nenhuma: 'Sem barba', rala: 'Rala', cheia: 'Cheia', bigode: 'Bigode' }),
  oculos: opcoes<Aparencia['oculos']>({ nenhum: 'Sem', grau: 'De grau', sol: 'De sol' }),
  cima: opcoes<DeCima>({ camiseta: 'Camiseta', estampada: 'Camiseta estampada', listrada: 'Camiseta listrada', regata: 'Regata', polo: 'Polo', camisa: 'Camisa', xadrez: 'Camisa xadrez', comprida: 'Manga comprida', moletom: 'Moletom' }),
  baixo: opcoes<DeBaixo>({ jeans: 'Calça jeans', calca: 'Calça', bermuda: 'Bermuda', short: 'Short', saia: 'Saia' }),
  calcado: opcoes<Calcado>({ tenis: 'Tênis', sapato: 'Sapato', bota: 'Bota', chinelo: 'Chinelo' }),
} as const;

/** Do mais claro ao mais escuro, com o de sempre no meio. */
export const TONS_DE_PELE: readonly string[] = [...PELES.slice(0, 4), UNIFORMES.manobrista.pele, ...PELES.slice(4)];
export const CORES_DE_CABELO: readonly { cor: string; nome: string }[] = [
  { cor: '#1f1511', nome: 'Preto' }, { cor: '#3b2416', nome: 'Castanho-escuro' }, { cor: '#54351f', nome: 'Castanho' }, { cor: '#684a30', nome: 'Castanho-claro' },
  { cor: '#9a7f58', nome: 'Loiro' }, { cor: '#8a3b1e', nome: 'Ruivo' }, { cor: '#8d8a86', nome: 'Grisalho' }, { cor: '#dcd9d2', nome: 'Branco' },
];
export const CORES_DE_ROUPA: readonly { cor: string; nome: string }[] = [
  { cor: '#f1eee6', nome: 'Branco' }, { cor: '#b4b6b8', nome: 'Cinza-claro' }, { cor: '#6b6f74', nome: 'Cinza' }, { cor: '#26272a', nome: 'Preto' },
  { cor: '#1f2b44', nome: 'Marinho' }, { cor: '#36465e', nome: 'Azul-jeans' }, { cor: '#3a68a6', nome: 'Azul' }, { cor: '#8fb4d8', nome: 'Azul-claro' },
  { cor: '#3f7f5b', nome: 'Verde' }, { cor: '#66705f', nome: 'Verde-musgo' }, { cor: '#d9a63a', nome: 'Mostarda' }, { cor: '#c4693a', nome: 'Laranja' },
  { cor: '#b8413a', nome: 'Vermelho' }, { cor: '#5e2f36', nome: 'Vinho' }, { cor: '#b96a86', nome: 'Rosa' }, { cor: '#74548f', nome: 'Roxo' }, { cor: '#c4b294', nome: 'Bege' },
];

/** Por onde começa quem nunca escolheu: o mesmo homem, com a roupa de um dia de folga. */
export const PADRAO: Readonly<Eu> = {
  silhueta: 'm', porte: 'comum', rosto: 0, pele: UNIFORMES.manobrista.pele, cabelo: 'curto', corCabelo: '#1f1511', barba: 'nenhuma', oculos: 'nenhum',
  cima: 'camiseta', corCima: '#66705f', baixo: 'jeans', corBaixo: '#36465e', calcado: 'tenis', corCalcado: '#f1eee6', bone: null,
};

const cor = (v: unknown): boolean => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const uma = (lista: readonly { valor: string }[]) => (v: unknown): boolean => lista.some((o) => o.valor === v);
/** O que cada campo aceita. Serve à partida guardada e ao que chega de outro jogador. */
const CONFERE: Record<keyof Eu, (v: unknown) => boolean> = {
  silhueta: uma(OPCOES.silhueta), porte: uma(OPCOES.porte), rosto: (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < ROSTOS.length,
  pele: (v) => TONS_DE_PELE.includes(v as string), cabelo: uma(OPCOES.cabelo), corCabelo: cor, barba: uma(OPCOES.barba), oculos: uma(OPCOES.oculos),
  cima: uma(OPCOES.cima), corCima: cor, baixo: uma(OPCOES.baixo), corBaixo: cor, calcado: uma(OPCOES.calcado), corCalcado: cor, bone: (v) => v === null || cor(v),
};
const CAMPOS = Object.keys(CONFERE) as (keyof Eu)[];

const campos = (v: unknown): Partial<Record<keyof Eu, unknown>> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : null);
const juntar = (de: (c: keyof Eu) => unknown): Eu => Object.fromEntries(CAMPOS.map((c) => [c, de(c)])) as unknown as Eu;

/** O que estava guardado, com o de sempre no lugar do que não vale mais. Nulo se nunca se escolheu nada. */
export function limparEu(bruto: unknown): Eu | null {
  const b = campos(bruto);
  return b && juntar((c) => (CONFERE[c](b[c]) ? b[c] : PADRAO[c]));
}

/** O que chegou de outro jogador: só inteiro e possível, e nada além do que se conhece. */
export function lerVeste(bruto: unknown): Veste | null {
  const v = bruto as Record<string, unknown> | null;
  const b = campos(campos(v) && v!.eu);
  return b && typeof v!.uniforme === 'boolean' && CAMPOS.every((c) => CONFERE[c](b[c])) ? { eu: juntar((c) => b[c]), uniforme: v!.uniforme } : null;
}

export const lerEu = (): Eu | null => limparEu(ler(CHAVE));
export const salvarEu = (eu: Eu | null): void => gravar(CHAVE, eu);

/** Cabelo que cai nos ombros atravessa o capuz. */
export const comCapuz = (cabelo: EstiloCabelo): boolean => cabelo !== 'longo' && cabelo !== 'rabo' && cabelo !== 'chanel';

/** Ele vestido: com o uniforme de manobrista ou com a roupa que escolheu. */
export function aparenciaDe(eu: Eu, uniforme: boolean): Aparencia {
  const [peso, musculo] = PORTES[eu.porte];
  const m = eu.silhueta === 'm';
  const corpo = {
    altura: m ? 1.74 : 1.65, silhueta: eu.silhueta, peso, musculo, tracos: ROSTOS[eu.rosto]!, pele: eu.pele, cabelo: eu.cabelo, corCabelo: eu.corCabelo,
    barba: m ? eu.barba : 'nenhuma', oculos: eu.oculos,
  } satisfies Partial<Aparencia>;
  if (uniforme) return { ...UNIFORMES.manobrista, ...corpo };
  const cima = eu.cima === 'moletom' && !comCapuz(eu.cabelo) ? 'comprida' : eu.cima;
  return aparencia({
    ...corpo, ...DE_CIMA[cima], corCima: eu.corCima, corDetalhe: detalhe(eu.corCima, '#e6e2d8'), desenho: 1, ...DE_BAIXO[eu.baixo], corBaixo: eu.corBaixo,
    calcado: eu.calcado, corCalcado: eu.corCalcado, chapeu: eu.bone ? 'bone' : 'nenhum', corChapeu: eu.bone ?? '#26272a',
  });
}
