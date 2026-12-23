/**
 * Carros para ver de longe: uma malha só por carro, para InstancedMesh (ou BatchedMesh), com rodas e tudo.
 * A de longe vale de 60 m em diante; a do meio, de 25 a 60 m. As duas usam o mesmo material.
 *
 * A carroceria vem pronta de ferramentas/gerar-longe.mjs, meia de cada carro, em poucas letras: nada aqui
 * baixa o modelo de verdade. Rodas, retrovisores e normais nascem na hora, das medidas da ficha.
 * Metros, Y para cima, +Z frente, +X esquerda, origem no chão no meio do entre-eixos.
 */
import { LONGE } from './dados-longe';
import { montar } from './malha';
import type { BufferGeometry } from 'three';

export { materialDeLonge } from './material';

/** Todos os carros que têm versão de longe. */
export const idsDeLonge: readonly string[] = Object.keys(LONGE);

const longe = new Map<string, BufferGeometry>();
const meio = new Map<string, BufferGeometry>();
let dadosDoMeio: Readonly<Record<string, string>> | null = null;

function pegar(guardadas: Map<string, BufferGeometry>, dados: Readonly<Record<string, string>>, id: string, perto: boolean): BufferGeometry {
  let g = guardadas.get(id);
  if (!g) {
    const d = dados[id];
    if (!d) throw new Error(`carro sem versão de longe: ${id}`);
    guardadas.set(id, (g = montar(id, d, perto)));
  }
  return g;
}

/** De 150 a 350 triângulos, sempre à mão. A geometria é uma só por carro: não descarte. */
export const geometriaDeLonge = (id: string): BufferGeometry => pegar(longe, LONGE, id, false);

/** Baixa os dados da versão do meio, que ficam num pedaço à parte do pacote. */
export async function carregarMeio(): Promise<void> {
  dadosDoMeio ??= (await import('./dados-meio')).MEIO;
}

/** De 1.200 a 2.500 triângulos. Antes de `carregarMeio` terminar, devolve a de longe. */
export const geometriaDoMeio = (id: string): BufferGeometry => (dadosDoMeio ? pegar(meio, dadosDoMeio, id, true) : geometriaDeLonge(id));
