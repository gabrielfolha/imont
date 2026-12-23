import { acabamento } from '../cenario/camadas';
import { chance, entre } from '../cenario/construcao/paleta';
import type { Malha, P3 } from '../cenario/malha';
import { type Sorte, raioDaCopa } from '../cenario/plantas/arvores';

/*
 * A raiz que levanta a calçada: ao longo da rua, dos dois lados da cova, o pano de cimento quebra em pedaços que
 * sobem para o tronco, com a terra à mostra na quebra e a raiz saindo entre eles. Só de perto, e só é desenho: são
 * poucos centímetros, menos do que a roda sente.
 */

const PLACA = acabamento('cimentadoVelho', '#e6e2da', { baixo: 'terra', falha: 0.22, sujeira: 0.5 });
const QUEBRA = acabamento('terra', '#b79c88');
const RAIZ = acabamento('casca', '#b3a798');

/** `chao` é a altura do piso na base da árvore: x para as casas, z ao longo da rua. */
export function levantarCalcada(m: Malha, arvore: { especie: Parameters<typeof raioDaCopa>[0]; porte: number; terra: number }, chao: (x: number, z: number) => number, r: Sorte): void {
  if (arvore.especie === 'jeriva' || arvore.especie === 'bananeira' || arvore.porte < 0.85) return;
  m.com({ classe: 'miudo' }, () => m.calado(() => {
    for (const s of [-1, 1]) {
      if (!chance(r, 0.6)) continue;
      const meia = Math.min(0.5, Math.max(0.28, arvore.terra / 2)) * entre(r, 0.8, 1);
      const [perto, longe] = [0.5, entre(r, 0.95, 1.35)];
      const alto = entre(r, 0.03, 0.075);
      // a quebra corta o pano torto; cada metade sobe o seu tanto
      const corte = entre(r, -0.12, 0.12);
      for (const l of [-1, 1]) {
        const sobe = alto * entre(r, 0.55, 1);
        const [xa, xb] = [corte + l * 0.012, l * meia];
        const fim = longe * entre(r, 0.88, 1);
        const no = (x: number, z: number, h: number): P3 => [x, chao(x, z) + h, z];
        const cantos: [number, number, number][] = [[xa, s * perto, sobe], [xb, s * (perto + 0.05), sobe * 0.7], [xb, s * fim, 0.004], [xa + entre(r, -0.04, 0.04), s * fim, 0.004]];
        const volta = s * l > 0 ? cantos.slice().reverse() : cantos;
        const topo = volta.map((c) => no(...c));
        m.face(topo, PLACA);
        // a espessura do pano, do lado da cova e do lado da quebra
        volta.forEach((c, k) => {
          const d = volta[(k + 1) % 4]!;
          if (c[2] + d[2] < 0.02) return;
          m.face([no(c[0], c[1], -0.01), no(d[0], d[1], -0.01), topo[(k + 1) % 4]!, topo[k]!], QUEBRA);
        });
      }
      let p: P3 = [corte * 0.4, chao(0, 0) + 0.05, s * 0.12];
      for (let k = 1; k <= 3; k++) {
        const [x, z] = [corte + entre(r, -0.05, 0.05), s * (0.12 + ((longe - 0.12) * k) / 3)];
        const q: P3 = [x, chao(x, z) + [0.045, 0.02, -0.03][k - 1]!, z];
        m.tubo(p, q, 0.06 - k * 0.011, RAIZ, 6, 0.049 - k * 0.011);
        p = q;
      }
    }
  }));
}
