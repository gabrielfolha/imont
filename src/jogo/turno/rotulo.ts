import { vagaDe } from '../../lugares/restaurante/vagas';

/** Um carro em palavras, para o quadro, o painel e a tecla de entrar dizerem todos a mesma coisa. */
export interface Rotulo {
  /** "Hatch 91 bege". */
  carro: string;
  /** "do Seu Osvaldo". */
  doDono: string;
  /** "vaga B 19". */
  lugar: string;
  /** A tinta. */
  cor: string;
  /** O que ele é para o pedido em curso: o carro que o cliente quer, ou quem está na frente dele. */
  papel: 'pedido' | 'prende' | null;
}

export const porExtenso = ({ carro, doDono, lugar }: Rotulo): string => `${carro} ${doDono}, ${lugar}`;

const HOMEM = /^(Seu|Tio|Dr\.|Juninho|Tião|Aniversário|Primeiro|Time) ?/;

/** "do Seu Osvaldo", "da Mesa 4", "do cozinheiro". */
export function doDono(dono: string): string {
  const [, artigo, resto] = /^([OA]) (.+)$/.exec(dono) ?? [];
  if (resto) return `${artigo === 'O' ? 'do' : 'da'} ${resto}`;
  if (dono.startsWith('Bodas')) return `das ${dono}`;
  return `${HOMEM.test(dono) ? 'do' : 'da'} ${dono}`;
}

/** "agora mesmo", "há 40 s", "há 12 min". */
export const haQuanto = (s: number): string => (s < 10 ? 'agora mesmo' : s < 60 ? `há ${Math.floor(s / 10) * 10} s` : `há ${Math.floor(s / 60)} min`);

/** Como está pintada no chão: "B 19". Vazio para quem não está em vaga. */
export const nomeDaVaga = (onde: string): string => (/^\d+$/.test(onde) ? vagaDe(onde).nome : '');

/** O que `ondeEsta` diz, em palavras. */
export const lugarEmPalavras = (onde: string): string => (/^\d+$/.test(onde) ? `vaga ${nomeDaVaga(onde)}` : onde === 'rua' ? 'na rua' : 'fora de vaga');
