import { type PerspectiveCamera, Vector3 } from 'three';

/** De onde se ouve a rua: a câmera. Diz quão alto e de que lado chega um som de um ponto do chão. */
export class Ouvido {
  private camera: PerspectiveCamera | null = null;
  private readonly direita = new Vector3();
  private readonly v = new Vector3();

  atualizar(camera: PerspectiveCamera): void {
    this.camera = camera;
  }

  /** Volume de 0 a 1 e lado de -1 a 1; nulo antes de haver câmera. */
  de(x: number, z: number): { volume: number; lado: number } | null {
    const { camera, v } = this;
    if (!camera) return null;
    v.set(x, camera.position.y, z).sub(camera.position);
    const longe = v.length();
    const lado = longe > 0.5 ? v.dot(this.direita.setFromMatrixColumn(camera.matrixWorld, 0)) / longe : 0;
    return { volume: 1 / (1 + (longe / 7) ** 2), lado: lado * 0.7 };
  }
}
