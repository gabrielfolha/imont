import { type Acabamento, acabamento } from '../camadas';
import type { Malha } from '../malha';
import { vidro } from './aberturas';
import { CONCRETO, type Sorte, chance, escolher } from './paleta';

/*
 * Porta de aço rente à parede e o andar de baixo do prédio de esquina, que aparece onde a outra rua desce. Tudo encostado
 * na parede: é por ela que a física passa.
 */

/** Do vidro e da porta de aço até a parede. */
export const RENTE = 0.025;
/** Com a rua mais baixa que isto o prédio mostra o subsolo. */
export const SUBSOLO = 2.4;
const TRILHO = acabamento('liso', '#6f7372', { aspereza: 0.6, sujeira: 0.4 });
const ACOS = ['#a3a6a5', '#8d9390', '#b9b6ab', '#7f8f98'] as const;
const BARRADOS = ['#7d2f28', '#2f4a5f', '#4d5a4a', '#5f5a52', '#8a7a58'] as const;

export const acoDePorta = (r: Sorte): Acabamento => acabamento('enrolar', escolher(r, ACOS), { sujeira: 0.6 });

export function portaRente(m: Malha, x0: number, x1: number, y0: number, y1: number, a: Acabamento): void {
  m.placa(x0, x1, y0, y1, RENTE, a, { topo: y1 });
  m.com({ classe: 'miudo' }, () => {
    for (const x of [x0 - 0.05, x1]) m.caixa(x, x + 0.05, y0, y1, 0, 0.045, TRILHO, 'fed');
    m.caixa(x0 - 0.05, x1 + 0.05, y1, y1 + 0.05, 0, 0.045, TRILHO, 'fcb');
  });
}

/** Num lado de `l` metros com o térreo em `piso`: garagem ou depósito na altura da rua, basculante, barrado pintado e a laje riscada. `chao` é medido ao longo do lado. */
export function subsolo(m: Malha, l: number, piso: number, chao: (x: number) => number, r: Sorte): void {
  const n = Math.max(1, Math.round(l / 3.8));
  const enrolar = acoDePorta(r);
  const barrado = chance(r, 0.6) ? acabamento('reboco', escolher(r, BARRADOS), { sujeira: 0.6, falha: 0.2, baixo: 'mofo' }) : undefined;
  let desce = false;
  let temPorta = false;
  for (let k = 0; k < n; k++) {
    const [a0, a1, sorte] = [(l * k) / n, (l * (k + 1)) / n, r()];
    const [x0, x1] = [a0 + 0.28, a1 - 0.28];
    const baixo = Math.max(chao(x0), chao(x1)) + 0.04;
    if (piso - baixo < SUBSOLO) continue;
    desce = true;
    if (barrado) m.face([[a0, chao(a0), 0.006], [a1, chao(a1), 0.006], [a1, chao(a1) + 1.1, 0.006], [a0, chao(a0) + 1.1, 0.006]], barrado);
    if (!temPorta || sorte < 0.4) portaRente(m, x0, x1, baixo, baixo + SUBSOLO - 0.15, enrolar);
    else if (sorte < 0.75) vidro(m, x0 + 0.4, x1 - 0.4, baixo + 1.55, baixo + SUBSOLO - 0.25, RENTE, () => 0.5, 0.4);
    temPorta = true;
  }
  if (desce) m.placa(0, l, piso - 0.32, piso - 0.06, 0.008, CONCRETO, { topo: piso + 1 });
}
