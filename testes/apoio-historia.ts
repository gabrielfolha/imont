import { CidadeDaHistoria } from '../src/historia/lugares';
import { MISSOES } from '../src/historia/missoes';
import { Ruas } from '../src/historia/ruas';
import type { Missao } from '../src/historia/tipos';
import { lerCidade } from './apoio-real';

let pronta: CidadeDaHistoria | null = null;

/** A cidade gravada como a história a vê. Montada uma vez por arquivo de teste. */
export function cidadeDaHistoria(): CidadeDaHistoria {
  if (pronta) return pronta;
  const blocos = [...lerCidade().blocos.values()];
  return (pronta = new CidadeDaHistoria(new Ruas(blocos.flatMap((b) => b.vias), blocos.flatMap((b) => b.cruzamentos)), blocos.flatMap((b) => b.predios)));
}

export const missaoDe = (id: string): Missao | null => MISSOES.find((m) => m.id === id) ?? null;
