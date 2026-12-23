import { type BufferGeometry, Matrix3, Matrix4, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { Animador } from '../pessoas/anim/animador';
import type { Aparencia } from '../pessoas/aparencia';
import { tecerPessoa } from '../pessoas/corpo';
import { medirCabine, quemEmbarca, sentar } from '../pessoas/embarque';
import { TOTAL_OSSOS, criarEsqueleto } from '../pessoas/esqueleto';
import { maosNoVolante } from '../pessoas/volante';

/** Uma pessoa sentada ao volante deste carro, já na pose, numa malha parada no espaço do carro. */
export function aoVolante(ficha: FichaCarro, modelo: ModeloCarro, a: Aparencia, detalhe = 0.3): BufferGeometry {
  const e = criarEsqueleto(a);
  const animador = new Animador(e, a, 5, () => 0);
  const pose = sentar({ c: medirCabine(modelo, ficha, null), ...quemEmbarca(e), fora: 0, folga: 1, abre: 1 });
  animador.encaixar(1, { ...pose, maos: maosNoVolante(modelo) });
  const ossos = new Float32Array(TOTAL_OSSOS * 16);
  animador.armacao.escrever(ossos, [0, 0, 0]);
  const g = tecerPessoa(a, e, detalhe);
  assar(g, ossos);
  return g;
}

/** Leva cada ponto para onde os ossos o puseram e esquece os ossos. */
function assar(g: BufferGeometry, ossos: Float32Array): void {
  const { position: p, normal: n, skinIndex: i, skinWeight: w } = g.attributes as Record<string, BufferGeometry['attributes'][string]>;
  const [m, junto, gira, v] = [new Matrix4(), new Matrix4(), new Matrix3(), new Vector3()];
  for (let k = 0; k < p!.count; k++) {
    junto.elements.fill(0);
    for (let j = 0; j < 4; j++) {
      const peso = w!.getComponent(k, j);
      if (peso) m.fromArray(ossos, i!.getComponent(k, j) * 16).elements.forEach((x, q) => (junto.elements[q]! += x * peso));
    }
    junto.elements[15] = 1;
    v.fromBufferAttribute(p!, k).applyMatrix4(junto);
    p!.setXYZ(k, v.x, v.y, v.z);
    v.fromBufferAttribute(n!, k).applyMatrix3(gira.setFromMatrix4(junto)).normalize();
    n!.setXYZ(k, v.x, v.y, v.z);
  }
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  g.computeBoundingBox();
  g.computeBoundingSphere();
}
