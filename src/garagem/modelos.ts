import { Mesh, type MeshPhysicalMaterial } from 'three';
import { type FichaCarro, type ItemGaragem, type ModeloCarro, rodas } from '../carros';
import { soltarEspelhos } from '../carros/comum/espelhos';
import type { CarroDaRua } from '../fisica/frota';
import { DO_JOGADOR, PLACA_DO_JOGADOR } from '../mapa/identidade';
import { SombraDeContato } from '../tela/contato';
import { carroDe } from './catalogo';
import type { Visual, Visuais } from './visual';

/** Um carro montado, com o visual com que saiu de fábrica. */
export interface CarroMontado {
  ficha: FichaCarro;
  modelo: ModeloCarro;
  fabrica: Required<Visual>;
}

/** Modelos já montados: voltar a um carro não monta de novo. */
const prontos = new Map<string, CarroMontado>();

/** Lê a pintura e a roda no próprio modelo, que ainda ninguém mudou. */
function visualDeFabrica({ grupo, rodas: r }: ModeloCarro): Required<Visual> {
  const tinta = (grupo.getObjectByName('pintura') as Mesh).material as MeshPhysicalMaterial;
  return {
    cor: `#${tinta.color.getHexString()}`,
    acabamento: tinta.clearcoat === 0 ? 'fosco' : tinta.metalness > 0.3 ? 'metalico' : 'solido',
    roda: (r.de.children[0] as Mesh).geometry.name || rodas[0]!.id,
  };
}

/** Monta o carro na primeira vez e devolve sempre o mesmo depois. */
export function montarCarro({ ficha, criar }: ItemGaragem): CarroMontado {
  let c = prontos.get(ficha.id);
  if (!c) {
    const modelo = criar(ficha);
    modelo.grupo.traverse((o) => (o.castShadow = true));
    soltarEspelhos(modelo, ficha);
    // a de fábrica muda de modelo para modelo
    modelo.definirPlaca?.(PLACA_DO_JOGADOR);
    modelo.grupo.add(new SombraDeContato(ficha));
    prontos.set(ficha.id, (c = { ficha, modelo, fabrica: visualDeFabrica(modelo) }));
  }
  return c;
}

export function vestir({ modelo, fabrica }: CarroMontado, v: Visual = {}): void {
  modelo.definirCor(v.cor ?? fabrica.cor, v.acabamento ?? fabrica.acabamento);
  modelo.definirRoda(v.roda ?? fabrica.roda);
}

/** O carro que ele escolheu na garagem: usa a pintura e as rodas dele, dirigido ou não. */
export const doJogador = (c: CarroDaRua): boolean => c.identidade.dono.id === DO_JOGADOR.id;

/** Como este carro aparece na rua: o do jogador com o que ele escolheu na garagem, os outros só com a cor deles. */
export function visualNaRua(c: CarroDaRua, visuais: Visuais): Visual {
  if (!doJogador(c)) return { cor: c.identidade.cor };
  const { ficha, fabrica } = montarCarro(carroDe(c.carro.ficha.id));
  const v = visuais[ficha.id] ?? {};
  // a roda de fábrica não se repete aqui: a versão leve tem a dela
  return { cor: v.cor ?? fabrica.cor, acabamento: v.acabamento ?? fabrica.acabamento, ...(v.roda && v.roda !== fabrica.roda && { roda: v.roda }) };
}
