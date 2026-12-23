import { DataTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, RGBAFormat } from 'three';
import type { FichaCarro } from '../carros';
import type { Objeto } from '../mapa/objetos';

/** Quanto a mancha passa da lataria, em metros. */
const BEIRA = 0.22;
const [L, C] = [64, 128];
const NOME = 'contato';

let material: MeshBasicMaterial | null = null;

/** Mancha escura no meio que clareia até a beira, em pontos de uma lataria de carro comum. */
function mancha(): MeshBasicMaterial {
  if (material) return material;
  const pontos = new Uint8Array(L * C * 4);
  const [meiaL, meioC] = [1.1, 2.35];
  for (let j = 0; j < C; j++) {
    for (let i = 0; i < L; i++) {
      const x = Math.abs(((i + 0.5) / L) * 2 - 1) * meiaL;
      const z = Math.abs(((j + 0.5) / C) * 2 - 1) * meioC;
      // distância até a borda de um retângulo de cantos redondos, negativa por dentro
      const [dx, dz] = [x - (meiaL - 0.62), z - (meioC - 0.62)];
      const d = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - 0.62;
      const t = Math.min(1, Math.max(0, -d / 0.62));
      pontos[(j * L + i) * 4 + 3] = 255 * t * t * (3 - 2 * t);
    }
  }
  const t = new DataTexture(pontos, L, C, RGBAFormat);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return (material = new MeshBasicMaterial({ map: t, transparent: true, opacity: 0.8, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

type Medidas = Pick<FichaCarro, 'largura' | 'comprimento' | 'entreEixos' | 'balancoDianteiro' | 'raioRoda' | 'bitolaDianteira'>;

/** A sombra que todo carro tem embaixo, mesmo onde o sol não bate. Vai deitada no chão, filha do carro. */
export class SombraDeContato extends Mesh {
  constructor(private readonly f: Medidas) {
    const g = new PlaneGeometry(f.largura + 2 * BEIRA, f.comprimento + 2 * BEIRA).rotateX(-Math.PI / 2);
    // a origem do carro é o meio do entre-eixos, e não o meio da lataria
    g.translate(0, 0.012, f.entreEixos / 2 + f.balancoDianteiro - f.comprimento / 2);
    super(g, mancha());
    this.name = NOME;
    this.renderOrder = 1;
  }

  /** Encosta a sombra onde os pneus tocam: a lataria inclina na suspensão, o chão não. `y` é a altura do centro das rodas no carro: dianteiras esquerda e direita, traseiras esquerda e direita. */
  assentar(y: readonly [number, number, number, number]): void {
    const { raioRoda, entreEixos, bitolaDianteira } = this.f;
    const [de, dd, te, td] = y;
    this.position.y = (de + dd + te + td) / 4 - raioRoda;
    this.rotation.x = -Math.atan((de + dd - te - td) / 2 / entreEixos);
    this.rotation.z = Math.atan((de + te - dd - td) / 2 / bitolaDianteira);
  }
}

export const contatoDe = (grupo: Object3D): SombraDeContato | undefined => grupo.getObjectByName(NOME) as SombraDeContato | undefined;

/** As sombras dos carros parados da rua, que não têm quem as leve. */
export function sombrasDosParados(objetos: readonly Objeto[]): Group {
  const grupo = new Group();
  for (const o of objetos) {
    if (o.forma.tipo !== 'carro') continue;
    const s = new SombraDeContato(o.forma.ficha);
    s.position.set(...o.pos);
    s.quaternion.set(...o.rot);
    grupo.add(s);
  }
  return grupo;
}
