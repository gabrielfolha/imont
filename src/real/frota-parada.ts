import { type BufferGeometry, Color, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Sphere, Vector3 } from 'three';
import { carregarMeio, geometriaDeLonge, geometriaDoMeio, idsDeLonge, materialDeLonge } from '../carros/longe';
import { carregarCarro } from '../garagem/catalogo';
import type { Objeto } from '../mapa/objetos';

/*
 * Os carros parados na tela, em três distâncias:
 *   longe (mais de 60 m)   a malha de uns 340 triângulos de cada modelo, uma cópia por carro num desenho só;
 *   meio (de 27 a 60 m)    a de uns 2.100 triângulos, do mesmo jeito;
 *   perto (menos de 27 m)  o modelo leve do carro, para no máximo LIMITE carros de uma vez.
 * Cada carro aparece numa só das três, e a troca é feita no mesmo quadro: nada pisca.
 */
const MEIO = { entra: 60, sai: 68 };
const PERTO = { entra: 27, sai: 33 };
/** Quantos modelos leves podem estar na rua de uma vez, somando todos os blocos. */
const LIMITE = 14;
let emUso = 0;

/** Uma malha do modelo leve de um carro, com o lugar dela no carro. `pintada` recebe a cor de cada um. */
interface Parte {
  geometria: BufferGeometry;
  material: Material | Material[];
  lugar: Matrix4;
  pintada: boolean;
}
const COR_TESTE = '#12a4b6';
const moldes = new Map<string, Parte[] | null>();

/**
 * Deixa pronta a frota da rua atrás da tela de abertura: baixa a malha do meio de todos e desmonta o modelo leve de
 * cada carro, uma vez. Depois disso pôr um deles perto do jogador é só copiar. Carro que não baixar fica com a malha do meio.
 */
export async function aquecerFrota(ids: readonly string[]): Promise<void> {
  await carregarMeio();
  for (const id of ids) {
    if (moldes.has(id)) continue;
    moldes.set(id, null);
    try {
      const modulo = await carregarCarro(id);
      if (modulo.ficha.id !== id) continue;
      const modelo = (modulo.criarEstacionado ?? modulo.criar)(modulo.ficha);
      modelo.definirCor(COR_TESTE);
      modelo.grupo.position.set(0, 0, 0);
      modelo.grupo.quaternion.identity();
      modelo.grupo.updateMatrixWorld(true);
      const teste = new Color(COR_TESTE);
      const partes: Parte[] = [];
      const pintadas = new Set<MeshStandardMaterial>();
      modelo.grupo.traverseVisible((o) => {
        if (!(o instanceof Mesh)) return;
        const material = o.material as Material | Material[];
        const pintada = material instanceof MeshStandardMaterial && material.color.equals(teste);
        if (pintada) pintadas.add(material);
        partes.push({ geometria: o.geometry as BufferGeometry, material, lugar: o.matrixWorld.clone(), pintada });
      });
      // a cor de cada carro vem por cima do branco
      for (const m of pintadas) m.color.set('#ffffff');
      moldes.set(id, partes);
    } catch {
      // sem o modelo leve, o carro continua aparecendo com a malha do meio
    }
  }
}

type Copia = { grupo: Group; descartar(): void };

/** Um carro parado com o modelo leve dele, na cor dele. Nulo se o modelo ainda não foi desmontado. */
function copiar(o: Objeto): Copia | null {
  const partes = o.forma.tipo === 'carro' ? moldes.get(o.forma.ficha.id) : null;
  if (!partes || o.forma.tipo !== 'carro') return null;
  const grupo = new Group();
  const lugar = new Matrix4().compose(new Vector3(...o.pos), new Quaternion(...o.rot), new Vector3(1, 1, 1));
  const cor = new Color(o.forma.cor);
  const copias = partes.map((p) => {
    const malha = new InstancedMesh(p.geometria, p.material, 1);
    malha.setMatrixAt(0, lugar.clone().multiply(p.lugar));
    if (p.pintada) malha.setColorAt(0, cor);
    malha.castShadow = malha.receiveShadow = true;
    malha.computeBoundingSphere();
    grupo.add(malha);
    return malha;
  });
  return { grupo, descartar: () => copias.forEach((c) => c.dispose()) };
}

const SUMIDO = new Matrix4().makeScale(0, 0, 0);
type Nivel = 'longe' | 'meio' | 'perto';

/** Os carros parados de um bloco na tela. */
export class FrotaParada {
  readonly grupo = new Group();
  /** Onde cada carro está desenhado: a cópia dele na malha de longe e na do meio do modelo, e em qual das três distâncias aparece agora. */
  private readonly copias: { longe: InstancedMesh; meio: InstancedMesh; k: number; lugar: Matrix4; nivel: Nivel }[] = [];
  private readonly modelos = new Map<number, Copia>();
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
      const raio = Math.max(...lista.map((n) => centro.distanceTo(new Vector3(...carros[n]!.pos)))) + 7;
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

  /** Há modelo leve deste bloco na rua: precisa ser seguido até devolver todos. */
  get comModelos(): boolean {
    return this.modelos.size > 0;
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

  /** Acerta em que distância cada carro aparece, vista do ponto (x, z). Entre longe e meio troca todos; modelo leve, um por chamada. */
  seguir(x: number, z: number): void {
    let [perto, menor] = [-1, PERTO.entra];
    this.carros.forEach((o, n) => {
      const d = Math.hypot(o.pos[0] - x, o.pos[2] - z);
      const c = this.copias[n]!;
      if (c.nivel === 'perto') {
        if (d > PERTO.sai) {
          this.tirarModelo(n);
          this.por(n, 'meio');
        }
        return;
      }
      if (c.nivel === 'longe' && d < MEIO.entra) this.por(n, 'meio');
      else if (c.nivel === 'meio' && d > MEIO.sai) this.por(n, 'longe');
      if (d < menor && o.forma.tipo === 'carro' && moldes.get(o.forma.ficha.id)) [perto, menor] = [n, d];
    });
    if (perto < 0 || emUso >= LIMITE) return;
    const m = copiar(this.carros[perto]!);
    if (!m) return;
    this.modelos.set(perto, m);
    emUso++;
    this.grupo.add(m.grupo);
    this.por(perto, 'perto');
  }

  private tirarModelo(n: number): void {
    const m = this.modelos.get(n);
    if (!m) return;
    this.grupo.remove(m.grupo);
    m.descartar();
    this.modelos.delete(n);
    emUso--;
  }

  /** Devolve a memória das cópias. As geometrias e o material são de todos e ficam. */
  descartar(): void {
    for (const n of [...this.modelos.keys()]) this.tirarModelo(n);
    for (const malha of new Set(this.copias.flatMap((c) => [c.longe, c.meio]))) malha.dispose();
  }
}
