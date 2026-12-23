import { type Aparencia, aparencia } from '../../pessoas/aparencia';
import { CORES } from './escala';

const SENHORA = { silhueta: 'f', idade: 'idoso', altura: 1.58, calcado: 'sapato', corCalcado: '#3a261a', estampaBaixo: 'lisa' } satisfies Partial<Aparencia>;
const MOCA = { silhueta: 'f', altura: 1.66, calcado: 'sapato', corCalcado: '#17181a', estampaBaixo: 'lisa' } satisfies Partial<Aparencia>;
const SENHOR = { idade: 'idoso', altura: 1.68, calcado: 'sapato', corCalcado: '#3a261a', corBaixo: '#4a4a4d', estampaBaixo: 'lisa' } satisfies Partial<Aparencia>;
const vestido = (cor: string, detalhe: string): Partial<Aparencia> => ({ cima: 'regata', baixo: 'vestido', corCima: cor, corBaixo: cor, corDetalhe: detalhe });

/** A cara de cada cliente da escala. A roupa puxa a cor do carro: quem olha para os dois sabe de quem é. */
export const CARAS: Readonly<Record<string, Aparencia>> = {
  marlene: aparencia({ ...SENHORA, ...vestido('#a8322b', '#f4e3c8'), estampa: 'flores', pele: '#cd9168', cabelo: 'coque', corCabelo: '#dcd9d2', oculos: 'grau', bolsa: '#7c4a3a' }),
  nonato: aparencia({ ...SENHOR, cima: 'social', estampa: 'xadrez', corCima: CORES.verde.cor, corDetalhe: '#e9d9a8', pele: '#a0663f', corCabelo: '#b9b6b0', barba: 'bigode', chapeu: 'palha', corChapeu: '#d9bd7c' }),
  celia: aparencia({ ...MOCA, cima: 'social', corCima: '#2c5a8a', corBaixo: '#223048', pele: '#845030', cabelo: 'chanel', corCabelo: '#17110e', oculos: 'grau', bolsa: '#1d1e21' }),
  osvaldo: aparencia({ ...SENHOR, peso: 0.55, cima: 'polo', corCima: '#c6a974', corDetalhe: '#5a3a26', pele: '#eebf9b', cabelo: 'careca', corCabelo: '#dcd9d2', oculos: 'grau' }),
  rita: aparencia({ ...MOCA, ...vestido('#6d2438', '#d9a441'), pele: '#a0663f', cabelo: 'cacheado', corCabelo: '#2b1b13', bolsa: '#1d1e21' }),
  juninho: aparencia({ altura: 1.8, peso: -0.3, idade: 'jovem', corCima: '#d6a92f', corDetalhe: '#23262a', estampa: 'faixa', pele: '#643b25', cabelo: 'black', barba: 'rala', corCalcado: '#f4f1e8' }),
  lurdes: aparencia({ ...SENHORA, altura: 1.55, cima: 'manga-longa', corCima: '#ece8dd', corDetalhe: '#8aa4c4', baixo: 'saia', corBaixo: '#8aa4c4', pele: '#f6d2b4', cabelo: 'chanel', corCabelo: '#dcd9d2', bolsa: '#a3352c' }),
  ademir: aparencia({ altura: 1.72, peso: 0.85, cima: 'social', estampa: 'listras', corCima: '#7d8387', corDetalhe: '#f4f1e8', corBaixo: '#28292c', estampaBaixo: 'lisa', calcado: 'sapato', corCalcado: '#17181a', pele: '#dfa87f', barba: 'bigode' }),
  fatima: aparencia({ ...MOCA, idade: 'adulto', altura: 1.62, cima: 'camiseta', corCima: '#b9bdc0', corDetalhe: '#2f4569', estampa: 'listras', corBaixo: '#2f4569', estampaBaixo: 'jeans', pele: '#b97d53', cabelo: 'rabo', corCabelo: '#3b2416', oculos: 'grau', mochila: '#7c4a3a' }),
  tiao: aparencia({ altura: 1.76, peso: 0.35, cima: 'camiseta', corCima: '#26292e', corDetalhe: '#d8453a', corBaixo: '#3b4351', estampaBaixo: 'jeans', calcado: 'bota', corCalcado: '#17181a', pele: '#845030', barba: 'cheia', chapeu: 'bone', corChapeu: '#d8453a' }),
};
