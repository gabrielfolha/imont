import { el, svg } from './dom';

const estrela = (cheia: boolean) => {
  const s = svg('0 0 24 24', ['path', { d: 'M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z' }]);
  if (cheia) s.classList.add('cheia');
  return s;
};

export const estrelas = (n: number): HTMLElement => el('span', { class: 'estrelas', role: 'img', 'aria-label': `${n} de 3 estrelas` }, ...[1, 2, 3].map((i) => estrela(i <= n)));
