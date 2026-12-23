import { acabamento } from '../camadas';
import { type Especie, plantar } from '../plantas/arvores';
import type { Folha } from '../plantas/folhagem';
import { cacho, capim, cercaViva, moita } from '../plantas/jardim';
import { sorteio } from '../ruido';
import type { Canteiro } from './corpo';
import type { TipoFrente } from './frentes';
import { vaso } from './miudezas';
import { GALHO } from './muro-velho';
import { NOVA, chance, entre, escolher } from './paleta';

/** Onde a casa começa, no mais perto da rua: o jardim fica antes disso. */
const ATE = -2.35;

/**
 * O verde do terreno: canteiro e cerca-viva na frente, trepadeira por cima do muro, árvore no quintal.
 * O sorteio é próprio: mexer nas plantas não muda a casa.
 */
export function plantarTerreno(c: Canteiro, uso: string, frente: TipoFrente, topoMuro: number | null, fundo: number, semente: number): void {
  const { m, largura: L, quintal: y } = c;
  const r = sorteio(semente * 31 + 5);
  const caminhos = [c.carro, c.gente].filter((v) => v !== undefined);
  const livre = (a: number, b: number) => a > 0.2 && b < L - 0.2 && !caminhos.some((v) => b > v[0] - 0.25 && a < v[1] + 0.25);
  const trechos: [number, number][] = [];
  let x = 0.25;
  for (const v of [...caminhos].sort((a, b) => a[0] - b[0])) {
    if (v[0] - 0.35 - x > 0.7) trechos.push([x, v[0] - 0.35]);
    x = v[1] + 0.35;
  }
  if (L - 0.25 - x > 0.7) trechos.push([x, L - 0.25]);

  if (uso === 'muro' || uso === 'obra') {
    // terreno largado: capim alto, mamona e bananeira
    for (let i = 0; i < 26; i++) capim(m, entre(r, 0.4, L - 0.4), y, entre(r, -8, -0.5), entre(r, 0.35, 0.8), r);
    if (uso === 'muro') for (let i = 0; i < 4; i++) moita(m, entre(r, 1, L - 1), y, entre(r, -7, -2), entre(r, 0.7, 1.2), entre(r, 0.9, 1.6), 'larga', r);
  } else {
    const cuidado = c.idade < 0.35;
    for (const [a, b] of trechos) {
      if (frente !== 'muroAlto' && chance(r, cuidado ? 0.4 : 0.15)) {
        cercaViva(m, a, b, y, -0.32, entre(r, 0.7, 1.15), 0.5, r);
        continue;
      }
      // canteiro de terra com flor e folhagem encostado no muro
      const n = Math.floor((b - a) / entre(r, 0.55, 0.9));
      if (chance(r, cuidado ? 0.85 : 0.5)) {
        m.com({ classe: 'chao' }, () => m.piso(a, b, y + 0.02, -0.95, -0.2, acabamento('terra', '#d8c0b0')));
        const mistura: readonly Folha[] = escolher(r, [['canteiro', 'canteiro', 'samambaia'], ['canteiro', 'miuda'], ['samambaia', 'larga'], ['canteiro']]);
        for (let i = 0; i < n; i++) {
          const h = entre(r, 0.35, 0.75);
          moita(m, a + ((b - a) * (i + 0.5)) / n, y, entre(r, -0.7, -0.45), h * 0.75, h, escolher(r, mistura), r, 6);
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const xv = entre(r, 0.6, L - 0.6);
      if (livre(xv - 0.6, xv + 0.6) && chance(r, 0.5)) moita(m, xv, y, entre(r, ATE + 0.3, -1.3), entre(r, 0.4, 0.65), entre(r, 0.6, 1.2), escolher(r, ['larga', 'miuda', 'trepadeira']), r);
    }
    if (chance(r, 0.4)) {
      const xv = c.gente ? c.gente[1] + 0.4 : L / 2;
      if (xv < L - 0.4) {
        const k = entre(r, 0.8, 1.15);
        vaso(m, xv, y, -1.0, k);
        moita(m, xv, y + 0.36 * k, -1.0, 0.36 * k, 0.55 * k, escolher(r, ['samambaia', 'canteiro', 'larga']), r, 6);
      }
    }
    if (c.idade > NOVA) for (let i = 0; i < 5; i++) capim(m, entre(r, 0.3, L - 0.3), y, entre(r, ATE, -0.3), entre(r, 0.12, 0.28), r);
  }

  // por cima do muro, para a rua: sempre acima da cabeça de quem passa
  if (topoMuro !== null && topoMuro - c.chao(L / 2) > 1.7 && chance(r, uso === 'muro' ? 0.8 : 0.45)) {
    const t = trechos.map(([a, b]) => [Math.max(a, GALHO), Math.min(b, L - GALHO)] as const).find(([a, b]) => b - a > 1.6);
    if (t) {
      const l = Math.min(t[1] - t[0], entre(r, 2, 4));
      const a = t[0] + (t[1] - t[0] - l) * r();
      // ela está no muro: cai com o pedaço dele que cair
      m.peca('muro', a + l / 2, 0, () => cacho(m, a, a + l, topoMuro + 0.05, chance(r, 0.6) ? 'primavera' : 'trepadeira', 0.6, r), l / 2);
    }
  }
  // quintal de trás, que aparece por cima do telhado e entre as casas
  if (chance(r, 0.62)) {
    const especie = escolher<Especie>(r, ['sibipiruna', 'ligustro', 'jeriva', 'bananeira', 'bananeira', 'araucaria', 'sibipiruna']);
    plantar(m, especie, entre(r, 1.6, L - 1.6), y, -fundo + entre(r, 1.1, 1.8), especie === 'araucaria' ? entre(r, 0.75, 1) : entre(r, 0.95, 1.25), r);
  }
}
