import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { criarEstacionados } from '../cenario/carros';
import type { Objeto } from '../mapa/objetos';

/** A que distância (m) entra o modelo leve do carro no lugar da forma simples, e a partir de qual ela volta. */
const PERTO = 27;
const LONGE = 33;
/** Quantos modelos leves podem estar na rua de uma vez, somando todos os blocos. */
const LIMITE = 14;
let emUso = 0;

let forma: BufferGeometry | null = null;
/**
 * Carro para ver de longe, com uns 200 triângulos: carroceria com capô e porta-malas, cabine de vidro escuro com teto
 * e quatro rodas. Vem num cubo de lado 1 (largura, altura, comprimento) que cada cópia estica para o tamanho da ficha.
 * A cor do vértice é 1 na lataria (que recebe a cor do carro) e escura no vidro e no pneu.
 */
function formaDeCarro(): BufferGeometry {
  if (forma) return forma;
  const pos: number[] = [];
  const cor: number[] = [];
  const tri = (a: number[], b: number[], c: number[], tom: number) => {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 9; i++) cor.push(tom);
  };
  const quadro = (a: number[], b: number[], c: number[], d: number[], tom: number) => {
    tri(a, b, c, tom);
    tri(a, c, d, tom);
  };
  /** Perfil (z, y) visto de lado, no sentido horário de quem olha da esquerda, esticado de -meia a +meia na largura. */
  const prisma = (perfil: [number, number][], meia: number, lado: number, volta: (i: number) => number) => {
    const n = perfil.length;
    for (let i = 0; i < n; i++) {
      const [a, b] = [perfil[i]!, perfil[(i + 1) % n]!];
      quadro([meia, a[1], a[0]], [meia, b[1], b[0]], [-meia, b[1], b[0]], [-meia, a[1], a[0]], volta(i));
    }
    for (let i = 1; i + 1 < n; i++) {
      const [a, b, c] = [perfil[0]!, perfil[i]!, perfil[i + 1]!];
      tri([meia, a[1], a[0]], [meia, c[1], c[0]], [meia, b[1], b[0]], lado);
      tri([-meia, a[1], a[0]], [-meia, b[1], b[0]], [-meia, c[1], c[0]], lado);
    }
  };
  // lataria: para-choque traseiro, porta-malas, base da cabine, capô caindo para a frente
  prisma([[-0.5, 0.2], [-0.5, 0.56], [-0.44, 0.62], [0.14, 0.62], [0.46, 0.55], [0.5, 0.46], [0.5, 0.2]], 0.5, 1, () => 1);
  // cabine: vidro traseiro, teto, para-brisa; as laterais são vidro
  prisma([[-0.44, 0.62], [-0.33, 0.97], [-0.04, 1], [0.14, 0.62]], 0.44, 0.1, (i) => (i === 1 ? 1 : 0.1));
  // rodas: discos de dez lados, um pouco para fora da lataria
  for (const z of [-0.31, 0.31]) {
    for (const lado of [-1, 1]) {
      const [x0, x1] = [lado * 0.4, lado * 0.52];
      const ponto = (k: number, x: number) => [x, 0.23 + Math.sin((k / 10) * Math.PI * 2) * 0.23, z + Math.cos((k / 10) * Math.PI * 2) * 0.08];
      for (let k = 0; k < 10; k++) {
        quadro(ponto(k, x0), ponto(k + 1, x0), ponto(k + 1, x1), ponto(k, x1), 0.06);
        tri([x1, 0.23, z], ponto(k, x1), ponto(k + 1, x1), 0.2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(cor), 3));
  g.computeVertexNormals();
  return (forma = g);
}
// faces dos dois lados: a conta acima não se preocupa com o sentido de cada triângulo
const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35, side: 2 });
const SUMIDO = new Matrix4().makeScale(0, 0, 0);

/**
 * De onde vem a forma de longe de cada carro, pelo id da ficha. Hoje é uma forma PROVISÓRIA igual para todos; o ramo
 * dos carros de longe entrega uma por modelo (`geometriaDeLonge(id)` e `materialDeLonge()`), e basta trocar aqui.
 * As geometrias são de todos: ninguém as descarta.
 */
