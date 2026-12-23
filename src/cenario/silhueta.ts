import { BackSide, BufferAttribute, BufferGeometry, DoubleSide, type Material, type Matrix4, Vector3 } from 'three';

/** Uma peça com o material dela e onde ela aparece no carro. */
export interface Chapa {
  geometria: BufferGeometry;
  material: Material | Material[];
  lugares: readonly Matrix4[];
}

/**
 * As peças de um carro numa malha só, sem cor nem textura: é o que a sombra precisa saber dele. A placa desenha a
 * sombra pelo avesso das chapas, e por isso o lado de cada uma é respeitado: a que tem dois lados entra duas vezes.
 */
export function silhueta(chapas: readonly Chapa[]): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new Vector3();
  for (const { geometria, material, lugares } of chapas) {
    const { position } = geometria.attributes;
    const { index } = geometria;
    const lados = (Array.isArray(material) ? material : [material]).map((m) => m.side);
    const dupla = lados.includes(DoubleSide);
    const avessa = !dupla && lados.every((l) => l === BackSide);
    for (const lugar of lugares) {
      const base = pos.length / 3;
      for (let i = 0; i < position!.count; i++) {
        p.fromBufferAttribute(position!, i).applyMatrix4(lugar);
        pos.push(p.x, p.y, p.z);
      }
      const total = index?.count ?? position!.count;
      for (let i = 0; i + 2 < total; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => base + (index?.getX(i + k) ?? i + k)) as [number, number, number];
        if (dupla || !avessa) idx.push(a, b, c);
        if (dupla || avessa) idx.push(a, c, b);
      }
    }
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  return g.setIndex(new BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
}
