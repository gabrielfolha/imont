import type { Bloco, Braco, Cruzamento, PisoVia } from './formato';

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

/** Quantos lados tem a roda da rotatória no mapa e no chão. */
const LADOS = 20;

/** O miolo de um cruzamento: do meio até a ponta de cada braço. Na rotatória, a roda em volta da ilha e os braços até ela. */
function miolo({ x, z, bracos, raio, ilha }: Cruzamento): ViaNaPlanta[] {
  const roda = raio ? (raio + ilha!) / 2 : 0;
  const fora = (q: Braco) => Math.max(...q.calcada);
  const saida = bracos.map((q): ViaNaPlanta => {
    const [dx, dz] = [q.estacao.x - x, q.estacao.z - z];
    const f = Math.min(1, roda / (Math.hypot(dx, dz) || 1));
    return { pontos: [x + dx * f, z + dz * f, q.estacao.x, q.estacao.z], g: q.g, fora: q.g + fora(q), nome: q.nome, maoUnica: false, piso: q.piso };
  });
  const maior = bracos.reduce<Braco | null>((m, q) => (m && m.g >= q.g ? m : q), null);
  if (!raio || !maior) return saida;
  const g = (raio - ilha!) / 2;
  const pontos = Array.from({ length: LADOS + 1 }, (_, k) => (k / LADOS) * 2 * Math.PI).flatMap((a) => [x + Math.sin(a) * roda, z + Math.cos(a) * roda]);
  return [...saida, { pontos, g, fora: g + Math.max(...bracos.map(fora)), nome: maior.nome, maoUnica: true, piso: maior.piso }];
}

export function plantaDe(b: Bloco): PlantaBloco {
  const vias: ViaNaPlanta[] = b.vias.map((v) => ({ pontos: v.estacoes.flatMap((e) => [e.x, e.z]), g: v.g, fora: v.g + Math.max(...v.calcada), nome: v.nome, maoUnica: v.maoUnica, piso: v.piso }));
  vias.push(...b.cruzamentos.flatMap(miolo));
  return { vias, predios: b.predios.map((p) => p.contorno.flat()) };
}
