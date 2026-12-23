import type { Lote } from './configRua';
import type { LadoRua } from './perfilRua';
import { sorteio } from './sorteio';

/** Fatia um lado da rua em terrenos iguais de mais ou menos `passo` metros. `tipos` diz o que é cada um, por letra: casa, loja ou muro. */
export function fatiar(lado: LadoRua, a: number, b: number, passo: number, tipos = '', portoes: readonly number[] = []): Lote[] {
  const n = Math.max(1, Math.round((b - a) / passo));
  return Array.from({ length: n }, (_, i): Lote => {
    const [z0, z1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
    const tipo = ({ l: 'loja', m: 'muro' } as const)[tipos[i] ?? ''] ?? 'casa';
    return { lado, z0, z1, tipo, portao: portoes.find((p) => p > z0 + 1.4 && p < z1 - 1.4) };
  });
}

/** Terrenos sorteados, sempre os mesmos para a mesma semente: lojinhas de porta de enrolar, casas e um muro ou outro. */
export function sortearLotes(semente: number, lado: LadoRua, a: number, b: number, portoes: readonly number[] = []): Lote[] {
  const r = sorteio(semente);
  const saida: Lote[] = [];
  for (let z = a; z < b - 0.01; ) {
    const resto = b - z;
    let largura = 5 + r() * 4;
    if (resto - largura < 4.6) largura = resto > 9.5 ? resto / 2 : resto;
    const k = r();
    const tipo = k < 0.62 ? 'loja' : k < 0.92 ? 'casa' : 'muro';
    const portao = portoes.find((p) => p > z + 1.4 && p < z + largura - 1.4);
    saida.push({ lado, z0: z, z1: z + largura, tipo: portao === undefined ? tipo : 'casa', portao });
    z += largura;
  }
  return saida;
}
