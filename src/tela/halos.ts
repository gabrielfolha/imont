import {
  AdditiveBlending, Box3, type BufferAttribute, CanvasTexture, Group, type Mesh, type MeshStandardMaterial, Sprite, SpriteMaterial, Vector3,
} from 'three';
import type { ModeloCarro } from '../carros';

/** Brilho em volta da lâmpada cheia, em metros. */
const TAMANHO = 0.8;
/** O brilho flutua à frente da lente, na direção da câmera de trás, para a lataria não cortar a mancha. */
const FOLGA = { y: 0.06, z: 0.15 };

let mancha: CanvasTexture | undefined;

/** Um clarão redondo, o mesmo para todas as lâmpadas. */
export const manchaDeLuz = (): CanvasTexture => (mancha ??= texturaMancha());

function texturaMancha(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [p, a] of [[0, 1], [0.14, 0.7], [0.35, 0.24], [0.7, 0.05], [1, 0]] as const) d.addColorStop(p, `rgba(255,255,255,${a})`);
  g.fillStyle = d;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** Clarão das setas, na frente e atrás: a lente é fina e, de dez metros, sozinha mal se vê piscar. */
export class Halos {
  readonly grupo = new Group();
  private readonly pares: { luz: MeshStandardMaterial; brilho: SpriteMaterial }[] = [];

  constructor(modelo: ModeloCarro, private readonly cheio: number) {
    for (const luz of [modelo.luzes.setaEsquerda, modelo.luzes.setaDireita]) {
      // âmbar mais fechado que o da lente: aceso forte, o tom do filme puxa para o amarelo
      luz.emissive.set('#ff5200');
      const brilho = new SpriteMaterial({ map: manchaDeLuz(), color: '#ff6a08', blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false });
      for (const c of centros(modelo, luz)) {
        const s = new Sprite(brilho);
        s.position.set(c.x * 0.97, c.y + FOLGA.y, c.z + Math.sign(c.z) * FOLGA.z);
        s.scale.setScalar(TAMANHO);
        this.grupo.add(s);
      }
      this.pares.push({ luz, brilho });
    }
    modelo.grupo.add(this.grupo);
  }

  /** O clarão acompanha o brilho da lâmpada. */
  atualizar(): void {
    for (const { luz, brilho } of this.pares) brilho.opacity = 0.85 * (luz.emissiveIntensity / this.cheio) ** 2;
  }
}

/** Meio da lente da frente e da de trás. O modelo junta as duas numa malha só. */
function centros(modelo: ModeloCarro, luz: MeshStandardMaterial): Vector3[] {
  const caixas = [new Box3(), new Box3()] as const;
  const p = new Vector3();
  modelo.grupo.traverse((o) => {
    const m = o as Mesh;
    if (m.material !== luz) return;
    const pos = m.geometry.attributes.position as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      caixas[p.z > 0 ? 0 : 1].expandByPoint(p);
    }
  });
  return caixas.filter((c) => !c.isEmpty()).map((c) => c.getCenter(new Vector3()));
}
