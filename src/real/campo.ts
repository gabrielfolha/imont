import type { Especie } from '../cenario/plantas/arvores';
import { MARCOS } from '../marcos';
import { cobertura, sorte } from './cobertura';
import type { Predio } from './formato';
import { type Chao, urbanoEm } from './terreno';
import type { ArvoreDeQuintal } from './vazios';

/*
 * A mata, o pasto e a araucária sozinha no alto do morro, nos blocos de perto. Quem planta ao longe é paisagem.ts, com
 * os mesmos sorteios e nos mesmos lugares: a árvore que se via do centro está lá quando se chega.
 */

/** Árvores por lado do bloco, como no primeiro nível de MATA em paisagem.ts. */
export const POR_LADO = 13;
/** Altura de cada espécie no porte 1, em metros. */
const ALTURA: Partial<Record<Especie, number>> = { sibipiruna: 7.6, ligustro: 5.4, ipe: 6.5, araucaria: 13 };
/** Daqui para lá da rua a árvore é a de ver de longe, e o carro não chega nela. */
const DA_RUA = 13;

export function plantarCampo(i: number, j: number, lado: number, predios: readonly Predio[], chao: Pick<Chao, 'medir' | 'ladeira'>): ArvoreDeQuintal[] {
  const urbano = urbanoEm(predios, i * lado, j * lado, lado);
  const saida: ArvoreDeQuintal[] = [];
  /** `fecha`: na mata a copa desce até o chão, e de fora não se vê tronco. */
  const por = (x: number, z: number, especie: Especie, alto: number, fecha = false) => {
    if (urbano(x, z) > 0.25 || MARCOS.some((k) => Math.hypot(x - k.centro[0], z - k.centro[1]) < k.raio + 6)) return;
    const { y, borda } = chao.medir(x, z);
    const cheia = borda < DA_RUA;
    if (borda > 3.5) saida.push({ x, y: y - (fecha && !cheia ? alto * 0.27 : 0), z, especie, porte: alto / ALTURA[especie]!, cheia });
  };
  const passo = lado / POR_LADO;
  for (let b = 0; b < POR_LADO; b++) for (let a = 0; a < POR_LADO; a++) {
    const s = (c: number) => sorte(i * 64 + a, j * 64 + b, c + POR_LADO * 16);
    const [x, z] = [(i + (a + 0.1 + 0.8 * s(1)) / POR_LADO) * lado, (j + (b + 0.1 + 0.8 * s(2)) / POR_LADO) * lado];
    const tipo = cobertura(x, z, chao.ladeira(x, z));
    if (tipo === 'mata') {
      const alto = 8.5 + s(7) * 6;
      por(x, z, s(3) < 0.62 ? 'sibipiruna' : s(3) < 0.93 ? 'ligustro' : 'ipe', alto * 1.2, true);
      // a copa de cada uma encosta na da outra: entre duas grandes há sempre uma menor
      const [mx, mz] = [x + passo * (0.35 + 0.3 * s(13)), z + passo * (0.35 + 0.3 * s(14))];
      if (cobertura(mx, mz, 0) === 'mata') por(mx, mz, s(15) < 0.7 ? 'ligustro' : 'sibipiruna', alto * 0.9, true);
      if (s(9) < 0.2) por(x + passo * 0.3, z, 'araucaria', 18 + s(11) * 7);
    } else if (s(4) < (tipo === 'pasto' ? 0.035 : 0.006)) por(x, z, s(9) < 0.55 ? 'araucaria' : s(10) < 0.4 ? 'ipe' : 'sibipiruna', s(9) < 0.55 ? 15 + s(11) * 7 : 6 + s(7) * 4);
  }
  return saida;
}
