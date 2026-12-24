import { type PinturaDePredio, pinturaEm } from '../cenario/construcao/bairro/cor-de-predio';

/*
 * Os prédios altos que se reconhecem em fotos de licença aberta (public/CREDITOS.txt), um por um: cor, jeito da fachada e, quando a
 * medida de cima ficou longe do que a foto mostra, os andares. A posição da câmera saiu de uns 30 cantos de rua e de prédio, e cada
 * prédio foi achado pelo contorno projetado na foto. Nada da foto entra no jogo: é só esta receita.
 * O preparo (ferramentas/cidade/preparar.mjs) lê os andares daqui; o resto se lê em tempo de jogo.
 */
interface Visto extends PinturaDePredio { x: number; z: number; andares?: number }
const v = (x: number, z: number, parede: string, detalhe: string, jeito: NonNullable<PinturaDePredio['jeito']>, mais: { andares?: number; topo?: string } = {}): Visto => ({ x, z, parede, detalhe, jeito, ...mais });

export const VISTOS: readonly Visto[] = [
  // em volta da Tupi, ao norte da praça
  v(-242, -402, '#e8dcc0', '#5f9fb5', 'sacadas'),
  v(-209, -461, '#cf9a45', '#8a4a34', 'lisa', { topo: '#cf9a45' }),
  v(-219, -483, '#eceae4', '#6b5f58', 'sacadas', { topo: '#6b5f58' }),
  v(-179, -506, '#f0efeb', '#dfe0de', 'vidro'),
  v(-106, -419, '#ddd3c4', '#7d6350', 'sacadas'),
  v(202, -440, '#e9e4d8', '#7a5a46', 'lisa'),
  v(6, -300, '#f1f0ec', '#4a4d54', 'lisa', { andares: 20, topo: '#4a4d54' }),
  v(139, -269, '#e6e3da', '#8a8f93', 'vidro', { andares: 18 }),
  v(97, -184, '#b9ae98', '#cfc6b2', 'listras', { andares: 12, topo: '#4f8078' }),
  v(153, -80, '#f0eee8', '#4d5054', 'corrida', { andares: 11 }),
  v(396, -311, '#c4c7c8', '#6d7276', 'lisa'),
  v(286, -295, '#f1f0ec', '#c9ccca', 'lisa', { andares: 12 }),
  v(347, -363, '#e6dac4', '#7b5348', 'sacadas', { andares: 10 }),
  v(545, -341, '#4a3238', '#eceae4', 'listras'),
  v(690, -72, '#f0eee8', '#b9bdbd', 'sacadas', { andares: 10 }),
  v(456, -143, '#f1efe9', '#8f979b', 'listras'),
  // a oeste
  v(-158, -250, '#f0eee8', '#d9d6cd', 'lisa'),
  v(-201, -219, '#e3d8c4', '#b9aa9a', 'sacadas', { andares: 9 }),
  v(-187, -135, '#e8dcc0', '#8a5a3a', 'sacadas', { andares: 10, topo: '#b98a4a' }),
  v(-226, -105, '#efe9da', '#6d3a36', 'sacadas', { topo: '#6d3a36' }),
  v(-279, -280, '#d9a950', '#a5543f', 'lisa'),
  v(-150, 54, '#a9b4bb', '#e6e4de', 'lisa', { andares: 13 }),
  v(-105, -47, '#eceae4', '#8fa0aa', 'sacadas'),
  v(-65, 21, '#a9b4bb', '#eceae4', 'sacadas', { andares: 11 }),
  // a praça e o que se vê dela
  v(61, -53, '#b9aa9a', '#d9cfc0', 'lisa', { andares: 7 }),
  v(-12, 39, '#ece8dc', '#c9c0ae', 'lisa', { topo: '#4f8078' }),
  v(10, 62, '#ddcfb8', '#7d5a46', 'sacadas', { andares: 15 }),
  v(330, 4, '#cdb8aa', '#eae2d6', 'lisa'),
  v(336, 52, '#cbc2b2', '#3f6673', 'listras'),
  // ao sul e a leste
  v(194, 242, '#eeede9', '#2e3134', 'listras'),
  v(318, 248, '#d8cdb8', '#a89a86', 'sacadas', { andares: 10 }),
  v(229, 201, '#f0eee8', '#6d3a3e', 'lisa', { topo: '#6d3a3e' }),
  v(205, 284, '#55595e', '#8f3f34', 'sacadas'),
  v(164, 301, '#eef0ec', '#a5c4ba', 'sacadas'),
  v(257, 337, '#d6d7d5', '#878d92', 'lisa'),
  v(102, 358, '#ddd0b8', '#8a3a3a', 'sacadas'),
  v(15, 254, '#f0efea', '#2f5a48', 'sacadas'),
  v(34, 501, '#ddd0b8', '#6d3a3e', 'sacadas', { topo: '#6d3a3e' }),
  v(231, 494, '#f0eee8', '#c9c6be', 'sacadas', { topo: '#a5372c' }),
  v(445, 568, '#eceae4', '#3f6673', 'sacadas', { topo: '#b5603f' }),
  v(385, 609, '#f1f0ec', '#c4c7c8', 'corrida', { andares: 9 }),
  v(680, 336, '#f1f0ec', '#c9c6be', 'sacadas', { topo: '#a5372c' }),
  v(607, 40, '#ece9e1', '#b9aa9a', 'lisa'),
];

/** O prédio alto com o centro da caixa em (x, z), se for um destes. O contorno do horizonte vem arredondado: vale o mais perto, até 7 m. */
export function vistoEm(x: number, z: number): Visto | undefined {
  let [melhor, perto]: [Visto | undefined, number] = [undefined, 7];
  for (const k of VISTOS) {
    const d = Math.hypot(k.x - x, k.z - z);
    if (d < perto) [melhor, perto] = [k, d];
  }
  return melhor;
}

/** O meio da caixa de um contorno na direção da frente dele: o mesmo ponto que ferramentas/cidade/horizonte.mjs grava. */
export function meioDaCaixa(contorno: readonly (readonly [number, number])[], frente: number): [number, number] {
  const [a, b] = [contorno[frente]!, contorno[(frente + 1) % contorno.length]!];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const [us, vs] = [contorno.map(([x, z]) => x * ux + z * uz), contorno.map(([x, z]) => z * ux - x * uz)];
  const [u, w] = [(Math.min(...us) + Math.max(...us)) / 2, (Math.min(...vs) + Math.max(...vs)) / 2];
  return [u * ux - w * uz, u * uz + w * ux];
}

/** Com tantos andares o prédio tem as cores de prédio alto, e não as de loja de centro. */
export const ALTO = 4;

/** As cores e o jeito de um prédio alto: os da foto, ou os do lugar dele no mapa. */
export function pinturaDe(p: { contorno: readonly (readonly [number, number])[]; frente: number }): PinturaDePredio {
  const [x, z] = meioDaCaixa(p.contorno, p.frente);
  return vistoEm(x, z) ?? pinturaEm(x, z);
}
