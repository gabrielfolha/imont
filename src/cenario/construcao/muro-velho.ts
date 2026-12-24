import { type Acabamento, acabamento } from '../camadas';
import type { Malha } from '../malha';
import { cacho } from '../plantas/jardim';
import { sorteio } from '../ruido';
import type { Fechado, TrechoDeFecho } from './frentes';
import { CONCRETO, type Sorte, chance, entre, escolher } from './paleta';

/*
 * O que um muro cego de cidade ganha com os anos: pingadeira de concreto, barra de outra cor embaixo, cartaz rasgado,
 * pichação e a trepadeira que passa por cima. Faz parte do pedaço de muro em que está, e cai com ele.
 */

export interface Velhice {
  barra: Acabamento | null;
  picho: boolean;
  cartaz: boolean;
  semente: number;
}

/** A trepadeira pendurada no muro, de um ponto a outro da frente. */
export interface Pendurada {
  de: number;
  ate: number;
  semente: number;
}

type Corrida = Extract<TrechoDeFecho['feito'], { parte: 'corrida' }>;

/** Envelhece as corridas de um muro alto já planejado. Entre um portão e outro, o que se pichou ou colou fica num degrau só. */
export function envelhecer(f: Fechado, barra: Acabamento, r: Sorte): void {
  const deTijolo = f.tipo === 'tijolo';
  const [comBarra, picho, cartaz] = [!deTijolo && chance(r, 0.35), chance(r, deTijolo ? 0.3 : 0.5), chance(r, 0.25)];
  let fim = -1;
  for (const t of f.trechos) {
    if (t.feito.parte !== 'corrida') continue;
    const primeira = Math.abs(t.x0 - fim) > 0.01;
    fim = t.x1;
    t.feito.velhice = { barra: comBarra ? { ...barra, sujeira: 0.8, baixo: 'mofo', falha: 0.25 } : null, picho: picho && primeira, cartaz: cartaz && primeira, semente: Math.floor(r() * 1e9) };
  }
}

/** Quanto um galho passa da ponta de onde ela está presa: no terreno do vizinho não entra. */
export const GALHO = 0.9;

/** Uma trepadeira ou primavera por cima do trecho mais comprido, para o lado da rua. */
export function pendurar(f: Fechado, r: Sorte): void {
  const [t] = f.trechos.filter((q) => q.feito.parte === 'corrida').sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0));
  if (t?.feito.parte !== 'corrida' || t.x1 - t.x0 < 2 + 2 * GALHO) return;
  const c = Math.min(t.x1 - t.x0 - 2 * GALHO, entre(r, 2, 4));
  const de = entre(r, t.x0 + GALHO, t.x1 - GALHO - c);
  t.feito.verde = { de, ate: de + c, semente: Math.floor(r() * 1e9) };
}

export function desenharPendurada(m: Malha, { de, ate, semente }: Pendurada, topo: number): void {
  const r = sorteio(semente);
  cacho(m, de, ate, topo + 0.05, chance(r, 0.6) ? 'primavera' : 'trepadeira', 0.6, r);
}

/** No quadro da frente, com a face do muro em z = 0. */
export function desenharVelhice(m: Malha, { x0, x1 }: TrechoDeFecho, { topo, chao: [c0, c1] }: Corrida, v: Velhice, deTijolo: boolean): void {
  const r = sorteio(v.semente);
  m.caixa(x0 - 0.015, x1 + 0.015, topo + 0.05, topo + 0.11, -0.225, 0.055, PINGADEIRA, 'ftedcb');
  if (v.barra) m.face([[x0, c0 - 0.1, 0.004], [x1, c1 - 0.1, 0.004], [x1, c1 + 0.75, 0.004], [x0, c0 + 0.75, 0.004]], v.barra, { topo });
  const [e, d] = [x0 + 0.3, x1 - 0.3];
  const baixo = Math.max(c0, c1);
  if (d - e < 1.6 || topo - baixo < 1.2) return;
  if (v.picho) pichar(m, e, d, baixo + 0.35, topo - 0.15, deTijolo, r);
  if (v.cartaz) cartazes(m, e, d, baixo + 0.8, r);
}
const PINGADEIRA: Acabamento = { ...CONCRETO, sujeira: 0.9, baixo: 'mofo', falha: 0.45 };

