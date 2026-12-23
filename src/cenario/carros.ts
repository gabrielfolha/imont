import { type BufferGeometry, Color, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { type FabricaCarro, type FichaCarro, carros, criarHatch91Estacionado, criarLumiar4Estacionado } from '../carros';
import type { Objeto } from '../mapa/objetos';
import { type PlacaParada, criarPlacas } from './placas';

/** Versão leve de cada carro, pelo id da ficha. Quem ainda não tem a sua para na rua com o modelo inteiro. */
const PARADOS: Record<string, FabricaCarro> = { hatch91: criarHatch91Estacionado, lumiar4: criarLumiar4Estacionado };

/** Uma malha do modelo parado, com o lugar dela no carro. */
interface Parte {
  geometria: BufferGeometry;
  material: Material | Material[];
  lugar: Matrix4;
  /** Recebe a cor do carro. */
  pintada: boolean;
  /** São as placas do carro: cada um escreve a sua. */
  placa: boolean;
}

const COR_TESTE = '#12a4b6';
/** Modelos já desmontados em partes: ficam prontos para o próximo mapa. */
const moldes = new Map<string, Parte[]>();

function moldeDe(ficha: FichaCarro): Parte[] {
  let partes = moldes.get(ficha.id);
  if (partes) return partes;
  const criar = PARADOS[ficha.id] ?? carros.find((c) => c.ficha.id === ficha.id)?.criar ?? criarHatch91Estacionado;
  const modelo = criar(ficha);
  modelo.definirCor(COR_TESTE);
  modelo.grupo.position.set(0, 0, 0);
  modelo.grupo.updateMatrixWorld(true);
  const cor = new Color(COR_TESTE);
  const lista: Parte[] = [];
  const pintadas = new Set<MeshStandardMaterial>();
  modelo.grupo.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    const material = o.material as Material | Material[];
    const pintada = material instanceof MeshStandardMaterial && material.color.equals(cor);
    if (pintada) pintadas.add(material);
    lista.push({ geometria: o.geometry as BufferGeometry, material, lugar: o.matrixWorld.clone(), pintada, placa: o.name === 'placa' });
  });
  // a cor de cada carro vem por cima do branco
  for (const m of pintadas) m.color.set('#ffffff');
  moldes.set(ficha.id, (partes = lista));
  return partes;
}

/** Lado do quadrado em que carros vizinhos são desenhados juntos: o que está fora da vista não custa nada. */
const VIZINHANCA = 18;

/**
 * Carros estacionados: a versão leve do modelo, cada um na sua cor. Os iguais e vizinhos saem num desenho só por peça.
 * `descartar` devolve a memória das cópias; os moldes ficam.
 */
export function criarEstacionados(objetos: readonly Objeto[]): { grupo: Group; descartar(): void } {
  const grupo = new Group();
  const turmas = new Map<string, { ficha: FichaCarro; carros: { lugar: Matrix4; cor: string; placa?: string }[] }>();
  for (const o of objetos) {
    if (o.forma.tipo !== 'carro') continue;
    const { ficha, cor, placa } = o.forma;
    const [x, y, z] = o.pos;
    const chave = [ficha.id, Math.floor(x / VIZINHANCA), Math.floor(z / VIZINHANCA), Math.round(y / 2.5)].join();
    let t = turmas.get(chave);
    if (!t) turmas.set(chave, (t = { ficha, carros: [] }));
    t.carros.push({ cor, ...(placa && { placa }), lugar: new Matrix4().compose(new Vector3(x, y, z), new Quaternion(...o.rot), new Vector3(1, 1, 1)) });
  }
  const copias: InstancedMesh[] = [];
  const escritas: PlacaParada[] = [];
  for (const { ficha, carros: todos } of turmas.values()) {
    for (const p of moldeDe(ficha)) {
      const turma = p.placa ? todos.filter((c) => !c.placa) : todos;
      if (p.placa) for (const c of todos) if (c.placa) escritas.push({ geometria: p.geometria, lugar: c.lugar.clone().multiply(p.lugar), texto: c.placa });
      if (turma.length === 0) continue;
      const malha = new InstancedMesh(p.geometria, p.material, turma.length);
      turma.forEach((c, i) => {
        malha.setMatrixAt(i, c.lugar.clone().multiply(p.lugar));
        if (p.pintada) malha.setColorAt(i, new Color(c.cor));
      });
      malha.castShadow = malha.receiveShadow = true;
      malha.computeBoundingSphere();
      copias.push(malha);
      grupo.add(malha);
    }
  }
  const placas = criarPlacas(escritas);
  if (placas) grupo.add(placas);
  return {
    grupo,
    descartar() {
      copias.forEach((c) => c.dispose());
      placas?.geometry.dispose();
    },
  };
}

/** Some com tudo do grupo que foi feito só para ele. Os materiais são de todos e ficam. */
export function descartarGeometrias(o: Object3D): void {
  o.traverse((x) => x instanceof Mesh && (x.geometry as BufferGeometry).dispose());
}
