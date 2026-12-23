import { BufferAttribute, BufferGeometry, type InterleavedBufferAttribute, Matrix3, Vector3 } from 'three';
import type { Fatia } from '../malha';

/** O que estava no lugar da fatia, para devolver igual. */
export type Guardado = Float32Array | Uint16Array | Uint32Array;

const v = new Vector3();

/** Copia a fatia para uma malha só dela, com a origem em `pe`. Vale para malha com e sem índice, com os atributos que ela tiver. */
export function extrair({ malha, inicio, total }: Fatia, [px, py, pz]: readonly [number, number, number]): BufferGeometry {
  const { geometry: g, matrixWorld } = malha;
  const giro = new Matrix3().getNormalMatrix(matrixWorld);
  const numeros = Uint32Array.from({ length: total }, (_, i) => (g.index ? g.index.getX(inicio + i) : inicio + i));
  const nova = new BufferGeometry();
  for (const [nome, a] of Object.entries(g.attributes) as [string, BufferAttribute | InterleavedBufferAttribute][]) {
    // a normal sai em ponto flutuante, mesmo que na malha grande ela venha espremida em bytes: a peça ainda vai ser torcida
    const normal = nome === 'normal';
    const n = normal ? 3 : a.itemSize;
    const Tipo = (normal ? Float32Array : a.array.constructor) as new (n: number) => Float32Array;
    const copia = new BufferAttribute(new Tipo(total * n), n, a.normalized && !normal);
    if (!normal && nome !== 'position' && a instanceof BufferAttribute) {
      for (let i = 0; i < total; i++) for (let k = 0; k < n; k++) copia.array[i * n + k] = a.array[numeros[i]! * n + k]!;
      nova.setAttribute(nome, copia);
      continue;
    }
    for (let i = 0; i < total; i++) {
      const de = numeros[i]!;
      if (nome === 'position') {
        v.fromBufferAttribute(a, de).applyMatrix4(matrixWorld);
        copia.setXYZ(i, v.x - px, v.y - py, v.z - pz);
      } else if (normal) {
        v.fromBufferAttribute(a, de).applyMatrix3(giro).normalize();
        copia.setXYZ(i, v.x, v.y, v.z);
      } else for (let k = 0; k < n; k++) copia.setComponent(i, k, a.getComponent(de, k));
    }
    nova.setAttribute(nome, copia);
  }
  return nova;
}

/** O pedaço de memória que a fatia ocupa: o índice, se a malha tem, ou as posições. */
function trecho({ malha: { geometry: g }, inicio, total }: Fatia): { atributo: BufferAttribute; de: number; ate: number } {
  const atributo = (g.index ?? g.attributes.position) as BufferAttribute;
  return { atributo, de: inicio * atributo.itemSize, ate: (inicio + total) * atributo.itemSize };
}

function gravar({ atributo, de, ate }: ReturnType<typeof trecho>): void {
  atributo.addUpdateRange(de, ate - de);
  atributo.needsUpdate = true;
}

/** Some com a fatia sem mexer no resto: os triângulos dela viram um ponto. */
export function esconder(f: Fatia): Guardado {
  const t = trecho(f);
  const { array, itemSize } = t.atributo;
  const antes = array.slice(t.de, t.ate) as Guardado;
  for (let i = t.de; i < t.ate; i++) array[i] = array[t.de + (i % itemSize)]!;
  gravar(t);
  return antes;
}

/** Devolve a fatia ao lugar, exatamente como era. */
export function devolver(f: Fatia, antes: Guardado): void {
  const t = trecho(f);
  (t.atributo.array as Float32Array).set(antes, t.de);
  gravar(t);
}
