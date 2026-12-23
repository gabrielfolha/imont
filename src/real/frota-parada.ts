import { Color, Group, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3 } from 'three';
import { carregarMeio, geometriaDeLonge, geometriaDoMeio, idsDeLonge, materialDeLonge } from '../carros/longe';
import type { Objeto } from '../mapa/objetos';

/*
 * Os carros parados na tela, enquanto são só desenho:
 *   longe (mais de 60 m)   a malha de uns 340 triângulos de cada modelo, uma cópia por carro num desenho só;
 *   meio (menos de 60 m)   a de uns 2.100 triângulos, do mesmo jeito.
 * Perto do jogador o carro vira físico de verdade (src/fisica/estacionados.ts) e quem o desenha é o `CarrosNaRua`,
 * com o modelo leve e a placa dele; aqui a cópia some no mesmo quadro (`virar`), e volta quando ele deixa de ser físico.
 */
const MEIO = { entra: 60, sai: 68 };

/** Deixa pronta, atrás da tela de abertura, a malha do meio de todos os carros. */
export async function aquecerFrota(): Promise<void> {
  await carregarMeio();
}

const SUMIDO = new Matrix4().makeScale(0, 0, 0);
type Nivel = 'longe' | 'meio' | 'fisico';

/** Os carros parados de um bloco na tela. */
export class FrotaParada {
  readonly grupo = new Group();
  /** Onde cada carro está desenhado: a cópia dele na malha de longe e na do meio do modelo, e como aparece agora. */
  private readonly copias: { longe: InstancedMesh; meio: InstancedMesh; k: number; lugar: Matrix4; nivel: Nivel }[] = [];
  private readonly noMeio = new Map<InstancedMesh, number>();

  constructor(private readonly carros: readonly Objeto[]) {
    const porModelo = new Map<string, number[]>();
    carros.forEach((o, n) => {
      const id = o.forma.tipo === 'carro' && idsDeLonge.includes(o.forma.ficha.id) ? o.forma.ficha.id : 'hatch91';
      (porModelo.get(id) ?? porModelo.set(id, []).get(id)!).push(n);
    });
    for (const [id, lista] of porModelo) {
      const longe: InstancedMesh = new InstancedMesh(geometriaDeLonge(id), materialDeLonge(), lista.length);
      const meio: InstancedMesh = new InstancedMesh(geometriaDoMeio(id), materialDeLonge(), lista.length);
      lista.forEach((n, k) => {
        const o = carros[n]!;
        const lugar = new Matrix4().compose(new Vector3(...o.pos), new Quaternion(...o.rot), new Vector3(1, 1, 1));
        const cor = new Color(o.forma.tipo === 'carro' ? o.forma.cor : '#888888');
        longe.setMatrixAt(k, lugar);
        meio.setMatrixAt(k, SUMIDO);
        longe.setColorAt(k, cor);
        meio.setColorAt(k, cor);
        this.copias[n] = { longe, meio, k, lugar, nivel: 'longe' };
      });
      // a esfera é a dos lugares de verdade: as cópias escondidas (de tamanho zero) não podem enganar o corte de vista
      const centro = new Vector3();
      for (const n of lista) centro.add(new Vector3(...carros[n]!.pos));
      centro.divideScalar(lista.length);
      const raio = Math.max(...lista.map((n) => centro.distanceTo(new Vector3(...carros[n]!.pos)))) + 30;
      for (const malha of [longe, meio]) {
        malha.castShadow = malha.receiveShadow = true;
        malha.boundingSphere = new Sphere(centro, raio);
        this.grupo.add(malha);
      }
      // a malha do meio só é desenhada enquanto tiver algum carro nela
      meio.visible = false;
      this.noMeio.set(meio, 0);
    }
  }

  private por(n: number, nivel: Nivel): void {
    const c = this.copias[n]!;
    if (c.nivel === nivel) return;
    const conta = (this.noMeio.get(c.meio) ?? 0) + (nivel === 'meio' ? 1 : 0) - (c.nivel === 'meio' ? 1 : 0);
    this.noMeio.set(c.meio, conta);
    c.meio.visible = conta > 0;
    c.nivel = nivel;
    c.longe.setMatrixAt(c.k, nivel === 'longe' ? c.lugar : SUMIDO);
    c.meio.setMatrixAt(c.k, nivel === 'meio' ? c.lugar : SUMIDO);
    c.longe.instanceMatrix.needsUpdate = c.meio.instanceMatrix.needsUpdate = true;
  }

  /**
   * O carro de número `n` virou físico (`onde` nulo: quem desenha é outro, a cópia some) ou voltou a ser só desenho,
   * no lugar em que ficou, que pode não ser o da vaga se alguém o empurrou.
   */
  virar(n: number, onde: { pos: readonly [number, number, number]; rot: readonly [number, number, number, number] } | null): void {
    const c = this.copias[n];
    if (!c) return;
    if (!onde) return this.por(n, 'fisico');
    c.lugar.compose(new Vector3(...onde.pos), new Quaternion(...onde.rot), new Vector3(1, 1, 1));
    c.nivel = 'fisico';
    this.por(n, 'meio');
  }

  /** Acerta, vista do ponto (x, z), se cada carro aparece com a malha de longe ou com a do meio. */
  seguir(x: number, z: number): void {
    this.carros.forEach((_, n) => {
      const c = this.copias[n]!;
      if (c.nivel === 'fisico') return;
      const d = Math.hypot(c.lugar.elements[12]! - x, c.lugar.elements[14]! - z);
      if (c.nivel === 'longe' && d < MEIO.entra) this.por(n, 'meio');
      else if (c.nivel === 'meio' && d > MEIO.sai) this.por(n, 'longe');
    });
  }

  /** Devolve a memória das cópias. As geometrias e o material são de todos e ficam. */
  descartar(): void {
    for (const malha of new Set(this.copias.flatMap((c) => [c.longe, c.meio]))) malha.dispose();
  }
}
