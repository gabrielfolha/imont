import { RUA } from '../mapa/rua';
import { PREDIO } from '../mapa/obstaculos';
import { alturaChao } from '../mapa/terreno';
import { type Lote, type LoteMontado, construirFecho, construirLotes } from './lotes';
import type { Malha } from './malha';

/** Fatia os dois lados da rua em terrenos, desviando do prédio. Na ladeira cada casa cobre dois patamares do muro. */
function lotesDaRua(): Lote[] {
  const saida: Lote[] = [];
  const fatiar = (lado: Lote['lado'], a: number, b: number, passo: number, tipos: string, portoes: number[] = []) => {
    const n = Math.max(1, Math.round((b - a) / passo));
    for (let i = 0; i < n; i++) {
      const z0 = a + ((b - a) * i) / n;
      const z1 = a + ((b - a) * (i + 1)) / n;
      saida.push({ lado, z0, z1, tipo: tipos[i] === 'l' ? 'loja' : tipos[i] === 'm' ? 'muro' : 'casa', portao: portoes.find((p) => p > z0 + 1.4 && p < z1 - 1.4) });
    }
  };
  const l = RUA.ladeira.inicio;
  fatiar('esquerdo', RUA.zInicio, l, 9.2, 'ccccclccc', [-27, 21]);
  fatiar('direito', RUA.zInicio, PREDIO.z0, 9.2, 'ccc');
  fatiar('direito', PREDIO.z1, l, 8.6, 'clccl');
  fatiar('esquerdo', l, RUA.zFim, 10, 'cmccccc');
  fatiar('direito', l, RUA.zFim, 10, 'cccmccc');
  return saida;
}

export function criarCasas(m: Malha): LoteMontado[] {
  const lotes = construirLotes(m, lotesDaRua(), { muro: RUA.linhaMuro, altura: alturaChao, semente: 1234 });
  // muros que fecham as pontas da rua
  for (const [z, virado] of [[RUA.zInicio + 2.3, 1], [RUA.zFim - 3, -1]] as const) construirFecho(m, -RUA.linhaMuro, RUA.linhaMuro, z, virado, alturaChao(7, z), 1235);
  return lotes;
}
