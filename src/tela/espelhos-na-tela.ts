import { ESPELHOS_DENTRO, type Opcoes, salvarOpcoes } from '../jogo/ajustes';
import type { Quais } from './retrovisores';

/** Tecla G. De fora, mostra ou esconde os três; ao volante, só o direito, os dois de fora ou nenhum. Devolve o que avisar. */
export function trocarEspelhos(o: Opcoes, aoVolante: boolean): string {
  if (!aoVolante) o.espelhosNaTela = !o.espelhosNaTela;
  else o.espelhosDentro = ESPELHOS_DENTRO[(ESPELHOS_DENTRO.indexOf(o.espelhosDentro) + 1) % ESPELHOS_DENTRO.length]!;
  salvarOpcoes(o);
  return aoVolante ? { direito: 'Espelho direito', dois: 'Os dois espelhos de fora', nenhum: 'Sem espelho na tela' }[o.espelhosDentro] : '';
}

/** Os quadros de espelho que esta câmera mostra; nulo é nenhum. */
export function espelhosNaTela(o: Opcoes, aoVolante: boolean): Quais | null {
  if (!aoVolante) return o.espelhosNaTela ? 'tres' : null;
  return o.espelhosDentro === 'nenhum' ? null : o.espelhosDentro;
}
