import { Float32BufferAttribute } from 'three';
import type { P3 } from '../malha';
import { cortar } from '../../mapa/malha';
import { ANDAR, DEPOSITO, LOTE, RAMPA, SALAO } from '../../lugares/restaurante/medidas';
import { LAJES, alturaRampa } from '../../lugares/restaurante/pedaco';
import { type Acabamento, acabamento } from '../camadas';
import { NO_CHAO, tapete } from '../chao';
import type { Materiais } from '../materiais';
import type { Montador } from '../montador';
import { sorteio } from '../ruido';
import { claridade, claridadeDoForro, TETO } from './claridade';

type Faixa = readonly [x0: number, x1: number, z0: number, z1: number];

/** Concreto desempenado e alisado, cinza de cimento. O de cima pega chuva e fica mais áspero. */
const alisado = (tom: number, aspereza: number): Acabamento => acabamento('concreto', [0.8 * tom, 0.815 * tom, 0.86 * tom], { aspereza });
const FORRO = acabamento('concreto', '#b4b5b4');

/** Linhas de corte do piso: é por elas que o concreto trinca, e cada placa foi feita num dia. */
export const JUNTAS_X = [-14.65, -9.6, -4.8, 0, 4.95, 8.5, 12.05] as const;
export const JUNTAS_Z = [5.2, 10.3, 15.8, 20.6, 25.5] as const;
export const JUNTAS_ALTO = { x: [-11.7, -6.9, -2.1, 2.7, 7.5, 12.3], z: [15.4, 20.6] } as const;

/** O térreo inteiro onde se pisa, menos a rampa. */
const TERREO: readonly Faixa[] = [
  [SALAO.x1, LOTE.x1, 0, ANDAR.z0], [LOTE.x0, SALAO.x0, 0, ANDAR.z0], [SALAO.x0, SALAO.x1, SALAO.z1, ANDAR.z0],
  [LOTE.x0, DEPOSITO.x1, ANDAR.z0, DEPOSITO.z + 0.1], [DEPOSITO.x1, LOTE.x1, ANDAR.z0, RAMPA.z0 - 0.2], [RAMPA.x0, LOTE.x1, RAMPA.z0 - 0.2, LOTE.z1],
];

const partir = (a: number, b: number, juntas: readonly number[]): number[] => [a, ...juntas.filter((j) => j > a + 0.05 && j < b - 0.05), b];

function placas(b: Montador, faixas: readonly Faixa[], y: number, xs: readonly number[], zs: readonly number[], passo: number, aspereza: number, luz: (x: number, z: number) => number): void {
  const r = sorteio(171 + Math.round(y * 10));
  const { malha } = b;
  for (const [x0, x1, z0, z1] of faixas) {
    const [px, pz] = [partir(x0, x1, xs), partir(z0, z1, zs)];
    for (let i = 0; i + 1 < px.length; i++) for (let j = 0; j + 1 < pz.length; j++) {
      const a = alisado(0.95 + (r() - 0.5) * 0.1, aspereza);
      const [cx, cz] = [cortar(px[i]!, px[i + 1]!, passo), cortar(pz[j]!, pz[j + 1]!, passo)];
      for (let k = 0; k + 1 < cx.length; k++) for (let q = 0; q + 1 < cz.length; q++) {
        const cantos: P3[] = [[cx[k]!, y, cz[q + 1]!], [cx[k + 1]!, y, cz[q + 1]!], [cx[k + 1]!, y, cz[q]!], [cx[k]!, y, cz[q]!]];
        malha.face(cantos, a, { luzes: cantos.map((p) => luz(p[0], p[2])) });
      }
    }
  }
}

/** Piso dos dois andares, rampa e forro. É aqui que ele é desenhado: o mapa só dá a física. */
export function criarPiso(b: Montador, m: Materiais): void {
  const { malha } = b;
  malha.marcar('pista garagem');
  malha.com({ classe: 'chao' }, () => {
    // na beira da laje a sombra dela já faz o corte: um milímetro para dentro o ponto conta como coberto
    placas(b, TERREO.filter((f) => f[3] <= ANDAR.z0), 0, JUNTAS_X, JUNTAS_Z, 2.6, 0.72, () => 1);
    placas(b, TERREO.filter((f) => f[3] > ANDAR.z0), 0, JUNTAS_X, JUNTAS_Z, 1.05, 0.66, (x, z) => claridade(x, 0, Math.max(z, ANDAR.z0 + 0.001)));
    placas(b, LAJES, ANDAR.y, JUNTAS_ALTO.x, JUNTAS_ALTO.z, 5, 0.95, () => 1);
  });
  const subida = tapete(cortar(RAMPA.x1, RAMPA.x0, 0.4), [RAMPA.z0 - 0.2, RAMPA.z0 + 0.5, RAMPA.z1 - 0.5, LOTE.z1], 0.003, 1.2, (x) => alturaRampa(x));
  const p = subida.getAttribute('position');
  const cor = Array.from({ length: p.count }, (_, i) => claridade(p.getX(i), p.getY(i), Math.max(p.getZ(i), RAMPA.z0))).flatMap((l) => [l, l, l]);
  subida.setAttribute('color', new Float32BufferAttribute(cor, 3));
  b.por(m.ranhurado(), subida, 0, 0, 0, NO_CHAO);
  malha.marcar('forro');
  for (const [x0, x1, z0, z1] of LAJES) {
    const [xs, zs] = [cortar(x0, x1, 1.05), cortar(z0, z1, 1.05)];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
      const cantos: P3[] = [[xs[i]!, TETO - 0.004, zs[j]!], [xs[i + 1]!, TETO - 0.004, zs[j]!], [xs[i + 1]!, TETO - 0.004, zs[j + 1]!], [xs[i]!, TETO - 0.004, zs[j + 1]!]];
      malha.face(cantos, FORRO, { luzes: cantos.map((p) => claridadeDoForro(p[0], p[2])) });
    }
  }
}
