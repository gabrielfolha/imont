import { BufferAttribute, type BufferGeometry, Matrix3, Matrix4, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import type { V3 } from '../fisica/matematica';
import { Animador, type Encaixe } from '../pessoas/anim/animador';
import type { Aparencia } from '../pessoas/aparencia';
import { tecerPessoa } from '../pessoas/corpo';
import { quandoHouverCorpo } from '../pessoas/corpo/dados';
import { semMalha } from '../pessoas/corpo3d';
import { medirCabine, quemEmbarca, sentar } from '../pessoas/embarque';
import { type Esqueleto, TOTAL_OSSOS, criarEsqueleto } from '../pessoas/esqueleto';
import { maosNoVolante } from '../pessoas/volante';

/** Uma pessoa sentada ao volante deste carro, já na pose, numa malha parada no espaço do carro. */
export const aoVolante = (ficha: FichaCarro, modelo: ModeloCarro, a: Aparencia, nivel = 2): BufferGeometry =>
  naPose(a, nivel, (e) => ({ ...sentar({ c: medirCabine(modelo, ficha, null), ...quemEmbarca(e), fora: 0, folga: 1, abre: 1 }), maos: maosNoVolante(modelo) }));

/** Uma pessoa sentada num banco de ônibus: `banco` é o meio do assento, no chão em que os pés ficam. */
export const noBanco = ([x, y, z]: V3, a: Aparencia, nivel = 2): BufferGeometry =>
  naPose(a, nivel, ({ medidas: m }) => {
    const pe = (s: number): Encaixe['pes']['E'] => ({ p: [x + s * 0.1, y + m.tornozelo + 0.015, z + 0.4], rumo: s * 0.08, inclina: 0 });
    const mao: Encaixe['maos']['E'] = { p: [x, y + 0.6, z + 0.25], forca: 0 };
    return { quadril: [x, y + 0.53, z - 0.05], rumo: 0, inclina: -0.14, tomba: 0, curva: 0.06, sentado: 1, pes: { E: pe(1), D: pe(-1) }, maos: { E: mao, D: mao } };
  });

/** Vem vazia e se enche quando o corpo das pessoas chega. */
function naPose(a: Aparencia, nivel: number, pose: (e: Esqueleto) => Encaixe): BufferGeometry {
  const e = criarEsqueleto(a);
  const animador = new Animador(e, a, 5, () => 0);
  animador.encaixar(1, pose(e));
  const ossos = new Float32Array(TOTAL_OSSOS * 16);
  animador.armacao.escrever(ossos, [0, 0, 0]);
  const vaga = semMalha();
  quandoHouverCorpo(() => {
    const g = tecerPessoa(a, e, nivel)!;
    assar(g, ossos);
    // sentado de mãos vazias
    g.setIndex(new BufferAttribute((g.index!.array as Uint16Array).slice(0, g.userData.maosVazias as number), 1));
    vaga.copy(g);
  });
  return vaga;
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
