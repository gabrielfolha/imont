import { Vector3 } from 'three';
import type { Mesh } from 'three';
import type { ModeloCarro } from '../carros';
import type { V3 } from '../fisica/matematica';
import type { Encaixe } from './anim/animador';

const raios = new WeakMap<ModeloCarro, number>();

function raioDo(m: ModeloCarro): number {
  let r = raios.get(m);
  if (r === undefined) {
    const g = (m.volante.children.find((o) => (o as Mesh).geometry) as Mesh | undefined)?.geometry;
    g?.computeBoundingBox();
    r = Math.min(0.24, g?.boundingBox?.max.x ?? 0.18) - 0.012;
    raios.set(m, r);
  }
  return r;
}

const ponto = new Vector3();

/** Onde ficam os punhos de quem dirige. As mãos acompanham o aro até onde o braço deixa, e daí ele corre entre os dedos. */
export function maosNoVolante(m: ModeloCarro): Encaixe['maos'] {
  const { volante } = m;
  const r = raioDo(m);
  const giro = volante.rotation.z;
  const segura = Math.atan(giro * 0.9) * 0.72;
  const punho = (angulo: number): V3 => {
    volante.rotation.z = segura;
    volante.updateMatrix();
    ponto.set(Math.cos(angulo) * r, Math.sin(angulo) * r, 0).applyMatrix4(volante.matrix);
    // o punho fica do lado de fora do aro, atrás e um pouco abaixo de onde os dedos fecham
    return [ponto.x + Math.sign(Math.cos(angulo)) * 0.04, ponto.y - 0.045, ponto.z - 0.075];
  };
  const maos = { E: { p: punho(0.3), forca: 1 }, D: { p: punho(Math.PI - 0.3), forca: 1 } };
  volante.rotation.z = giro;
  volante.updateMatrix();
  return maos;
}
