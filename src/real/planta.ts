import type { Bloco, PisoVia } from './formato';

/** Uma rua vista de cima, para o minimapa e para dizer em que rua o carro está. */
export interface ViaNaPlanta {
  /** x, z, x, z... ao longo do eixo. */
  pontos: number[];
  /** Meia largura do asfalto e da via inteira (com calçada). */
  g: number;
  fora: number;
  nome: string;
  maoUnica: boolean;
  piso: PisoVia;
}

export interface PlantaBloco {
  vias: ViaNaPlanta[];
  /** Contornos dos prédios: x, z, x, z... */
  predios: number[][];
}

export function plantaDe(b: Bloco): PlantaBloco {
  const vias: ViaNaPlanta[] = b.vias.map((v) => ({ pontos: v.estacoes.flatMap((e) => [e.x, e.z]), g: v.g, fora: v.g + Math.max(...v.calcada), nome: v.nome, maoUnica: v.maoUnica, piso: v.piso }));
  // o miolo do cruzamento: do meio até a ponta de cada braço
  for (const c of b.cruzamentos) for (const q of c.bracos) vias.push({ pontos: [c.x, c.z, q.estacao.x, q.estacao.z], g: q.g, fora: q.g + Math.max(...q.calcada), nome: q.nome, maoUnica: false, piso: q.piso });
  return { vias, predios: b.predios.map((p) => p.contorno.flat()) };
}