/** Riscos de uma letra que não existe, num quadrado de lado 1: o pichador desenha a própria. */
const RISCOS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [0.12, 1], [0.9, 0.86], [0.55, 0.5]], [[0.1, 1], [0.05, 0], [0.95, 0.12], [0.8, 0.62], [0.1, 0.5]], [[0, 0.05], [0.45, 1], [0.6, 0.35], [1, 0.95]], [[0, 1], [0.5, 0], [1, 1], [0.5, 0.72]],
  [[0.95, 1], [0.1, 0.86], [0.2, 0.08], [0.95, 0], [0.9, 0.4]], [[0.5, -0.15], [0.45, 1.1]], [[0, 0], [0.05, 1], [0.95, 0.05], [1, 1.1]], [[0.95, 0.9], [0.05, 0.95], [0.85, 0.45], [0, 0]], [[0, 0.7], [1, 0.78], [0.3, -0.05]],
  [[0, 0], [0.12, 0.95], [0.5, 0.35], [0.88, 1], [1, 0]],
];
const TINTAS = ['#1c1c1f', '#1c1c1f', '#1c1c1f', '#26365c', '#74211f'] as const;

function pichar(m: Malha, x0: number, x1: number, y0: number, y1: number, noTijolo: boolean, r: Sorte): void {
  const tinta = acabamento('liso', noTijolo && chance(r, 0.6) ? '#dedbd0' : escolher(r, TINTAS), { aspereza: 0.8 });
  const alto = Math.min(entre(r, 0.55, 1.05), y1 - y0);
  const largo = alto * entre(r, 0.38, 0.55);
  const letras = Math.min(Math.floor((x1 - x0) / (largo * 1.28)), Math.floor(entre(r, 4, 9)));
  if (letras < 3) return;
  const comeco = entre(r, x0, x1 - letras * largo * 1.28);
  const pe = entre(r, y0, y1 - alto);
  const [grossura, tombo] = [entre(r, 0.028, 0.045), entre(r, -0.05, 0.22)];
  const riscar = (linha: readonly (readonly [number, number])[]): void => {
    for (let i = 0; i + 1 < linha.length; i++) {
      const [[ax, ay], [bx, by]] = [linha[i]!, linha[i + 1]!];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / l) * grossura * 0.5, ((bx - ax) / l) * grossura * 0.5];
      m.face([[ax - nx, ay - ny, 0.009], [bx - nx, by - ny, 0.009], [bx + nx, by + ny, 0.009], [ax + nx, ay + ny, 0.009]], tinta);
    }
  };
  for (let k = 0; k < letras; k++) {
    const [ex, ey] = [comeco + k * largo * 1.28, pe + entre(r, -0.04, 0.04)];
    riscar(escolher(r, RISCOS).map(([u, v]) => [ex + (u + v * tombo) * largo, Math.min(y1, ey + v * alto)] as const));
  }
  if (chance(r, 0.4)) riscar([[comeco - 0.1, pe - 0.1], [comeco + letras * largo * 1.2, pe - 0.02], [comeco + letras * largo * 0.95, pe - 0.16]]);
}

/** Restos de cartaz colado em fila, desbotados e com pedaço faltando. Sem texto: já não se lê nada. */
function cartazes(m: Malha, x0: number, x1: number, y: number, r: Sorte): void {
  const n = Math.min(Math.floor((x1 - x0) / 0.56), Math.floor(entre(r, 3, 7)));
  const comeco = entre(r, x0, x1 - n * 0.56);
  const cor = escolher(r, ['#d8d2c0', '#c9b27a', '#b9c3c4', '#c79a8a'] as const);
  for (let i = 0; i < n; i++) {
    if (chance(r, 0.2)) continue;
    const a = comeco + i * 0.56;
    m.placa(a, a + 0.5, y + entre(r, -0.03, 0.03), y + entre(r, 0.55, 0.72), 0.006, acabamento('liso', cor, { sujeira: 0.7, baixo: 'concreto', falha: entre(r, 0.25, 0.6) }));
  }
}
