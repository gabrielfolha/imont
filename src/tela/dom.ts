type Filho = Node | string | null | undefined | false;

/** Cria um elemento com atributos e filhos, sem usar HTML em texto. */
export function el<K extends keyof HTMLElementTagNameMap>(nome: K, atributos: Record<string, string> = {}, ...filhos: Filho[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(nome);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  for (const f of filhos) if (f) e.append(f);
  return e;
}

export function botao(texto: string, aoClicar: () => void, classe = 'botao'): HTMLButtonElement {
  const b = el('button', { type: 'button', class: classe }, texto);
  b.addEventListener('click', aoClicar);
  return b;
}

/** A bolinha com a cor de um carro. */
export const tinta = (cor: string): HTMLElement => el('i', { class: 'tinta', style: `--cor: ${cor}` });

export function svg(caixa: string, ...formas: [nome: string, atributos: Record<string, string>][]): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', caixa);
  s.setAttribute('aria-hidden', 'true');
  for (const [nome, at] of formas) {
    const f = document.createElementNS(ns, nome);
    for (const [k, v] of Object.entries(at)) f.setAttribute(k, v);
    s.append(f);
  }
  return s;
}
