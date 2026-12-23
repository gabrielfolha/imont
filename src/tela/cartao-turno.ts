import type { Fechamento } from '../jogo/turno/turno';
import { botao, el } from './dom';
import { estrelas } from './estrelas';
import { segundos } from './hud';
import { reais } from './painel-turno';

const RECADO = { 3: 'O dono já perguntou se você pode vir amanhã.', 2: 'Deu para o lanche. Com calma e sem raspar, dá para o jantar.', 1: 'O dono anotou o seu nome. Não disse em qual lista.' } as const;

/** Fim do turno: o que cada cliente deixou e o que saiu do bolso. */
export function cartaoTurno(f: Fechamento, nome: string, deNovo: () => void, proxima: (() => void) | null): HTMLElement {
  const linhas = f.servicos.flatMap(({ pedido, dono, conta }) => [
    el('dt', {}, `${pedido.tipo === 'guardar' ? 'Guardar' : 'Trazer'}: ${dono}`), el('dd', {}, reais(conta.valor)),
    ...conta.linhas.slice(1).flatMap(([texto, v]) => [el('dt', { class: 'desconto' }, texto), el('dd', { class: 'desconto' }, `- ${reais(-v)}`)]),
  ]);
  return el('div', { class: 'cobertura' }, el('section', { class: 'cartao' },
    el('h2', {}, `${nome}: fim do turno`),
    el('div', { class: 'placar' }, estrelas(f.estrelas), el('div', { class: 'nota' }, el('b', {}, reais(f.ganho)), ` de ${reais(f.possivel)}`)),
    el('dl', { class: 'medidas' }, ...linhas, el('dt', {}, 'Tempo'), el('dd', {}, segundos(f.tempo)), el('dt', {}, 'Raspões'), el('dd', {}, String(f.toques))),
    el('p', { class: 'dica' }, RECADO[f.estrelas]),
    el('div', { class: 'fila' }, botao('Tentar de novo', deNovo, 'botao leve'), proxima && botao('Próximo turno', proxima)),
  ));
}
