import { carregarCidade } from '../real/consulta';
import { type Onde, lerCaderno } from './caderno';
import { CidadeDaHistoria } from './lugares';
import { olhandoOCarro } from './rotina';
import { Ruas } from './ruas';
import type { Lugar } from './tipos';

/** Quem acorda em casa: de pé na calçada, dois passos para o lado do portão, com o carro em frente. */
export function emCasa(casa: Lugar): Onde {
  const { x, z, rumo, porta } = casa;
  return { carro: { x, z, rumo }, pe: { x: porta.x + Math.sin(rumo) * 2, z: porta.z + Math.cos(rumo) * 2, rumo: olhandoOCarro(casa) } };
}

/** Onde o jogo começa: de onde ele parou ou, na primeira vez, em casa. */
export async function ondeComecar(base: string): Promise<Onde> {
  const { onde, casa } = lerCaderno();
  // com o carro longe demais, só um dos dois teria chão: ele acorda dentro do carro
  if (onde) return onde.pe && Math.hypot(onde.pe.x - onde.carro.x, onde.pe.z - onde.carro.z) > 380 ? { ...onde, pe: null } : onde;
  if (casa) return emCasa(casa);
  const { vias, cruzamentos, predios } = await carregarCidade(base);
  return emCasa(new CidadeDaHistoria(new Ruas(vias, cruzamentos), predios).casa());
}
