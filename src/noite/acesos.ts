import type { MeshStandardMaterial } from 'three';
import { SEMPRE, luzDaLoja } from './horarios';

/** Materiais que ganham luz própria à noite: só o número do brilho muda, e o shader é o mesmo de dia. */
const acesos: { m: MeshStandardMaterial; dia: number; noite: number; ate: number }[] = [];

/** `m` brilha `noite` quando escurece e `dia` com sol. Com `ate`, apaga nesse minuto do dia. */
export function acenderDeNoite<M extends MeshStandardMaterial>(m: M, noite: number, dia = 0, ate = SEMPRE): M {
  acesos.push({ m, dia, noite, ate });
  m.emissiveIntensity = dia;
  return m;
}

export function acertarAcesos(escuro: number, minuto: number): void {
  for (const { m, dia, noite, ate } of acesos) m.emissiveIntensity = dia + (noite * luzDaLoja(ate, minuto) - dia) * escuro;
}
