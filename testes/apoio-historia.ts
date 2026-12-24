import { readFileSync } from 'node:fs';
import type { CidadeDaHistoria } from '../src/historia/lugares';
import { cidadeInteira } from '../src/historia/malha';
import { MISSOES } from '../src/historia/missoes';
import type { Missao } from '../src/historia/tipos';
import { ConsultaCidade } from '../src/real/consulta';
import { lerRuas } from '../src/real/ruas';
import { CENTRO, emVolta, lerCidade } from './apoio-real';

let pronta: CidadeDaHistoria | null = null;
let consulta: ConsultaCidade | null = null;

/**
 * A cidade gravada como a história a vê, com os blocos do centro e os da casa carregados. Montada uma vez por arquivo de teste:
 * quem precisa de outro recorte diz na primeira chamada.
 */
export function cidadeDaHistoria(recorte = CENTRO): CidadeDaHistoria {
  if (pronta) return pronta;
  const { indice, relevo, blocos } = lerCidade(recorte);
  const emCasa = lerCidade(emVolta(indice.lotes!.casa!)).blocos;
  const grafo = lerRuas(JSON.parse(readFileSync(new URL('../public/cidade/ruas.json', import.meta.url), 'utf8')));
  consulta = new ConsultaCidade(indice, relevo, [...blocos.values(), ...emCasa.values()]);
  return (pronta = cidadeInteira(grafo, consulta));
}

/** Os mesmos blocos, para quem pergunta do chão. */
export function consultaDaHistoria(): ConsultaCidade {
  cidadeDaHistoria();
  return consulta!;
}

export const missaoDe = (id: string): Missao | null => MISSOES.find((m) => m.id === id) ?? null;
