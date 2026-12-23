import type { ConsultaCidade } from '../real/consulta';
import type { Indice } from '../real/formato';
import type { Dia as DiaNaTela } from '../tela/relogio-dia';
import { type Caderno, type Onde, lerCaderno, naCasaDeHoje } from './caderno';
import { naTela } from './dia';
import { CidadeDaHistoria } from './lugares';
import { olhandoOCarro } from './rotina';
import type { Lugar } from './tipos';

/** De onde a vida dele continua. */
export interface Comeco extends Onde {
  dia: DiaNaTela;
}

/** Quem acorda em casa: de pé na calçada, dois passos para o lado do portão, com o carro em frente. */
export function emCasa(casa: Lugar): Onde {
  const { x, z, rumo, porta } = casa;
  return { carro: { x, z, rumo }, pe: { x: porta.x + Math.sin(rumo) * 2, z: porta.z + Math.cos(rumo) * 2, rumo: olhandoOCarro(casa) } };
}

/** O caderno guardado, com a casa que este mapa reservou se ele nunca escolheu outra. */
const deHoje = ({ lotes }: Pick<Indice, 'lotes'>): Caderno => naCasaDeHoje(lerCaderno(), lotes!.casa!);

/** Em volta de onde ele acorda: é ali que a cidade baixa primeiro. */
export function pertoDeOnde({ lotes }: Pick<Indice, 'lotes'>): { x: number; z: number } {
  const { onde, casa } = deHoje({ lotes });
  return onde?.carro ?? casa ?? lotes!.casa!;
}

/** De onde ele parou ou, na primeira vez, de casa. `cidade` já tem de estar aberta em volta de `pertoDeOnde`. */
export function ondeComecar(cidade: ConsultaCidade): Comeco {
  const { onde, casa, dia, dinheiro } = deHoje(cidade);
  const hoje = naTela(dia, dinheiro);
  // com o carro longe demais, só um dos dois teria chão: ele acorda dentro do carro
  if (onde) return { ...onde, ...(onde.pe && Math.hypot(onde.pe.x - onde.carro.x, onde.pe.z - onde.carro.z) > 380 && { pe: null }), dia: hoje };
  return { ...emCasa(casa ?? new CidadeDaHistoria(cidade).casa()), dia: hoje };
}