export const formas = {
  geometria: (_id: string): BufferGeometry => formaDeCarro(),
  material: (): MeshStandardMaterial => material,
  /** A forma provisória vem num cubo de lado 1 e é esticada para o tamanho da ficha; as de verdade já vêm em metros. */
  emMetros: false,
};

/**
 * Os carros parados de um bloco na tela. Todos têm a forma de longe, na cor de cada um, num desenho por modelo. Os
 * mais próximos do jogador trocam para o modelo leve do carro, um por chamada e até um limite, sem piscar: a forma
 * de longe só some no mesmo quadro em que o modelo entra.
 */
export class FrotaParada {
  readonly grupo = new Group();
  /** Onde cada carro está desenhado de longe: em que malha e em que cópia dela. */
  private readonly copias: { malha: InstancedMesh; k: number; lugar: Matrix4 }[] = [];
  private readonly modelos = new Map<number, ReturnType<typeof criarEstacionados>>();

  constructor(private readonly carros: readonly Objeto[]) {
    const porModelo = new Map<string, number[]>();
    carros.forEach((o, n) => {
      const id = o.forma.tipo === 'carro' ? o.forma.ficha.id : '';
      (porModelo.get(id) ?? porModelo.set(id, []).get(id)!).push(n);
    });
    for (const [id, lista] of porModelo) {
      const malha = new InstancedMesh(formas.geometria(id), formas.material(), lista.length);
      lista.forEach((n, k) => {
        const o = carros[n]!;
        const ficha = o.forma.tipo === 'carro' ? o.forma.ficha : null;
        const escala = formas.emMetros ? new Vector3(1, 1, 1) : new Vector3(ficha?.largura ?? 1.7, ficha?.altura ?? 1.4, ficha?.comprimento ?? 4);
        const lugar = new Matrix4().compose(new Vector3(...o.pos), new Quaternion(...o.rot), escala);
        malha.setMatrixAt(k, lugar);
        malha.setColorAt(k, new Color(o.forma.tipo === 'carro' ? o.forma.cor : '#888888'));
        this.copias[n] = { malha, k, lugar };
      });
      malha.castShadow = malha.receiveShadow = true;
      malha.computeBoundingSphere();
      this.grupo.add(malha);
    }
  }

  /** Há modelo leve deste bloco na rua: precisa ser seguido até devolver todos. */
  get comModelos(): boolean {
    return this.modelos.size > 0;
  }

  private mostrarForma(n: number, sim: boolean): void {
    const c = this.copias[n]!;
    c.malha.setMatrixAt(c.k, sim ? c.lugar : SUMIDO);
    c.malha.instanceMatrix.needsUpdate = true;
  }

  /** Troca uma forma de longe por modelo perto do ponto (x, z), ou um modelo por forma longe dele. Uma troca por chamada. */
  seguir(x: number, z: number): void {
    for (const [n, m] of this.modelos) {
      const o = this.carros[n]!;
      if (Math.hypot(o.pos[0] - x, o.pos[2] - z) < LONGE) continue;
      this.tirarModelo(n, m);
      this.mostrarForma(n, true);
      return;
    }
    if (emUso >= LIMITE) return;
    let [perto, menor] = [-1, PERTO];
    this.carros.forEach((o, n) => {
      const d = Math.hypot(o.pos[0] - x, o.pos[2] - z);
      if (d < menor && !this.modelos.has(n)) [perto, menor] = [n, d];
    });
    if (perto < 0) return;
    const m = criarEstacionados([this.carros[perto]!]);
    this.modelos.set(perto, m);
    emUso++;
    this.grupo.add(m.grupo);
    this.mostrarForma(perto, false);
  }

  private tirarModelo(n: number, m: ReturnType<typeof criarEstacionados>): void {
    this.grupo.remove(m.grupo);
    m.descartar();
    this.modelos.delete(n);
    emUso--;
  }

  descartar(): void {
    for (const [n, m] of this.modelos) this.tirarModelo(n, m);
    for (const malha of new Set(this.copias.map((c) => c.malha))) malha.dispose();
  }
}
