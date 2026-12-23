import { Box3, type Camera, Frustum, Matrix4, type Mesh, type Object3D } from 'three';

const deles = new Box3();

/** A caixa do que um bloco desenha, que passa da divisa: um prédio grande chega a cobrir o vizinho. */
export class CaixaDoBloco {
  private readonly caixa = new Box3();

  /** Entrou mais isto no desenho do bloco. As posições já precisam estar acertadas. */
  abranger(o: Object3D): void {
    o.traverse((x) => {
      const { geometry: g } = x as Mesh;
      if (!g) return;
      if (!g.boundingBox) g.computeBoundingBox();
      this.caixa.union(deles.copy(g.boundingBox!).applyMatrix4(x.matrixWorld));
    });
  }

  aparece(vista: Frustum): boolean {
    return vista.intersectsBox(this.caixa);
  }

  perto(x: number, z: number, raio: number): boolean {
    const { min, max } = this.caixa;
    return Math.hypot(Math.max(min.x - x, 0, x - max.x), Math.max(min.z - z, 0, z - max.z)) < raio;
  }
}

const matriz = new Matrix4();
const vista = new Frustum();
/** Até onde um prédio ainda faz sombra em volta de quem joga (m). */
const SOMBREIA = 90;

/**
 * Antes de cada vista, os blocos fora dela saem de uma vez, e ninguém pergunta às peças deles uma por uma. Quando é nesta
 * vista que a sombra se refaz, ficam também os que estão em volta de `sombraEm`, mesmo atrás da câmera.
 */
export function cortarBlocos(blocos: Iterable<{ grupo: Object3D | null; caixa: CaixaDoBloco }>, camera: Camera, sombraEm: { x: number; z: number } | null): void {
  vista.setFromProjectionMatrix(matriz.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  for (const { grupo, caixa } of blocos) if (grupo) grupo.visible = caixa.aparece(vista) || (sombraEm !== null && caixa.perto(sombraEm.x, sombraEm.z, SOMBREIA));
}
