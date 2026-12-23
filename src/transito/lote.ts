import {
  BatchedMesh, type BufferGeometry, Color, Euler, Group, type Material, Matrix4, type Mesh, type MeshPhysicalMaterial, Quaternion, Vector3, Vector4,
} from 'three';
import type { FabricaCarro, FichaCarro } from '../carros';
import { aplicarAcabamento, materiaisLuz, materialPintura } from '../carros/comum/materiais';
import type { Lanternas, Lataria, Postura } from './lataria';

/** Um pedaço do carro: que malha, com que material, e em que roda ele está pendurado. */
interface Peca {
  chave: string;
  geometria: BufferGeometry;
  material: Material;
  sombra: boolean;
  /** 0 a 3 na ordem de, dd, te, td; -1 é da carroceria. */
  roda: number;
  local: Matrix4;
  luz: keyof typeof LUZES | null;
}

interface Molde {
  ficha: FichaCarro;
  pecas: Peca[];
  rodas: Vector3[];
}

const LUZES = { freio: true, re: true, farol: true, setaEsquerda: true, setaDireita: true };
const RODAS = ['de', 'dd', 'te', 'td'] as const;

/** Lente cujo brilho vem do quarto número da cor de cada carro. */
export function lente(modelo: Material, nome: string): Material {
  const m = modelo.clone() as MeshPhysicalMaterial;
  m.name = nome;
  m.color.set('#ffffff');
  m.emissive.set('#000000');
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pow(vColor.rgb, vec3(1.25)) * vColor.a * 3.0;');
  };
  m.customProgramCacheKey = () => nome;
  return m;
}

/** Muitas cópias de várias malhas com o mesmo material, numa chamada de desenho só, que cresce quando enche. */
class Pilha {
  readonly malha: BatchedMesh;
  private readonly ids = new Map<BufferGeometry, number>();

  constructor(material: Material, sombra: boolean, vidro: boolean) {
    this.malha = new BatchedMesh(16, 4096, 8192, material);
    this.malha.castShadow = sombra;
    this.malha.receiveShadow = !vidro;
    if (vidro) this.malha.renderOrder = 2;
    // os carros andam: o corte é por carro, e não do conjunto
    this.malha.frustumCulled = false;
  }

  por(g: BufferGeometry): number {
    const { malha } = this;
    let id = this.ids.get(g);
    if (id === undefined) {
      const [v, i] = [g.attributes.position!.count, g.index?.count ?? 0];
      if (malha.unusedVertexCount < v || malha.unusedIndexCount < i) malha.setGeometrySize(this.usado('vertices') * 2 + v, this.usado('indices') * 2 + i);
      this.ids.set(g, (id = malha.addGeometry(g)));
      this.vertices += v;
      this.indices += i;
    }
    if (malha.instanceCount >= malha.maxInstanceCount) malha.setInstanceCount(malha.maxInstanceCount * 2);
    return malha.addInstance(id);
  }

  private vertices = 0;
  private indices = 0;
  private usado(o: 'vertices' | 'indices'): number {
    return Math.max(4096, this[o]);
  }
}

const UM = new Vector3(1, 1, 1);
/** A pilha de quem vai sentado. */
const GENTE = 'gente';

/**
 * Os carros leves do trânsito, todos juntos: cada material vira uma chamada de desenho, com dez carros ou com cem.
 * As peças vêm da versão leve de cada modelo.
 */
export class LoteDeCarros {
  readonly grupo = new Group();
  private readonly pilhas = new Map<string, Pilha>();
  private readonly moldes = new Map<FabricaCarro, Molde>();
  private readonly comuns = new Map<string, Material>();

  private molde(ficha: FichaCarro, criar: FabricaCarro): Molde {
    let m = this.moldes.get(criar);
    if (m) return m;
    const modelo = criar(ficha);
    const rodas = RODAS.map((r) => modelo.rodas[r]);
    m = { ficha, pecas: [], rodas: rodas.map((r) => r.position.clone()) };
    modelo.grupo.updateMatrixWorld(true);
    modelo.grupo.traverse((o) => {
      const malha = o as Mesh;
      if (!malha.isMesh || !malha.visible) return;
      const roda = rodas.findIndex((r) => malha.parent === r);
      const material = this.materialDe(malha.name, malha.material as Material);
      const partes = Object.keys(malha.geometry.attributes).sort().join();
      m!.pecas.push({
        chave: `${material.uuid} ${partes}`, geometria: malha.geometry, material, sombra: malha.castShadow, roda,
        // a roda gira em volta do meio dela; o resto fica onde está no carro
        local: roda < 0 ? malha.matrixWorld.clone() : malha.matrix.clone(),
        luz: malha.name in LUZES ? (malha.name as keyof typeof LUZES) : null,
      });
    });
    this.moldes.set(criar, m);
    return m;
  }

