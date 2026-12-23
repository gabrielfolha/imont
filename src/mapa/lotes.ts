import type { Lote } from './configRua';
import type { LadoRua } from './perfilRua';
import { sorteio } from './sorteio';

/** Metade das casas largas tem portão de carro numa das pontas da frente, conte alguém com ele ou não. */
function comGaragem(l: Lote): Lote {
  const r = sorteio(Math.round(l.z0 * 100) * 31 + (l.lado === 'esquerdo' ? 5 : 11));
  if (l.tipo !== 'casa' || l.portao !== undefined || l.z1 - l.z0 < 8 || r() > 0.55) return l;
  const daPonta = 1.95 + r() * 0.25;
  return { ...l, garagem: r() < 0.5 ? l.z0 + daPonta : l.z1 - daPonta };
}

/** Fatia um lado da rua em terrenos iguais de mais ou menos `passo` metros. `tipos` diz o que é cada um, por letra: casa, loja ou muro. */
export function fatiar(lado: LadoRua, a: number, b: number, passo: number, tipos = '', portoes: readonly number[] = []): Lote[] {
  const n = Math.max(1, Math.round((b - a) / passo));
  return Array.from({ length: n }, (_, i): Lote => {
    const [z0, z1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
    const tipo = ({ l: 'loja', m: 'muro' } as const)[tipos[i] ?? ''] ?? 'casa';
    return comGaragem({ lado, z0, z1, tipo, portao: portoes.find((p) => p > z0 + 1.4 && p < z1 - 1.4) });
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
    saida.push(comGaragem({ lado, z0: z, z1: z + largura, tipo: portao === undefined ? tipo : 'casa', portao }));
    z += largura;
  }
  return saida;
}
