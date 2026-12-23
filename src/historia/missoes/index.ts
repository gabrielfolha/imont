import type { Missao } from '../tipos';
import { CARRO } from './carro';
import { CORRIDAS } from './corridas';
import { FAMILIA } from './familia';
import { SERVICO } from './servico';

const ORDEM = [
  'domingo-de-maionese', 'ovos-na-sacola', 'no-cheiro', 'marmita-que-sobrou', 'primeira-corrida', 'puxando-pra-direita', 'meio-dia-no-centro', 'dona-de-reza', 'fofoca-no-caminho', 'feijao-da-vo', 'brilho-de-noivo', 'bolo-da-marli',
  'farinha-no-morro', 'plantao-dobrado', 'chave-no-bolso', 'duas-do-bingo', 'quebra-cabeca',
];

/** As missões escritas à mão, mais ou menos na ordem em que aparecem. As outras saem do gerador. */
export const MISSOES: readonly Missao[] = [...FAMILIA, ...CARRO, ...CORRIDAS, ...SERVICO].sort((a, b) => ORDEM.indexOf(a.id) - ORDEM.indexOf(b.id));
