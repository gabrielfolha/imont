import { RAMOS, type TipoComercio } from './nomes';

export type Marca = readonly [fundo: string, letra: string, detalhe: string];

/*
 * Nome de verdade sai em letra comum e nunca na cor da marca. Como a cor é sorteada, ela podia cair justamente na de lá: banco, posto,
 * lotérica e operadora ficam sempre em grafite, sem desenho nenhum ao lado do nome, e o ramo em que há muita rede só tira de cores neutras.
 * Hospital e escola com nome seguem a mesma regra na placa; a pintura da parede continua sendo a da obra.
 */
const GRAFITE: Marca = ['#2f3337', '#ece9e0', '#b9b6ad'];
export const NEUTRAS: readonly Marca[] = [GRAFITE, ['#e6e3da', '#33373b', '#8a8780'], ['#57534c', '#f1ede2', '#c9c5b9'], ['#cfc6b4', '#3b352e', '#6f675a'], ['#453c34', '#efe6d4', '#b5aa96']];
const SO_GRAFITE: ReadonlySet<TipoComercio> = new Set(['banco', 'posto', 'loterica', 'celulares', 'hospital']);
const DE_REDE: ReadonlySet<TipoComercio> = new Set(['farmacia', 'mercado', 'moveis', 'concessionaria', 'loja', 'otica', 'clinica', 'escritorio', 'escritorios', 'academia', 'papelaria', 'hotel', 'escola']);

/** É o nome do lugar, e não um inventado (que chega aqui sem nome) nem a palavra do ramo. */
export const deVerdade = (tipo: TipoComercio, nome: string | undefined): boolean => !!nome && nome !== RAMOS[tipo];
/** Ao lado deste nome não vai desenho. */
export const semDesenho = (tipo: TipoComercio, nome: string | undefined): boolean => SO_GRAFITE.has(tipo) && deVerdade(tipo, nome);

/** As cores do letreiro: a sorteada ou, para o nome de verdade que pode ser de rede, uma neutra. `sorte` vai de 0 a 1. */
export function marcaDe(tipo: TipoComercio, nome: string | undefined, sorteada: Marca, sorte: number): Marca {
  if (!deVerdade(tipo, nome)) return sorteada;
  return SO_GRAFITE.has(tipo) ? GRAFITE : DE_REDE.has(tipo) ? NEUTRAS[Math.floor(sorte * NEUTRAS.length)]! : sorteada;
}
