import { Bone, type BufferGeometry, Matrix4, type MeshStandardMaterial, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';
import type { Armacao } from './anim/pose';
import type { Aparencia } from './aparencia';
import { tecerPessoa } from './corpo';
import { type Esqueleto, TOTAL_OSSOS } from './esqueleto';
import { criarMaterialPessoa } from './material';

/** Esqueleto que recebe as matrizes prontas da animação, sem passar por objetos do Three.js. */
class EsqueletoDireto extends Skeleton {
  constructor() {
    super(Array.from({ length: TOTAL_OSSOS }, () => new Bone()), Array.from({ length: TOTAL_OSSOS }, () => new Matrix4()));
    this.computeBoneTexture();
  }
  override update(): void {
    // as matrizes chegam por `escrever`
  }
}

let material: MeshStandardMaterial | null = null;
export const materialPessoa = (): MeshStandardMaterial => (material ??= criarMaterialPessoa());

/** De perto, no meio e longe: detalhe da malha e distância (m) até onde vale. */
export const NIVEIS = [{ detalhe: 1, ate: 9 }, { detalhe: 0.55, ate: 24 }, { detalhe: 0.26, ate: Infinity }] as const;

/** Uma pessoa desenhada. A malha de cada nível só é tecida quando alguém chega perto o bastante para vê-la. */
export class Corpo3D {
  readonly malha: SkinnedMesh;
  private readonly esqueletoDireto = new EsqueletoDireto();
  private readonly geometrias: (BufferGeometry | undefined)[] = [];
  private nivel = -1;
  private readonly centro = new Vector3();

  constructor(readonly aparencia: Aparencia, readonly esqueleto: Esqueleto, nivel = 2) {
    this.malha = new SkinnedMesh(this.geometria(nivel), materialPessoa());
    this.nivel = nivel;
    this.malha.castShadow = this.malha.receiveShadow = true;
    this.malha.bindMode = 'detached';
    this.malha.bind(this.esqueletoDireto, new Matrix4());
    this.malha.boundingSphere = new Sphere(new Vector3(0, 0, 0), 1.25);
    // a posição vai direto na matriz do mundo
    this.malha.matrixAutoUpdate = this.malha.matrixWorldAutoUpdate = false;
  }

  private geometria(n: number): BufferGeometry {
    return (this.geometrias[n] ??= tecerPessoa(this.aparencia, this.esqueleto, NIVEIS[n]!.detalhe));
  }

  /** Tece a malha deste nível antes de alguém precisar dela (custa alguns milissegundos). */
  preparar(n: number): void {
    this.geometria(n);
  }

  definirNivel(n: number): void {
    if (n === this.nivel) return;
    this.nivel = n;
    this.malha.geometry = this.geometria(n);
  }

  get nivelAtual(): number {
    return this.nivel;
  }

  /** Leva a pose para a placa de vídeo. `centro` é onde a pessoa está, para o corte do que não aparece. */
  mostrar(a: Armacao, centro: V3): void {
    a.escrever(this.esqueletoDireto.boneMatrices as Float32Array, centro);
    if (this.esqueletoDireto.boneTexture) this.esqueletoDireto.boneTexture.needsUpdate = true;
    this.centro.set(...centro);
    this.malha.matrixWorld.makeTranslation(...centro);
  }

  /** Pose resolvida no espaço de outra coisa (o carro): `centro` é onde a pessoa está nele e `onde` a matriz dele no mundo. */
  mostrarEm(a: Armacao, centro: V3, onde: Matrix4): void {
    this.mostrar(a, centro);
    this.malha.matrixWorld.premultiply(onde);
  }

  /** Leva a última pose um pouco adiante, nos quadros em que ela não é calculada. */
  arrastar(dx: number, dy: number, dz: number): void {
    const { x, y, z } = this.centro;
    this.malha.matrixWorld.makeTranslation(x + dx, y + dy, z + dz);
  }

  destruir(): void {
    this.esqueletoDireto.dispose();
    for (const g of this.geometrias) g?.dispose();
  }
}
