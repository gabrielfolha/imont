import { BatchedMesh, type BufferGeometry, type Color, type Matrix4 } from 'three';
import { materialDeLonge } from '../carros/longe';

/**
 * Carros parados de modelos diferentes que a placa recebe num pedido só. Uma cópia por modelo dava quase cem pedidos
 * por vista na avenida, e são os pedidos, não os triângulos, que ocupam o processador.
 */
export class CarrosJuntos {
  readonly malha: BatchedMesh;
  private readonly formas = new Map<string, number>();
  private vertices = 0;
  private indices = 0;

  /** `forma` dá a malha de cada modelo. Com os `ids` que vão entrar, o espaço já nasce do tamanho certo. */
  constructor(private readonly forma: (id: string) => BufferGeometry, lugares: number, ids: Iterable<string> = []) {
    for (const id of ids) {
      this.vertices += forma(id).attributes.position!.count;
      this.indices += forma(id).index!.count;
    }
    this.malha = new BatchedMesh(lugares, this.vertices, this.indices, materialDeLonge());
    this.malha.sortObjects = false;
    this.malha.receiveShadow = true;
    this.malha.visible = false;
    for (const id of ids) this.modelo(id);
  }

  private modelo(id: string): number {
    let k = this.formas.get(id);
    if (k !== undefined) return k;
    const { malha } = this;
    const g = this.forma(id);
    const [v, i] = [g.attributes.position!.count, g.index!.count];
    if (malha.unusedVertexCount < v || malha.unusedIndexCount < i) {
      [this.vertices, this.indices] = [this.vertices * 2 + v, this.indices * 2 + i];
      malha.setGeometrySize(this.vertices, this.indices);
    }
    this.formas.set(id, (k = malha.addGeometry(g)));
    return k;
  }

  /** Mais um carro. Devolve o número dele aqui dentro. */
  entrar(id: string, lugar: Matrix4, cor: Color): number {
    const { malha } = this;
    if (malha.instanceCount === malha.maxInstanceCount) malha.setInstanceCount(malha.maxInstanceCount * 2);
    const n = malha.addInstance(this.modelo(id));
    malha.setMatrixAt(n, lugar);
    malha.setColorAt(n, cor);
    malha.visible = true;
    return n;
  }

  /** O lugar dele fica para o próximo que entrar. */
  sair(n: number): void {
    this.malha.deleteInstance(n);
    this.malha.visible = this.malha.instanceCount > 0;
  }
}
