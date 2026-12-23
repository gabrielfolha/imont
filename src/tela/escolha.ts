import { botao, el } from './dom';

export interface Item<T extends string> {
  valor: T;
  nome: string;
  nota: string;
}

/** Grupo de botões em que um fica marcado, com a nota do marcado embaixo. */
export function escolha<T extends string>(titulo: string, itens: readonly Item<T>[], atual: () => T, mudar: (v: T) => void): { raiz: HTMLElement; marcar(): void } {
  const nota = el('small');
  const botoes = itens.map((i) => botao(i.nome, () => { mudar(i.valor); marcar(); }, ''));
  const marcar = () => itens.forEach((i, k) => {
    const este = i.valor === atual();
    botoes[k]!.setAttribute('aria-pressed', String(este));
    if (este) nota.textContent = i.nota;
  });
  marcar();
  return { raiz: el('fieldset', { class: 'escolha' }, el('legend', {}, titulo), el('div', { class: 'fila' }, ...botoes), nota), marcar };
}

/** Uma opção por vez, com setas para os lados: serve a listas compridas em que o resultado se vê na hora. */
export function passador<T extends string>(titulo: string, itens: () => readonly Omit<Item<T>, 'nota'>[], atual: () => T, mudar: (v: T) => void): { raiz: HTMLElement; marcar(): void } {
  const nome = el('b');
  const conta = el('small');
  const andar = (n: number) => () => {
    const l = itens();
    const i = l.findIndex((x) => x.valor === atual());
    mudar(l[(i + n + l.length) % l.length]!.valor);
    marcar();
  };
  const marcar = () => {
    const l = itens();
    const i = l.findIndex((x) => x.valor === atual());
    nome.textContent = l[i]?.nome ?? '';
    conta.textContent = i < 0 ? '' : `${i + 1} de ${l.length}`;
  };
  const antes = botao('\u2039', andar(-1), '');
  const depois = botao('\u203a', andar(1), '');
  antes.setAttribute('aria-label', `${titulo}: anterior`);
  depois.setAttribute('aria-label', `${titulo}: próxima`);
  return { raiz: el('fieldset', { class: 'escolha passador' }, el('legend', {}, titulo), el('div', { class: 'fila' }, antes, el('span', { role: 'status' }, nome, conta), depois)), marcar };
}