  /** Pintura e lentes são de todos; a cor de cada carro vai na cópia. */
  private materialDe(nome: string, dela: Material): Material {
    const comum = (k: string, criar: () => Material) => {
      let m = this.comuns.get(k);
      if (!m) this.comuns.set(k, (m = criar()));
      return m;
    };
    if (nome === 'pintura' && dela.customProgramCacheKey() !== 'onibus') {
      return comum('pintura', () => {
        const m = materialPintura();
        m.color.set('#ffffff');
        aplicarAcabamento(m, 'solido');
        return m;
      });
    }
    if (nome === 'farol') return comum('farol', () => lente(materiaisLuz().farol, 'loteFarol'));
    if (nome in LUZES) return comum('lanterna', () => lente(materiaisLuz().freio, 'loteLanterna'));
    return dela;
  }

  /** Mais um carro. `gente` é quem vai dentro, já sentada, no espaço do carro. */
  por(ficha: FichaCarro, criar: FabricaCarro, cor: string, gente: { geometria: BufferGeometry; material: Material } | null = null): Lataria {
    const molde = this.molde(ficha, criar);
    const pecas: Peca[] = [...molde.pecas];
    if (gente) pecas.push({ chave: GENTE, ...gente, sombra: false, roda: -1, local: new Matrix4(), luz: null });
    const copias = pecas.map((p) => {
      let pilha = this.pilhas.get(p.chave);
      if (!pilha) {
        this.pilhas.set(p.chave, (pilha = new Pilha(p.material, p.sombra, p.material.transparent)));
        this.grupo.add(pilha.malha);
      }
      return { p, malha: pilha.malha, id: pilha.por(p.geometria) };
    });
    const carro = new CarroLeve(ficha, molde.rodas, copias);
    carro.pintar(cor);
    return carro;
  }
}

interface Copia {
  p: Peca;
  malha: BatchedMesh;
  id: number;
}

const COR_DA_LENTE: Record<keyof typeof LUZES, Color> = {
  freio: new Color('#c0110d'), re: new Color('#d9dcdc'), farol: new Color('#d8dde0'), setaEsquerda: new Color('#e8770f'), setaDireita: new Color('#e8770f'),
};

/** Um carro do lote. */
class CarroLeve implements Lataria {
  private readonly m = new Matrix4();
  private readonly carro = new Matrix4();
  private readonly corpo = new Matrix4();
  private readonly q = new Quaternion();
  private readonly onde = new Vector3();
  private readonly e = new Euler(0, 0, 0, 'YXZ');
  private readonly aceso = new Map<number, number>();
  private aVista = true;
  private ocupado = true;

  constructor(readonly ficha: FichaCarro, private readonly rodas: readonly Vector3[], private readonly copias: readonly Copia[]) {
    this.acender({ freio: 0.2, re: 0, farol: 0, setaEsquerda: 0, setaDireita: 0 });
  }

  mostrar(sim: boolean): void {
    if (sim === this.aVista) return;
    this.aVista = sim;
    for (const c of this.copias) c.malha.setVisibleAt(c.id, sim && (this.ocupado || c.p.chave !== GENTE));
  }

  ocupar(sim: boolean): void {
    if (sim === this.ocupado) return;
    this.ocupado = sim;
    for (const c of this.copias) if (c.p.chave === GENTE) c.malha.setVisibleAt(c.id, sim && this.aVista);
  }

  pintar(cor: string): void {
    const tinta = new Color(cor);
    for (const c of this.copias) if (c.p.material.name === 'pintura') c.malha.setColorAt(c.id, tinta);
  }

  mover({ pos, rot, giro, esterco, mergulho, rodas: fotos }: Postura): void {
    this.carro.compose(pos, rot, UM);
    this.corpo.copy(this.carro);
    if (mergulho) this.corpo.multiply(this.m.makeRotationX(mergulho));
    const rodas = this.rodas.map((r, i) => {
      const f = fotos?.[i] ?? { giro, esterco: i < 2 ? esterco : 0, subida: 0 };
      return new Matrix4().compose(this.onde.copy(r).setY(r.y + f.subida), this.q.setFromEuler(this.e.set(f.giro, f.esterco, 0)), UM).premultiply(this.carro);
    });
    for (const { p, malha, id } of this.copias) malha.setMatrixAt(id, this.m.multiplyMatrices(p.roda < 0 ? this.corpo : rodas[p.roda]!, p.local));
  }

  acender(l: Lanternas): void {
    this.copias.forEach(({ p, malha, id }, i) => {
      if (!p.luz || Math.abs((this.aceso.get(i) ?? -1) - l[p.luz]) < 0.02) return;
      this.aceso.set(i, l[p.luz]);
      const c = COR_DA_LENTE[p.luz];
      malha.setColorAt(id, new Vector4(c.r, c.g, c.b, l[p.luz]));
    });
  }
}
