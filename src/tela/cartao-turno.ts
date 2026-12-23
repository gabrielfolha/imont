import { resumo } from '../jogo/turno/resumo';
import type { Fechamento } from '../jogo/turno/turno';
import { botao, el } from './dom';
import { reais } from './painel-turno';

/** Fim do turno: o que entrou no bolso, o que ficou de história e quanto cada um deixou. */
export function cartaoTurno(f: Fechamento, nome: string, deNovo: () => void, proxima: (() => void) | null): HTMLElement {
  const { manchete, linhas } = resumo(f);
  const contas = f.servicos.flatMap(({ dono, conta }) => [
    el('dt', {}, dono), el('dd', {}, reais(conta.valor)),
    ...conta.linhas.slice(1).flatMap(([texto, v]) => [el('dt', { class: 'desconto' }, texto), el('dd', { class: 'desconto' }, `${v < 0 ? '-' : '+'} ${reais(Math.abs(v))}`)]),
  ]);
  return el('div', { class: 'cobertura' }, el('section', { class: 'cartao' },
    el('h2', {}, `${nome}: fim do turno`),
    el('div', { class: 'placar' }, el('div', { class: 'nota' }, el('b', {}, reais(f.ganho)), ' no bolso')),
    el('p', { class: 'dica' }, manchete),
    ...linhas.map((l) => el('p', {}, l)),
    el('dl', { class: 'medidas' }, ...contas),
    el('div', { class: 'fila' }, botao('Tentar de novo', deNovo, 'botao leve'), proxima && botao('Próximo turno', proxima)),
  ));
}
